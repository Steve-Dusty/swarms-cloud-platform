import { AgentConfig } from '@/types/agent';

/**
 * The agent-configs endpoint has returned the list under several keys over
 * time. Kept free of React so both the client hook
 * (`lib/hooks/useAgentConfigsList`) and server routes can normalize it.
 */
export function normalizeConfigsPayload(payload: unknown): AgentConfig[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as AgentConfig[];
  if (typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.data)) return rec.data as AgentConfig[];
    if (Array.isArray(rec.agents)) return rec.agents as AgentConfig[];
    if (Array.isArray(rec.configurations))
      return rec.configurations as AgentConfig[];
    if (Array.isArray(rec.results)) return rec.results as AgentConfig[];
  }
  return [];
}
