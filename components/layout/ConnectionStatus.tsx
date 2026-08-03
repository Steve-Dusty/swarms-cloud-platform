'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw, Wifi, WifiOff } from 'lucide-react';

// `status.swarms.world` currently 404s; this is the host the rest of the app
// already links to. One constant so switching domains is a one-line change.
const STATUS_PAGE_URL = 'https://status.swarms.ai';

/**
 * Same-origin, static, and excluded from the middleware matcher — so the probe
 * measures the network rather than an auth round trip, and works signed out.
 */
const PROBE_PATH = '/manifest.webmanifest';
const PROBE_TIMEOUT_MS = 8_000;

type State =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'stable'; latencyMs: number }
  | { kind: 'offline' }
  | { kind: 'unreachable'; reason: string };

export function ConnectionStatus() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ kind: 'offline' });
      return;
    }

    setState({ kind: 'checking' });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    const startedAt = performance.now();

    try {
      // Cache-busted: a cached response would report a healthy connection
      // without a single packet leaving the machine.
      const res = await fetch(`${PROBE_PATH}?_=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      if (!mountedRef.current) return;
      setState({
        kind: 'stable',
        latencyMs: Math.round(performance.now() - startedAt),
      });
    } catch (err) {
      if (!mountedRef.current) return;
      const timedOut = err instanceof Error && err.name === 'AbortError';
      setState({
        kind: 'unreachable',
        reason: timedOut
          ? `No response within ${PROBE_TIMEOUT_MS / 1000} seconds.`
          : 'The request could not be completed.',
      });
    } finally {
      clearTimeout(timeout);
    }
  }, []);

  // Browser-level connectivity changes are free to observe, so reflect them
  // without anyone having to press the button.
  useEffect(() => {
    const goOffline = () => setState({ kind: 'offline' });
    const goIdle = () =>
      setState((s) => (s.kind === 'offline' ? { kind: 'idle' } : s));

    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goIdle);
    if (navigator.onLine === false) setState({ kind: 'offline' });

    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goIdle);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleClick = () => {
    setOpen(true);
    void check();
  };

  const pill = pillAppearance(state);

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={handleClick}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Check network connection"
        className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md border text-[11px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${pill.className}`}
      >
        {pill.icon}
        <span className="hidden sm:inline">{pill.label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Connection status"
          className="absolute right-0 bottom-[calc(100%+8px)] z-40 w-72 rounded-md border border-border bg-card shadow-md p-3 text-left"
        >
          <div aria-live="polite">
            <p className="text-xs font-medium text-foreground mb-1">
              {detailTitle(state)}
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {detailBody(state)}
            </p>
          </div>

          <a
            href={STATUS_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 h-7 px-2 w-full rounded-sm border border-border bg-subtle text-[11px] text-foreground hover:bg-muted hover:border-border-strong transition-colors"
          >
            <span className="flex-1">Check service status</span>
            <ExternalLink className="w-2.5 h-2.5 text-muted-foreground" />
          </a>

          {state.kind !== 'checking' && (
            <button
              type="button"
              onClick={() => void check()}
              className="mt-1.5 inline-flex items-center gap-1.5 h-7 px-2 w-full rounded-sm text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              Test again
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function pillAppearance(state: State): {
  label: string;
  icon: React.ReactNode;
  className: string;
} {
  switch (state.kind) {
    case 'checking':
      return {
        label: 'Checking connection',
        icon: <Loader2 className="w-2.5 h-2.5 animate-spin" />,
        className:
          'border-border bg-card text-muted-foreground hover:bg-muted',
      };
    case 'stable':
      return {
        label: 'Connection is stable',
        icon: <Dot className="bg-success" />,
        className:
          'border-success/40 bg-success/10 text-success hover:bg-success/15',
      };
    case 'offline':
      return {
        label: 'No internet connection',
        icon: <WifiOff className="w-2.5 h-2.5" />,
        className: 'border-danger/40 bg-danger/10 text-danger hover:bg-danger/15',
      };
    case 'unreachable':
      return {
        label: "Can't reach Swarms Cloud",
        icon: <Dot className="bg-warning" />,
        className:
          'border-warning/40 bg-warning/10 text-warning hover:bg-warning/15',
      };
    default:
      return {
        label: 'Check connection',
        icon: <Wifi className="w-2.5 h-2.5" />,
        className:
          'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted hover:border-border-strong',
      };
  }
}

function detailTitle(state: State): string {
  switch (state.kind) {
    case 'checking':
      return 'Testing your connection…';
    case 'stable':
      return 'Connection is stable';
    case 'offline':
      return 'No internet connection';
    case 'unreachable':
      return "Couldn't reach Swarms Cloud";
    default:
      return 'Check your connection';
  }
}

function detailBody(state: State): string {
  switch (state.kind) {
    case 'checking':
      return 'Sending a request to Swarms Cloud.';
    case 'stable':
      // Deliberately not an error: the check passed, so the only useful next
      // step is pointing at the service status page.
      return `Your device reached Swarms Cloud in ${state.latencyMs} ms. Nothing is wrong with your connection. If something in the app still isn't working, it may be a service issue.`;
    case 'offline':
      return 'Your device reports that it is offline. Reconnect to a network and test again.';
    case 'unreachable':
      return `Your device is online, but ${state.reason} This is usually a network restriction such as a VPN, proxy, or firewall — or a service issue.`;
    default:
      return 'Run a quick test to confirm your device can reach Swarms Cloud.';
  }
}

function Dot({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-1.5 h-1.5 rounded-full ${className}`}
    />
  );
}
