import { NextRequest, NextResponse } from 'next/server';
import { SwarmsAPIClient } from '@/lib/api/swarms-client';
import { resolveApiKey } from '@/lib/api/server-api-key';
import { jsonErrorFromUnknown } from '@/lib/api/errors';
import { AutoAgentBuilderInput } from '@/types/api';

function isValidRosterSize(value: unknown): boolean {
  return (
    value === undefined ||
    (typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 100)
  );
}

export async function POST(request: NextRequest) {
  const apiKey = await resolveApiKey();

  if (!apiKey) {
    return NextResponse.json(
      { error: 'No Swarms API key found. Sign in or create one in your Swarms account.' },
      { status: 401 }
    );
  }

  let body: AutoAgentBuilderInput;
  try {
    body = (await request.json()) as AutoAgentBuilderInput;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON in request body' },
      { status: 400 }
    );
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { error: 'Request body must be an AutoAgentBuilderInput object' },
      { status: 400 }
    );
  }

  if (!body.task || !body.task.trim()) {
    return NextResponse.json(
      { error: 'A task is required to generate agents' },
      { status: 400 }
    );
  }

  if (!isValidRosterSize(body.max_agents) || !isValidRosterSize(body.num_agents)) {
    return NextResponse.json(
      { error: 'max_agents and num_agents must be integers between 1 and 100' },
      { status: 400 }
    );
  }

  try {
    const client = new SwarmsAPIClient(
      apiKey,
      process.env.SWARMS_API_BASE_URL
    );
    const result = await client.runAutoAgentBuilder(body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonErrorFromUnknown('api/auto-agent-builder', error);
  }
}
