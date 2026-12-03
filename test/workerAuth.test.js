import test from 'node:test';
import assert from 'node:assert/strict';

import worker from '../proxy-cloudflare-worker/worker.js';
import { BASE_ENV, analysisRequest, goodAnalysis, installFakeBackend, validContext } from './helpers/fakeBackend.js';

const ENV = { ...BASE_ENV, FREE_POOL_USD: '5' };

test('le proxy valide la session avec le projet Supabase de production et construit les instructions côté serveur', async () => {
  const backend = installFakeBackend();
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext() }), ENV);
    assert.equal(response.status, 200);
    const auth = backend.calls[0];
    assert.equal(auth.url, 'https://hkwmsndqojpeyqmtkblt.supabase.co/auth/v1/user');
    assert.equal(auth.options.headers.Authorization, 'Bearer valid');
    assert.match(auth.options.headers.apikey, /^sb_publishable_/);
    const openaiCall = backend.calls.find(call => call.url === 'https://api.openai.com/v1/responses');
    const requestBody = JSON.parse(openaiCall.options.body);
    assert.equal(requestBody.model, 'gpt-5.6-luna');
    assert.equal(requestBody.store, false);
    assert.equal(requestBody.reasoning.effort, 'low');
    assert.equal(requestBody.text.format.type, 'json_schema');
    assert.match(requestBody.instructions, /riz:Riz,80g,280\/6\/60\/1,P/);
    assert.match(requestBody.instructions, /CIBLE 2200\/150\/250\/70/);
    assert.notEqual(requestBody.safety_identifier, 'user-1');
    assert.match(requestBody.safety_identifier, /^[a-f0-9]{64}$/);
  } finally {
    backend.restore();
  }
});

test('les remplacements de repas utilisent le modèle de raisonnement renforcé', async () => {
  const backend = installFakeBackend();
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext(), userQuestion: 'Remplace mon repas.', taskType: 'meal_replacement' }), ENV);
    assert.equal(response.status, 200);
    const requestBody = JSON.parse(backend.calls.find(call => call.url.includes('openai')).options.body);
    assert.equal(requestBody.model, 'gpt-5.6-terra');
    assert.equal(requestBody.reasoning.effort, 'medium');
    assert.equal(requestBody.max_output_tokens, 2200);
    assert.equal(requestBody.input, 'Remplace mon repas.');
  } finally {
    backend.restore();
  }
});

test('le proxy régénère UNE fois une réponse IA dont le JSON est mal formé', async () => {
  const backend = installFakeBackend({
    openai: attempt => ({
      status: 200,
      body: {
        model: attempt === 1 ? 'gpt-5.6-luna' : 'gpt-4.1-mini',
        output_text: attempt === 1 ? '{"headline":"Bilan" "summary":"Virgule manquante"}' : goodAnalysis('Bilan récupéré'),
        usage: { input_tokens: 10, output_tokens: 5, input_tokens_details: { cached_tokens: 2 } },
      },
    }),
  });
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext() }), ENV);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.analysis.headline, 'Bilan récupéré');
    assert.equal(body.recovered, true);
    assert.deepEqual(body.usage, { input_tokens: 20, output_tokens: 10, cached_input_tokens: 4 });
    assert.equal(backend.openaiCalls, 2);
    const recovery = JSON.parse(backend.calls.filter(call => call.url.includes('openai'))[1].options.body);
    assert.equal(recovery.model, 'gpt-4.1-mini');
    assert.equal(recovery.max_output_tokens, 2800);
    assert.match(recovery.instructions, /RÉCUPÉRATION TECHNIQUE/);
  } finally {
    backend.restore();
  }
});

test('le proxy renvoie une erreur temporaire sûre si les deux réponses IA sont invalides, sans boucler', async () => {
  const backend = installFakeBackend({ openai: () => ({ status: 200, body: { model: 'gpt-5.6-luna', output_text: '{JSON invalide', usage: {} } }) });
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext() }), ENV);
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.code, 'invalid_ai_json');
    assert.equal(body.retryable, true);
    assert.equal(backend.openaiCalls, 2, 'une seule relance, jamais de boucle');
  } finally {
    backend.restore();
  }
});

test('le proxy refuse une requête sans session avant tout appel externe', async () => {
  const backend = installFakeBackend();
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext() }, { token: null }), ENV);
    assert.equal(response.status, 401);
    assert.equal(backend.calls.length, 0);
  } finally {
    backend.restore();
  }
});

test('le proxy refuse une origine inconnue', async () => {
  const backend = installFakeBackend();
  try {
    const response = await worker.fetch(analysisRequest({ context: validContext() }, { origin: 'https://evil.example' }), ENV);
    assert.equal(response.status, 403);
    assert.equal(backend.calls.length, 0);
  } finally {
    backend.restore();
  }
});
