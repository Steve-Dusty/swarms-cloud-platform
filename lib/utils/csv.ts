'use client';

// Excel, LibreOffice and Google Sheets treat a cell beginning with any of
// these as a formula rather than text, so an exported value can execute on
// whoever opens the file (OWASP calls this CSV injection). Quoting per RFC
// 4180 does not prevent it — the quotes are stripped when the cell is parsed.
const FORMULA_LEAD_RE = /^[=+\-@\t\r]/;

/**
 * A plain decimal number, optionally signed, optionally with grouped
 * thousands: `-3`, `-3.5`, `+42`, `-1,234.56`.
 *
 * Deliberately an allowlist rather than `Number.isFinite(Number(s))`, which
 * was wrong in both directions:
 *
 *   - too permissive — `Number()` trims whitespace, so `"\t5"` and `"\r5"`
 *     parsed finite and skipped neutralisation despite leading with a
 *     formula trigger; and `"+1e5"` parsed finite, so Excel evaluated it and
 *     rewrote the cell to `100000`.
 *   - too strict — `"-1,234.56"` is not finite to `Number()`, so a formatted
 *     currency value got an apostrophe and broke `SUM()` over that column.
 *
 * Matching the shape directly covers both: exponent notation is not a plain
 * number so it is neutralised, and grouped thousands are.
 */
const PLAIN_NUMBER_RE = /^[+-](?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

/**
 * Neutralise a value that a spreadsheet would evaluate as a formula.
 *
 * Exported log fields — `task`, `agent_name`, `endpoint` — are whatever the
 * API caller sent, so `=HYPERLINK(...)` or a DDE payload can reach this file
 * and run when an operator opens the export.
 *
 * Genuine numbers are left alone: `-3` leads with `-` but is not a formula,
 * and prefixing it would turn a numeric column into text and break sums.
 * Only a `+`/`-` lead can be a number — a tab, CR, `=` or `@` lead never is,
 * so those are never exempt.
 */
function neutralizeFormula(s: string): string {
  if (!FORMULA_LEAD_RE.test(s)) return s;
  if (PLAIN_NUMBER_RE.test(s)) return s;
  return `'${s}`;
}

/**
 * Escape a single CSV field per RFC 4180: wrap in double quotes if it contains
 * a quote, comma, or newline; double up internal quotes. Formula-leading
 * values are neutralised first — see {@link neutralizeFormula}.
 */
function escapeField(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'string' ? value : String(value);
  const s = neutralizeFormula(raw);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeField).join(','),
    ...rows.map((r) => r.map(escapeField).join(',')),
  ];
  return lines.join('\r\n');
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
): void {
  if (typeof window === 'undefined') return;
  const csv = toCsv(headers, rows);
  // BOM so Excel detects UTF-8 cleanly.
  const blob = new Blob(['﻿', csv], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Returns a YYYY-MM-DD_HHMM timestamp in local time, suitable for filenames.
 */
export function csvTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-') + '_' + pad(date.getHours()) + pad(date.getMinutes());
}
