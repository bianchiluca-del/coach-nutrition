import test from 'node:test';
import assert from 'node:assert/strict';
import { b64urlDecode, b64urlEncode, encryptPayload, isAllowedEndpoint, reminderMessage, vapidAuthorization } from '../proxy-cloudflare-worker/push.js';
import { sendDueReminders } from '../proxy-cloudflare-worker/worker.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// Côté navigateur : on déchiffre comme le ferait le téléphone (RFC 8291).
async function decryptAsBrowser(body, uaKeys, authSecret) {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey));
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaKeys.privateKey, 256));
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(authSecret, secret, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ciphertext));
  assert.equal(plain.at(-1), 2, 'délimiteur du dernier enregistrement');
  return dec.decode(plain.slice(0, -1));
}

async function subscriberKeys() {
  const uaKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  const p256dh = b64urlEncode(await crypto.subtle.exportKey('raw', uaKeys.publicKey));
  return { uaKeys, authSecret, subscription: { endpoint: 'https://web.push.apple.com/abc', p256dh, auth: b64urlEncode(authSecret) } };
}

async function vapidEnv() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    pair,
    env: {
      VAPID_PUBLIC_KEY: b64urlEncode(await crypto.subtle.exportKey('raw', pair.publicKey)),
      VAPID_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)),
      VAPID_SUBJECT: 'mailto:test@example.com',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
    },
  };
}

test('le message chiffré est lisible par le téléphone abonné (RFC 8291)', async () => {
  const { uaKeys, authSecret, subscription } = await subscriberKeys();
  const message = JSON.stringify(reminderMessage('evening', 4));
  const body = await encryptPayload(subscription, message);
  assert.equal(await decryptAsBrowser(body, uaKeys, authSecret), message);
});

test('le jeton VAPID est signé ES256 et vise le bon service push', async () => {
  const { pair, env } = await vapidEnv();
  const header = await vapidAuthorization('https://web.push.apple.com/abc', env, 1_800_000_000);
  const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, env.VAPID_PUBLIC_KEY);
  const [h, c, sig] = token.split('.');
  assert.equal(JSON.parse(dec.decode(b64urlDecode(c))).aud, 'https://web.push.apple.com');
  const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, b64urlDecode(sig), enc.encode(`${h}.${c}`));
  assert.equal(valid, true);
});

test('les notifications ne contiennent ni calories ni poids, et ne culpabilisent pas', () => {
  for (const message of [reminderMessage('evening', 0), reminderMessage('evening', 12), reminderMessage('morning'), reminderMessage('test')]) {
    const text = `${message.title} ${message.body}`;
    assert.doesNotMatch(text, /kcal|calorie|kg|perdu|raté|échoué|honte|dommage/i);
  }
  assert.match(reminderMessage('evening', 12).title, /12 jours/);
});

test('seuls les services push connus sont contactés', () => {
  assert.equal(isAllowedEndpoint('https://web.push.apple.com/x'), true);
  assert.equal(isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x'), true);
  assert.equal(isAllowedEndpoint('https://evil.example.com/x'), false);
  assert.equal(isAllowedEndpoint('http://web.push.apple.com/x'), false);
});

test('la tâche planifiée envoie les rappels dus et retire les abonnements révoqués', async () => {
  const { env } = await vapidEnv();
  const a = await subscriberKeys();
  const b = await subscriberKeys();
  b.subscription.endpoint = 'https://fcm.googleapis.com/fcm/send/gone';
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body });
    if (String(url).includes('/rpc/push_claim_due')) {
      return new Response(JSON.stringify([
        { id: '1', kind: 'evening', streak: 3, ...a.subscription },
        { id: '2', kind: 'morning', streak: 0, ...b.subscription },
      ]), { status: 200 });
    }
    if (String(url).includes('/rpc/push_remove_endpoint')) return new Response('null', { status: 200 });
    if (String(url).includes('gone')) return new Response('', { status: 410 });
    return new Response('', { status: 201 });
  };
  try {
    const stats = await sendDueReminders(env, new Date('2026-12-06T00:40:00Z'));
    assert.deepEqual(stats, { sent: 1, removed: 1, failed: 0 });
    const removal = calls.find(call => call.url.includes('push_remove_endpoint'));
    assert.match(removal.body, /gone/);
    const delivered = calls.find(call => call.url.startsWith('https://web.push.apple.com'));
    const payload = JSON.parse(await decryptAsBrowser(new Uint8Array(delivered.body), a.uaKeys, a.authSecret));
    assert.match(payload.title, /3 jours/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
