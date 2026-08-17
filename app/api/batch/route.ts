import { NextRequest, NextResponse } from 'next/server';
import SwarmsAPIClient from '@/lib/api/swarms-client';
import { resolveApiKey } from '@/lib/api/server-api-key';
import { jsonErrorFromUnknown } from '@/lib/api/errors';
import { BATCH_CHUNK_SIZE } from '@/lib/batch/parse';
import type { AgentConfig } from '@/types/agent';

export const runtime = 'nodejs';

const NO_STORE = 'private, no-store';

interface BatchBody {
  agent_config?: AgentConfig;
  tasks?: unknown;
}

/**
 * Run one agent configuration over a chunk of tasks via the upstream
 * `/v1/agent/batch/completions` endpoint (premium-only upstream; its rejection
 * is passed through). The client sends chunks of at most BATCH_CHUNK_SIZE
 * tasks — the upstream maxItems — and this route enforces it again.
 *
 * The upstream response is a wrapper (batch_id / results / execution_time);
 * `results` is normalized to an array aligned with the submitted task order.
 */
export async function POST(request: NextRequest) {
  try {
    const apiKey = await resolveApiKey();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'No Swarms API key found. Sign in or create one in your Swarms account.',
        },
        { status: 401, headers: { 'Cache-Control': NO_STORE } },
      );
    }

    let body: BatchBody;
    try {
      body = (await request.json()) as BatchBody;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON in request body' },
        { status: 400, headers: { 'Cache-Control': NO_STORE } },
      );
    }

    if (
      !body.agent_config ||
      typeof body.agent_config !== 'object' ||
      typeof body.agent_config.model_name !== 'string' ||
      !body.agent_config.model_name.trim()
    ) {
      return NextResponse.json(
        { error: 'agent_config with a model_name is required.' },
        { status: 400, headers: { 'Cache-Control': NO_STORE } },
      );
    }

    const tasks = Array.isArray(body.tasks)
      ? body.tasks.filter(
          (t): t is string => typeof t === 'string' && t.trim().length > 0,
        )
      : [];
    if (tasks.length === 0) {
      return NextResponse.json(
        { error: 'tasks must be a non-empty array of strings.' },
        { status: 400, headers: { 'Cache-Control': NO_STORE } },
      );
    }
    if (tasks.length > BATCH_CHUNK_SIZE) {
      return NextResponse.json(
        {
          error: `At most ${BATCH_CHUNK_SIZE} tasks per request (the upstream batch limit). Chunk the list client-side.`,
        },
        { status: 400, headers: { 'Cache-Control': NO_STORE } },
      );
    }

    const client = new SwarmsAPIClient(apiKey, process.env.SWARMS_API_BASE_URL);
    const started = Date.now();
    const data = await client.executeBatch(
      tasks.map((task) => ({ agent_config: body.agent_config!, task })),
    );

    // Normalize: wrapper.results should be an array aligned with the request
    // order; stay defensive in case the upstream ever returns a bare array.
    const results = Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data)
        ? (data as unknown[])
        : [];

    return NextResponse.json(
      {
        batch_id: data?.batch_id ?? null,
        execution_time:
          typeof data?.execution_time === 'number'
            ? data.execution_time
            : (Date.now() - started) / 1000,
        results,
      },
      { headers: { 'Cache-Control': NO_STORE } },
    );
  } catch (error) {
    return jsonErrorFromUnknown('api/batch', error);
  }
}
