'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

interface Preset {
  label: string;
  range: (today: Date) => [Date, Date];
}

const PRESETS: Preset[] = [
  { label: 'Today', range: (t) => [t, t] },
  { label: 'Last 7 days', range: (t) => [addDays(t, -6), t] },
  { label: 'Last 30 days', range: (t) => [addDays(t, -29), t] },
  {
    label: 'This month',
    range: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), t],
  },
];

interface DateRangeCalendarProps {
  /** Currently applied range, used as the initial highlight. */
  start: Date | null;
  end: Date | null;
  onApply: (start: Date, end: Date) => void;
  onClose: () => void;
}

/**
 * Two-click range picker: the first click sets the start day, the second sets
 * the end day and applies (clicks in either order). Future days are disabled.
 */
export function DateRangeCalendar({
  start,
  end,
  onApply,
  onClose,
}: DateRangeCalendarProps) {
  const today = startOfDay(new Date());
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const base = start ?? today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [pendingStart, setPendingStart] = useState<Date | null>(null);
  const [hovered, setHovered] = useState<Date | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const weeks = useMemo(() => {
    // Monday-first grid covering the whole month view.
    const gridStart = addDays(viewMonth, -((viewMonth.getDay() + 6) % 7));
    return Array.from({ length: 6 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d))
    );
  }, [viewMonth]);

  // Highlighted span: the in-progress pick (with hover preview) wins over the
  // already-applied range.
  const [lo, hi] = useMemo((): [Date | null, Date | null] => {
    if (pendingStart) {
      if (!hovered || hovered > today) return [pendingStart, pendingStart];
      return hovered < pendingStart
        ? [hovered, pendingStart]
        : [pendingStart, hovered];
    }
    if (start && end) {
      const hi = startOfDay(end);
      // The applied window can extend past today (e.g. the current month);
      // never highlight disabled future days.
      return [startOfDay(start), hi > today ? today : hi];
    }
    return [null, null];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingStart, hovered, start, end]);

  const pick = (day: Date) => {
    if (day > today) return;
    if (!pendingStart) {
      setPendingStart(day);
      return;
    }
    const [s, e] =
      day < pendingStart ? [day, pendingStart] : [pendingStart, day];
    onApply(s, e);
  };

  const atCurrentMonth =
    viewMonth.getFullYear() === today.getFullYear() &&
    viewMonth.getMonth() === today.getMonth();

  return (
    <div
      ref={rootRef}
      className="absolute left-0 top-full mt-2 z-30 w-[292px] rounded-lg border border-border bg-card shadow-lg p-3"
      role="dialog"
      aria-label="Select date range"
    >
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() =>
            setViewMonth(
              (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
            )
          }
          className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="text-xs font-semibold text-foreground">
          {viewMonth.toLocaleDateString(undefined, {
            month: 'long',
            year: 'numeric',
          })}
        </span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() =>
            setViewMonth(
              (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
            )
          }
          disabled={atCurrentMonth}
          className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 mb-1">
        {WEEKDAYS.map((d) => (
          <span
            key={d}
            className="h-7 flex items-center justify-center text-[10px] uppercase tracking-wider text-muted-foreground"
          >
            {d}
          </span>
        ))}
      </div>

      <div onMouseLeave={() => setHovered(null)}>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7">
            {week.map((day) => {
              const disabled = day > today;
              const outside = day.getMonth() !== viewMonth.getMonth();
              const isEdge =
                (lo && sameDay(day, lo)) || (hi && sameDay(day, hi));
              const inRange = lo && hi && day >= lo && day <= hi;
              const isToday = sameDay(day, today);
              return (
                <button
                  key={day.getTime()}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(day)}
                  onMouseEnter={() => setHovered(day)}
                  aria-label={day.toDateString()}
                  className={`h-8 text-xs tabular-nums transition-colors ${
                    isEdge
                      ? 'bg-foreground text-background font-medium rounded-md'
                      : inRange
                        ? 'bg-accent/15 text-foreground'
                        : disabled
                          ? 'text-muted-foreground/30 cursor-default'
                          : outside
                            ? 'text-muted-foreground/50 hover:bg-muted rounded-md'
                            : 'text-foreground hover:bg-muted rounded-md'
                  } ${isToday && !isEdge ? 'underline underline-offset-2' : ''}`}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap mt-2 pt-2 border-t border-border">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              const [s, e] = p.range(today);
              onApply(s, e);
            }}
            className="h-6 px-2 rounded border border-border bg-subtle text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      <p className="text-[10px] text-muted-foreground mt-2">
        {pendingStart
          ? `From ${pendingStart.toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })} — now pick the end day.`
          : 'Pick a start day, then an end day.'}
      </p>
    </div>
  );
}
