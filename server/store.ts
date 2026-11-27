import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentConfig,
  AgentTaskRecord,
  AuditLogEntry,
  PairedDevicePublic,
  WorkerCapabilityId,
} from '../src/types/agents';
import { createDefaultAgentRegistry } from './agentRegistry';
import { redactSensitiveText } from './auth';

export interface PairedDeviceRecord extends PairedDevicePublic {
  tokenHash: string;
}

export interface PairingCodeRecord {
  codeHash: string;
  label: string;
  platform: 'termux-ubuntu' | 'android-companion';
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

interface OrchestratorStoreData {
  schemaVersion: number;
  agents: AgentConfig[];
  tasks: AgentTaskRecord[];
  devices: PairedDeviceRecord[];
  pairingCodes: PairingCodeRecord[];
  auditLogs: AuditLogEntry[];
}

const MAX_TASKS = 120;
const MAX_AUDIT_LOGS = 500;
const DEVICE_ONLINE_WINDOW_MS = 90_000; // 90s heartbeat freshness window

export class OrchestratorStore {
  private readonly filePath: string;
  private state: OrchestratorStoreData;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.state = this.loadOrInit();
  }

  private loadOrInit(): OrchestratorStoreData {
    const defaults = createDefaultAgentRegistry();
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<OrchestratorStoreData>;
        // Merge default agents so newly introduced default agents appear without clobbering saved configs
        const existingMap = new Map<string, AgentConfig>();
        if (Array.isArray(parsed.agents)) {
          for (const a of parsed.agents) {
            if (a && typeof a.agentId === 'string') existingMap.set(a.agentId, a);
          }
        }
        const mergedAgents = defaults.map((def) => existingMap.get(def.agentId) || def);
        return {
          schemaVersion: 1,
          agents: mergedAgents,
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, MAX_TASKS) : [],
          devices: Array.isArray(parsed.devices) ? parsed.devices : [],
          pairingCodes: Array.isArray(parsed.pairingCodes) ? parsed.pairingCodes : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, MAX_AUDIT_LOGS) : [],
        };
      }
    } catch {
      // Fall back to fresh state if file is unreadable
    }
    return {
      schemaVersion: 1,
      agents: defaults,
      tasks: [],
      devices: [],
      pairingCodes: [],
      auditLogs: [],
    };
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Non-fatal in read-only test environments
    }
  }

  // --- Agents ---
  getAgents(): AgentConfig[] {
    return this.state.agents.map((a) => ({ ...a, capabilities: [...a.capabilities], allowedTools: [...a.allowedTools] }));
  }

  getAgent(agentId: string): AgentConfig | undefined {
    const found = this.state.agents.find((a) => a.agentId === agentId);
    return found ? { ...found, capabilities: [...found.capabilities], allowedTools: [...found.allowedTools] } : undefined;
  }

  updateAgent(agentId: string, patch: Partial<AgentConfig>): AgentConfig | null {
    const idx = this.state.agents.findIndex((a) => a.agentId === agentId);
    if (idx === -1) return null;
    const updated: AgentConfig = {
      ...this.state.agents[idx],
      ...patch,
      agentId: this.state.agents[idx].agentId, // immutable
    };
    this.state.agents[idx] = updated;
    this.persist();
    return { ...updated };
  }

  // --- Tasks ---
  getTasks(limit = 50): AgentTaskRecord[] {
    return this.state.tasks.slice(0, Math.max(1, Math.min(MAX_TASKS, limit)));
  }

  getTask(taskId: string): AgentTaskRecord | undefined {
    return this.state.tasks.find((t) => t.taskId === taskId);
  }

  findTaskByIdempotencyKey(key: string): AgentTaskRecord | undefined {
    return this.state.tasks.find((t) => t.idempotencyKey && t.idempotencyKey === key);
  }

  saveTask(record: AgentTaskRecord): void {
    const idx = this.state.tasks.findIndex((t) => t.taskId === record.taskId);
    if (idx >= 0) {
      this.state.tasks[idx] = record;
    } else {
      this.state.tasks.unshift(record);
      if (this.state.tasks.length > MAX_TASKS) {
        this.state.tasks = this.state.tasks.slice(0, MAX_TASKS);
      }
    }
    this.persist();
  }

  // --- Pairing Codes & Worker Devices ---
  addPairingCode(record: PairingCodeRecord): void {
    const now = Date.now();
    this.state.pairingCodes = this.state.pairingCodes.filter((c) => !c.used && c.expiresAt > now);
    this.state.pairingCodes.unshift(record);
    this.persist();
  }

  consumePairingCode(codeHash: string): PairingCodeRecord | null {
    const now = Date.now();
    const found = this.state.pairingCodes.find((c) => !c.used && c.expiresAt > now && c.codeHash === codeHash);
    if (!found) return null;
    found.used = true;
    this.persist();
    return found;
  }

  addDevice(device: PairedDeviceRecord): void {
    this.state.devices.unshift(device);
    this.persist();
  }

  getDevicesPublic(): PairedDevicePublic[] {
    const now = Date.now();
    return this.state.devices.map((d) => {
      const online =
        d.status !== 'revoked' &&
        d.lastHeartbeatAt !== null &&
        now - d.lastHeartbeatAt <= DEVICE_ONLINE_WINDOW_MS;
      return {
        deviceId: d.deviceId,
        name: d.name,
        platform: d.platform,
        status: d.status === 'revoked' ? 'revoked' : online ? 'online' : 'offline',
        pairedAt: d.pairedAt,
        lastHeartbeatAt: d.lastHeartbeatAt,
        capabilities: [...d.capabilities],
        allowedRoots: [...d.allowedRoots],
        workerVersion: d.workerVersion,
      };
    });
  }

  findDeviceByToken(verifyFn: (tokenHash: string) => boolean): PairedDeviceRecord | undefined {
    return this.state.devices.find((d) => d.status !== 'revoked' && verifyFn(d.tokenHash));
  }

  recordWorkerHeartbeat(
    deviceId: string,
    payload: {
      capabilities?: WorkerCapabilityId[];
      allowedRoots?: string[];
      workerVersion?: string;
    },
  ): PairedDevicePublic | null {
    const device = this.state.devices.find((d) => d.deviceId === deviceId && d.status !== 'revoked');
    if (!device) return null;
    device.lastHeartbeatAt = Date.now();
    device.status = 'online';
    if (Array.isArray(payload.capabilities)) {
      device.capabilities = payload.capabilities;
    }
    if (Array.isArray(payload.allowedRoots)) {
      device.allowedRoots = payload.allowedRoots.slice(0, 20);
    }
    if (typeof payload.workerVersion === 'string') {
      device.workerVersion = payload.workerVersion.slice(0, 40);
    }
    this.persist();
    return this.getDevicesPublic().find((d) => d.deviceId === deviceId) || null;
  }

  revokeDevice(deviceId: string): boolean {
    const device = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!device) return false;
    device.status = 'revoked';
    this.persist();
    return true;
  }

  getOnlineWorkerForCapability(capability: WorkerCapabilityId): PairedDevicePublic | undefined {
    return this.getDevicesPublic().find(
      (d) => d.status === 'online' && d.platform === 'termux-ubuntu' && d.capabilities.includes(capability),
    );
  }

  // --- Audit Logs ---
  appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const full: AuditLogEntry = {
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      actor: entry.actor,
      action: entry.action,
      target: redactSensitiveText(entry.target).slice(0, 200),
      outcome: entry.outcome,
      detail: redactSensitiveText(entry.detail).slice(0, 400),
    };
    this.state.auditLogs.unshift(full);
    if (this.state.auditLogs.length > MAX_AUDIT_LOGS) {
      this.state.auditLogs = this.state.auditLogs.slice(0, MAX_AUDIT_LOGS);
    }
    this.persist();
    return full;
  }

  getAuditLogs(limit = 60): AuditLogEntry[] {
    return this.state.auditLogs.slice(0, Math.max(1, Math.min(MAX_AUDIT_LOGS, limit)));
  }
}
