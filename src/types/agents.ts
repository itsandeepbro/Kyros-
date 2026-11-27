import type { AIProviderId, RiskLevel } from './kyros';

export type AgentExecutorType = 'provider' | 'hermes' | 'artemis' | 'opencode-worker' | 'local-tool';

export type ApprovalPolicy = 'never' | 'on_risk' | 'always';

export type WorkerCapabilityId =
  | 'hermes'
  | 'artemis'
  | 'opencode'
  | 'device_automation'
  | 'in_app_automation'
  | 'list_projects'
  | 'read_file'
  | 'patch_file'
  | 'run_tests'
  | 'run_build';

export type AllowedToolId =
  | 'read_study_context'
  | 'web_search_grounding'
  | 'hermes_code_delegate'
  | 'opencode_code_task'
  | 'device_automation'
  | 'in_app_automation'
  | 'system_tasks'
  | 'workflow_execution'
  | 'worker_list_projects'
  | 'worker_read_file'
  | 'worker_patch_file'
  | 'worker_run_tests'
  | 'verification_review';

export interface AgentConfig {
  agentId: string;
  name: string;
  role: 'supervisor' | 'coding' | 'coding_fallback' | 'automation' | 'research' | 'study' | 'reasoning' | 'verification';
  enabled: boolean;
  description: string;
  capabilities: string[];
  executor: AgentExecutorType;
  providerId?: AIProviderId;
  model?: string;
  baseUrlRef?: 'env:OLLAMA_BASE_URL' | 'env:OPENAI_BASE_URL' | 'env:HERMES_BASE_URL' | 'env:ARTEMIS_BASE_URL' | 'worker:termux';
  timeoutMs: number;
  maxRetries: number;
  priority: number;
  fallbackAgentId?: string;
  concurrencyLimit: number;
  allowedTools: AllowedToolId[];
  riskCeiling: RiskLevel;
  approvalPolicy: ApprovalPolicy;
}

export interface AgentRuntimeStatus extends AgentConfig {
  availability: 'online' | 'standby' | 'offline' | 'busy' | 'disabled';
  availabilityDetail: string;
  runningCount: number;
}

export interface AgentTaskPacket {
  taskId: string;
  parentTaskId?: string;
  createdAt: number;
  expiresAt: number;
  objective: string;
  context: string;
  constraints: string[];
  requestedOutputs: string[];
  assignedAgentId: string;
  providerId?: AIProviderId;
  model?: string;
  toolAllowlist: AllowedToolId[];
  riskLevel: RiskLevel;
  approvalRequired: boolean;
  verificationPlan: string[];
  languageHint?: 'en' | 'hi' | 'hinglish';
}

export type TaskLifecycleStatus =
  | 'queued'
  | 'planning'
  | 'awaiting_approval'
  | 'dispatched'
  | 'running'
  | 'verifying'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'timed_out';

export interface TaskTimelineEvent {
  status: TaskLifecycleStatus;
  timestamp: number;
  message: string;
  actor: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface VerificationCheck {
  name: string;
  passed: boolean;
  detail: string;
  verifier: string;
}

export interface FallbackOffer {
  fromAgentId: string;
  toAgentId: string;
  toAgentName: string;
  reason: string;
  changesExecutionEnvironment: boolean;
}

export interface AgentTaskResult {
  taskId: string;
  status: TaskLifecycleStatus;
  executorUsed: AgentExecutorType;
  agentId: string;
  providerId?: AIProviderId;
  model?: string;
  summary: string;
  outputText?: string;
  artifacts: string[];
  changedFiles: string[];
  toolActivity: Array<{ tool: string; detail: string; timestamp?: number }>;
  sources?: GroundingSource[];
  grounded?: boolean;
  verificationResults: VerificationCheck[];
  verified: boolean;
  errors: string[];
  durationMs: number;
  followUpSuggestions: string[];
}

export interface AgentTaskRecord {
  taskId: string;
  idempotencyKey?: string;
  rawInput: string;
  source: 'command-bar' | 'voice' | 'agents-ui' | 'api';
  status: TaskLifecycleStatus;
  createdAt: number;
  updatedAt: number;
  packet: AgentTaskPacket;
  timeline: TaskTimelineEvent[];
  approvalReason?: string;
  fallbackOffer?: FallbackOffer;
  workerDeviceId?: string;
  result?: AgentTaskResult;
}

export interface PairedDevicePublic {
  deviceId: string;
  name: string;
  platform: 'termux-ubuntu' | 'android-companion';
  status: 'online' | 'offline' | 'revoked';
  pairedAt: number;
  lastHeartbeatAt: number | null;
  capabilities: WorkerCapabilityId[];
  allowedRoots: string[];
  workerVersion?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  actor: string;
  action: string;
  target: string;
  outcome: 'allowed' | 'blocked' | 'error' | 'info';
  detail: string;
}

export type AndroidVoiceCompanionState =
  | 'disabled'
  | 'permission_needed'
  | 'armed'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'error';

export interface AuthSessionStatus {
  mode: 'env-passcode' | 'claimed-passcode' | 'setup-required';
  authenticated: boolean;
  expiresAt?: number;
}
