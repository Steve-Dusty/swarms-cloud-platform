// Task-list parsing and result shaping for the /batch page. Pure functions,
// unit-tested in tests/unit/batch-parse.spec.ts.

/** The API rejects more than 50 items per request (maxItems in the spec). */
export const BATCH_CHUNK_SIZE = 50;

/** Sanity cap so a stray file can't queue an unbounded run. */
export const MAX_TASKS = 500;

export interface ParsedTasks {
  tasks: string[];
  /** Human-readable problems found while parsing; tasks may still be usable. */
  warnings: string[];
}

/** One task per non-empty line. */
export function parseTaskText(text: string): ParsedTasks {
  const tasks = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return capTasks(tasks, []);
}

/**
 * Parse an uploaded file into tasks.
 * - `.json`: an array of strings, or an array of objects with a `task` field.
 * - `.csv`: the first column of each row (RFC 4180 quoting respected); a
 *   header row whose first cell is "task" is skipped.
 * - anything else: treated as plain text, one task per line.
 */
export function parseTaskFile(fileName: string, text: string): ParsedTasks {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return parseJsonTasks(text);
  if (lower.endsWith('.csv')) return parseCsvTasks(text);
  return parseTaskText(text);
}

function parseJsonTasks(text: string): ParsedTasks {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { tasks: [], warnings: ['File is not valid JSON.'] };
  }
  if (!Array.isArray(parsed)) {
    return {
      tasks: [],
      warnings: ['JSON must be an array of strings or of { "task": ... } objects.'],
    };
  }
  const warnings: string[] = [];
  const tasks: string[] = [];
  parsed.forEach((item, i) => {
    if (typeof item === 'string' && item.trim()) {
      tasks.push(item.trim());
    } else if (
      item &&
      typeof item === 'object' &&
      typeof (item as { task?: unknown }).task === 'string' &&
      ((item as { task: string }).task).trim()
    ) {
      tasks.push((item as { task: string }).task.trim());
    } else {
      warnings.push(`Row ${i + 1} has no usable task and was skipped.`);
    }
  });
  return capTasks(tasks, warnings);
}

function parseCsvTasks(text: string): ParsedTasks {
  const rows = splitCsvFirstColumn(text);
  const warnings: string[] = [];
  let tasks = rows.map((t) => t.trim()).filter(Boolean);
  if (tasks.length && tasks[0].toLowerCase() === 'task') {
    tasks = tasks.slice(1);
  }
  if (rows.length && tasks.length === 0) {
    warnings.push('No usable tasks found in the first CSV column.');
  }
  return capTasks(tasks, warnings);
}

/** First column of each CSV record, honoring RFC 4180 quotes and newlines. */
function splitCsvFirstColumn(text: string): string[] {
  const out: string[] = [];
  let field = '';
  let firstField: string | null = null;
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      if (firstField === null) firstField = field;
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      out.push(firstField ?? field);
      field = '';
      firstField = null;
    } else {
      field += ch;
    }
  }
  if (field || firstField !== null) out.push(firstField ?? field);
  return out;
}

function capTasks(tasks: string[], warnings: string[]): ParsedTasks {
  if (tasks.length > MAX_TASKS) {
    return {
      tasks: tasks.slice(0, MAX_TASKS),
      warnings: [
        ...warnings,
        `Task list capped at ${MAX_TASKS}; ${tasks.length - MAX_TASKS} tasks were dropped.`,
      ],
    };
  }
  return { tasks, warnings };
}

/** Split into API-sized chunks (the batch endpoints reject more than 50). */
export function chunkTasks<T>(items: T[], size = BATCH_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** Best-effort extraction of readable text from an agent's outputs payload. */
export function extractOutputText(outputs: unknown): string {
  if (outputs == null) return '';
  if (typeof outputs === 'string') return outputs;
  if (Array.isArray(outputs)) {
    return outputs
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          if (typeof rec.content === 'string') return rec.content;
          if (typeof rec.output === 'string') return rec.output;
        }
        return JSON.stringify(item);
      })
      .join('\n\n');
  }
  if (typeof outputs === 'object') {
    const rec = outputs as Record<string, unknown>;
    if (typeof rec.content === 'string') return rec.content;
    if (typeof rec.output === 'string') return rec.output;
  }
  return JSON.stringify(outputs);
}

/**
 * Per-run charge, whichever key the endpoint used (see #154: agent runs use
 * `total_cost`, but stay defensive about the other published shapes).
 */
export function usageCost(usage: Record<string, unknown> | null | undefined): number {
  if (!usage) return 0;
  const bi = usage.billing_info;
  const candidates = [
    usage.total_cost,
    usage.token_cost,
    bi && typeof bi === 'object'
      ? (bi as Record<string, unknown>).total_cost
      : undefined,
  ];
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c)) return c;
  }
  return 0;
}

export function usageTokens(
  usage: Record<string, unknown> | null | undefined,
): number {
  const v = usage?.total_tokens;
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}
