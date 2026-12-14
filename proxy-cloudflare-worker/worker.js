// Cloudflare Worker — proxy sécurisé Coach Nutrition → OpenAI + crédits IA au prix coûtant.
//
// Secrets (wrangler secret put) : OPENAI_API_KEY, SUPABASE_SERVICE_ROLE_KEY,
//   STRIPE_SECRET_KEY (sk_test_… uniquement), STRIPE_WEBHOOK_SECRET.
// Variables : AI_ENABLED (true/false), GLOBAL_DAILY_LIMIT (50), FREE_POOL_USD (5),
//   FREE_CREDITS_ON_SIGNUP (0), COACH_UNLIMITED_EMAILS, CREDITS_DAILY_ANALYSIS (1),
//   CREDITS_MEAL_REPLACEMENT (4), CREDITS_STRATEGIC_ADJUSTMENT (4), CURRENCY (cad), PACK_PRICES (3,5,10),
//   USD_TO_LOCAL (1.435), ALLOWED_ORIGINS, OPENAI_DAILY_MODEL, OPENAI_COMPLEX_MODEL,
//   OPENAI_FALLBACK_MODEL.
//
// Routes : POST /v1/messages (analyse) · GET /v1/credits/status ·
//   POST /v1/credits/checkout · POST /v1/stripe/webhook (Stripe uniquement) ·
//   POST /v1/sport/notify-coach (Coach Sport : e-mail au coach, secret RESEND_API_KEY).

import { TASK_TYPES, buildInstructions, validateContext, validateUserMessage } from './prompt.js';
import { SPORT_SCHEMA, SPORT_USER_MESSAGE, buildSportInstructions, validateSportContext } from './sport.js';

const ALL_TASK_TYPES = [...TASK_TYPES, 'sport_program'];
import { createCheckoutSession, rpc, verifyStripeSignature } from './billing.js';
import { reminderMessage, sendPush } from './push.js';
import { buildCoachEmail, sendResendEmail } from './sportNotify.js';
import {
  DEFAULT_CURRENCY, DEFAULT_USD_TO_LOCAL, MAX_OUTPUT_TOKENS, buildPacks, callCostUsd, creditValue, parsePackPrices, taskCredits,
} from './pricing.js';

const DEFAULT_ORIGINS = [
  'https://bianchiluca-del.github.io',
  'http://localhost:5173',
];

const DEFAULT_DAILY_MODEL = 'gpt-5.6-luna';
const DEFAULT_COMPLEX_MODEL = 'gpt-5.6-terra';
const DEFAULT_FALLBACK_MODEL = 'gpt-4.1-mini';

// Ces valeurs sont publiques par conception (elles sont également embarquées
// dans le client web). Les garder ici évite qu'une ancienne variable Worker
// casse l'authentification après une rotation de clé Supabase.
const SUPABASE_URL = 'https://hkwmsndqojpeyqmtkblt.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_XTU1ky96KO7Els1xD_DPXg_3wBpA9Ol';

const ANALYSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    headline: { type: 'string' },
    summary: { type: 'string' },
    observations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          severity: { type: 'string', enum: ['alert', 'warning', 'positive', 'info'] },
          title: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['severity', 'title', 'description'],
      },
    },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          type: { type: 'string', enum: ['add_item', 'modify_item', 'remove_item', 'mark_consumed', 'mark_skipped', 'replace_item', 'replace_meal'] },
          meal_id: { type: 'string' },
          item_id: { type: ['string', 'null'] },
          item: {
            anyOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                properties: {
                  name: { type: 'string' }, qty: { type: 'string' },
                  cal: { type: 'number' }, p: { type: 'number' },
                  g: { type: 'number' }, l: { type: 'number' },
                },
                required: ['name', 'qty', 'cal', 'p', 'g', 'l'],
              },
            ],
          },
          replacement_items: {
            anyOf: [
              { type: 'null' },
              {
                type: 'array',
                minItems: 1,
                maxItems: 10,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    name: { type: 'string' }, qty: { type: 'string' },
                    cal: { type: 'number' }, p: { type: 'number' },
                    g: { type: 'number' }, l: { type: 'number' },
                  },
                  required: ['name', 'qty', 'cal', 'p', 'g', 'l'],
                },
              },
            ],
          },
          new_qty: { type: ['string', 'null'] },
          new_cal: { type: ['number', 'null'] },
          new_p: { type: ['number', 'null'] },
          new_g: { type: ['number', 'null'] },
          new_l: { type: ['number', 'null'] },
          impact: {
            anyOf: [
              { type: 'null' },
              {
                type: 'object', additionalProperties: false,
                properties: { cal: { type: 'number' }, p: { type: 'number' }, g: { type: 'number' }, l: { type: 'number' } },
                required: ['cal', 'p', 'g', 'l'],
              },
            ],
          },
          auto_apply: { type: 'boolean' },
          option_group: { type: ['string', 'null'] },
          confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
          reason: { type: 'string' },
        },
        required: ['type', 'meal_id', 'item_id', 'item', 'replacement_items', 'new_qty', 'new_cal', 'new_p', 'new_g', 'new_l', 'impact', 'auto_apply', 'option_group', 'confidence', 'reason'],
      },
    },
    clarifying_question: { type: ['string', 'null'] },
  },
  required: ['headline', 'summary', 'observations', 'actions', 'clarifying_question'],
};

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  const configured = (env.ALLOWED_ORIGINS || '').split(',').map(v => v.trim()).filter(Boolean);
  return [...DEFAULT_ORIGINS, ...configured].includes(origin) ? origin : null;
}

