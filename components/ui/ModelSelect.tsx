'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search } from 'lucide-react';
import { displayModelName } from '@/lib/models/catalog';
import { FEATURED_MODEL_IDS } from '@/lib/models/defaults';
import { useModelIds } from '@/lib/models/use-model-ids';

// Rendering 1,500+ rows makes the dropdown janky; past this cap the footer
// tells the user to keep typing instead.
const MAX_VISIBLE = 150;

type Option = {
  id: string;
  /** Free-text row for an id that is not in the catalog. */
  custom?: boolean;
};

interface ModelSelectProps {
  value: string;
  onChange: (model: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * Searchable model picker driven by the live /v1/models/available catalog
 * (#103): a Featured shortlist on top, every catalog model findable by
 * type-ahead, and hand-typed ids passed through untouched — the API is the
 * validator at run time.
 */
export function ModelSelect({
  value,
  onChange,
  placeholder = 'Select a model…',
  className = '',
  disabled,
  'aria-label': ariaLabel,
}: ModelSelectProps) {
  const { ids, loading, error } = useModelIds();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const searchable = useMemo(
    () =>
      (ids ?? []).map((id) => ({
        id,
        haystack: `${id} ${displayModelName(id)}`.toLowerCase(),
      })),
    [ids]
  );
  const idSet = useMemo(() => new Set(ids ?? []), [ids]);

  // Featured ids are only offered while they exist in the live list (or the
  // list has not loaded yet), so this shortlist cannot re-suggest a retired
  // model the way the old hardcoded MODEL_OPTIONS did.
  const featured = useMemo(
    () => FEATURED_MODEL_IDS.filter((id) => ids === null || idSet.has(id)),
    [ids, idSet]
  );

  const q = query.trim().toLowerCase();

  const { featuredOptions, modelOptions, customOption, hiddenCount } =
    useMemo(() => {
      const featuredMatches = q
        ? featured.filter((id) => id.toLowerCase().includes(q))
        : featured;
      const featuredSet = new Set(featuredMatches);
      const matches: Option[] = [];
      let hidden = 0;
      for (const entry of searchable) {
        if (featuredSet.has(entry.id)) continue;
        if (q && !entry.haystack.includes(q)) continue;
        if (matches.length < MAX_VISIBLE) matches.push({ id: entry.id });
        else hidden++;
      }
      const typed = query.trim();
      const custom: Option | null =
        typed &&
        !idSet.has(typed) &&
        !featuredMatches.some((id) => id === typed)
          ? { id: typed, custom: true }
          : null;
      return {
        featuredOptions: featuredMatches.map((id): Option => ({ id })),
        modelOptions: matches,
        customOption: custom,
        hiddenCount: hidden,
      };
    }, [featured, searchable, idSet, q, query]);

  const options = useMemo(
    () => [
      ...(customOption ? [customOption] : []),
      ...featuredOptions,
      ...modelOptions,
    ],
    [customOption, featuredOptions, modelOptions]
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  const select = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  const scrollActiveIntoView = (idx: number) => {
    listRef.current
      ?.querySelector(`[data-idx="${idx}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(activeIdx + 1, Math.max(options.length - 1, 0));
      setActiveIdx(next);
      scrollActiveIntoView(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(activeIdx - 1, 0);
      setActiveIdx(next);
      scrollActiveIntoView(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = options[activeIdx];
      if (target) select(target.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  const renderOption = (option: Option, idx: number) => {
    const isActive = idx === activeIdx;
    const isSelected = !option.custom && option.id === value;
    return (
      <li key={`${option.custom ? 'custom:' : ''}${option.id}`}>
        <button
          type="button"
          role="option"
          aria-selected={isSelected}
          data-idx={idx}
          onMouseEnter={() => setActiveIdx(idx)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => select(option.id)}
          className={`w-full flex items-center gap-2 px-3 py-1.5 text-left transition-colors ${
            isActive ? 'bg-muted text-foreground' : 'text-foreground'
          }`}
        >
          <Check
            className={`w-3.5 h-3.5 flex-shrink-0 ${
              isSelected ? 'text-accent' : 'invisible'
            }`}
          />
          <span className="flex-1 min-w-0 text-sm font-mono truncate">
            {option.custom ? `Use “${option.id}”` : option.id}
          </span>
          <span className="text-[11px] text-muted-foreground truncate max-w-[45%]">
            {option.custom ? 'custom id' : displayModelName(option.id)}
          </span>
        </button>
      </li>
    );
  };

  // Index offsets of each group inside the flat `options` array.
  const featuredStart = customOption ? 1 : 0;
  const modelsStart = featuredStart + featuredOptions.length;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel ?? 'Model'}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="w-full h-9 rounded-md border border-border bg-input text-sm px-3 flex items-center justify-between gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none"
      >
        <span
          className={`font-mono truncate ${
            value ? 'text-foreground' : 'text-muted-foreground'
          }`}
        >
          {value || placeholder}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 min-w-[16rem]">
          <div className="rounded-lg border border-border bg-card shadow-lg overflow-hidden">
            <div className="flex items-center gap-2 px-3 h-9 border-b border-border">
              <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search models, or type any model id…"
                aria-label="Search models"
                className="flex-1 min-w-0 h-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>

            <ul
              ref={listRef}
              role="listbox"
              className="max-h-72 overflow-y-auto py-1"
            >
              {customOption && renderOption(customOption, 0)}

              {featuredOptions.length > 0 && (
                <li className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Featured
                </li>
              )}
              {featuredOptions.map((option, i) =>
                renderOption(option, featuredStart + i)
              )}

              {modelOptions.length > 0 && (
                <li className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  All models
                </li>
              )}
              {modelOptions.map((option, i) =>
                renderOption(option, modelsStart + i)
              )}

              {loading && (
                <li className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading the full model list…
                </li>
              )}
              {error && !loading && (
                <li className="px-3 py-2 text-xs text-muted-foreground">
                  Couldn’t load the model list — type any model id above.
                </li>
              )}
              {!loading && !error && options.length === 0 && (
                <li className="px-3 py-2 text-xs text-muted-foreground">
                  No models match “{query}”.
                </li>
              )}
            </ul>

            <div className="flex items-center justify-between px-3 h-7 border-t border-border bg-subtle text-[10px] text-muted-foreground">
              <span>
                {hiddenCount > 0
                  ? `${hiddenCount.toLocaleString()} more — keep typing to narrow`
                  : 'Hand-typed ids are validated by the API at run time'}
              </span>
              {ids && <span>{ids.length.toLocaleString()} models</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
