// supabase/functions/send-push/index.ts
//
// يبعت push (FCM HTTP v1) لكل صف pending في push_outbox.
// يدعم طريقتين للمصادقة مع Google OAuth2:
//   1) FIREBASE_SERVICE_ACCOUNT (JSON private key)
//   2) FIREBASE_OAUTH (JSON يحتوي على client_id, client_secret, refresh_token, project_id)

import { createClient } from '@supabase/supabase-js';

const MAX_ATTEMPTS = 5;
const MAX_AGE_MS = 60 * 60 * 1000; // ساعة
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
type OAuthCredentials = { client_id: string; client_secret: string; refresh_token: string; project_id?: string };
type PushMessage = {
  title: string;
  body: string;
  channel: string;
  data: Record<string, string>;
};
type Payload = PushMessage & { ok: true } | { ok: false; reason: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

const pemToDer = (pem: string) => {
  const clean = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const raw = atob(clean);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
};

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getFcmAccessTokenFromSA(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const unsigned =
    b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))) + '.' +
    b64url(enc.encode(JSON.stringify({
      iss: sa.client_email,
      scope: FCM_SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })));

  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned)),
  );

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error(`oauth_sa_failed_${res.status}`);
  const data = await res.json();
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

async function getFcmAccessTokenFromOAuth(oauth: OAuthCredentials): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: oauth.client_id,
      client_secret: oauth.client_secret,
      refresh_token: oauth.refresh_token,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`oauth_refresh_failed_${res.status}: ${errText}`);
  }
  const data = await res.json();
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

type SendResult = { ok: true } | { ok: false; dead: boolean; error: string };

async function sendToToken(accessToken: string, projectId: string, token: string, m: PushMessage): Promise<SendResult> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: m.title, body: m.body },
        data: m.data,
        android: {
          priority: 'HIGH',
          notification: { channel_id: m.channel, tag: m.data.type },
        },
      },
    }),
  });
  if (res.ok) return { ok: true };

  const text = await res.text();
  const dead = res.status === 404 || text.includes('UNREGISTERED');
  return { ok: false, dead, error: `fcm_${res.status}: ${text.slice(0, 300)}` };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { data: expected, error: secretErr } = await supabase.rpc('push_hook_secret');
  if (secretErr || !expected || req.headers.get('x-push-secret') !== expected) {
    return json({ error: 'unauthorized' }, 401);
  }

  const oauthRaw = Deno.env.get('FIREBASE_OAUTH');
  const saRaw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');

  if (!oauthRaw && !saRaw) return json({ ok: false, reason: 'fcm_not_configured' }, 503);

  let projectId = 'mesori';
  let accessToken: string | null = null;
  let configError: string | null = null;

  try {
    if (oauthRaw) {
      const oauth: OAuthCredentials = JSON.parse(oauthRaw);
      projectId = oauth.project_id || 'mesori';
      accessToken = await getFcmAccessTokenFromOAuth(oauth);
    } else if (saRaw) {
      const sa: ServiceAccount = JSON.parse(saRaw);
      projectId = sa.project_id;
      accessToken = await getFcmAccessTokenFromSA(sa);
    }
  } catch (e) {
    configError = String(e);
  }

  if (configError || !accessToken) {
    return json({ ok: false, reason: 'fcm_auth_failed', error: configError }, 500);
  }

  const body = await req.json().catch(() => ({} as Record<string, unknown>));

  let query = supabase
    .from('push_outbox')
    .select('id, user_id, attempts, created_at')
    .eq('status', 'pending')
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(100);
  if (typeof body.outbox_id === 'number') query = query.eq('id', body.outbox_id);

  const { data: rows, error: rowsErr } = await query;
  if (rowsErr) return json({ ok: false, reason: 'outbox_read_failed', error: rowsErr.message, code: rowsErr.code }, 500);

  const summary = { sent: 0, failed: 0, skipped: 0, tokens_removed: 0 };

  for (const row of rows ?? []) {
    const markOutbox = (patch: Record<string, unknown>) =>
      supabase.from('push_outbox').update(patch).eq('id', row.id);

    if (Date.now() - new Date(row.created_at).getTime() > MAX_AGE_MS) {
      await markOutbox({ status: 'skipped', last_error: 'expired' });
      summary.skipped++;
      continue;
    }

    const { data: payload, error: payloadErr } = await supabase
      .rpc('build_push_payload', { p_outbox_id: row.id });
    if (payloadErr) {
      await markOutbox({ attempts: row.attempts + 1, last_error: payloadErr.message.slice(0, 300) });
      summary.failed++;
      continue;
    }
    const p = payload as Payload;
    if (!p.ok) {
      await markOutbox({ status: 'skipped', last_error: p.reason });
      summary.skipped++;
      continue;
    }

    const { data: tokens } = await supabase
      .from('device_tokens')
      .select('token')
      .eq('user_id', row.user_id);
    if (!tokens?.length) {
      await markOutbox({ status: 'skipped', last_error: 'no_device' });
      summary.skipped++;
      continue;
    }

    const msg: PushMessage = { title: p.title, body: p.body, channel: p.channel, data: p.data };

    let delivered = 0;
    let lastError: string | null = null;
    for (const t of tokens) {
      const r = await sendToToken(accessToken, projectId, t.token, msg);
      if (r.ok) {
        delivered++;
      } else {
        lastError = r.error;
        if (r.dead) {
          await supabase.from('device_tokens').delete().eq('token', t.token);
          summary.tokens_removed++;
        }
      }
    }

    if (delivered > 0) {
      await markOutbox({ status: 'sent', sent_at: new Date().toISOString(), last_error: null });
      summary.sent++;
    } else {
      const attempts = row.attempts + 1;
      await markOutbox({
        attempts,
        last_error: lastError,
        status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
      });
      summary.failed++;
    }
  }

  return json({ ok: true, processed: rows?.length ?? 0, ...summary });
});