function json(body, status, origin) {
  const headers = { 'Content-Type': 'application/json', 'Vary': 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

const intOr = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const numOr = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function config(env) {
  const usdToLocal = numOr(env.USD_TO_LOCAL, DEFAULT_USD_TO_LOCAL) || DEFAULT_USD_TO_LOCAL;
  const currency = /^[a-z]{3}$/.test(String(env.CURRENCY || '').trim().toLowerCase()) ? env.CURRENCY.trim().toLowerCase() : DEFAULT_CURRENCY;
  return {
    aiEnabled: !['false', '0', 'off', 'no'].includes(String(env.AI_ENABLED ?? 'true').trim().toLowerCase()),
    globalDailyLimit: intOr(env.GLOBAL_DAILY_LIMIT, 50),
    freePoolUsd: numOr(env.FREE_POOL_USD, 5),
    freeCreditsOnSignup: intOr(env.FREE_CREDITS_ON_SIGNUP, 0),
    unlimitedEmails: String(env.COACH_UNLIMITED_EMAILS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean),
    credits: {
      daily_analysis: taskCredits('daily_analysis', { daily_analysis: env.CREDITS_DAILY_ANALYSIS }),
      meal_replacement: taskCredits('meal_replacement', { meal_replacement: env.CREDITS_MEAL_REPLACEMENT }),
      strategic_adjustment: taskCredits('strategic_adjustment', { strategic_adjustment: env.CREDITS_STRATEGIC_ADJUSTMENT }),
      sport_program: taskCredits('sport_program', { sport_program: env.CREDITS_SPORT_PROGRAM }),
    },
    usdToLocal,
    currency,
    packs: buildPacks(parsePackPrices(env.PACK_PRICES), usdToLocal, currency),
    // Interrupteur des achats : fermé tant que PAYMENTS_ENABLED n'est pas « true ».
    paymentsEnabled: String(env.PAYMENTS_ENABLED ?? '').trim().toLowerCase() === 'true'
      && Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
  };
}

async function authenticatedUser(request) {
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: authorization,
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user?.id === 'string' ? user : null;
  } catch {
    return null;
  }
}

const isUnlimited = (user, cfg) => Boolean(user?.email && cfg.unlimitedEmails.includes(String(user.email).toLowerCase()));

async function privacySafeUserId(userId) {
  const bytes = new TextEncoder().encode(`coach-nutrition:${userId}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}

function responseText(payload) {
  if (typeof payload?.output_text === 'string') return payload.output_text;
  for (const output of payload?.output || []) {
    for (const content of output?.content || []) {
      if (content?.type === 'output_text' && typeof content.text === 'string') return content.text;
    }
  }
  return null;
}

function parseAnalysisContent(content) {
  if (typeof content !== 'string' || !content.trim()) throw new Error('empty_analysis');
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const analysis = JSON.parse(cleaned);
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) {
    throw new Error('invalid_analysis_shape');
  }
  return analysis;
}

function responseUsage(payload) {
  return {
    input_tokens: payload?.usage?.input_tokens || 0,
    output_tokens: payload?.usage?.output_tokens || 0,
    cached_input_tokens: payload?.usage?.input_tokens_details?.cached_tokens || 0,
  };
}

function mergeUsage(first, second) {
  return {
    input_tokens: first.input_tokens + second.input_tokens,
    output_tokens: first.output_tokens + second.output_tokens,
    cached_input_tokens: first.cached_input_tokens + second.cached_input_tokens,
  };
}

const usageCost = (model, usage) => callCostUsd(model, usage.input_tokens, usage.output_tokens, usage.cached_input_tokens);

// OpenAI refuse faute de crédit sur le compte de l'app (solde prépayé épuisé).
const isOutOfOpenAICredit = payload => payload?.error?.code === 'insufficient_quota'
  || payload?.error?.type === 'insufficient_quota'
  || payload?.error?.code === 'billing_hard_limit_reached';

async function callOpenAI(env, { model, instructions, userMessage, taskType, safetyIdentifier, recovery = false }) {
  const sport = taskType === 'sport_program';
  const complex = sport || taskType === 'meal_replacement' || taskType === 'strategic_adjustment';
  const maxTokens = sport
    ? (recovery ? MAX_OUTPUT_TOKENS.sportRecovery : MAX_OUTPUT_TOKENS.sport)
    : recovery
      ? (complex ? MAX_OUTPUT_TOKENS.complexRecovery : MAX_OUTPUT_TOKENS.dailyRecovery)
      : (complex ? MAX_OUTPUT_TOKENS.complex : MAX_OUTPUT_TOKENS.daily);
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model,
      instructions,
      input: userMessage,
      max_output_tokens: maxTokens,
      reasoning: { effort: complex ? 'medium' : 'low' },
      text: {
        verbosity: 'low',
        format: sport
          ? { type: 'json_schema', name: 'sport_program', strict: true, schema: SPORT_SCHEMA }
          : { type: 'json_schema', name: 'nutrition_analysis', strict: true, schema: ANALYSIS_SCHEMA },
      },
      store: false,
      safety_identifier: safetyIdentifier,
    }),
  });
  return { response, payload: await response.json().catch(() => ({})) };
}

// Exécute l'analyse (avec modèle de secours + UNE relance de récupération).
// Renvoie { ok, status, body, costUsd } — ne touche jamais aux crédits.
async function runAnalysis(env, { taskType, instructions, userMessage, safetyIdentifier }) {
  const complex = taskType === 'sport_program' || taskType === 'meal_replacement' || taskType === 'strategic_adjustment';
  const fallbackModel = env.OPENAI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  let model = complex
    ? (env.OPENAI_COMPLEX_MODEL?.trim() || DEFAULT_COMPLEX_MODEL)
    : (env.OPENAI_DAILY_MODEL?.trim() || DEFAULT_DAILY_MODEL);
  let costUsd = 0;

  let { response, payload } = await callOpenAI(env, { model, instructions, userMessage, taskType, safetyIdentifier });
  const unavailable = response.status === 404
    || payload?.error?.code === 'model_not_found'
    || payload?.error?.code === 'unsupported_model';
  if (!response.ok && unavailable) {
    model = fallbackModel;
    ({ response, payload } = await callOpenAI(env, { model, instructions, userMessage, taskType, safetyIdentifier }));
  }

  if (!response.ok) {
    if (isOutOfOpenAICredit(payload)) {
      return { ok: false, status: 503, costUsd, body: { error: 'OpenAI credit exhausted', code: 'openai_no_credit', retryable: false } };
    }
    if (response.status === 429) {
      return { ok: false, status: 429, costUsd, body: { error: 'AI rate limit reached', code: 'ai_rate_limited', retryable: true } };
    }
    return { ok: false, status: 502, costUsd, body: { error: 'OpenAI request failed', code: 'ai_upstream_error', retryable: true } };
  }

  let usage = responseUsage(payload);
  costUsd += usageCost(payload.model || model, usage);
  let analysis;
  let recovered = false;
  try {
    analysis = parseAnalysisContent(responseText(payload));
  } catch {
    // Réponse structurée exceptionnellement tronquée : UNE seule relance,
    // côté serveur, jamais de boucle. Elle est comprise dans le prix du crédit.
    recovered = true;
    const recoveryInstructions = `${instructions}\n\nRÉCUPÉRATION TECHNIQUE : la tentative précédente n'était pas exploitable. Génère à nouveau la réponse complète et respecte strictement le schéma JSON, sans texte autour.`;
    const recovery = await callOpenAI(env, {
      model: fallbackModel, instructions: recoveryInstructions, userMessage, taskType, safetyIdentifier, recovery: true,
    });
    const recoveryUsage = responseUsage(recovery.payload);
    usage = mergeUsage(usage, recoveryUsage);
    costUsd += usageCost(recovery.payload?.model || fallbackModel, recoveryUsage);

    if (!recovery.response.ok) {
      if (isOutOfOpenAICredit(recovery.payload)) {
        return { ok: false, status: 503, costUsd, body: { error: 'OpenAI credit exhausted', code: 'openai_no_credit', retryable: false } };
      }
      const status = recovery.response.status === 429 ? 429 : 502;
      return {
        ok: false, status, costUsd,
        body: {
          error: status === 429 ? 'AI rate limit reached' : 'AI response recovery failed',
          code: status === 429 ? 'ai_rate_limited' : 'ai_recovery_failed',
          retryable: true,
        },
      };
    }
    try {
      analysis = parseAnalysisContent(responseText(recovery.payload));
      payload = recovery.payload;
      model = fallbackModel;
    } catch {
      return { ok: false, status: 502, costUsd, body: { error: 'AI response recovery failed', code: 'invalid_ai_json', retryable: true } };
    }
  }

  return { ok: true, status: 200, costUsd, body: { analysis, model: payload.model || model, usage, recovered } };
}

const BILLING_DOWN = { error: 'Billing unavailable', code: 'billing_unavailable', retryable: true };

async function handleAnalysis(request, env, origin, cfg) {
  if (!cfg.aiEnabled) return json({ error: 'AI disabled', code: 'ai_disabled', retryable: false }, 503, origin);
  if (!env.OPENAI_API_KEY) return json({ error: 'Server configuration missing' }, 500, origin);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: 'Unauthorized' }, 401, origin);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 60000) return json({ error: 'Request too large', code: 'request_too_large' }, 413, origin);
    body = JSON.parse(raw);
    if (raw.length > 24000 && body?.taskType !== 'sport_program') return json({ error: 'Request too large', code: 'request_too_large' }, 413, origin);
  } catch {
    return json({ error: 'Invalid request', code: 'invalid_request' }, 400, origin);
  }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request', code: 'invalid_request' }, 400, origin);
  // Plus aucune instruction libre venant du navigateur.
  if ('systemPrompt' in body || 'instructions' in body) {
    return json({ error: 'Free prompts are not accepted', code: 'free_prompt_rejected' }, 400, origin);
  }
  const taskType = body.taskType || 'daily_analysis';
  if (!ALL_TASK_TYPES.includes(taskType)) return json({ error: 'Invalid task type', code: 'invalid_task_type' }, 400, origin);

  let instructions;
  let userMessage;
  try {
    if (taskType === 'sport_program') {
      instructions = buildSportInstructions(validateSportContext(body.context));
      userMessage = SPORT_USER_MESSAGE;
    } else {
    const context = validateContext(body.context);
    const question = body.userQuestion ? validateUserMessage(body.userQuestion) : null;
    instructions = buildInstructions(context, question);
    userMessage = question || 'Analyse et propose les ajustements nécessaires pour atteindre les cibles.';
    }
  } catch (error) {
    return json({ error: error.message || 'Invalid context', code: 'invalid_context' }, 400, origin);
  }

  // 1) Réserve / débit AVANT l'appel OpenAI.
  let reservation;
  try {
    reservation = await rpc(env, SUPABASE_URL, 'ai_begin_request', {
      p_user_id: user.id,
      p_task_type: taskType,
      p_credits: cfg.credits[taskType],
      p_unlimited: isUnlimited(user, cfg),
      p_global_daily_limit: cfg.globalDailyLimit,
      p_free_pool_usd: cfg.freePoolUsd,
      p_time_zone: 'Europe/Zurich',
      p_signup_credits: cfg.freeCreditsOnSignup,
    });
  } catch {
    return json(BILLING_DOWN, 503, origin);
  }
  if (!reservation?.ok) {
    if (reservation?.code === 'no_credits') {
      return json({ error: 'Not enough credits', code: 'no_credits', balance: reservation.balance ?? 0, required: reservation.required, retryable: false }, 402, origin);
    }
    if (reservation?.code === 'global_quota_reached') {
      return json({ error: 'Global daily quota reached', code: 'global_quota_reached', retryable: false }, 429, origin);
    }
    return json(BILLING_DOWN, 503, origin);
  }

  // 2) Appel OpenAI. 3) Clôture : coût réel enregistré, remboursement si échec.
  let result;
  try {
    const safetyIdentifier = await privacySafeUserId(user.id);
    result = await runAnalysis(env, { taskType, instructions, userMessage, safetyIdentifier });
  } catch {
    result = { ok: false, status: 500, costUsd: 0, body: { error: 'Unexpected server error', code: 'ai_upstream_error', retryable: true } };
  }

  let finish = null;
  try {
    finish = await rpc(env, SUPABASE_URL, 'ai_finish_request', {
      p_request_id: reservation.request_id, p_success: result.ok, p_cost_usd: Number(result.costUsd.toFixed(6)),
    });
  } catch {
    // Si la clôture échoue, la requête « en cours » sera remboursée
    // automatiquement après 15 minutes par ai_begin_request.
  }

  const billing = {
    mode: reservation.billing,
    charged: result.ok ? reservation.charged : 0,
    refunded: !result.ok && reservation.charged > 0,
    balance: finish?.balance ?? reservation.balance ?? null,
  };
  return json({ ...result.body, billing }, result.status, origin);
}

