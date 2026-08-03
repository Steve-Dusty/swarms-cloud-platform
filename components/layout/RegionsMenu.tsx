'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Globe } from 'lucide-react';

/**
 * The regions Swarms Cloud runs in. Static by design — there is no regions
 * endpoint, so this drop-up describes the deployment rather than controlling
 * it.
 */
const REGIONS: { name: string; location: string; code: string }[] = [
  { name: 'US West', location: 'California, USA', code: 'us-west' },
  { name: 'US East', location: 'Virginia, USA', code: 'us-east' },
  { name: 'EU West', location: 'Amsterdam, Netherlands', code: 'eu-west' },
  {
    name: 'Southeast Asia',
    location: 'Singapore, Singapore',
    code: 'ap-southeast',
  },
];

export function RegionsMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="View regions and replicas"
        className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md border text-[11px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
          open
            ? 'bg-muted text-foreground border-border-strong'
            : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted hover:border-border-strong'
        }`}
      >
        <Globe className="w-2.5 h-2.5" />
        <span className="hidden sm:inline">Regions</span>
        <span className="tabular-nums">{REGIONS.length}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Regions and replicas"
          className="absolute right-0 bottom-[calc(100%+8px)] z-40 w-72 rounded-md border border-border bg-card shadow-md overflow-hidden"
        >
          <div className="px-3 py-2.5 border-b border-border">
            <p className="text-xs font-medium text-foreground">Regions</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
              Swarms Cloud is deployed across these regions.
            </p>
          </div>

          <ul className="divide-y divide-border">
            {REGIONS.map((region) => (
              <li
                key={region.code}
                className="px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-foreground truncate">
                    {region.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {region.location}
                  </p>
                </div>
                <code className="flex-shrink-0 px-1.5 py-0.5 rounded-sm border border-border bg-subtle font-mono text-[10px] text-muted-foreground">
                  {region.code}
                </code>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
