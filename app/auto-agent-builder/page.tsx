'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { SnippetPreview } from '@/components/ui/SnippetPreview';
import { apiFetch } from '@/lib/api/client-fetch';
import { useConfigStore } from '@/lib/store/config-store';
import { useUIStore } from '@/lib/store/ui-store';
import { SwarmOutput } from '@/components/playground/SwarmOutput';
import type { AgentConfig } from '@/types/agent';
import { MODEL_OPTIONS } from '@/types/agent';
import {
  AutoAgentBuilderInput,
  AutoAgentBuilderOutput,
  SWARM_TYPES,
  SwarmAgentSpec,
  SwarmCompletion,
  SwarmType,
} from '@/types/api';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Play,
  Save,
  Loader2,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';

const fieldLabel =
  'text-[11px] font-medium text-muted-foreground uppercase tracking-wider';
const inputBase =
  'w-full h-9 rounded-md border border-border bg-input text-foreground text-sm px-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

type SizeMode = 'max' | 'exact';

// Fields rendered as first-class card content; everything else the builder
// set on the agent shows up in the "Parameters" kwargs grid.
const AGENT_CARD_MAIN_FIELDS = new Set([
  'agent_name',
  'description',
  'system_prompt',
]);

function agentKwargs(agent: SwarmAgentSpec): Array<[string, unknown]> {
  return Object.entries(agent).filter(
    ([key, value]) => !AGENT_CARD_MAIN_FIELDS.has(key) && value != null
  );
}