async function handleStatus(request, env, origin, cfg) {
  const user = await authenticatedUser(request);
  if (!user) return json({ error: 'Unauthorized' }, 401, origin);
  let status;
  try {
    status = await rpc(env, SUPABASE_URL, 'ai_credit_status', {
      p_user_id: user.id, p_unlimited: isUnlimited(user, cfg), p_free_pool_usd: cfg.freePoolUsd,
    });
  } catch {
    return json(BILLING_DOWN, 503, origin);
  }
  const spent = Number(status.free_pool_spent_usd) || 0;
  return json({
    aiEnabled: cfg.aiEnabled,
    balance: status.balance ?? 0,
    unlimited: Boolean(status.unlimited),
    freePool: { active: spent < cfg.freePoolUsd, spentUsd: Math.round(spent * 100) / 100, limitUsd: cfg.freePoolUsd },
    costs: cfg.credits,
    currency: cfg.currency,
    creditValue: Number(creditValue(cfg.usdToLocal).toFixed(4)),
    packs: cfg.packs,
    paymentsEnabled: cfg.paymentsEnabled,
    testMode: !String(env.STRIPE_SECRET_KEY || '').startsWith('sk_live_'),
  }, 200, origin);
}

// Chemin de retour : uniquement un chemin relatif simple sur l'origine autorisée.
const safeReturnPath = value => (typeof value === 'string' && /^\/[A-Za-z0-9_\-./]{0,120}$/.test(value) && !value.includes('..') ? value : '/');

