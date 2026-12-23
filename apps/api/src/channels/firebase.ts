import { createPrivateKey, createSign } from 'node:crypto';
import { config } from '../config';

export const ANDROID_PACKAGE = 'com.buildom.app';

/** Not secret: every Firebase app ships these inside its APK. */
export interface FirebaseApp {
  projectId: string;
  appId: string;
  apiKey: string;
  senderId: string;
}
export interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const json = (text: string, what: string): Record<string, any> => {
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object') return v;
  } catch {
    // reported below
  }
  throw new Error(`${what} is not complete. Paste the whole file, from the first { to the last }.`);
};

export function parseGoogleServices(text: string): FirebaseApp {
  const f = json(text, 'google-services.json');
  const client = (f.client ?? []).find((c: any) => c?.client_info?.android_client_info?.package_name === ANDROID_PACKAGE);
  if (!client) throw new Error(`google-services.json has no Android app named ${ANDROID_PACKAGE}. Add one in Firebase and download the file again.`);
  const app = {
    projectId: f.project_info?.project_id,
    senderId: f.project_info?.project_number,
    appId: client.client_info.mobilesdk_app_id,
    apiKey: client.api_key?.[0]?.current_key,
  };
  if (Object.values(app).some((v) => typeof v !== 'string' || !v)) throw new Error('google-services.json is missing some values. Download it from Firebase again.');
  return app;
}

export function parseServiceAccount(text: string): ServiceAccount {
  const f = json(text, 'The service account key');
  if (f.type !== 'service_account' || !f.project_id || !f.client_email || !f.private_key) {
    throw new Error('That is not a service account key. In Firebase, use Service accounts, Generate new private key.');
  }
  try {
    createPrivateKey(f.private_key);
  } catch {
    throw new Error('The private key inside the service account key is damaged. Generate a new one in Firebase.');
  }
  return { projectId: f.project_id, clientEmail: f.client_email, privateKey: f.private_key };
}

let cached: { key: string; token: string; until: number } | null = null;

async function accessToken(a: ServiceAccount): Promise<string> {
  const key = a.clientEmail + a.privateKey;
  if (cached?.key === key && cached.until > Date.now()) return cached.token;
  const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
    iss: a.clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(a.privateKey, 'base64url')}`;
  const res = await fetch(config.googleTokenUrl, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !data.access_token) throw new Error(`Google refused the service account key: ${data.error_description ?? `HTTP ${res.status}`}`);
  cached = { key, token: data.access_token, until: Date.now() + ((data.expires_in ?? 3600) - 300) * 1000 };
  return cached.token;
}

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
  /** A newer notification with the same tag replaces the old one. */
  tag?: string;
}

/** Sends to one phone. `gone` means the app was removed or the token belongs to another project. */
export async function sendPush(a: ServiceAccount, token: string, m: PushMessage): Promise<{ ok: boolean; gone?: boolean; error?: string }> {
  const res = await fetch(`${config.fcmUrl}/v1/projects/${a.projectId}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(a)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: m.title, body: m.body },
        data: m.data,
        android: { priority: 'HIGH', notification: { channel_id: 'default', ...(m.tag ? { tag: m.tag } : {}) } },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return { ok: true };
  const { error } = (await res.json().catch(() => ({}))) as { error?: { message?: string; details?: { errorCode?: string }[] } };
  const code = error?.details?.find((d) => d.errorCode)?.errorCode;
  return { ok: false, gone: code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH', error: error?.message ?? `HTTP ${res.status}` };
}
