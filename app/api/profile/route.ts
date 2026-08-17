import { NextRequest, NextResponse } from 'next/server';
import { getAuthedUser } from '@/lib/billing/auth';
import { createAdminClient } from '@/lib/supabase/admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_NAME_LENGTH = 120;
const MAX_AVATAR_URL_LENGTH = 2048;

/**
 * Update the signed-in user's profile details. Exists mainly for wallet
 * sign-ins (Phantom), which start with no email or name at all, and for
 * syncing OAuth provider identity (name/avatar) into public.users.
 *
 * - `full_name` can be set or changed freely.
 * - `avatar_url` can be set or changed freely; must be an https URL.
 * - `email` can only be ADDED to an account that has none (neither in auth
 *   nor in public.users) — changing an existing email is a support action,
 *   since the current one may be verified or used for billing matching.
 */
export async function PATCH(request: NextRequest) {
  const user = await getAuthedUser();
  if (!user) {
    return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: 'Profile updates are not configured on this deployment.' },
      { status: 503 }
    );
  }

  let body: { full_name?: unknown; email?: unknown; avatar_url?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON in request body' }, { status: 400 });
  }

  const updates: { full_name?: string; email?: string; avatar_url?: string } =
    {};

  if (body.full_name !== undefined) {
    if (typeof body.full_name !== 'string' || !body.full_name.trim()) {
      return NextResponse.json({ error: 'Name cannot be empty.' }, { status: 400 });
    }
    if (body.full_name.trim().length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        { error: `Name must be at most ${MAX_NAME_LENGTH} characters.` },
        { status: 400 }
      );
    }
    updates.full_name = body.full_name.trim();
  }

  if (body.avatar_url !== undefined) {
    const url = typeof body.avatar_url === 'string' ? body.avatar_url.trim() : '';
    if (!/^https:\/\/\S+$/.test(url) || url.length > MAX_AVATAR_URL_LENGTH) {
      return NextResponse.json(
        { error: 'Avatar must be an https URL.' },
        { status: 400 }
      );
    }
    updates.avatar_url = url;
  }

  if (body.email !== undefined) {
    if (typeof body.email !== 'string' || !EMAIL_RE.test(body.email.trim())) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    updates.email = body.email.trim().toLowerCase();
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
  }

  try {
    if (updates.email) {
      const { data: row } = await admin
        .from('users')
        .select('email')
        .eq('id', user.id)
        .maybeSingle();

      const authEmail = user.email?.trim().toLowerCase() ?? '';
      const rowEmail = row?.email?.trim().toLowerCase() ?? '';

      // Reject only a *different* address — changing an existing email stays a
      // support action. Re-submitting the same one is allowed so the request
      // can be retried: this writes to two stores, and if the auth write lands
      // while the profile row does not, comparing on presence alone left the
      // account permanently unable to finish the operation it started.
      const conflicting = [authEmail, rowEmail].find(
        (existing) => existing && existing !== updates.email
      );
      if (conflicting) {
        return NextResponse.json(
          {
            error:
              'This account already has an email address. Contact support to change it.',
          },
          { status: 409 }
        );
      }

      // Mirror into auth first — it enforces cross-account uniqueness, so a
      // taken address fails here before we touch the profile row. Skipped when
      // auth already holds this address, which is the retry case.
      const { error: authError } = authEmail
        ? { error: null }
        : await admin.auth.admin.updateUserById(user.id, {
            email: updates.email,
          });
      if (authError) {
        const taken = /already|registered|exists/i.test(authError.message);
        return NextResponse.json(
          {
            error: taken
              ? 'That email address is already in use by another account.'
              : 'Could not save your email. Please try again.',
          },
          { status: taken ? 409 : 500 }
        );
      }
    }

    // Wallet sign-ins may not have a public.users row yet — upsert covers both.
    const { error: rowError } = await admin
      .from('users')
      .upsert({ id: user.id, ...updates }, { onConflict: 'id' });
    if (rowError) {
      console.error('[api/profile] failed to upsert users row', rowError);
      return NextResponse.json(
        { error: 'Could not save your profile. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ updated: updates });
  } catch (error) {
    console.error('[api/profile]', error);
    return NextResponse.json(
      { error: 'Could not save your profile. Please try again.' },
      { status: 500 }
    );
  }
}
