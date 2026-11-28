import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import type { WorkerCapabilityId } from '../src/types/agents';
import { validateAgentConfigPatch, WORKER_CAPABILITY_CATALOG } from './agentRegistry';
import {
  createRateLimiter,
  generateOpaqueToken,
  generatePairingCode,
  hashSecretToken,
  KyrosAuthManager,
  redactSensitiveText,
  verifySecretTokenHash,
} from './auth';
import { discoverArtemisBridge, executeArtemisBridgeTask } from './artemisAdapter';
import { validateSafeEndpointUrl } from './hermesAdapter';
import { MultiAgentOrchestrator } from './orchestrator';
import { OrchestratorStore, type PairedDeviceRecord } from './store';
import { buildTaskPacket, classifyRequestDeterministically } from './supervisor';

export interface MultiAgentContext {
  auth: KyrosAuthManager;
  store: OrchestratorStore;
  orchestrator: MultiAgentOrchestrator;
}

function sanitizeCapabilities(raw: unknown): WorkerCapabilityId[] {
  if (!Array.isArray(raw)) return ['hermes'];
  const clean = raw
    .map((v) => String(v))
    .filter((v): v is WorkerCapabilityId => WORKER_CAPABILITY_CATALOG.has(v as WorkerCapabilityId));
  return clean.length > 0 ? Array.from(new Set(clean)) : ['hermes'];
}

function sanitizeWorkspaceRoots(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0 && v.length <= 240 && !v.includes('..') && !/(\.env|\.ssh|id_rsa)/i.test(v))
    .slice(0, 12);
}

