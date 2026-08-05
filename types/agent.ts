// Agent configuration matching Swarms API
export interface AgentConfig {
  agent_name: string;
  description?: string;
  system_prompt?: string;
  model_name: string;
  role?: string;
  max_loops?: number;
  max_tokens?: number;
  temperature?: number;
  auto_generate_prompt?: boolean;
  streaming_on?: boolean;
  dynamic_temperature_enabled?: boolean;
  tool_call_summary?: boolean;
}

// Agent execution request
export interface AgentExecutionRequest {
  agent_config: AgentConfig;
  task: string;
  history?: any;
  img?: string;
  imgs?: string[];
  stream?: boolean;
  search_enabled?: boolean;
}

// Agent execution response from Swarms API
export interface AgentExecutionResponse {
  job_id: string;
  success: boolean;
  name: string;
  description?: string;
  temperature?: number;
  outputs: any;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
    img_cost?: number;
    total_cost?: number;
  };
  timestamp: string;
}

// Local agent state (includes config + runtime info)
export interface Agent {
  id: string;
  config: AgentConfig;
  status: AgentStatus;
  kanbanStatus?: KanbanStatus; // Workflow status for kanban board
  created_at: string;
  updated_at: string;
  last_execution?: AgentExecutionResponse;
  execution_history: AgentExecutionResponse[];
  is_favorite?: boolean;
}

export type AgentStatus =
  | 'idle'
  | 'running'
  | 'stopped'
  | 'error'
  | 'completed';

export type KanbanStatus = 'idle' | 'todo' | 'in_progress' | 'done';

// Saved configuration preset
export interface SavedAgentConfig {
  id: string;
  name: string;
  config: AgentConfig;
  tags?: string[];
  created_at: string;
}

// Model choices come from the live catalog, not a hardcoded list (#103):
// see components/ui/ModelSelect + lib/models/use-model-ids, with defaults in
// lib/models/defaults.

// Role options
export const ROLE_OPTIONS = [
  { value: 'worker', label: 'Worker' },
  { value: 'manager', label: 'Manager' },
  { value: 'executor', label: 'Executor' },
  { value: 'analyst', label: 'Analyst' },
] as const;
