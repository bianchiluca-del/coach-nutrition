// Faux Supabase + OpenAI pour tester le Worker sans réseau.
// La logique des RPC reproduit la migration SQL (testée séparément sur Postgres).

export const ORIGIN = 'https://bianchiluca-del.github.io';

export const validContext = (overrides = {}) => ({
  profile: 'Profil test. Mode actif : Repos.',
  time: '12:30',
  plan: [{
    id: 'dej', name: 'Déjeuner', conditional: false,
    items: [{ id: 'riz', name: 'Riz', qty: '80g', cal: 280, p: 6, g: 60, l: 1, suppl: false, state: 'P' }],
  }],
  target: { cal: 2200, p: 150, g: 250, l: 70 },
  consumed: { cal: 500, p: 30, g: 60, l: 15 },
  remaining: { cal: 1700, p: 120, g: 190, l: 55 },
  healthContext: '',
  modeTransition: false,
  ...overrides,
});

export const goodAnalysis = (headline = 'Test') => JSON.stringify({
  headline, summary: 'Ok', observations: [], actions: [], clarifying_question: null,
});

export function installFakeBackend({
  userId = 'user-1', email = 'client@test.ch', balance = 0, poolSpent = 0, todayCount = 0,
  openai = () => ({ status: 200, body: { model: 'gpt-5.6-luna', output_text: goodAnalysis(), usage: { input_tokens: 1000, output_tokens: 400 } } }),
  rpcDown = false,
} = {}) {
  const state = {
    balances: new Map([[userId, balance]]),
    requests: new Map(),
    stripeEvents: new Set(),
    sessions: new Set(),
    poolSpent,
    todayCount,
    calls: [],
    openaiCalls: 0,
    ledger: [],
  };
  const original = globalThis.fetch;
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    state.calls.push({ url: href, options });
    if (href.endsWith('/auth/v1/user')) {
      return (options.headers?.Authorization === 'Bearer valid') ? reply({ id: userId, email }) : reply({}, 401);
    }
    if (href.includes('/rest/v1/rpc/')) {
      if (rpcDown) return reply({ message: 'down' }, 500);
      const name = href.split('/rpc/')[1];
      const a = JSON.parse(options.body);
      if (name === 'ai_begin_request') {
        if (state.todayCount >= a.p_global_daily_limit) return reply({ ok: false, code: 'global_quota_reached' });
        let billing = 'credits';
        let charge = 0;
        if (a.p_unlimited) billing = 'unlimited';
        else if (state.poolSpent < a.p_free_pool_usd) billing = 'free_pool';
        else {
          charge = a.p_credits;
          const current = state.balances.get(a.p_user_id) ?? 0;
          if (current < charge) return reply({ ok: false, code: 'no_credits', balance: current, required: charge });
          state.balances.set(a.p_user_id, current - charge);
          state.ledger.push({ kind: 'debit', delta: -charge });
        }
        state.todayCount += 1;
        const id = `req-${state.requests.size + 1}`;
        state.requests.set(id, { userId: a.p_user_id, billing, charge, status: 'pending' });
        return reply({ ok: true, request_id: id, billing, charged: charge, balance: billing === 'credits' ? state.balances.get(a.p_user_id) : null });
      }
      if (name === 'ai_finish_request') {
        const r = state.requests.get(a.p_request_id);
        if (!r || r.status !== 'pending') return reply({ ok: false, code: 'already_finished' });
        r.status = a.p_success ? 'succeeded' : 'failed';
        r.cost = a.p_cost_usd;
        if (r.billing === 'free_pool') state.poolSpent += a.p_cost_usd;
        let bal = null;
        if (!a.p_success && r.charge > 0) {
          bal = state.balances.get(r.userId) + r.charge;
          state.balances.set(r.userId, bal);
          state.ledger.push({ kind: 'refund', delta: r.charge });
        }
        return reply({ ok: true, refunded: !a.p_success && r.charge > 0, balance: bal });
      }
      if (name === 'credits_apply_purchase') {
        if (state.stripeEvents.has(a.p_event_id)) return reply({ applied: false, reason: 'duplicate_event' });
        state.stripeEvents.add(a.p_event_id);
        if (state.sessions.has(a.p_session_id)) return reply({ applied: false, reason: 'duplicate_session' });
        state.sessions.add(a.p_session_id);
        const bal = (state.balances.get(a.p_user_id) ?? 0) + a.p_credits;
        state.balances.set(a.p_user_id, bal);
        state.ledger.push({ kind: 'purchase', delta: a.p_credits });
        return reply({ applied: true, balance: bal });
      }
      if (name === 'ai_credit_status') {
        return reply({ balance: state.balances.get(a.p_user_id) ?? 0, unlimited: a.p_unlimited, free_pool_spent_usd: state.poolSpent, free_pool_usd: a.p_free_pool_usd });
      }
      return reply({ message: 'unknown rpc' }, 404);
    }
    if (href === 'https://api.openai.com/v1/responses') {
      state.openaiCalls += 1;
      const { status, body } = openai(state.openaiCalls, JSON.parse(options.body));
      return reply(body, status);
    }
    if (href === 'https://api.stripe.com/v1/checkout/sessions') {
      return reply({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    }
    throw new Error(`fetch inattendu : ${href}`);
  };

  state.restore = () => { globalThis.fetch = original; };
  state.balance = () => state.balances.get(userId) ?? 0;
  return state;
}

export const BASE_ENV = {
  OPENAI_API_KEY: 'test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
  FREE_POOL_USD: '0', // par défaut les tests sont en mode payant
};

export function analysisRequest(body, { token = 'valid', origin = ORIGIN } = {}) {
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request('https://proxy.test/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
}
