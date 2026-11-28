/**
 * KYROS Shared Agent Event Bus
 *
 * Exchanges real structured messages between Primary Assistant, NEEDLE 3,
 * MAYA Coordinator, and Specialist Agents (Creator Intelligence, Daily Task,
 * Daily Briefing, Calendar, Reminder Engine, Study, Artemis, Hermes).
 */

import type { AgentExecutionRecord } from '../types/creatorLife';

export type KyrosAgentActor =
  | 'primary-assistant'
  | 'needle3-router'
  | 'maya-coordinator'
  | 'creator-intelligence'
  | 'daily-task-agent'
  | 'daily-briefing-agent'
  | 'calendar-agent'
  | 'reminder-engine'
  | 'study-intelligence'
  | 'artemis-automation'
  | 'hermes-integration';

export interface StructuredAgentBusEvent {
  id: string;
  missionId?: string;
  fromAgent: KyrosAgentActor;
  toAgent: KyrosAgentActor | 'broadcast';
  kind:
    | 'route_decision'
    | 'mission_created'
    | 'step_started'
    | 'step_completed'
    | 'step_failed'
    | 'approval_requested'
    | 'task_updated'
    | 'calendar_updated'
    | 'reminder_fired'
    | 'briefing_ready';
  summary: string;
  payload?: Record<string, unknown>;
  timestamp: number;
}

type BusListener = (event: StructuredAgentBusEvent) => void;

class KyrosAgentEventBus {
  private listeners = new Set<BusListener>();
  private recentEvents: StructuredAgentBusEvent[] = [];
  private readonly maxRecent = 100;

  publish(event: Omit<StructuredAgentBusEvent, 'id' | 'timestamp'>): StructuredAgentBusEvent {
    const fullEvent: StructuredAgentBusEvent = {
      ...event,
      id: `bus-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    this.recentEvents = [fullEvent, ...this.recentEvents.slice(0, this.maxRecent - 1)];
    for (const listener of this.listeners) {
      try {
        listener(fullEvent);
      } catch {
        // Keep event bus resilient if an individual subscriber throws
      }
    }
    return fullEvent;
  }

  subscribe(listener: BusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getRecentEvents(limit = 30): StructuredAgentBusEvent[] {
    return this.recentEvents.slice(0, limit);
  }

  clear(): void {
    this.recentEvents = [];
  }
}

export const kyrosAgentBus = new KyrosAgentEventBus();

export function createExecutionRecord(params: {
  agentId: AgentExecutionRecord['agentId'];
  missionId?: string;
  action: string;
  status: AgentExecutionRecord['status'];
  summary: string;
  durationMs?: number;
}): AgentExecutionRecord {
  return {
    id: `exec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    agentId: params.agentId,
    missionId: params.missionId,
    action: params.action,
    status: params.status,
    summary: params.summary,
    timestamp: Date.now(),
    durationMs: params.durationMs,
  };
}