async function handleCheckout(request, env, origin, cfg) {
  const user = await authenticatedUser(request);
  if (!user) return json({ error: 'Unauthorized' }, 401, origin);
  if (!cfg.paymentsEnabled) return json({ error: 'Payments closed', code: 'payments_unavailable' }, 503, origin);
  let body = {};
  try { body = JSON.parse(await request.text() || '{}'); } catch { /* corps vide */ }
  const pack = cfg.packs.find(candidate => candidate.id === body.packId);
  if (!pack) return json({ error: 'Unknown pack', code: 'invalid_pack' }, 400, origin);
  const base = `${origin}${safeReturnPath(body.returnPath)}`;
  try {
    const session = await createCheckoutSession(env, {
      pack,
      userId: user.id,
      email: user.email,
      successUrl: `${base}?credits=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${base}?credits=cancel`,
    });
    return json({ url: session.url }, 200, origin);
  } catch (error) {
    return json({ error: error.message, code: error.code || 'payments_unavailable' }, 503, origin);
  }
}

// Webhook Stripe : SEULE voie qui ajoute des crédits. Signature vérifiée,
// montant recontrôlé, idempotent (événement + session).
async function handleStripeWebhook(request, env, cfg) {
  const raw = await request.text();
  const valid = await verifyStripeSignature(raw, request.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET);
  if (!valid) return new Response('invalid signature', { status: 400 });
  // Achats fermés : aucun crédit ajouté, même pour une page de paiement ouverte avant la fermeture.
  if (!cfg.paymentsEnabled) return new Response('payments closed', { status: 200 });
  let event;
  try { event = JSON.parse(raw); } catch { return new Response('invalid payload', { status: 400 }); }

  const handled = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
  if (!handled.includes(event?.type)) return new Response('ignored', { status: 200 });
  const session = event.data?.object || {};
  if (session.payment_status !== 'paid') return new Response('not paid yet', { status: 200 });

  const userId = session.metadata?.user_id || session.client_reference_id;
  const pack = cfg.packs.find(candidate => candidate.id === session.metadata?.pack_id);
  if (!userId || !pack || session.amount_total !== pack.amountCents || String(session.currency).toLowerCase() !== pack.currency) {
    return new Response('pack mismatch', { status: 200 });
  }
  try {
    await rpc(env, SUPABASE_URL, 'credits_apply_purchase', {
      p_event_id: event.id,
      p_session_id: session.id,
      p_user_id: userId,
      p_credits: pack.credits,
      p_amount_cents: session.amount_total,
      p_currency: pack.currency,
    });
  } catch {
    // 500 → Stripe renverra l'événement plus tard (l'idempotence évite tout doublon).
    return new Response('retry later', { status: 500 });
  }
  return new Response('ok', { status: 200 });
}

