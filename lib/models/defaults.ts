// Model-picker defaults shared by client components and route handlers.
// The live catalog behind /api/models is the source of truth for what models
// exist (#103); these constants only decide where new agents start.

/**
 * The Swarms API's own default model — mirrors AgentSpec.model_name's default
 * in the API (api/schemas.py). New agents start here so the console and the
 * API agree on what "unspecified" means.
 */
export const DEFAULT_MODEL_ID = 'claude-sonnet-5';

/**
 * Shortlist pinned to the top of the model picker, starting with the API
 * default. The picker drops any entry missing from the live
 * /v1/models/available list, so a retired id can never be offered again.
 */
export const FEATURED_MODEL_IDS: readonly string[] = [
  DEFAULT_MODEL_ID,
  'claude-opus-5',
  'claude-haiku-4-5',
  'gpt-5.5',
  'gpt-5.4',
  'gemini-3.5-flash',
  'gemini-2.5-pro',
  'xai/grok-4.3',
  'deepseek-reasoner',
  'deepseek-v4-flash',
];
