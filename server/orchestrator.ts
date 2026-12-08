import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  AgentConfig,
  AgentRuntimeStatus,
  AgentTaskPacket,
  AgentTaskRecord,
  AgentTaskResult,
  GroundingSource,
  TaskLifecycleStatus,
  VerificationCheck,
  WorkerCapabilityId,
} from '../src/types/agents';
import type { AIProviderId } from '../src/types/kyros';
import { executeArtemisBridgeTask } from './artemisAdapter';
import { executeHermesBridgeTask, validateSafeEndpointUrl } from './hermesAdapter';
import type { OrchestratorStore } from './store';
import { buildTaskPacket, classifyRequestDeterministically, validateTaskPacket } from './supervisor';

export interface ProviderExecParams {
  agent: AgentConfig;
  packet: AgentTaskPacket;
  signal: AbortSignal;
}

export interface ProviderExecResult {
  text: string;
  providerId: AIProviderId;
  model: string;
  sources?: GroundingSource[];
  grounded?: boolean;
}

export type ProviderExecutorFn = (params: ProviderExecParams) => Promise<ProviderExecResult>;

const MAX_GLOBAL_CONCURRENT = 3;

export function createDefaultGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildAgentSystemPrompt(agent: AgentConfig, packet: AgentTaskPacket): string {
  const langRule =
    packet.languageHint === 'hi'
      ? 'Respond clearly in Hindi (Devanagari) unless technical code/terms require English.'
      : packet.languageHint === 'hinglish'
        ? 'Respond naturally in concise Hinglish or clear English matching the user tone.'
        : 'Respond concisely and professionally in English.';

  const roleNotes: Record<AgentConfig['role'], string> = {
    supervisor: 'You are KYROS Supervisor, a calm, concise JARVIS-like personal command assistant. Answer cleanly and directly.',
    research: 'You are KYROS Research Agent. Synthesize verified facts using live search grounding and cite sources accurately. Never fabricate URLs.',
    study: 'You are KYROS Study Specialist. Use provided read-only Study Manager context to give focused academic guidance.',
    reasoning: 'You are KYROS Deep Reasoning Agent. Provide structured, rigorous analysis and clear trade-offs.',
    verification: 'You are KYROS Verification Agent. Critically evaluate whether the task output satisfies constraints and evidence requirements.',
    coding: 'You are KYROS Coding Planner.',
    coding_fallback: 'You are KYROS Fallback Coding Planner.',
    automation: 'You are Artemis, KYROS Android Accessibility and device workflow automation agent.',
  };

  return [
    roleNotes[agent.role],
    langRule,
    `Constraints: ${packet.constraints.join(' ')}`,
    packet.context ? `Context:\n${packet.context}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function defaultProviderExecutor(params: ProviderExecParams): Promise<ProviderExecResult> {
  const { agent, packet, signal } = params;
  const providerId: AIProviderId = agent.providerId || 'gemini';
  const isResearch = agent.role === 'research' && packet.toolAllowlist.includes('web_search_grounding');
  const systemInstruction = buildAgentSystemPrompt(agent, packet);

  if (providerId === 'gemini') {
    const ai = createDefaultGeminiClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured in server Secrets.');
    }
    const model = agent.model || 'gemini-4-hydrogen';
    const config: Record<string, unknown> = {
      systemInstruction,
    };
    if (isResearch) {
      config.tools = [{ googleSearch: {} }];
    } else if (agent.role === 'supervisor' && model === 'gemini-4-hydrogen') {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }

    const response = await ai.models.generateContent({
      model,
      contents: packet.objective,
      config,
    });

    const text = (response.text || '').trim();
    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources: GroundingSource[] = [];
    for (const chunk of rawChunks) {
      const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
      if (web?.uri && /^https?:\/\//i.test(web.uri)) {
        sources.push({
          title: (web.title || web.uri).slice(0, 140),
          uri: web.uri,
        });
      }
    }

    return {
      text,
      providerId: 'gemini',
      model,
      sources: isResearch ? sources : undefined,
      grounded: isResearch ? sources.length > 0 : undefined,
    };
  }

  if (providerId === 'ollama') {
    const base = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const validated = validateSafeEndpointUrl(base, true);
    const model = agent.model || process.env.OLLAMA_MODEL || 'llama3.2';
    const resp = await fetch(`${validated.origin}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: packet.objective },
        ],
      }),
      signal,
    });
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`Ollama returned HTTP ${resp.status}: ${errTxt.slice(0, 160)}`);
    }
    const json = (await resp.json()) as { message?: { content?: string } };
    return {
      text: (json.message?.content || '').trim(),
      providerId: 'ollama',
      model,
      sources: isResearch ? [] : undefined,
      grounded: isResearch ? false : undefined,
    };
  }

  // OpenAI-compatible (resolves provider-specific server Secrets dynamically)
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const lowerBase = base.toLowerCase();
  const apiKey =
    (lowerBase.includes('openrouter.ai') ? process.env.OPENROUTER_API_KEY?.trim() : undefined) ||
    (lowerBase.includes('groq.com') ? process.env.GROQ_API_KEY?.trim() : undefined) ||
    (lowerBase.includes('nvidia.com') ? process.env.NVIDIA_NIM_API_KEY?.trim() : undefined) ||
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.CUSTOM_AI_API_KEY?.trim() ||
    process.env.OPENROUTER_API_KEY?.trim() ||
    process.env.GROQ_API_KEY?.trim() ||
    process.env.NVIDIA_NIM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OpenAI-compatible provider key (OPENAI_API_KEY / OPENROUTER_API_KEY / GROQ_API_KEY / NVIDIA_NIM_API_KEY) is not configured in server Secrets.');
  }
  const validated = validateSafeEndpointUrl(base, false);
  const model = agent.model || process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const resp = await fetch(`${validated.origin}${validated.pathname.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: packet.objective },
      ],
    }),
    signal,
  });
  if (!resp.ok) {
    const errTxt = await resp.text().catch(() => '');
    throw new Error(`OpenAI-compatible endpoint returned HTTP ${resp.status}: ${errTxt.slice(0, 160)}`);
  }
  const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return {
    text: (json.choices?.[0]?.message?.content || '').trim(),
    providerId: 'openai',
    model,
    sources: isResearch ? [] : undefined,
    grounded: isResearch ? false : undefined,
  };
}

export class MultiAgentOrchestrator {
  private readonly store: OrchestratorStore;
  private readonly providerExecutor: ProviderExecutorFn;
  private readonly fetchImpl?: typeof fetch;
  private readonly activeControllers = new Map<string, AbortController>();
  private readonly runningByAgent = new Map<string, number>();

  constructor(options: {
    store: OrchestratorStore;
    providerExecutor?: ProviderExecutorFn;
    fetchImpl?: typeof fetch;
  }) {
    this.store = options.store;
    this.providerExecutor = options.providerExecutor || defaultProviderExecutor;
    this.fetchImpl = options.fetchImpl;
  }

  private getGlobalRunningCount(): number {
    let total = 0;
    for (const c of this.runningByAgent.values()) total += c;
    return total;
  }

  private incrementRunning(agentId: string) {
    this.runningByAgent.set(agentId, (this.runningByAgent.get(agentId) || 0) + 1);
  }

  private decrementRunning(agentId: string) {
    const next = Math.max(0, (this.runningByAgent.get(agentId) || 1) - 1);
    if (next === 0) this.runningByAgent.delete(agentId);
    else this.runningByAgent.set(agentId, next);
  }

  private transition(record: AgentTaskRecord, status: TaskLifecycleStatus, message: string, actor = 'orchestrator') {
    record.status = status;
    record.updatedAt = Date.now();
    record.timeline.push({ status, timestamp: record.updatedAt, message, actor });
    this.store.saveTask(record);
  }

  getAgentRuntimeStatuses(hermesBridgeUrl?: string): AgentRuntimeStatus[] {
    const agents = this.store.getAgents();
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    const hasOpenAI = Boolean(
      process.env.OPENAI_API_KEY?.trim() ||
        process.env.OPENROUTER_API_KEY?.trim() ||
        process.env.GROQ_API_KEY?.trim() ||
        process.env.NVIDIA_NIM_API_KEY?.trim() ||
        process.env.CUSTOM_AI_API_KEY?.trim(),
    );
    const resolvedHermesUrl = (hermesBridgeUrl || process.env.HERMES_BASE_URL || '').trim();
    const hermesWorker = this.store.getOnlineWorkerForCapability('hermes');
    const openCodeWorker = this.store.getOnlineWorkerForCapability('opencode');

    return agents.map((agent) => {
      const runningCount = this.runningByAgent.get(agent.agentId) || 0;
      if (!agent.enabled) {
        return { ...agent, runningCount, availability: 'disabled', availabilityDetail: 'Disabled in routing policy' };
      }
      if (runningCount >= agent.concurrencyLimit) {
        return { ...agent, runningCount, availability: 'busy', availabilityDetail: `Running ${runningCount}/${agent.concurrencyLimit} task(s)` };
      }

      if (agent.executor === 'hermes') {
        if (hermesWorker) {
          return { ...agent, runningCount, availability: 'online', availabilityDetail: `Paired Termux Worker (${hermesWorker.name})` };
        }
        if (resolvedHermesUrl) {
          return { ...agent, runningCount, availability: 'standby', availabilityDetail: 'Hermes HTTP bridge configured (probe to verify)' };
        }
        return { ...agent, runningCount, availability: 'offline', availabilityDetail: 'Hermes bridge & Termux Worker offline' };
      }

      if (agent.executor === 'artemis') {
        const hasArtemisUrl = Boolean(process.env.ARTEMIS_BASE_URL?.trim());
        return {
          ...agent,
          runningCount,
          availability: hasArtemisUrl ? 'online' : 'standby',
          availabilityDetail: hasArtemisUrl
            ? 'Artemis bridge configured + Accessibility playbooks ready'
            : 'Local Accessibility playbooks & deep links ready (Artemis bridge optional)',
        };
      }

      if (agent.executor === 'opencode-worker') {
        if (openCodeWorker) {
          return { ...agent, runningCount, availability: 'online', availabilityDetail: `Ready on Termux Worker (${openCodeWorker.name})` };
        }
        return { ...agent, runningCount, availability: 'offline', availabilityDetail: 'Requires paired Termux Worker (Phase 3)' };
      }

      if (agent.providerId === 'gemini') {
        return {
          ...agent,
          runningCount,
          availability: hasGemini ? 'online' : 'offline',
          availabilityDetail: hasGemini ? `Gemini · ${agent.model || 'gemini-4-hydrogen'}` : 'GEMINI_API_KEY not configured',
        };
      }
      if (agent.providerId === 'openai') {
        return {
          ...agent,
          runningCount,
          availability: hasOpenAI ? 'online' : 'offline',
          availabilityDetail: hasOpenAI ? `OpenAI-compatible · ${agent.model || 'gpt-4o-mini'}` : 'OPENAI_API_KEY not configured',
        };
      }
      return {
        ...agent,
        runningCount,
        availability: 'standby',
        availabilityDetail: `Ollama · ${agent.model || 'llama3.2'}`,
      };
    });
  }

  async createAndRunTask(params: {
    input: string;
    context?: string;
    source?: AgentTaskRecord['source'];
    explicitAgentId?: string;
    idempotencyKey?: string;
    hermesBaseUrl?: string;
    waitForCompletion?: boolean;
  }): Promise<AgentTaskRecord> {
    const rawInput = params.input.trim();
    if (!rawInput || rawInput.length > 4000) {
      throw new Error('Task input must be between 1 and 4000 characters.');
    }

    // Idempotency protection: never create duplicate jobs on retries
    if (params.idempotencyKey) {
      const existing = this.store.findTaskByIdempotencyKey(params.idempotencyKey);
      if (existing) {
        return existing;
      }
    }

    const agents = this.store.getAgents();
    const decision = classifyRequestDeterministically(rawInput, agents, params.explicitAgentId);
    const assignedAgent =
      agents.find((a) => a.agentId === decision.assignedAgentId) ||
      agents.find((a) => a.agentId === 'supervisor') ||
      agents[0];

    const packet = buildTaskPacket({
      rawInput,
      context: params.context,
      decision,
      agent: assignedAgent,
    });

    const validation = validateTaskPacket(packet);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const now = Date.now();
    const record: AgentTaskRecord = {
      taskId: packet.taskId,
      idempotencyKey: params.idempotencyKey,
      rawInput,
      source: params.source || 'agents-ui',
      status: 'queued',
      createdAt: now,
      updatedAt: now,
      packet,
      timeline: [{ status: 'queued', timestamp: now, message: 'Task accepted by KYROS Orchestrator.', actor: 'orchestrator' }],
      approvalReason: decision.approvalReason,
    };

    this.store.saveTask(record);
    this.transition(record, 'planning', decision.rationale, 'supervisor');

    this.store.appendAuditLog({
      actor: params.source || 'operator',
      action: 'task.create',
      target: `${record.taskId} -> ${assignedAgent.agentId}`,
      outcome: decision.blocked ? 'blocked' : 'allowed',
      detail: `${decision.riskLevel} · ${decision.rationale}`,
    });

    // Hard T3 policy block
    if (decision.blocked) {
      record.result = {
        taskId: record.taskId,
        status: 'failed',
        executorUsed: assignedAgent.executor,
        agentId: assignedAgent.agentId,
        summary: decision.blockReason || 'Blocked by KYROS safety policy.',
        artifacts: [],
        changedFiles: [],
        toolActivity: [],
        verificationResults: [
          {
            name: 'T3 Safety Policy Gate',
            passed: false,
            detail: decision.blockReason || 'Prohibited shell or secrets request blocked.',
            verifier: 'kyros-policy-engine',
          },
        ],
        verified: false,
        errors: [decision.blockReason || 'Blocked by KYROS safety policy.'],
        durationMs: Date.now() - now,
        followUpSuggestions: ['Rephrase using allowlisted workspace capabilities without shell/secret access.'],
      };
      this.transition(record, 'failed', decision.blockReason || 'Blocked by T3 policy.', 'policy-gate');
      return record;
    }

    // Disabled agent guard
    if (!assignedAgent.enabled) {
      record.result = {
        taskId: record.taskId,
        status: 'failed',
        executorUsed: assignedAgent.executor,
        agentId: assignedAgent.agentId,
        summary: `${assignedAgent.name} is currently disabled in Agent Registry.`,
        artifacts: [],
        changedFiles: [],
        toolActivity: [],
        verificationResults: [],
        verified: false,
        errors: [`Agent "${assignedAgent.agentId}" is disabled.`],
        durationMs: Date.now() - now,
        followUpSuggestions: ['Enable the agent in the Agents panel or choose another executor.'],
      };
      this.transition(record, 'failed', `${assignedAgent.name} is disabled.`, 'orchestrator');
      return record;
    }

    // Approval required gate (T2 or always-approval agent policy)
    if (packet.approvalRequired) {
      this.transition(
        record,
        'awaiting_approval',
        decision.approvalReason || `Operator approval required before dispatching to ${assignedAgent.name}.`,
        'policy-gate',
      );
      return record;
    }

    const execPromise = this.dispatchTask(record, assignedAgent, params.hermesBaseUrl);
    if (params.waitForCompletion) {
      await execPromise;
    } else {
      execPromise.catch(() => {
        // Error state is already persisted onto the task record
      });
    }
    return this.store.getTask(record.taskId) || record;
  }

  async approveTask(taskId: string, hermesBaseUrl?: string, waitForCompletion = false): Promise<AgentTaskRecord> {
    const record = this.store.getTask(taskId);
    if (!record) throw new Error('Task not found.');
    if (record.status !== 'awaiting_approval') {
      throw new Error(`Task is in state "${record.status}" and is not awaiting approval.`);
    }
    if (Date.now() > record.packet.expiresAt) {
      this.transition(record, 'timed_out', 'Task expired before approval was granted.', 'orchestrator');
      throw new Error('Task packet expired before approval.');
    }

    const agent = this.store.getAgent(record.packet.assignedAgentId);
    if (!agent || !agent.enabled) {
      throw new Error(`Assigned agent "${record.packet.assignedAgentId}" is unavailable.`);
    }

    record.approvalReason = undefined;
    record.fallbackOffer = undefined;
    this.store.appendAuditLog({
      actor: 'operator',
      action: 'task.approve',
      target: `${taskId} (${agent.agentId})`,
      outcome: 'allowed',
      detail: 'Operator approved task dispatch.',
    });

    const execPromise = this.dispatchTask(record, agent, hermesBaseUrl);
    if (waitForCompletion) {
      await execPromise;
    } else {
      execPromise.catch(() => {});
    }
    return this.store.getTask(taskId) || record;
  }

  async approveFallbackSwitch(
    taskId: string,
    targetAgentId: string,
    hermesBaseUrl?: string,
    waitForCompletion = false,
  ): Promise<AgentTaskRecord> {
    const record = this.store.getTask(taskId);
    if (!record) throw new Error('Task not found.');
    if (record.status !== 'awaiting_approval' || !record.fallbackOffer) {
      throw new Error('Task does not have a pending fallback offer.');
    }
    if (record.fallbackOffer.toAgentId !== targetAgentId) {
      throw new Error(`Fallback target "${targetAgentId}" does not match offered fallback "${record.fallbackOffer.toAgentId}".`);
    }

    const targetAgent = this.store.getAgent(targetAgentId);
    if (!targetAgent || !targetAgent.enabled) {
      throw new Error(`Fallback agent "${targetAgentId}" is unavailable.`);
    }

    const prevAgent = record.packet.assignedAgentId;
    record.packet.assignedAgentId = targetAgent.agentId;
    record.packet.providerId = targetAgent.providerId;
    record.packet.model = targetAgent.model;
    record.packet.toolAllowlist = [...targetAgent.allowedTools];
    record.fallbackOffer = undefined;
    record.approvalReason = undefined;

    this.store.appendAuditLog({
      actor: 'operator',
      action: 'task.fallback_approved',
      target: `${taskId}: ${prevAgent} -> ${targetAgent.agentId}`,
      outcome: 'allowed',
      detail: 'Operator explicitly approved switching coding executor.',
    });

    this.transition(
      record,
      'planning',
      `Operator explicitly approved executor switch from ${prevAgent} to ${targetAgent.name}.`,
      'operator',
    );

    const execPromise = this.dispatchTask(record, targetAgent, hermesBaseUrl);
    if (waitForCompletion) {
      await execPromise;
    } else {
      execPromise.catch(() => {});
    }
    return this.store.getTask(taskId) || record;
  }

  cancelTask(taskId: string): AgentTaskRecord {
    const record = this.store.getTask(taskId);
    if (!record) throw new Error('Task not found.');
    if (['succeeded', 'failed', 'cancelled', 'timed_out'].includes(record.status)) {
      return record;
    }

    const controller = this.activeControllers.get(taskId);
    if (controller) {
      controller.abort();
      this.activeControllers.delete(taskId);
    }

    record.fallbackOffer = undefined;
    record.result = {
      taskId: record.taskId,
      status: 'cancelled',
      executorUsed: this.store.getAgent(record.packet.assignedAgentId)?.executor || 'provider',
      agentId: record.packet.assignedAgentId,
      summary: 'Task cancelled by operator.',
      artifacts: [],
      changedFiles: [],
      toolActivity: [],
      verificationResults: [],
      verified: false,
      errors: ['Cancelled by operator.'],
      durationMs: Date.now() - record.createdAt,
      followUpSuggestions: [],
    };
    this.transition(record, 'cancelled', 'Task cancelled by operator.', 'operator');

    this.store.appendAuditLog({
      actor: 'operator',
      action: 'task.cancel',
      target: taskId,
      outcome: 'info',
      detail: 'Operator cancelled active/queued task.',
    });
    return record;
  }

  private async dispatchTask(record: AgentTaskRecord, agent: AgentConfig, hermesBaseUrl?: string): Promise<void> {
    if (Date.now() > record.packet.expiresAt) {
      this.transition(record, 'timed_out', 'Task packet expired prior to dispatch.', 'orchestrator');
      return;
    }

    // Bounded concurrency check
    const agentRunning = this.runningByAgent.get(agent.agentId) || 0;
    if (this.getGlobalRunningCount() >= MAX_GLOBAL_CONCURRENT || agentRunning >= agent.concurrencyLimit) {
      record.result = {
        taskId: record.taskId,
        status: 'failed',
        executorUsed: agent.executor,
        agentId: agent.agentId,
        summary: `Concurrency limit reached for ${agent.name}. Retry once active jobs finish.`,
        artifacts: [],
        changedFiles: [],
        toolActivity: [],
        verificationResults: [],
        verified: false,
        errors: ['Concurrency limit exceeded.'],
        durationMs: Date.now() - record.createdAt,
        followUpSuggestions: ['Cancel an active job or retry shortly.'],
      };
      this.transition(record, 'failed', 'Bounded concurrency limit reached.', 'orchestrator');
      return;
    }

    // --- Executor: Hermes Coding Agent ---
    if (agent.executor === 'hermes') {
      const onlineHermesWorker = this.store.getOnlineWorkerForCapability('hermes');
      const bridgeUrl = (hermesBaseUrl || process.env.HERMES_BASE_URL || '').trim();

      if (onlineHermesWorker) {
        record.workerDeviceId = onlineHermesWorker.deviceId;
        this.transition(
          record,
          'dispatched',
          `Queued coding task for paired Termux Worker "${onlineHermesWorker.name}" (Hermes executor).`,
          'orchestrator',
        );
        return;
      }

      if (!bridgeUrl) {
        // CRITICAL: Never silently switch coding agents! Offer explicit fallback approval.
        const fallbackAgent = agent.fallbackAgentId ? this.store.getAgent(agent.fallbackAgentId) : undefined;
        record.approvalReason =
          'Hermes on Termux is currently offline (no paired Termux Worker and no Hermes bridge URL configured).';
        if (fallbackAgent && fallbackAgent.enabled) {
          record.fallbackOffer = {
            fromAgentId: agent.agentId,
            toAgentId: fallbackAgent.agentId,
            toAgentName: fallbackAgent.name,
            reason:
              'Hermes is offline. KYROS will not silently switch coding executors—approve to switch this task to OpenCode, or cancel.',
            changesExecutionEnvironment: true,
          };
        }
        this.transition(
          record,
          'awaiting_approval',
          'Hermes is offline. Awaiting operator decision on explicit OpenCode fallback.',
          'orchestrator',
        );
        return;
      }

      // Direct Hermes HTTP Bridge execution (Phase 2)
      const controller = new AbortController();
      this.activeControllers.set(record.taskId, controller);
      this.incrementRunning(agent.agentId);
      this.transition(record, 'dispatched', `Dispatching structured task packet to Hermes bridge.`, 'orchestrator');
      this.transition(record, 'running', 'Hermes coding executor is processing task packet.', 'coding-hermes');

      try {
        const execResult = await executeHermesBridgeTask({
          packet: record.packet,
          baseUrl: bridgeUrl,
          timeoutMs: agent.timeoutMs,
          signal: controller.signal,
          fetchImpl: this.fetchImpl,
        });

        if (record.status === 'cancelled') return;

        if (!execResult.ok) {
          if (execResult.code === 'OFFLINE') {
            const fallbackAgent = agent.fallbackAgentId ? this.store.getAgent(agent.fallbackAgentId) : undefined;
            record.approvalReason = execResult.error;
            if (fallbackAgent && fallbackAgent.enabled) {
              record.fallbackOffer = {
                fromAgentId: agent.agentId,
                toAgentId: fallbackAgent.agentId,
                toAgentName: fallbackAgent.name,
                reason: `${execResult.error} Approve explicit fallback to ${fallbackAgent.name}, or cancel.`,
                changesExecutionEnvironment: true,
              };
            }
            this.transition(
              record,
              'awaiting_approval',
              'Hermes bridge unreachable. Offering explicit fallback rather than switching silently.',
              'orchestrator',
            );
            return;
          }

          const finalStatus: TaskLifecycleStatus =
            execResult.code === 'TIMEOUT' ? 'timed_out' : execResult.code === 'CANCELLED' ? 'cancelled' : 'failed';
          record.result = {
            taskId: record.taskId,
            status: finalStatus,
            executorUsed: 'hermes',
            agentId: agent.agentId,
            summary: execResult.error,
            artifacts: [],
            changedFiles: [],
            toolActivity: [],
            verificationResults: [],
            verified: false,
            errors: [execResult.error],
            durationMs: execResult.durationMs,
            followUpSuggestions: ['Check Hermes bridge health in Settings or pair a Termux Worker.'],
          };
          this.transition(record, finalStatus, execResult.error, 'coding-hermes');
          return;
        }

        // Verification phase (never trust self-report blindly)
        this.transition(record, 'verifying', 'Verifying Hermes output, artifacts, and constraints.', 'verification');
        const checks: VerificationCheck[] = [
          {
            name: 'Non-empty Hermes response',
            passed: execResult.outputText.length > 0,
            detail: execResult.outputText.length > 0 ? 'Hermes returned structured output.' : 'Hermes returned an empty payload.',
            verifier: 'deterministic-verifier',
          },
          {
            name: 'Execution evidence check',
            passed: execResult.toolActivity.length > 0 || execResult.changedFiles.length > 0,
            detail:
              execResult.toolActivity.length > 0 || execResult.changedFiles.length > 0
                ? `${execResult.toolActivity.length} tool event(s), ${execResult.changedFiles.length} changed file(s) reported.`
                : 'Hermes reported text only with no tool activity or file artifacts.',
            verifier: 'deterministic-verifier',
          },
        ];

        const verified = checks.every((c) => c.passed);
        record.result = {
          taskId: record.taskId,
          status: 'succeeded',
          executorUsed: 'hermes',
          agentId: agent.agentId,
          summary: execResult.summary,
          outputText: execResult.outputText,
          artifacts: execResult.artifacts,
          changedFiles: execResult.changedFiles,
          toolActivity: execResult.toolActivity,
          verificationResults: checks,
          verified,
          errors: [],
          durationMs: Date.now() - record.createdAt,
          followUpSuggestions: verified
            ? ['Review changed files and run project tests if not already executed.']
            : ['Output lacked explicit tool/file verification evidence—inspect manually before relying on changes.'],
        };
        this.transition(
          record,
          'succeeded',
          verified ? 'Hermes execution completed and verified.' : 'Hermes responded (partial verification — review checks).',
          'verification',
        );
      } finally {
        this.activeControllers.delete(record.taskId);
        this.decrementRunning(agent.agentId);
      }
      return;
    }

    // --- Executor: Artemis In-App & Device Automation Agent ---
    if (agent.executor === 'artemis') {
      const controller = new AbortController();
      this.activeControllers.set(record.taskId, controller);
      this.incrementRunning(agent.agentId);
      this.transition(record, 'dispatched', 'Dispatching automation task packet to Artemis.', 'orchestrator');
      this.transition(record, 'running', 'Artemis preparing Accessibility steps & executing workflow.', 'artemis');
      try {
        const execResult = await executeArtemisBridgeTask({
          packet: record.packet,
          timeoutMs: agent.timeoutMs,
          signal: controller.signal,
          fetchImpl: this.fetchImpl,
        });
        if (record.status === 'cancelled') return;
        if (!execResult.ok) {
          const finalStatus: TaskLifecycleStatus =
            execResult.code === 'TIMEOUT' ? 'timed_out' : execResult.code === 'CANCELLED' ? 'cancelled' : 'failed';
          record.result = {
            taskId: record.taskId,
            status: finalStatus,
            executorUsed: 'artemis',
            agentId: agent.agentId,
            summary: execResult.error,
            artifacts: [],
            changedFiles: [],
            toolActivity: [],
            verificationResults: [],
            verified: false,
            errors: [execResult.error],
            durationMs: execResult.durationMs,
            followUpSuggestions: ['Configure Artemis endpoint in Settings or enable Android Accessibility Service.'],
          };
          this.transition(record, finalStatus, execResult.error, 'artemis');
          return;
        }

        this.transition(record, 'verifying', 'Verifying Artemis automation steps.', 'verification');
        const checks: VerificationCheck[] = [
          {
            name: 'Automation playbook bounds (<= 8 steps)',
            passed: execResult.steps.length <= 8,
            detail: `${execResult.steps.length} step(s) prepared (${execResult.mode}).`,
            verifier: 'deterministic-verifier',
          },
        ];
        record.result = {
          taskId: record.taskId,
          status: 'succeeded',
          executorUsed: 'artemis',
          agentId: agent.agentId,
          summary: execResult.summary,
          outputText: execResult.outputText,
          artifacts: execResult.artifacts,
          changedFiles: [],
          toolActivity: execResult.toolActivity,
          verificationResults: checks,
          verified: checks.every((c) => c.passed),
          errors: [],
          durationMs: Date.now() - record.createdAt,
          followUpSuggestions: execResult.deepLinkUrl ? [`Fallback deep link: ${execResult.deepLinkUrl}`] : [],
        };
        this.transition(record, 'succeeded', 'Artemis automation workflow ready & verified.', 'verification');
      } finally {
        this.activeControllers.delete(record.taskId);
        this.decrementRunning(agent.agentId);
      }
      return;
    }

    // --- Executor: OpenCode via Authenticated Termux Worker (Phase 3 Interface) ---
    if (agent.executor === 'opencode-worker') {
      const onlineOpenCodeWorker = this.store.getOnlineWorkerForCapability('opencode');
      if (onlineOpenCodeWorker) {
        record.workerDeviceId = onlineOpenCodeWorker.deviceId;
        this.transition(
          record,
          'dispatched',
          `Queued OpenCode job for paired Termux Worker "${onlineOpenCodeWorker.name}".`,
          'orchestrator',
        );
        return;
      }

      const offlineMsg =
        'No paired Termux Local Worker with OpenCode capability is currently online. Pair your Termux Worker in Agents -> Worker Pairing (Phase 3).';
      record.result = {
        taskId: record.taskId,
        status: 'failed',
        executorUsed: 'opencode-worker',
        agentId: agent.agentId,
        summary: offlineMsg,
        artifacts: [],
        changedFiles: [],
        toolActivity: [],
        verificationResults: [
          {
            name: 'Termux Worker Availability',
            passed: false,
            detail: 'Zero online Termux Workers advertising "opencode" capability.',
            verifier: 'orchestrator',
          },
        ],
        verified: false,
        errors: [offlineMsg],
        durationMs: Date.now() - record.createdAt,
        followUpSuggestions: ['Pair and start the Termux Worker daemon, or reconnect Hermes bridge.'],
      };
      this.transition(record, 'failed', offlineMsg, 'orchestrator');
      return;
    }

    // --- Executor: Cloud/Local AI Provider (Supervisor, Research, Study, Reasoning, Verification) ---
    const controller = new AbortController();
    this.activeControllers.set(record.taskId, controller);
    this.incrementRunning(agent.agentId);
    const timeoutHandle = setTimeout(() => controller.abort(), agent.timeoutMs);

    this.transition(
      record,
      'dispatched',
      `Dispatched to ${agent.name} (${agent.providerId || 'gemini'} · ${agent.model || 'default'}).`,
      'orchestrator',
    );
    this.transition(record, 'running', `${agent.name} generating structured response.`, agent.agentId);

    try {
      const out = await this.providerExecutor({
        agent,
        packet: record.packet,
        signal: controller.signal,
      });

      if (record.status === 'cancelled') return;

      this.transition(record, 'verifying', 'Running post-execution verification checks.', 'verification');
      const checks: VerificationCheck[] = [
        {
          name: 'Output completeness',
          passed: out.text.length > 0,
          detail: out.text.length > 0 ? `Received ${out.text.length} characters.` : 'Provider returned empty output.',
          verifier: 'deterministic-verifier',
        },
      ];

      let summaryPrefix = '';
      if (agent.role === 'research') {
        const hasSources = Boolean(out.grounded && out.sources && out.sources.length > 0);
        checks.push({
          name: 'Live Web Search Grounding',
          passed: hasSources,
          detail: hasSources
            ? `Verified ${out.sources!.length} live search citation URL(s).`
            : 'No live search grounding citations returned — answer is model-only and NOT labelled live research.',
          verifier: 'grounding-verifier',
        });
        if (!hasSources) {
          summaryPrefix = '[Model-Only / Unverified Web Search] ';
        }
      }

      const verified = checks.every((c) => c.passed);
      const firstLine = out.text.split('\n').find((l) => l.trim().length > 0) || 'Completed.';
      record.result = {
        taskId: record.taskId,
        status: 'succeeded',
        executorUsed: 'provider',
        agentId: agent.agentId,
        providerId: out.providerId,
        model: out.model,
        summary: `${summaryPrefix}${firstLine.slice(0, 220)}`,
        outputText: out.text,
        artifacts: [],
        changedFiles: [],
        toolActivity:
          agent.role === 'research'
            ? [{ tool: 'web_search_grounding', detail: `${out.sources?.length || 0} citation(s) extracted`, timestamp: Date.now() }]
            : [],
        sources: out.sources,
        grounded: out.grounded,
        verificationResults: checks,
        verified,
        errors: [],
        durationMs: Date.now() - record.createdAt,
        followUpSuggestions: [],
      };

      this.transition(
        record,
        'succeeded',
        verified ? `${agent.name} completed and passed verification.` : `${agent.name} completed with verification warnings.`,
        'verification',
      );
    } catch (err) {
      if (record.status === 'cancelled') return;
      const isTimeout = controller.signal.aborted;
      const errMsg = isTimeout
        ? `${agent.name} timed out after ${Math.round(agent.timeoutMs / 1000)}s.`
        : err instanceof Error
          ? err.message
          : 'Agent execution failed.';
      const finalStatus: TaskLifecycleStatus = isTimeout ? 'timed_out' : 'failed';

      record.result = {
        taskId: record.taskId,
        status: finalStatus,
        executorUsed: 'provider',
        agentId: agent.agentId,
        providerId: agent.providerId,
        model: agent.model,
        summary: errMsg,
        artifacts: [],
        changedFiles: [],
        toolActivity: [],
        verificationResults: [],
        verified: false,
        errors: [errMsg],
        durationMs: Date.now() - record.createdAt,
        followUpSuggestions: ['Check provider credentials in server Secrets or switch model in Agents panel.'],
      };
      this.transition(record, finalStatus, errMsg, agent.agentId);
    } finally {
      clearTimeout(timeoutHandle);
      this.activeControllers.delete(record.taskId);
      this.decrementRunning(agent.agentId);
    }
  }

  // --- Phase 3 Authenticated Worker Queue Methods ---
  claimNextWorkerJob(deviceId: string, capabilities: WorkerCapabilityId[]): AgentTaskRecord | null {
    const now = Date.now();
    const tasks = this.store.getTasks(100);
    for (const task of tasks) {
      if (task.status !== 'dispatched') continue;
      if (task.workerDeviceId && task.workerDeviceId !== deviceId) continue;

      // Reject expired jobs automatically
      if (now > task.packet.expiresAt) {
        this.transition(task, 'timed_out', 'Queued worker job expired before pickup.', 'worker-queue');
        continue;
      }

      const agent = this.store.getAgent(task.packet.assignedAgentId);
      if (!agent) continue;
      const requiredCap: WorkerCapabilityId | null =
        agent.executor === 'hermes'
          ? 'hermes'
          : agent.executor === 'opencode-worker'
            ? 'opencode'
            : null;
      if (!requiredCap || !capabilities.includes(requiredCap)) continue;

      task.workerDeviceId = deviceId;
      this.transition(task, 'running', `Claimed by authenticated Termux Worker (${deviceId}).`, deviceId);
      this.store.appendAuditLog({
        actor: `worker:${deviceId}`,
        action: 'worker.claim_job',
        target: task.taskId,
        outcome: 'allowed',
        detail: `Capability: ${requiredCap}`,
      });
      return task;
    }
    return null;
  }

  submitWorkerJobResult(
    deviceId: string,
    taskId: string,
    payload: {
      ok: boolean;
      summary: string;
      outputText?: string;
      artifacts?: string[];
      changedFiles?: string[];
      toolActivity?: Array<{ tool: string; detail: string }>;
      verificationChecks?: Array<{ name: string; passed: boolean; detail: string }>;
      errors?: string[];
    },
  ): AgentTaskRecord {
    const task = this.store.getTask(taskId);
    if (!task) throw new Error('Task not found.');
    if (task.workerDeviceId !== deviceId) {
      throw new Error('Job does not belong to this worker device.');
    }
    if (task.status !== 'running' && task.status !== 'dispatched') {
      throw new Error(`Cannot submit result for task in state "${task.status}".`);
    }

    const agent = this.store.getAgent(task.packet.assignedAgentId);
    this.transition(task, 'verifying', `Validating structured result from worker ${deviceId}.`, 'verification');

    const checks: VerificationCheck[] = (payload.verificationChecks || []).map((c) => ({
      name: String(c.name).slice(0, 100),
      passed: Boolean(c.passed),
      detail: String(c.detail).slice(0, 240),
      verifier: `worker:${deviceId}`,
    }));
    checks.push({
      name: 'Worker payload structure check',
      passed: Boolean(payload.summary && payload.summary.trim().length > 0),
      detail: payload.summary ? 'Structured worker summary received.' : 'Missing summary.',
      verifier: 'cloud-orchestrator',
    });

    const finalStatus: TaskLifecycleStatus = payload.ok ? 'succeeded' : 'failed';
    const verified = payload.ok && checks.every((c) => c.passed);

    task.result = {
      taskId: task.taskId,
      status: finalStatus,
      executorUsed: agent?.executor || 'opencode-worker',
      agentId: task.packet.assignedAgentId,
      summary: String(payload.summary || (payload.ok ? 'Worker completed task.' : 'Worker reported failure.')).slice(0, 300),
      outputText: typeof payload.outputText === 'string' ? payload.outputText.slice(0, 20_000) : undefined,
      artifacts: Array.isArray(payload.artifacts) ? payload.artifacts.map(String).slice(0, 50) : [],
      changedFiles: Array.isArray(payload.changedFiles) ? payload.changedFiles.map(String).slice(0, 50) : [],
      toolActivity: Array.isArray(payload.toolActivity)
        ? payload.toolActivity.slice(0, 50).map((a) => ({
            tool: String(a.tool || 'worker'),
            detail: String(a.detail || ''),
            timestamp: Date.now(),
          }))
        : [],
      verificationResults: checks,
      verified,
      errors: Array.isArray(payload.errors) ? payload.errors.map(String).slice(0, 20) : [],
      durationMs: Date.now() - task.createdAt,
      followUpSuggestions: [],
    };

    this.transition(
      task,
      finalStatus,
      verified ? 'Worker job completed and verified.' : 'Worker job finished (see verification checks).',
      'verification',
    );
    this.store.appendAuditLog({
      actor: `worker:${deviceId}`,
      action: 'worker.submit_result',
      target: taskId,
      outcome: payload.ok ? 'allowed' : 'error',
      detail: `status=${finalStatus}, verified=${verified}`,
    });
    return task;
  }
}
