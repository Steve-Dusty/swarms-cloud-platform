'use client';

import React, { useState } from 'react';
import { AgentConfig, MODEL_OPTIONS, ROLE_OPTIONS } from '@/types/agent';
import { clamp01, positiveInt } from '@/lib/swarms/types';
import { ChevronDown, ChevronUp, Download, SlidersHorizontal } from 'lucide-react';

// Field set and styling mirror the compare page's editor (post-#145 full
// AgentSpec coverage) so the two surfaces stay visually and behaviorally
// consistent, plus identity (description) and reliability (fallback models,
// MCP URL) fields that batch runs benefit from.
const REASONING_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

const fieldLabel =
  'text-[11px] font-medium text-muted-foreground uppercase tracking-wider';
const inputBase =
  'w-full h-9 rounded-md border border-border bg-input text-foreground text-sm px-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const textareaBase =
  'w-full rounded-md border border-border bg-input text-foreground text-sm px-3 py-2 placeholder:text-muted-foreground resize-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

interface BatchConfigEditorProps {
  config: AgentConfig;
  disabled?: boolean;
  onChange: (patch: Partial<AgentConfig>) => void;
  onImport: () => void;
}

export function BatchConfigEditor({
  config,
  disabled = false,
  onChange,
  onImport,
}: BatchConfigEditorProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // Raw text for the comma-separated list, so a trailing "," or space
  // survives re-renders while typing; the parsed array lives in config.
  const [fallbackText, setFallbackText] = useState(
    (config.fallback_models ?? []).join(', '),
  );

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-3 h-11 border-b border-border bg-subtle/50">
        <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="flex-1 text-sm font-medium text-foreground">
          Agent configuration
        </span>
        <button
          type="button"
          onClick={onImport}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40"
          title="Import a saved agent configuration"
        >
          <Download className="w-3.5 h-3.5" />
          Import
        </button>
      </div>

      <fieldset disabled={disabled} className="p-3.5 space-y-3 disabled:opacity-70">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <label className={fieldLabel}>Agent name</label>
            <input
              type="text"
              value={config.agent_name}
              onChange={(e) => onChange({ agent_name: e.target.value })}
              placeholder="Batch Agent"
              className={inputBase}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={fieldLabel}>Model</label>
            <input
              type="text"
              list="batch-model-suggestions"
              value={config.model_name}
              onChange={(e) => onChange({ model_name: e.target.value })}
              placeholder="e.g. gpt-5.4"
              className={`${inputBase} font-mono`}
            />
            <datalist id="batch-model-suggestions">
              {MODEL_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </datalist>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className={fieldLabel}>Description</label>
          <textarea
            value={config.description || ''}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder="What this agent is for…"
            rows={2}
            className={textareaBase}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className={fieldLabel}>System prompt</label>
          <textarea
            value={config.system_prompt || ''}
            onChange={(e) => onChange({ system_prompt: e.target.value })}
            placeholder="You are an expert in…"
            rows={4}
            className={`${textareaBase} font-mono`}
          />
        </div>

        <div>
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            {advancedOpen ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
            Advanced settings
          </button>

          {advancedOpen && (
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Role</label>
                <select
                  value={config.role || 'worker'}
                  onChange={(e) => onChange({ role: e.target.value })}
                  className={inputBase}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Temperature</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={2}
                  value={config.temperature ?? 0.7}
                  onChange={(e) =>
                    onChange({ temperature: parseFloat(e.target.value) || 0 })
                  }
                  className={inputBase}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Max loops</label>
                <input
                  type="number"
                  min={1}
                  value={config.max_loops ?? 1}
                  onChange={(e) =>
                    onChange({ max_loops: positiveInt(e.target.value, 1) })
                  }
                  className={inputBase}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Max tokens</label>
                <input
                  type="number"
                  min={1}
                  value={config.max_tokens ?? 8192}
                  onChange={(e) =>
                    onChange({ max_tokens: positiveInt(e.target.value, 8192) })
                  }
                  className={inputBase}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Top P</label>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={config.top_p ?? 1}
                  onChange={(e) => onChange({ top_p: clamp01(e.target.value, 1) })}
                  className={inputBase}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Reasoning effort</label>
                <select
                  value={config.reasoning_effort ?? ''}
                  onChange={(e) =>
                    onChange({ reasoning_effort: e.target.value || undefined })
                  }
                  className={inputBase}
                >
                  <option value="">provider default</option>
                  {REASONING_EFFORTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>Thinking tokens</label>
                <input
                  type="number"
                  min={1}
                  value={config.thinking_tokens ?? ''}
                  placeholder="unset"
                  onChange={(e) =>
                    onChange({
                      thinking_tokens: e.target.value
                        ? positiveInt(e.target.value, 1024)
                        : undefined,
                    })
                  }
                  className={inputBase}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabel}>MCP URL</label>
                <input
                  type="text"
                  value={config.mcp_url ?? ''}
                  onChange={(e) =>
                    onChange({ mcp_url: e.target.value || undefined })
                  }
                  placeholder="https://mcp.example.com/mcp"
                  className={`${inputBase} font-mono`}
                />
              </div>
              <div className="flex flex-col gap-1.5 col-span-2">
                <label className={fieldLabel}>
                  Fallback models (comma-separated, tried in order)
                </label>
                <input
                  type="text"
                  value={fallbackText}
                  onChange={(e) => {
                    setFallbackText(e.target.value);
                    const models = e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    onChange({
                      fallback_models: models.length ? models : undefined,
                    });
                  }}
                  placeholder="gpt-4.1, claude-sonnet-5"
                  className={`${inputBase} font-mono`}
                />
              </div>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={config.reasoning_enabled ?? false}
                  onChange={(e) =>
                    onChange({ reasoning_enabled: e.target.checked })
                  }
                />
                Reasoning enabled
              </label>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={config.auto_generate_prompt ?? false}
                  onChange={(e) =>
                    onChange({ auto_generate_prompt: e.target.checked })
                  }
                />
                Auto-generate prompt
              </label>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={config.dynamic_temperature_enabled ?? false}
                  onChange={(e) =>
                    onChange({ dynamic_temperature_enabled: e.target.checked })
                  }
                />
                Dynamic temperature
              </label>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={config.tool_call_summary ?? true}
                  onChange={(e) =>
                    onChange({ tool_call_summary: e.target.checked })
                  }
                />
                Tool call summary
              </label>
            </div>
          )}
        </div>
      </fieldset>
    </div>
  );
}
