// Accès serveur aux fonctions de crédits Supabase (clé secrète côté Worker
// uniquement — jamais dans le client ni dans le dépôt).

export class BillingError extends Error {
  constructor(message, code = 'billing_unavailable') { super(message); this.code = code; }
}

function serviceHeaders(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) { console.error('[billing] SUPABASE_SERVICE_ROLE_KEY manquante'); throw new BillingError('SUPABASE_SERVICE_ROLE_KEY manquante'); }
  const headers = { 'Content-Type': 'application/json', apikey: key };
  // Ancienne clé « service_role » au format JWT : elle doit aussi aller dans Authorization.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

export async function rpc(env, supabaseUrl, name, args) {
  let response;
  try {
    response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: serviceHeaders(env), body: JSON.stringify(args),
    });
  } catch {
    console.error('[billing] Supabase injoignable');
    throw new BillingError('Supabase injoignable');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // Journal serveur (visible avec « wrangler tail ») : jamais de clé ni de donnée utilisateur.
    const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
    const kind = key.startsWith('sb_secret_') ? 'secrète' : key.startsWith('sb_publishable_') ? 'PUBLIABLE (mauvaise clé)' : key.startsWith('eyJ') ? 'ancienne JWT' : 'inconnue';
    console.error(`[billing] RPC ${name} → ${response.status} ${body?.code || ''} ${String(body?.message || '').slice(0, 200)} · type de clé : ${kind}`);
    throw new BillingError(body?.message || `RPC ${name} ${response.status}`);
  }
  return body;
}

// ---------- Stripe ----------

const encoder = new TextEncoder();

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(signature)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Vérifie l'en-tête Stripe-Signature (schéma v1, tolérance 5 minutes).
export async function verifyStripeSignature(rawBody, header, secret, nowSeconds = Math.floor(Date.now() / 1000), tolerance = 300) {
  if (!header || !secret) return false;
  const parts = {};
  const signatures = [];
  for (const piece of header.split(',')) {
    const [key, value] = piece.split('=');
    if (key === 't') parts.t = value;
    if (key === 'v1' && value) signatures.push(value);
  }
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || !signatures.length) return false;
  if (Math.abs(nowSeconds - timestamp) > tolerance) return false;
  const expected = await hmacHex(secret, `${parts.t}.${rawBody}`);
  return signatures.some(signature => safeEqual(signature, expected));
}

export function assertStripeTestMode(env) {
  const key = env.STRIPE_SECRET_KEY || '';
  if (!key) throw new BillingError('STRIPE_SECRET_KEY manquante', 'payments_unavailable');
  const live = key.startsWith('sk_live_') || key.startsWith('rk_live_');
  if (live && env.STRIPE_ALLOW_LIVE !== 'true') {
    throw new BillingError('Clé Stripe live refusée : mode test uniquement', 'payments_unavailable');
  }
}

export async function createCheckoutSession(env, { pack, userId, email, successUrl, cancelUrl }) {
  assertStripeTestMode(env);
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', successUrl);
  form.set('cancel_url', cancelUrl);
  form.set('client_reference_id', userId);
  if (email) form.set('customer_email', email);
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', pack.currency);
  form.set('line_items[0][price_data][unit_amount]', String(pack.amountCents));
  form.set('line_items[0][price_data][product_data][name]', `${pack.credits} crédits IA — prix coûtant`);
  form.set('line_items[0][price_data][product_data][description]', 'Coût OpenAI + frais de paiement Stripe. Aucune marge.');
  form.set('metadata[user_id]', userId);
  form.set('metadata[pack_id]', pack.id);
  form.set('metadata[credits]', String(pack.credits));
  form.set('payment_intent_data[metadata][user_id]', userId);
  form.set('payment_intent_data[metadata][pack_id]', pack.id);
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.url) throw new BillingError(body?.error?.message || 'Stripe a refusé la création du paiement', 'payments_unavailable');
  return body;
}
