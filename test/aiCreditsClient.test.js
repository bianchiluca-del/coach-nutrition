import test from 'node:test';
import assert from 'node:assert/strict';

import { buildAiContext, creditErrorMessage, creditsApiBase, formatCreditCost, needsCreditsBeforeCall, taskTypeForQuestion } from '../src/lib/aiCredits.js';
import { buildInstructions, validateContext } from '../proxy-cloudflare-worker/prompt.js';
import { creditValueChf } from '../proxy-cloudflare-worker/pricing.js';

const macros = { cal: 2200.4, p: 150, g: 250, l: 70 };
const bigPlan = Array.from({ length: 7 }, (_, m) => ({
  id: `m${m}`, name: `Repas ${m} avec un nom assez long pour tester la limite`, conditional: m === 6,
  items: Array.from({ length: 12 }, (_, i) => ({ id: `m${m}-i${i}`, name: `Aliment ${i} ${'x'.repeat(120)}`, qty: '120 g', cal: 123.456, p: 10, g: 20, l: 5, suppl: i === 11 })),
}));

test('le contexte envoyé par l’app passe toujours la validation du serveur et reste sous la limite de taille', () => {
  const context = buildAiContext({
    profile: 'P'.repeat(3000), time: '08:05', plan: bigPlan, status: { 'm0-m0-i0': 'done', 'm1-m1-i1': 'skip' },
    target: macros, consumed: macros, remaining: macros, healthContext: 'H'.repeat(3000), modeTransition: false,
  });
  const valid = validateContext(context);
  assert.equal(valid.plan.length, 7);
  const body = JSON.stringify({ taskType: 'daily_analysis', context, userQuestion: 'q'.repeat(2000) });
  assert.ok(body.length < 24000, `corps ${body.length} caractères`);
  assert.ok(buildInstructions(valid, 'Bonjour').length < 24000);
});

test('en changement de mode, seuls les aliments à venir non supplémentés partent', () => {
  const context = buildAiContext({
    profile: 'x', time: '10:00', plan: bigPlan.slice(0, 1), status: { 'm0-m0-i0': 'done' },
    target: macros, consumed: macros, remaining: macros, modeTransition: true,
  });
  const ids = context.plan[0].items.map(item => item.id);
  assert.ok(!ids.includes('m0-i0'));
  assert.ok(!ids.includes('m0-i11'));
  assert.equal(ids.length, 10);
});

test('helpers d’affichage des crédits', () => {
  assert.equal(creditsApiBase('https://w.dev/v1/messages'), 'https://w.dev/v1');
  assert.equal(formatCreditCost(1, creditValueChf()), '≈ 1 ct');
  assert.equal(formatCreditCost(4, creditValueChf()), '≈ 4 ct');
  assert.equal(taskTypeForQuestion('Propose une alternative au dîner'), 'meal_replacement');
  assert.equal(taskTypeForQuestion(null), 'daily_analysis');
  assert.match(creditErrorMessage('no_credits', { required: 4 }), /4 crédits/);
  assert.match(creditErrorMessage('openai_no_credit', { refunded: true }), /remboursé/);
  assert.equal(creditErrorMessage('unknown_code'), null);
});

test('la fenêtre d’achat s’ouvre d’avance seulement en mode payant avec un solde insuffisant', () => {
  const base = { balance: 0, unlimited: false, freePool: { active: false }, costs: { daily_analysis: 1, meal_replacement: 4 } };
  assert.equal(needsCreditsBeforeCall(base, 'daily_analysis'), true);
  assert.equal(needsCreditsBeforeCall({ ...base, balance: 3 }, 'meal_replacement'), true);
  assert.equal(needsCreditsBeforeCall({ ...base, balance: 3 }, 'daily_analysis'), false);
  assert.equal(needsCreditsBeforeCall({ ...base, freePool: { active: true } }, 'daily_analysis'), false);
  assert.equal(needsCreditsBeforeCall({ ...base, unlimited: true }, 'daily_analysis'), false);
  assert.equal(needsCreditsBeforeCall(null, 'daily_analysis'), false);
});
