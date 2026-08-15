import { test, expect } from '@playwright/test';

/**
 * Validate that /api/* routes reject malformed input BEFORE calling
 * upstream. We pass a stub x-api-key so the auth gate lets us through,
 * then assert the route returns 4xx without ever hitting the real API.
 */
const STUB_KEY = 'test-key-not-real';

test.describe('API input validation', () => {
  test('POST /api/agents with empty body returns 400', async ({ request }) => {
    const res = await request.post('/api/agents', {
      headers: { 'x-api-key': STUB_KEY, 'Content-Type': 'application/json' },
      data: {},
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/agent_config|task|required/i);
  });

  test('POST /api/agents with task but no agent_config returns 400', async ({
    request,
  }) => {
    const res = await request.post('/api/agents', {
      headers: { 'x-api-key': STUB_KEY, 'Content-Type': 'application/json' },
      data: { task: 'do something' },
    });
    expect(res.status()).toBe(400);
  });

  test('POST /api/agents with non-JSON body returns 400', async ({
    request,
  }) => {
    const res = await request.post('/api/agents', {
      headers: { 'x-api-key': STUB_KEY, 'Content-Type': 'application/json' },
      data: 'not json' as unknown as object,
    });
    // Either the JSON parser hits an error (400) or the body is the
    // string-coerced version — both are explicit failures, not 500.
    expect([400, 422]).toContain(res.status());
  });

  test('POST /api/prompt-generator without goal returns 400', async ({
    request,
  }) => {
    const res = await request.post('/api/prompt-generator', {
      headers: { 'x-api-key': STUB_KEY, 'Content-Type': 'application/json' },
      data: { domain: 'health' },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/goal|required/i);
  });

  test('POST /api/prompt-generator with empty goal returns 400', async ({
    request,
  }) => {
    const res = await request.post('/api/prompt-generator', {
      headers: { 'x-api-key': STUB_KEY, 'Content-Type': 'application/json' },
      data: { goal: '   ' },
    });
    expect(res.status()).toBe(400);
  });
});

/**
 * Non-positive agent numbers must not reach the API.
 *
 * `parseInt(v) || fallback` reads as a guard but is not one: `0` and `NaN`
 * are falsy and take the fallback, while `-5` is truthy and passes through.
 * `min` on `<input type="number">` only drives validity styling and the
 * steppers. A non-positive `max_loops` runs zero iterations server-side and
 * is still billed the per-agent fee.
 */
import { clamp01, positiveInt } from '../../lib/swarms/types';

test.describe('positive integer coercion', () => {
  test('negatives and zero fall back; valid numbers pass', () => {
    expect(positiveInt('-5', 1)).toBe(1);
    expect(positiveInt('-1', 1)).toBe(1);
    expect(positiveInt('0', 1)).toBe(1);
    expect(positiveInt('', 1)).toBe(1);
    expect(positiveInt('abc', 8192)).toBe(8192);

    expect(positiveInt('3', 1)).toBe(3);
    expect(positiveInt('16000', 8192)).toBe(16000);
  });

  test('the old expression is what let negatives through', () => {
    // Pinning the bug this replaces, so nobody reintroduces the idiom.
    expect(parseInt('-5') || 1).toBe(-5);
    expect(positiveInt('-5', 1)).toBe(1);
  });
});

/**
 * Compare-page agent editor (#142) and the clamp it was missing.
 *
 * `/compare` kept the `parseInt(v) || fallback` idiom that #131 replaced
 * elsewhere, so a typed negative still reached the API from this page — where
 * a non-positive `max_loops` runs zero iterations and is billed anyway.
 */

test.describe('compare editor parameter coercion', () => {
  test('max_loops and max_tokens reject non-positive input', () => {
    expect(positiveInt('-5', 1)).toBe(1);
    expect(positiveInt('0', 1)).toBe(1);
    expect(positiveInt('-100', 8192)).toBe(8192);
    expect(positiveInt('3', 1)).toBe(3);

    // The idiom this replaces is what let them through.
    expect(parseInt('-5') || 1).toBe(-5);
  });

  test('top_p is clamped to 0..1 and an empty field means unset', () => {
    expect(clamp01('0', 1)).toBe(0);     // 0 is a real value, not "falsy"
    expect(clamp01('0.5', 1)).toBe(0.5);
    expect(clamp01('5', 1)).toBe(1);     // out of range
    expect(clamp01('-1', 1)).toBe(0);
    expect(clamp01('', 1)).toBe(1);      // Number("") is 0, not NaN
    expect(clamp01('abc', 1)).toBe(1);

    // parseFloat(v) || fallback gets both ends wrong.
    expect(parseFloat('0') || 1).toBe(1);
    expect(parseFloat('5') || 1).toBe(5);
  });
});