function csvCell(value: unknown): string {
  const s =
    value == null
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function agentsToCsv(agents: SwarmAgentSpec[]): string {
  const preferred = [
    'agent_name',
    'description',
    'model_name',
    'role',
    'temperature',
    'max_loops',
    'max_tokens',
    'system_prompt',
  ];
  const present = new Set(
    agents.flatMap((a) =>
      Object.entries(a)
        .filter(([, v]) => v != null)
        .map(([k]) => k)
    )
  );
  const columns = [
    ...preferred.filter((k) => present.has(k)),
    ...Array.from(present).filter((k) => !preferred.includes(k)),
  ];
  const rows = agents.map((a) =>
    columns.map((k) => csvCell((a as Record<string, unknown>)[k])).join(',')
  );
  return [columns.join(','), ...rows].join('\r\n');
}

export default function AutoAgentBuilderPage() {
  const addToast = useUIStore((s) => s.addToast);

  const [task, setTask] = useState('');
  const [runName, setRunName] = useState('');
  const [runDescription, setRunDescription] = useState('');
  const [builderModel, setBuilderModel] = useState('');
  const [sizeMode, setSizeMode] = useState<SizeMode>('max');
  const [rosterSize, setRosterSize] = useState(5);
  const [builderPrompt, setBuilderPrompt] = useState('');
  const [kwargsText, setKwargsText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AutoAgentBuilderOutput | null>(null);

  // agent_kwargs must be a JSON object; anything else blocks the run with an
  // inline error instead of sending junk to the API.
  const parsedKwargs = useMemo<Record<string, unknown> | null>(() => {
    const t = kwargsText.trim();
    if (!t) return null;
    try {
      const v = JSON.parse(t);
      return v && typeof v === 'object' && !Array.isArray(v) ? v : undefined;
    } catch {
      return undefined;
    }
  }, [kwargsText]);
  const kwargsError = parsedKwargs === undefined;

  const canRun = !isRunning && task.trim().length > 0 && !kwargsError;

  const buildInput = (): AutoAgentBuilderInput => ({
    task: task.trim(),
    ...(runName.trim() ? { name: runName.trim() } : {}),
    ...(runDescription.trim() ? { description: runDescription.trim() } : {}),
    ...(builderModel.trim() ? { model_name: builderModel.trim() } : {}),
    ...(sizeMode === 'exact'
      ? { num_agents: rosterSize }
      : { max_agents: rosterSize }),
    ...(builderPrompt.trim() ? { system_prompt: builderPrompt.trim() } : {}),
    ...(parsedKwargs ? { agent_kwargs: parsedKwargs } : {}),
  });

  // Mirror the exact payload the server will POST so the snippet preview
  // updates as you edit the form.
  const previewInput = useMemo<AutoAgentBuilderInput>(
    () => buildInput(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [task, runName, runDescription, builderModel, sizeMode, rosterSize, builderPrompt, parsedKwargs]
  );

  const run = async () => {
    if (!task.trim()) {
      addToast({ type: 'error', message: 'Task is required', duration: 3000 });
      return;
    }

    setIsRunning(true);
    setError(null);
    setResult(null);

    try {
      const res = await apiFetch('/api/auto-agent-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildInput()),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      const output = data as AutoAgentBuilderOutput;
      setResult(output);
      addToast({
        type: 'success',
        message: `Generated ${output.agents?.length ?? 0} agent${
          output.agents?.length === 1 ? '' : 's'
        }`,
        duration: 2500,
      });
    } catch (e: any) {
      const message = e?.message || 'Failed to generate agents';
      setError(message);
      addToast({ type: 'error', message, duration: 5000 });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-7xl mx-auto w-full">
          {/* Page header */}
          <div className="flex flex-col gap-1 mb-6">
            <p className="text-xs text-muted-foreground">Build</p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Auto Agent Builder
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Describe a task and a builder agent designs the team for you —
              complete configurations with names, prompts, and models, ready to
              run in the Playground or against the swarm endpoints. Nothing is
              executed here; you only pay for the single builder call.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-6">
            {/* LEFT — config column */}
            <div className="space-y-5">
              <section className="rounded-lg border border-border bg-card p-4 sm:p-5 space-y-4">
                <Textarea
                  label="Task"
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  placeholder="What should the generated team be able to handle? e.g. Research the EV battery market and produce an investment memo"
                  rows={4}
                  showCharCount
                  autoFocus
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className={fieldLabel}>Roster size</label>
                    <div className="flex gap-2">
                      <select
                        value={sizeMode}
                        onChange={(e) =>
                          setSizeMode(e.target.value as SizeMode)
                        }
                        className={inputBase}
                        aria-label="Roster size mode"
                      >
                        <option value="max">Up to</option>
                        <option value="exact">Exactly</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={rosterSize}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value) || 1;
                          setRosterSize(Math.min(100, Math.max(1, parsed)));
                        }}
                        className={inputBase}
                        aria-label="Number of agents"
                      />
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {sizeMode === 'max'
                        ? 'A ceiling — the builder prefers the smallest team that covers the task.'
                        : 'The builder generates exactly this many agents.'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className={fieldLabel}>Builder model</label>
                    <input
                      type="text"
                      list="builder-model-options"
                      value={builderModel}
                      onChange={(e) => setBuilderModel(e.target.value)}
                      placeholder="API default"
                      className={inputBase}
                    />
                    <datalist id="builder-model-options">
                      {MODEL_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </datalist>
                    <span className="text-[11px] text-muted-foreground">
                      Any model name the API accepts — pick a suggestion or
                      type your own. Leave empty for the API default. This is
                      the model that designs the team; the builder picks
                      models for the generated agents itself.
                    </span>
                  </div>
                </div>
              </section>

              <section className="rounded-lg border border-border bg-card p-4 sm:p-5 space-y-4">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex items-center justify-between w-full text-left"
                >
                  <h2 className="text-sm font-semibold text-foreground">
                    Advanced (optional)
                  </h2>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  )}
                </button>

                {showAdvanced && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <label className={fieldLabel}>Run name</label>
                        <input
                          type="text"
                          value={runName}
                          onChange={(e) => setRunName(e.target.value)}
                          placeholder="Untitled run"
                          maxLength={100}
                          className={inputBase}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className={fieldLabel}>Run description</label>
                        <input
                          type="text"
                          value={runDescription}
                          onChange={(e) => setRunDescription(e.target.value)}
                          placeholder="What this roster is for"
                          maxLength={200}
                          className={inputBase}
                        />
                      </div>
                    </div>

                    <Textarea
                      label="Builder instructions"
                      value={builderPrompt}
                      onChange={(e) => setBuilderPrompt(e.target.value)}
                      placeholder="Custom system prompt for the builder agent, e.g. every agent must include a citation policy in its prompt…"
                      rows={3}
                      helperText="Overrides the default builder system prompt. Leave empty to use the framework default."
                    />

                    <div className="flex flex-col gap-1.5">
                      <label className={fieldLabel}>Agent kwargs (JSON)</label>
                      <textarea
                        value={kwargsText}
                        onChange={(e) => setKwargsText(e.target.value)}
                        placeholder='{ "max_loops": 2, "streaming_on": false }'
                        rows={2}
                        spellCheck={false}
                        className="w-full rounded-md border border-border bg-input text-foreground text-sm px-3 py-2 font-mono placeholder:text-muted-foreground resize-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      />
                      <span
                        className={`text-[11px] ${kwargsError ? 'text-danger' : 'text-muted-foreground'}`}
                      >
                        {kwargsError
                          ? 'Must be a JSON object.'
                          : 'Extra keyword arguments carried on every generated agent.'}
                      </span>
                    </div>
                  </>
                )}
              </section>

              <div className="sticky bottom-4 z-10">
                <div className="rounded-lg border border-border bg-card/95 backdrop-blur p-3 flex items-center justify-between gap-3 shadow-sm">
                  <div className="text-xs text-muted-foreground min-w-0 truncate">
                    {!task.trim()
                      ? 'Add a task to generate a team.'
                      : `Ready: ${
                          sizeMode === 'max' ? 'up to' : 'exactly'
                        } ${rosterSize} agent${rosterSize === 1 ? '' : 's'}`}
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={run}
                    disabled={!canRun}
                    isLoading={isRunning}
                  >
                    {!isRunning && <Sparkles className="w-3.5 h-3.5" />}
                    {isRunning ? 'Generating…' : 'Generate agents'}
                  </Button>
                </div>
              </div>
            </div>

            {/* RIGHT — output column */}
            <div className="space-y-5 min-w-0">
              {isRunning && (
                <div className="rounded-lg border border-border bg-card p-10 text-center">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    The builder agent is designing your team…
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    This can take a moment.
                  </p>
                </div>
              )}

              {!isRunning && error && (
                <div className="rounded-lg border border-danger/40 bg-danger/5 p-4 sm:p-5">
                  <div className="flex items-start gap-2 mb-1">
                    <XCircle className="w-4 h-4 text-danger flex-shrink-0 mt-0.5" />
                    <div className="text-sm font-semibold text-foreground">
                      Generation failed
                    </div>
                  </div>
                  <p className="text-sm text-foreground/80 ml-6 break-words whitespace-pre-line">
                    {error}
                  </p>
                </div>
              )}

              {!isRunning && !error && result && (
                <RosterOutput result={result} task={task} />
              )}

              {!isRunning && !error && !result && (
                <div className="rounded-lg border border-dashed border-border bg-subtle/50 p-10 text-center">
                  <Bot className="w-5 h-5 mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm font-semibold text-foreground mb-1">
                    No team yet
                  </p>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Describe a task on the left, then click{' '}
                    <span className="font-medium text-foreground">
                      Generate agents
                    </span>{' '}
                    to get a ready-to-run roster.
                  </p>
                </div>
              )}

              <SnippetPreview
                endpoint="/v1/auto-agent-builder/completions"
                method="POST"
                payload={previewInput}
                title="Request preview"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function RosterOutput({
  result,
  task,
}: {
  result: AutoAgentBuilderOutput;
  task: string;
}) {
  const router = useRouter();
  const addToast = useUIStore((s) => s.addToast);
  const saveConfig = useConfigStore((s) => s.saveConfig);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedAgents, setCopiedAgents] = useState(false);
  const [savedAll, setSavedAll] = useState(false);
  const [swarmType, setSwarmType] = useState<SwarmType>('SequentialWorkflow');
  const [isSwarmRunning, setIsSwarmRunning] = useState(false);
  const [swarmError, setSwarmError] = useState<string | null>(null);
  const [swarmResult, setSwarmResult] = useState<SwarmCompletion | null>(null);
  const agents = result.agents ?? [];

  const saveAllToConfigs = () => {
    for (const agent of agents) {
      saveConfig(agent.agent_name || 'Generated agent', {
        agent_name: agent.agent_name || 'Generated agent',
        description: agent.description,
        system_prompt: agent.system_prompt,
        model_name: agent.model_name || '',
      } as AgentConfig);
    }
    setSavedAll(true);
    setTimeout(() => setSavedAll(false), 1500);
    addToast({
      type: 'success',
      message: `Saved ${agents.length} agent${agents.length === 1 ? '' : 's'} — available in every Import dialog`,
      duration: 3000,
    });
  };

  const openInPlayground = () => {
    sessionStorage.setItem(
      'aab-playground-seed',
      JSON.stringify({ task, agents })
    );
    router.push('/playground?seed=aab');
  };

  const runAsSwarm = async () => {
    setIsSwarmRunning(true);
    setSwarmError(null);
    setSwarmResult(null);
    try {
      const res = await apiFetch('/api/swarm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: result.name || 'Auto-built swarm',
          description: result.description,
          swarm_type: swarmType,
          task,
          agents,
          max_loops: 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setSwarmResult(data as SwarmCompletion);
    } catch (e: any) {
      setSwarmError(e?.message || 'Swarm run failed');
    } finally {
      setIsSwarmRunning(false);
    }
  };
  const success =
    result.status?.toLowerCase().includes('success') || agents.length > 0;

  const copy = async (
    value: unknown,
    setFlag: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
      setFlag(true);
      setTimeout(() => setFlag(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 h-11 border-b border-border bg-subtle/50">
        <div className="flex items-center gap-2 min-w-0">
          {success ? (
            <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-danger flex-shrink-0" />
          )}
          <span className="text-sm font-semibold text-foreground truncate">
            {result.name || 'Generated roster'}
          </span>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([agentsToCsv(agents)], {
                type: 'text/csv;charset=utf-8',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${(result.name || 'generated-agents')
                .replace(/[^\w-]+/g, '-')
                .replace(/^-+|-+$/g, '')
                .toLowerCase() || 'generated-agents'}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            title="Download the roster as a CSV file"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => copy(agents, setCopiedAgents)}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            title="Copy just the agents array — paste into any swarm endpoint payload"
          >
            {copiedAgents ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedAgents ? 'Copied' : 'Copy agents'}
          </button>
          <button
            type="button"
            onClick={() => copy(result, setCopiedAll)}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            title="Copy the full response JSON"
          >
            {copiedAll ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedAll ? 'Copied' : 'Copy JSON'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-border border-b border-border">
        <Stat
          icon={<Users className="w-3 h-3 text-accent" />}
          label="Agents"
          value={agents.length.toString()}
        />
        <Stat
          icon={<Zap className="w-3 h-3 text-success" />}
          label="Tokens"
          value={
            typeof result.usage?.total_tokens === 'number'
              ? result.usage.total_tokens.toLocaleString()
              : '—'
          }
        />
        <Stat
          icon={<DollarSign className="w-3 h-3 text-success" />}
          label="Cost"
          value={
            typeof result.usage?.token_cost === 'number'
              ? `$${result.usage.token_cost.toFixed(4)}`
              : '—'
          }
        />
        <Stat
          icon={<Bot className="w-3 h-3 text-accent" />}
          label="Builder cost"
          value={
            typeof result.usage?.cost_per_agent === 'number'
              ? `$${result.usage.cost_per_agent.toFixed(4)}`
              : '—'
          }
        />
      </div>

      <div className="flex items-center gap-2 flex-wrap px-4 py-2.5 border-b border-border">
        <button
          type="button"
          onClick={saveAllToConfigs}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs text-foreground hover:bg-muted transition-colors"
          title="Save every generated agent to your configs — they appear in the Import dialogs"
        >
          {savedAll ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          {savedAll ? 'Saved' : 'Save all to agents'}
        </button>
        <button
          type="button"
          onClick={openInPlayground}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs text-foreground hover:bg-muted transition-colors"
          title="Open the playground seeded with this roster and task"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open in playground
        </button>
        <div className="flex items-center gap-1.5 ml-auto">
          <select
            value={swarmType}
            onChange={(e) => setSwarmType(e.target.value as SwarmType)}
            className="h-8 rounded-md border border-border bg-input text-xs text-foreground px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Swarm type for the run"
          >
            {SWARM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={runAsSwarm}
            disabled={isSwarmRunning || agents.length === 0}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-foreground text-background text-xs font-medium hover:bg-foreground/90 transition-colors disabled:opacity-50 disabled:pointer-events-none"
            title="Run this roster on the task right now via /v1/swarm/completions"
          >
            {isSwarmRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {isSwarmRunning ? 'Running…' : 'Run as swarm'}
          </button>
        </div>
      </div>

      {swarmError && (
        <div className="px-4 py-2.5 border-b border-border bg-danger/5">
          <p className="text-xs text-danger">{swarmError}</p>
        </div>
      )}
      {swarmResult && (
        <div className="p-4 border-b border-border">
          <SwarmOutput result={swarmResult} />
        </div>
      )}

      <div className="px-4 py-2.5 border-b border-border bg-subtle/30">
        <p className="text-[11px] text-muted-foreground">
          Each agent below is a complete AgentSpec. Copy the agents array and
          post it unmodified to{' '}
          <code className="text-foreground">/v1/swarm/completions</code> or any
          other multi-agent endpoint.
        </p>
      </div>

      <div className="divide-y divide-border">
        {agents.map((agent, i) => (
          <GeneratedAgentCard key={i} index={i} agent={agent} />
        ))}
        {agents.length === 0 && (
          <div className="p-6 text-center text-sm text-muted-foreground">
            The builder returned no agents.
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-card px-3 py-2.5 flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="text-sm font-mono text-foreground tabular-nums">
        {value}
      </div>
    </div>
  );
}

function GeneratedAgentCard({
  index,
  agent,
}: {
  index: number;
  agent: SwarmAgentSpec;
}) {
  const [expanded, setExpanded] = useState(index === 0);
  const [copied, setCopied] = useState(false);

  const copyAgent = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(agent, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 text-left flex-1"
        >
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          )}
          <span className="text-[11px] tabular-nums font-mono text-muted-foreground flex-shrink-0">
            #{index + 1}
          </span>
          <span className="text-sm font-semibold text-foreground truncate">
            {agent.agent_name || `Agent ${index + 1}`}
          </span>
          {agent.model_name && (
            <span className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded border border-border flex-shrink-0">
              {agent.model_name}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={copyAgent}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
          title="Copy this agent's JSON"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      {agent.description && (
        <p
          className={`text-xs text-muted-foreground mt-1.5 ml-6 ${
            expanded ? '' : 'truncate'
          }`}
        >
          {agent.description}
        </p>
      )}

      {expanded && agent.system_prompt && (
        <div className="mt-3 ml-6">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
            System prompt
          </div>
          <div className="bg-muted border border-border rounded p-3 max-h-80 overflow-y-auto">
            <pre className="text-xs text-foreground/90 whitespace-pre-wrap break-words font-mono">
              {agent.system_prompt}
            </pre>
          </div>
        </div>
      )}

      {expanded && agentKwargs(agent).length > 0 && (
        <div className="mt-3 ml-6">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Parameters
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border border border-border rounded overflow-hidden">
            {agentKwargs(agent).map(([key, value]) => (
              <div
                key={key}
                className="bg-card px-3 py-2 flex flex-col gap-0.5 min-w-0"
              >
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {key}
                </span>
                <span className="text-xs font-mono text-foreground break-words">
                  {typeof value === 'object'
                    ? JSON.stringify(value)
                    : String(value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