// ---------- Rappels push ----------

// Tâche planifiée (toutes les 15 min) : rappels du soir et pesées du matin.
export async function sendDueReminders(env, now = new Date()) {
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) { console.error('[push] clés VAPID manquantes'); return { sent: 0, removed: 0, failed: 0 }; }
  const due = await rpc(env, SUPABASE_URL, 'push_claim_due', { p_now: now.toISOString() });
  const stats = { sent: 0, removed: 0, failed: 0 };
  const rows = Array.isArray(due) ? due : [];
  for (let start = 0; start < rows.length; start += 20) {
    const batch = rows.slice(start, start + 20);
    const results = await Promise.allSettled(batch.map(row => sendPush(row, reminderMessage(row.kind, row.streak), env)));
    for (let index = 0; index < results.length; index += 1) {
      const result = results[index];
      if (result.status === 'fulfilled' && result.value.ok) { stats.sent += 1; continue; }
      if (result.status === 'fulfilled' && result.value.gone) {
        stats.removed += 1;
        await rpc(env, SUPABASE_URL, 'push_remove_endpoint', { p_endpoint: batch[index].endpoint }).catch(() => {});
        continue;
      }
      stats.failed += 1;
    }
  }
  if (rows.length) console.log(`[push] ${stats.sent} envoyés · ${stats.removed} retirés · ${stats.failed} échecs`);
  return stats;
}

