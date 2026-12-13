import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSportContext, buildSportInstructions, SPORT_SCHEMA } from '../proxy-cloudflare-worker/sport.js';
import { config } from '../proxy-cloudflare-worker/worker.js';

test('sport_program : contexte nettoyé et limité', () => {
  const ctx = validateSportContext({
    profile: { level: 'debutant', goal: 'force', constraints: ['pas de sauts'], sessionMinutes: 9999 },
    notes: { why: 'x'.repeat(5000) },
    days: [{ id: 'j1', name: 'A', slots: [{ role: 'principal', pattern: 'squat', defaults: { sets: 3, reps: '8', rest: 90 }, candidates: Array.from({ length: 30 }, (_, i) => ({ id: `ex-${i}`, name: `Ex ${i}` })) }] }],
  });
  assert.equal(ctx.profile.sessionMinutes, 180);
  assert.equal(ctx.notes.why.length, 200);
  assert.equal(ctx.days[0].slots[0].candidates.length, 10);
  assert.match(buildSportInstructions(ctx), /UN exercise_id parmi ses candidats/);
  assert.deepEqual(SPORT_SCHEMA.required, ['summary', 'days', 'reasons', 'coach_note']);
});

test('sport_program : refusé sans candidats', () => {
  assert.throws(() => validateSportContext({ days: [{ id: 'j1', slots: [{ candidates: [] }] }] }));
});

test('sport_program : coût en crédits configuré', () => {
  assert.equal(config({}).credits.sport_program, 10);
});
