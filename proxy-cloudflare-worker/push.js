// Envoi de notifications Web Push depuis le Worker, sans dépendance :
//  - VAPID (RFC 8292) : jeton ES256 signé avec la clé privée du Worker ;
//  - chiffrement du message (RFC 8291, « aes128gcm ») avec WebCrypto.
// Secrets attendus : VAPID_PUBLIC_KEY (base64url, 65 octets), VAPID_PRIVATE_JWK (JSON),
// VAPID_SUBJECT (mailto:…). Aucun contenu santé n'est envoyé dans une notification.

const encoder = new TextEncoder();

export const b64urlEncode = bytes => {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const b64urlDecode = text => {
  const normalized = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized + '='.repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
};

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// Chiffre le message pour un abonnement (un seul enregistrement, délimiteur 0x02).
export async function encryptPayload({ p256dh, auth }, plaintext, { salt = crypto.getRandomValues(new Uint8Array(16)), serverKeys } = {}) {
  const uaPublic = b64urlDecode(p256dh);
  const authSecret = b64urlDecode(auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error('Abonnement push invalide');
  const keys = serverKeys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, keys.privateKey, 256));

  const keyInfo = concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const padded = concat(encoder.encode(plaintext), new Uint8Array([2]));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));

  const recordSize = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, recordSize, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}

// Jeton VAPID (JWT ES256) pour le service push du navigateur (Apple, Google, Mozilla).
export async function vapidAuthorization(endpoint, env, now = Math.floor(Date.now() / 1000)) {
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) throw new Error('Clés VAPID manquantes');
  const jwk = typeof env.VAPID_PRIVATE_JWK === 'string' ? JSON.parse(env.VAPID_PRIVATE_JWK) : env.VAPID_PRIVATE_JWK;
  const key = await crypto.subtle.importKey('jwk', { ...jwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = b64urlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(encoder.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: now + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:bianchi.luca@outlook.com',
  })));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64urlEncode(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

// Services push connus : on n'envoie jamais ailleurs (pas de requête vers une URL arbitraire).
const PUSH_HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export const isAllowedEndpoint = endpoint => {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.some(pattern => pattern.test(url.hostname));
  } catch {
    return false;
  }
};

export async function sendPush(subscription, message, env) {
  if (!isAllowedEndpoint(subscription.endpoint)) return { ok: false, gone: true, status: 0 };
  const body = await encryptPayload(subscription, JSON.stringify(message));
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint, env),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '14400',
      Urgency: 'normal',
    },
    body,
  });
  return { ok: response.ok, gone: response.status === 404 || response.status === 410, status: response.status };
}

// Textes : bienveillants, jamais culpabilisants, aucun chiffre de calories ni de poids.
export function reminderMessage(kind, streak = 0) {
  if (kind === 'morning') {
    return { title: 'Pesée du matin ⚖️', body: 'Au réveil, à jeun, après les toilettes. Note-la dans Mesures, si ce n’est pas déjà fait.', url: './?section=mesures', tag: 'morning-weigh' };
  }
  if (kind === 'test') {
    return { title: 'Coucou, c’est Pépine 🌱', body: 'Les rappels fonctionnent. À ce soir !', url: './', tag: 'test' };
  }
  if (streak > 0) {
    return { title: `🔥 Ta série de ${streak} jour${streak > 1 ? 's' : ''} t’attend`, body: 'Coche ton premier aliment du jour, même un seul suffit. Pépine s’occupe du reste.', url: './', tag: 'evening-streak' };
  }
  return { title: 'Pépine t’attend 🌱', body: 'Note ce que tu as mangé aujourd’hui : même un seul repas compte.', url: './', tag: 'evening-streak' };
}
