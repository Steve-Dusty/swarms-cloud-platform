'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { Modal } from '@/components/ui/Modal';
import { AgentConfigsTable } from '@/components/agents/AgentConfigsTable';
import {
  looksLikeMessageList,
  normalizeMessage,
} from '@/components/playground/SwarmOutput';
import { apiFetch } from '@/lib/api/client-fetch';
import { useUIStore } from '@/lib/store/ui-store';
import type { AgentConfig } from '@/types/agent';
import type { SwarmCompletion } from '@/types/api';
import {
  Bot,
  Import,
  Loader2,
  MessagesSquare,
  Plus,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';

// claude-haiku-4-5, not the API default: several models (including
// claude-sonnet-5) currently return empty outputs in production — see
// Swarms-API issue #395. Haiku is verified working and cheap per turn.
const DEFAULT_CHAT_MODEL = 'claude-haiku-4-5';

const STORAGE_KEY = 'chat-conversation-v1';

const fieldLabel =
  'text-[11px] font-medium text-muted-foreground uppercase tracking-wider';
const inputBase =
  'w-full h-8 rounded-md border border-border bg-input text-foreground text-sm px-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type ChatAgent = {
  agent_name: string;
  model_name: string;
  system_prompt: string;
};

type ChatMessage = {
  role: 'user' | 'agent';
  agent?: string;
  model?: string;
  content: string;
  usage?: { total_tokens?: number; total_cost?: number };
};

function defaultAgent(index: number): ChatAgent {
  return {
    agent_name: index === 0 ? 'Assistant' : `Agent ${index + 1}`,
    model_name: DEFAULT_CHAT_MODEL,
    system_prompt: '',
  };
}