// Notification de test vers les téléphones du client connecté (lecture via ses propres droits).
async function handlePushTest(request, env, origin) {
  const user = await authenticatedUser(request);
  if (!user) return json({ error: 'Authentication required' }, 401, origin);
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) return json({ error: 'Push not configured', code: 'push_not_configured' }, 503, origin);
  const response = await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint,p256dh,auth&user_id=eq.${encodeURIComponent(user.id)}`, {
    headers: { Authorization: request.headers.get('Authorization'), apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  const subscriptions = response.ok ? await response.json() : [];
  if (!subscriptions.length) return json({ error: 'No subscription', code: 'no_subscription' }, 404, origin);
  const results = await Promise.allSettled(subscriptions.slice(0, 5).map(subscription => sendPush(subscription, reminderMessage('test'), env)));
  const sent = results.filter(result => result.status === 'fulfilled' && result.value.ok).length;
  return json({ sent, total: subscriptions.length }, sent ? 200 : 502, origin);
}


// Coach Sport : le client vient d'enregistrer un programme « à valider ».
// On ne fait pas confiance au navigateur : la base relit l'état et n'autorise qu'un e-mail par programme.
async function handleSportNotify(request, env, origin) {
  const user = await authenticatedUser(request);
  if (!user) return json({ error: 'Unauthorized' }, 401, origin);
  if (!env.RESEND_API_KEY || !env.SPORT_NOTIFY_TO) return json({ emailed: false, reason: 'email_not_configured' }, 200, origin);
  let notice;
  try {
    notice = await rpc(env, SUPABASE_URL, 'sport_claim_coach_notice', { p_client_id: user.id });
  } catch {
    return json({ error: 'Database unavailable' }, 503, origin);
  }
  if (!notice?.notify) return json({ emailed: false, reason: notice?.reason || 'not_needed' }, 200, origin);
  try {
    await sendResendEmail(env.RESEND_API_KEY, buildCoachEmail(notice, {
      to: env.SPORT_NOTIFY_TO, from: env.SPORT_NOTIFY_FROM, appUrl: env.SPORT_APP_URL,
    }));
  } catch (error) {
    console.error('[sport] e-mail coach en échec', String(error?.message || '').slice(0, 120));
    return json({ emailed: false, reason: 'email_failed' }, 502, origin);
  }
  return json({ emailed: true }, 200, origin);
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendDueReminders(env).catch(error => console.error('[push] tâche planifiée en échec', error?.message)));
  },

  async fetch(request, env) {
    const cfg = config(env);
    const path = new URL(request.url).pathname;

    if (path.endsWith('/stripe/webhook')) {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return handleStripeWebhook(request, env, cfg);
    }

    const origin = allowedOrigin(request, env);
    if (!origin) return json({ error: 'Origin not allowed' }, 403, null);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin',
        },
      });
    }

    try {
      if (path.endsWith('/push/config') && request.method === 'GET') return json({ publicKey: env.VAPID_PUBLIC_KEY || null }, 200, origin);
      if (path.endsWith('/push/test') && request.method === 'POST') return await handlePushTest(request, env, origin);
      if (path.endsWith('/credits/status') && request.method === 'GET') return await handleStatus(request, env, origin, cfg);
      if (path.endsWith('/credits/checkout') && request.method === 'POST') return await handleCheckout(request, env, origin, cfg);
      if (path.endsWith('/sport/notify-coach') && request.method === 'POST') return await handleSportNotify(request, env, origin);
      if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin);
      return await handleAnalysis(request, env, origin, cfg);
    } catch {
      return json({ error: 'Unexpected server error' }, 500, origin);
    }
  },
};