export function registerMultiAgentRoutes(app: Express, options?: { dataDir?: string }): MultiAgentContext {
  const dataDir = options?.dataDir || path.resolve(process.cwd(), process.env.KYROS_DATA_DIR || '.kyros-data');
  const auth = new KyrosAuthManager(dataDir);
  const store = new OrchestratorStore(path.join(dataDir, 'orchestrator-state.json'));
  const orchestrator = new MultiAgentOrchestrator({ store });

  const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });
  const taskLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });
  const pairLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });

  const authenticateWorker = (req: Request, res: Response): PairedDeviceRecord | null => {
    const token = auth.extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Worker Bearer token required.' });
      return null;
    }
    const device = store.findDeviceByToken((tokenHash) => verifySecretTokenHash(token, tokenHash));
    if (!device || device.status === 'revoked') {
      res.status(401).json({ error: 'Worker token is invalid or has been revoked.' });
      return null;
    }
    return device;
  };

  // --- Auth & Operator Session Routes ---
  app.get('/api/auth/status', (req, res) => {
    res.json(auth.getStatus(req));
  });

  app.post('/api/auth/setup', authLimiter, (req, res) => {
    const { passcode } = (req.body || {}) as { passcode?: string };
    if (typeof passcode !== 'string') {
      return res.status(400).json({ error: 'Passcode string is required.' });
    }
    const result = auth.claimInitialPasscode(passcode);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    store.appendAuditLog({
      actor: 'operator',
      action: 'auth.setup',
      target: 'kyros-admin',
      outcome: 'allowed',
      detail: 'Initial operator passcode claimed.',
    });
    return res.json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      mode: auth.getMode(),
    });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const { passcode } = (req.body || {}) as { passcode?: string };
    if (typeof passcode !== 'string') {
      return res.status(400).json({ error: 'Passcode is required.' });
    }
    const result = auth.login(passcode);
    if (!result.ok) {
      store.appendAuditLog({
        actor: req.ip || 'unknown',
        action: 'auth.login',
        target: 'kyros-admin',
        outcome: 'blocked',
        detail: result.error,
      });
      return res.status(401).json({ error: result.error });
    }
    store.appendAuditLog({
      actor: 'operator',
      action: 'auth.login',
      target: 'kyros-admin',
      outcome: 'allowed',
      detail: 'Operator session authenticated.',
    });
    return res.json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      mode: auth.getMode(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = auth.extractBearerToken(req);
    auth.revokeSessionToken(token);
    res.json({ ok: true });
  });

  // --- Agent Registry & Provider Models ---
  app.get('/api/agents', (req, res) => {
    const hermesBaseUrl = typeof req.query.hermesBaseUrl === 'string' ? req.query.hermesBaseUrl : undefined;
    res.json({
      agents: orchestrator.getAgentRuntimeStatuses(hermesBaseUrl),
      timestamp: Date.now(),
    });
  });

  app.put('/api/agents/:id/config', auth.requireAdmin, (req, res) => {
    const agentId = req.params.id;
    const existing = store.getAgent(agentId);
    if (!existing) {
      return res.status(404).json({ error: `Agent "${agentId}" not found.` });
    }

    const validated = validateAgentConfigPatch(existing, req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const updated = store.updateAgent(agentId, validated.patch);
    if (!updated) {
      return res.status(404).json({ error: `Agent "${agentId}" not found.` });
    }

    store.appendAuditLog({
      actor: 'operator',
      action: 'agent.config_update',
      target: agentId,
      outcome: 'allowed',
      detail: `provider=${updated.providerId || updated.executor}, model=${updated.model || 'n/a'}, enabled=${updated.enabled}, policy=${updated.approvalPolicy}`,
    });

    return res.json({
      ok: true,
      agent: updated,
    });
  });

  app.get('/api/providers/models', async (req, res) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
    const ollamaUrl = (
      (typeof req.query.ollamaBaseUrl === 'string' && req.query.ollamaBaseUrl.trim()) ||
      process.env.OLLAMA_BASE_URL ||
      'http://127.0.0.1:11434'
    ).replace(/\/+$/, '');

    let ollamaModels: string[] = [process.env.OLLAMA_MODEL?.trim() || 'llama3.2'];
    let ollamaReachable = false;

    try {
      const validated = validateSafeEndpointUrl(ollamaUrl, true);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1800);
      try {
        const resp = await fetch(`${validated.origin}/api/tags`, { signal: controller.signal });
        if (resp.ok) {
          const json = (await resp.json()) as { models?: Array<{ name?: string }> };
          const names = (json.models || [])
            .map((m) => m.name)
            .filter((n): n is string => typeof n === 'string' && n.trim().length > 0);
          if (names.length > 0) {
            ollamaModels = Array.from(new Set(names)).slice(0, 30);
          }
          ollamaReachable = true;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      ollamaReachable = false;
    }

    res.json({
      providers: {
        gemini: {
          configured: hasGemini,
          models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'],
        },
        openai: {
          configured: hasOpenAI,
          models: Array.from(
            new Set([
              process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
              'gpt-4o-mini',
              'llama-3.3-70b-versatile',
              'meta/llama-3.1-70b-instruct',
            ]),
          ),
          presets: [
            { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
            { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
            { id: 'nvidia', name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.1-70b-instruct' },
            { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
          ],
        },
        ollama: {
          configured: true,
          reachable: ollamaReachable,
          models: ollamaModels,
        },
      },
    });
  });

  // --- Artemis In-App & Device Automation Bridge Routes ---
  app.post('/api/agents/artemis/discover', async (req, res) => {
    const body = (req.body || {}) as { baseUrl?: string; token?: string; timeoutMs?: number };
    const status = await discoverArtemisBridge(body.baseUrl, body.token, body.timeoutMs);
    return res.json(status);
  });

  app.post('/api/agents/artemis', taskLimiter, async (req, res) => {
    const body = (req.body || {}) as {
      objective?: string;
      prompt?: string;
      actionType?: string;
      action?: string;
      target?: string;
      url?: string;
      packageName?: string;
      app?: string;
      message?: string;
      baseUrl?: string;
      token?: string;
      screenTree?: unknown;
      timeoutMs?: number;
    };

    const objective =
      typeof body.objective === 'string' && body.objective.trim()
        ? body.objective.trim()
        : typeof body.prompt === 'string'
          ? body.prompt.trim()
          : '';
    if (!objective || objective.length > 2000) {
      return res.status(400).json({ error: 'Automation objective is required (max 2000 chars).' });
    }

    const actionType =
      typeof body.actionType === 'string' && body.actionType.trim()
        ? body.actionType.trim()
        : typeof body.action === 'string' && body.action.trim()
          ? body.action.trim()
          : undefined;

    const agents = store.getAgents();
    const decision = classifyRequestDeterministically(objective, agents, 'artemis');
    if (decision.blocked) {
      store.appendAuditLog({
        actor: 'artemis-api',
        action: 'artemis.execute',
        target: objective.slice(0, 80),
        outcome: 'blocked',
        detail: decision.blockReason || 'T3 safety block',
      });
      return res.status(403).json({ error: decision.blockReason || 'Blocked by T3 safety policy.' });
    }

    const artemisAgent = agents.find((a) => a.agentId === 'artemis') || agents[0];
    const packet = buildTaskPacket({
      rawInput: objective,
      decision,
      agent: artemisAgent,
    });

    const controller = new AbortController();
    const result = await executeArtemisBridgeTask({
      packet,
      baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
      token: typeof body.token === 'string' ? body.token : undefined,
      actionType,
      target: typeof body.target === 'string' ? body.target : undefined,
      url: typeof body.url === 'string' ? body.url : undefined,
      packageName: typeof body.packageName === 'string' ? body.packageName : undefined,
      app: typeof body.app === 'string' ? body.app : undefined,
      message: typeof body.message === 'string' ? body.message : undefined,
      screenTree: body.screenTree,
      timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : 12_000,
      signal: controller.signal,
    });

    store.appendAuditLog({
      actor: 'artemis-api',
      action: 'artemis.execute',
      target: `${actionType || 'workflow'}:${body.target || body.url || objective.slice(0, 40)}`,
      outcome: result.ok ? 'allowed' : 'error',
      detail: result.ok ? `${result.mode} · ${result.steps.length} steps` : result.error,
    });

    if (!result.ok) {
      return res.status(502).json({ ok: false, error: result.error, code: result.code });
    }

    return res.json({
      ok: true,
      taskId: packet.taskId,
      mode: result.mode,
      summary: result.summary,
      reply: result.outputText,
      steps: result.steps,
      deepLinkUrl: result.deepLinkUrl,
      toolActivity: result.toolActivity,
      durationMs: result.durationMs,
    });
  });

  // --- Multi-Agent Orchestrator Task Lifecycle ---
  app.get('/api/agent-tasks', (req, res) => {
    const limit = Math.max(1, Math.min(100, Number(req.query.limit || 40)));
    res.json({
      tasks: store.getTasks(limit),
    });
  });

  app.get('/api/agent-tasks/:id', (req, res) => {
    const task = store.getTask(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    res.json({ task });
  });

  app.post('/api/agent-tasks', auth.requireAdmin, taskLimiter, async (req, res) => {
    const body = (req.body || {}) as {
      input?: unknown;
      context?: unknown;
      source?: unknown;
      explicitAgentId?: unknown;
      idempotencyKey?: unknown;
      hermesBaseUrl?: unknown;
      waitForCompletion?: unknown;
    };

    if (typeof body.input !== 'string' || !body.input.trim()) {
      return res.status(400).json({ error: 'Task input text is required.' });
    }
    if (body.input.length > 4000) {
      return res.status(400).json({ error: 'Task input exceeds maximum length of 4000 characters.' });
    }

    const allowedSources = new Set(['agents-ui', 'voice', 'command-bar', 'api']);
    const source =
      typeof body.source === 'string' && allowedSources.has(body.source)
        ? (body.source as 'agents-ui' | 'voice' | 'command-bar' | 'api')
        : 'agents-ui';

    try {
      const task = await orchestrator.createAndRunTask({
        input: body.input,
        context: typeof body.context === 'string' ? body.context.slice(0, 4000) : undefined,
        source,
        explicitAgentId: typeof body.explicitAgentId === 'string' && body.explicitAgentId.trim() ? body.explicitAgentId.trim() : undefined,
        idempotencyKey: typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim() ? body.idempotencyKey.trim().slice(0, 120) : undefined,
        hermesBaseUrl: typeof body.hermesBaseUrl === 'string' && body.hermesBaseUrl.trim() ? body.hermesBaseUrl.trim() : undefined,
        waitForCompletion: body.waitForCompletion === true,
      });
      return res.status(201).json({ ok: true, task });
    } catch (err) {
      return res.status(400).json({
        error: redactSensitiveText(err instanceof Error ? err.message : 'Unable to create task.'),
      });
    }
  });

  app.post('/api/agent-tasks/:id/approve', auth.requireAdmin, async (req, res) => {
    const body = (req.body || {}) as { hermesBaseUrl?: string; waitForCompletion?: boolean };
    try {
      const task = await orchestrator.approveTask(
        req.params.id,
        typeof body.hermesBaseUrl === 'string' ? body.hermesBaseUrl : undefined,
        body.waitForCompletion === true,
      );
      return res.json({ ok: true, task });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Approval failed.' });
    }
  });

  app.post('/api/agent-tasks/:id/fallback', auth.requireAdmin, async (req, res) => {
    const body = (req.body || {}) as { targetAgentId?: string; hermesBaseUrl?: string; waitForCompletion?: boolean };
    if (typeof body.targetAgentId !== 'string' || !body.targetAgentId.trim()) {
      return res.status(400).json({ error: 'targetAgentId is required for explicit fallback approval.' });
    }
    try {
      const task = await orchestrator.approveFallbackSwitch(
        req.params.id,
        body.targetAgentId.trim(),
        typeof body.hermesBaseUrl === 'string' ? body.hermesBaseUrl : undefined,
        body.waitForCompletion === true,
      );
      return res.json({ ok: true, task });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Fallback approval failed.' });
    }
  });

  app.post('/api/agent-tasks/:id/cancel', auth.requireAdmin, (req, res) => {
    try {
      const task = orchestrator.cancelTask(req.params.id);
      return res.json({ ok: true, task });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Cancellation failed.' });
    }
  });

  app.get('/api/audit-logs', auth.requireAdmin, (req, res) => {
    const limit = Math.max(1, Math.min(200, Number(req.query.limit || 60)));
    res.json({ logs: store.getAuditLogs(limit) });
  });

  // --- Phase 3 Ready: Authenticated Termux Worker Pairing & Outbound Queue ---
  app.get('/api/devices', (_req, res) => {
    res.json({ devices: store.getDevicesPublic() });
  });

  app.post('/api/devices/pair/start', auth.requireAdmin, (req, res) => {
    const body = (req.body || {}) as { label?: string; platform?: string };
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 60) : 'Termux Worker';
    const platform: 'termux-ubuntu' | 'android-companion' =
      body.platform === 'android-companion' ? 'android-companion' : 'termux-ubuntu';

    const pairingCode = generatePairingCode();
    const now = Date.now();
    const expiresAt = now + 10 * 60_000; // 10-minute single-use code

    store.addPairingCode({
      codeHash: hashSecretToken(pairingCode),
      label,
      platform,
      createdAt: now,
      expiresAt,
      used: false,
    });

    store.appendAuditLog({
      actor: 'operator',
      action: 'device.pair_start',
      target: label,
      outcome: 'allowed',
      detail: `Generated single-use pairing code for ${platform} (expires in 10m).`,
    });

    res.status(201).json({
      ok: true,
      pairingCode,
      label,
      platform,
      expiresAt,
      note: 'Single-use code. Enter this in the Termux Local Worker CLI to exchange for a device-scoped Bearer token.',
    });
  });

  app.post('/api/devices/pair/complete', pairLimiter, (req, res) => {
    const body = (req.body || {}) as {
      pairingCode?: string;
      deviceName?: string;
      capabilities?: unknown;
      workspaceRoots?: unknown;
    };

    if (typeof body.pairingCode !== 'string' || !body.pairingCode.trim()) {
      return res.status(400).json({ error: 'pairingCode is required.' });
    }

    const consumed = store.consumePairingCode(hashSecretToken(body.pairingCode.trim().toUpperCase()));
    if (!consumed) {
      store.appendAuditLog({
        actor: req.ip || 'unknown',
        action: 'device.pair_complete',
        target: 'unknown',
        outcome: 'blocked',
        detail: 'Invalid, expired, or already-used pairing code.',
      });
      return res.status(401).json({ error: 'Invalid, expired, or already-used pairing code.' });
    }

    const rawDeviceToken = generateOpaqueToken(32);
    const deviceId = `dev-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const name =
      typeof body.deviceName === 'string' && body.deviceName.trim()
        ? body.deviceName.trim().slice(0, 60)
        : consumed.label;

    const now = Date.now();
    const device: PairedDeviceRecord = {
      deviceId,
      name,
      platform: consumed.platform,
      status: 'online',
      capabilities: sanitizeCapabilities(body.capabilities),
      allowedRoots: sanitizeWorkspaceRoots(body.workspaceRoots),
      pairedAt: now,
      lastHeartbeatAt: now,
      tokenHash: hashSecretToken(rawDeviceToken),
    };
    store.addDevice(device);

    store.appendAuditLog({
      actor: `worker:${deviceId}`,
      action: 'device.pair_complete',
      target: `${name} (${deviceId})`,
      outcome: 'allowed',
      detail: `Paired with capabilities: ${device.capabilities.join(', ')}`,
    });

    return res.status(201).json({
      ok: true,
      deviceId,
      deviceToken: rawDeviceToken,
      capabilities: device.capabilities,
      note: 'Store deviceToken in Termux private storage with chmod 600. It will not be shown again.',
    });
  });

  app.post('/api/devices/:id/revoke', auth.requireAdmin, (req, res) => {
    const revoked = store.revokeDevice(req.params.id);
    if (!revoked) {
      return res.status(404).json({ error: 'Device not found.' });
    }
    store.appendAuditLog({
      actor: 'operator',
      action: 'device.revoke',
      target: req.params.id,
      outcome: 'allowed',
      detail: 'Revoked worker device token.',
    });
    return res.json({ ok: true, deviceId: req.params.id });
  });

  app.post('/api/worker/heartbeat', (req, res) => {
    const device = authenticateWorker(req, res);
    if (!device) return;
    const body = (req.body || {}) as { capabilities?: unknown; workspaceRoots?: unknown };
    const caps = body.capabilities !== undefined ? sanitizeCapabilities(body.capabilities) : undefined;
    const roots = body.workspaceRoots !== undefined ? sanitizeWorkspaceRoots(body.workspaceRoots) : undefined;
    store.recordWorkerHeartbeat(device.deviceId, { capabilities: caps, allowedRoots: roots });
    return res.json({
      ok: true,
      deviceId: device.deviceId,
      serverTime: Date.now(),
    });
  });

  app.get('/api/worker/jobs/next', (req, res) => {
    const device = authenticateWorker(req, res);
    if (!device) return;
    store.recordWorkerHeartbeat(device.deviceId, {});
    const job = orchestrator.claimNextWorkerJob(device.deviceId, device.capabilities);
    return res.json({
      job: job ? { taskId: job.taskId, packet: job.packet } : null,
    });
  });

  app.post('/api/worker/jobs/:id/result', (req, res) => {
    const device = authenticateWorker(req, res);
    if (!device) return;
    const body = (req.body || {}) as {
      ok?: boolean;
      summary?: string;
      outputText?: string;
      artifacts?: string[];
      changedFiles?: string[];
      toolActivity?: Array<{ tool: string; detail: string }>;
      verificationChecks?: Array<{ name: string; passed: boolean; detail: string }>;
      errors?: string[];
    };
    try {
      const updated = orchestrator.submitWorkerJobResult(device.deviceId, req.params.id, {
        ok: Boolean(body.ok),
        summary: typeof body.summary === 'string' ? body.summary : 'Worker completed job.',
        outputText: typeof body.outputText === 'string' ? body.outputText : undefined,
        artifacts: Array.isArray(body.artifacts) ? body.artifacts : [],
        changedFiles: Array.isArray(body.changedFiles) ? body.changedFiles : [],
        toolActivity: Array.isArray(body.toolActivity) ? body.toolActivity : [],
        verificationChecks: Array.isArray(body.verificationChecks) ? body.verificationChecks : [],
        errors: Array.isArray(body.errors) ? body.errors : [],
      });
      return res.json({ ok: true, task: updated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit worker job result.' });
    }
  });

  return { auth, store, orchestrator };
}
