import { test, expect } from '@playwright/test';

import {
  BATCH_CHUNK_SIZE,
  MAX_TASKS,
  chunkTasks,
  extractOutputText,
  parseTaskFile,
  parseTaskText,
  usageCost,
  usageTokens,
} from '../../lib/batch/parse';

// Pure-function tests for the /batch page's task parsing and result shaping.
// Run without booting the dev server: `pnpm test:unit`.

test.describe('parseTaskText', () => {
  test('one task per non-empty line, trimmed', () => {
    const { tasks, warnings } = parseTaskText('  a  \n\nb\r\n c\n');
    expect(tasks).toEqual(['a', 'b', 'c']);
    expect(warnings).toEqual([]);
  });

  test(`caps at ${MAX_TASKS} with a warning`, () => {
    const { tasks, warnings } = parseTaskText(
      Array.from({ length: MAX_TASKS + 5 }, (_, i) => `t${i}`).join('\n'),
    );
    expect(tasks.length).toBe(MAX_TASKS);
    expect(warnings.some((w) => w.includes('capped'))).toBe(true);
  });
});

test.describe('parseTaskFile', () => {
  test('JSON array of strings', () => {
    const { tasks } = parseTaskFile('t.json', '["a", " b ", ""]');
    expect(tasks).toEqual(['a', 'b']);
  });

  test('JSON array of { task } objects, bad rows warned', () => {
    const { tasks, warnings } = parseTaskFile(
      't.json',
      '[{"task":"a"}, {"nope":1}, {"task":"b"}]',
    );
    expect(tasks).toEqual(['a', 'b']);
    expect(warnings.length).toBe(1);
  });

  test('invalid JSON reports instead of throwing', () => {
    const { tasks, warnings } = parseTaskFile('t.json', '{oops');
    expect(tasks).toEqual([]);
    expect(warnings[0]).toContain('not valid JSON');
  });

  test('CSV takes the first column and skips a task header', () => {
    const { tasks } = parseTaskFile(
      't.csv',
      'task,notes\n"has, comma",x\nplain,y\n"quote ""q""",z\n',
    );
    expect(tasks).toEqual(['has, comma', 'plain', 'quote "q"']);
  });

  test('CSV quoted newline stays inside one task', () => {
    const { tasks } = parseTaskFile('t.csv', '"line1\nline2",x\nnext,y\n');
    expect(tasks).toEqual(['line1\nline2', 'next']);
  });

  test('unknown extension treated as plain lines', () => {
    const { tasks } = parseTaskFile('t.txt', 'a\nb');
    expect(tasks).toEqual(['a', 'b']);
  });
});

test.describe('chunkTasks', () => {
  test(`splits into chunks of ${BATCH_CHUNK_SIZE}`, () => {
    const chunks = chunkTasks(Array.from({ length: 120 }, (_, i) => i));
    expect(chunks.map((c) => c.length)).toEqual([50, 50, 20]);
  });

  test('empty input gives no chunks', () => {
    expect(chunkTasks([])).toEqual([]);
  });
});

test.describe('result shaping', () => {
  test('extractOutputText handles strings, arrays, and objects', () => {
    expect(extractOutputText('hi')).toBe('hi');
    expect(extractOutputText([{ content: 'a' }, 'b'])).toBe('a\n\nb');
    expect(extractOutputText({ output: 'o' })).toBe('o');
    expect(extractOutputText(null)).toBe('');
    expect(extractOutputText({ k: 1 })).toBe('{"k":1}');
  });

  test('usageCost reads all three published cost shapes', () => {
    expect(usageCost({ total_cost: 0.01 })).toBe(0.01);
    expect(usageCost({ token_cost: 0.02 })).toBe(0.02);
    expect(usageCost({ billing_info: { total_cost: 0.03 } })).toBe(0.03);
    expect(usageCost({})).toBe(0);
    expect(usageCost(null)).toBe(0);
  });

  test('usageTokens tolerates missing usage', () => {
    expect(usageTokens({ total_tokens: 12 })).toBe(12);
    expect(usageTokens(undefined)).toBe(0);
  });
});