export default function ChatPage() {
  const addToast = useUIStore((s) => s.addToast);

  const [agents, setAgents] = useState<ChatAgent[]>([defaultAgent(0)]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Restore after mount (not in initial state) so SSR and client renders
  // match; persist on every change once hydrated.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          agents?: ChatAgent[];
          messages?: ChatMessage[];
        };
        if (Array.isArray(saved.agents) && saved.agents.length > 0) {
          setAgents(saved.agents);
        }
        if (Array.isArray(saved.messages)) setMessages(saved.messages);
      }
    } catch {
      // corrupt store: start fresh
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ agents, messages }));
  }, [agents, messages, hydrated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isRunning]);

  const updateAgent = (idx: number, patch: Partial<ChatAgent>) =>
    setAgents((prev) =>
      prev.map((a, i) => (i === idx ? { ...a, ...patch } : a))
    );

  const importConfig = (config: AgentConfig) => {
    setAgents((prev) => [
      ...prev,
      {
        agent_name: config.agent_name || `Agent ${prev.length + 1}`,
        model_name: config.model_name || DEFAULT_CHAT_MODEL,
        system_prompt: config.system_prompt || '',
      },
    ]);
    setIsImportOpen(false);
    addToast({
      type: 'success',
      message: `Added "${config.agent_name}" to the chat`,
      duration: 2500,
    });
  };

  const canSend =
    !isRunning &&
    input.trim().length > 0 &&
    agents.length > 0 &&
    agents.every((a) => a.agent_name.trim() && a.model_name.trim());

  const send = async () => {
    const text = input.trim();
    if (!text || !canSend) return;

    const priorMessages = messages;
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setIsRunning(true);
    setError(null);

    try {
      if (agents.length === 1) {
        // Direct chat: the API's agent completions accept `history`, so the
        // agent remembers earlier turns natively.
        const agent = agents[0];
        const history = priorMessages.map((m) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content,
        }));
        const res = await apiFetch('/api/agents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent_config: {
              agent_name: agent.agent_name,
              model_name: agent.model_name,
              ...(agent.system_prompt.trim()
                ? { system_prompt: agent.system_prompt.trim() }
                : {}),
              max_loops: 1,
            },
            task: text,
            ...(history.length > 0 ? { history } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
        const outputs: unknown = data?.outputs;
        const reply = looksLikeMessageList(outputs)
          ? outputs.map((o) => normalizeMessage(o).content).join('\n\n')
          : typeof outputs === 'string'
            ? outputs
            : JSON.stringify(outputs);
        setMessages((prev) => [
          ...prev,
          {
            role: 'agent',
            agent: agent.agent_name,
            model: agent.model_name,
            content: reply || '(empty response)',
            usage: {
              total_tokens: data?.usage?.total_tokens,
              total_cost: data?.usage?.total_cost,
            },
          },
        ]);
      } else {
        // Multi-agent: every turn runs the roster as a concurrent swarm with
        // the transcript folded into the task, and each agent's reply becomes
        // its own attributed bubble.
        const transcript = priorMessages
          .map(
            (m) => `${m.role === 'user' ? 'User' : m.agent || 'Agent'}: ${m.content}`
          )
          .join('\n\n');
        const task = transcript
          ? `Conversation so far:\n\n${transcript}\n\nUser's new message: ${text}\n\nRespond to the user's new message.`
          : text;
        const res = await apiFetch('/api/swarm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Chat',
            swarm_type: 'ConcurrentWorkflow',
            task,
            agents: agents.map((a) => ({
              agent_name: a.agent_name,
              model_name: a.model_name,
              ...(a.system_prompt.trim()
                ? { system_prompt: a.system_prompt.trim() }
                : {}),
              max_loops: 1,
            })),
            max_loops: 1,
          }),
        });
        const data = (await res.json()) as SwarmCompletion & { error?: string };
        if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
        const output = data?.output;
        const entries = looksLikeMessageList(output)
          ? output.map(normalizeMessage)
          : [{ role: 'Swarm', content: typeof output === 'string' ? output : JSON.stringify(output, null, 2) }];
        const agentEntries = entries.filter(
          (e) => !['user', 'human', 'system'].includes(e.role.toLowerCase())
        );
        const usage = {
          total_tokens: data?.usage?.total_tokens,
          total_cost: (data as { usage?: { total_cost?: number } })?.usage
            ?.total_cost,
        };
        setMessages((prev) => [
          ...prev,
          ...agentEntries.map((e, i) => ({
            role: 'agent' as const,
            agent: e.role,
            model: agents.find((a) => a.agent_name === e.role)?.model_name,
            content: e.content,
            // Per-turn usage shown once, on the turn's last bubble.
            usage: i === agentEntries.length - 1 ? usage : undefined,
          })),
        ]);
      }
    } catch (e: any) {
      setError(e?.message || 'Chat request failed');
    } finally {
      setIsRunning(false);
    }
  };

  const clearConversation = () => {
    setMessages([]);
    setError(null);
  };

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col gap-1 mb-6">
            <p className="text-xs text-muted-foreground">Build</p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground flex items-center gap-2">
              <MessagesSquare className="w-6 h-6 text-muted-foreground" />
              Chat
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Talk to your agents. One agent chats directly with full memory of
              the conversation; add more and every agent answers each turn.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[20rem_1fr] gap-6 items-start">
            {/* Roster rail */}
            <aside className="space-y-3">
              {agents.map((agent, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-border bg-card p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <Bot className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                    <input
                      type="text"
                      value={agent.agent_name}
                      onChange={(e) =>
                        updateAgent(idx, { agent_name: e.target.value })
                      }
                      placeholder={`Agent ${idx + 1}`}
                      className="flex-1 min-w-0 bg-transparent text-sm font-medium text-foreground focus:outline-none placeholder:text-muted-foreground"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAgents((prev) => prev.filter((_, i) => i !== idx))
                      }
                      disabled={agents.length <= 1}
                      className="p-1 rounded text-muted-foreground hover:text-danger transition-colors disabled:opacity-30 disabled:pointer-events-none"
                      title={
                        agents.length <= 1
                          ? 'At least one agent is required'
                          : 'Remove agent'
                      }
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className={fieldLabel}>Model</label>
                    <input
                      type="text"
                      value={agent.model_name}
                      onChange={(e) =>
                        updateAgent(idx, { model_name: e.target.value })
                      }
                      placeholder={DEFAULT_CHAT_MODEL}
                      className={`${inputBase} font-mono`}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className={fieldLabel}>System prompt</label>
                    <textarea
                      value={agent.system_prompt}
                      onChange={(e) =>
                        updateAgent(idx, { system_prompt: e.target.value })
                      }
                      placeholder="You are an expert in…"
                      rows={2}
                      className="w-full rounded-md border border-border bg-input text-foreground text-xs px-2.5 py-1.5 placeholder:text-muted-foreground resize-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                </div>
              ))}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAgents((prev) => [...prev, defaultAgent(prev.length)])
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs text-foreground hover:bg-muted transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add agent
                </button>
                <button
                  type="button"
                  onClick={() => setIsImportOpen(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs text-foreground hover:bg-muted transition-colors"
                >
                  <Import className="w-3.5 h-3.5" />
                  Import
                </button>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {agents.length === 1
                  ? 'Direct chat — the agent remembers the whole conversation.'
                  : `${agents.length} agents — each answers every turn, with the conversation as context.`}
              </p>
            </aside>

            {/* Transcript */}
            <section className="rounded-lg border border-border bg-card flex flex-col min-h-[60vh] max-h-[75vh]">
              <div className="flex items-center justify-between px-4 h-11 border-b border-border bg-subtle/50 flex-shrink-0">
                <span className="text-sm font-semibold text-foreground">
                  Conversation
                </span>
                <button
                  type="button"
                  onClick={clearConversation}
                  disabled={messages.length === 0}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-danger transition-colors disabled:opacity-30 disabled:pointer-events-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 && !isRunning && (
                  <div className="h-full flex items-center justify-center text-center py-16">
                    <p className="text-sm text-muted-foreground max-w-sm">
                      Say something to start the conversation. Configure the
                      roster on the left — add agents to turn this into a
                      multi-agent chat.
                    </p>
                  </div>
                )}
                {messages.map((m, i) =>
                  m.role === 'user' ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] rounded-lg bg-accent/10 border border-accent/30 px-3 py-2">
                        <div className="flex items-center gap-1.5 mb-1">
                          <User className="w-3 h-3 text-accent" />
                          <span className="text-[11px] font-medium text-accent">
                            You
                          </span>
                        </div>
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                          {m.content}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex justify-start">
                      <div className="max-w-[85%] rounded-lg bg-subtle border border-border px-3 py-2">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <Bot className="w-3 h-3 text-muted-foreground" />
                          <span className="text-[11px] font-medium text-foreground">
                            {m.agent || 'Agent'}
                          </span>
                          {m.model && (
                            <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1 rounded border border-border">
                              {m.model}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                          {m.content}
                        </p>
                        {m.usage &&
                          (m.usage.total_tokens != null ||
                            m.usage.total_cost != null) && (
                            <p className="mt-1.5 text-[10px] text-muted-foreground tabular-nums">
                              {m.usage.total_tokens != null &&
                                `${m.usage.total_tokens.toLocaleString()} tokens`}
                              {m.usage.total_tokens != null &&
                                m.usage.total_cost != null &&
                                ' · '}
                              {m.usage.total_cost != null &&
                                `$${m.usage.total_cost.toFixed(4)}`}
                            </p>
                          )}
                      </div>
                    </div>
                  )
                )}
                {isRunning && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {agents.length === 1
                      ? `${agents[0].agent_name} is thinking…`
                      : `${agents.length} agents are thinking…`}
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {error && (
                <div className="px-4 py-2 border-t border-border bg-danger/5 flex-shrink-0">
                  <p className="text-xs text-danger">{error}</p>
                </div>
              )}

              <div className="p-3 border-t border-border flex items-end gap-2 flex-shrink-0">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  placeholder="Message your agents… (Enter to send, Shift+Enter for a new line)"
                  rows={2}
                  className="flex-1 rounded-md border border-border bg-input text-foreground text-sm px-3 py-2 placeholder:text-muted-foreground resize-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <button
                  type="button"
                  onClick={send}
                  disabled={!canSend}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-foreground text-background text-sm font-medium hover:bg-foreground/90 transition-colors disabled:opacity-50 disabled:pointer-events-none flex-shrink-0"
                >
                  {isRunning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Send
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>

      <Modal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Add a saved agent"
      >
        <AgentConfigsTable onSelectConfig={importConfig} />
      </Modal>
    </div>
  );
}
