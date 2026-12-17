import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNutritionProfile } from '../src/lib/onboardingPlan.js';
import { applyGoalReview, goalLabel, goalReviewState } from '../src/lib/goalReview.js';

const base = {
  firstName: 'Test', birthDate: '1994-03-02', sex: 'female', height: '165', weight: '62', goal: 'loss',
  activity: 'light', trainingDays: '3', steps: '6500', jobActivity: 'mixed', sleep: '7',
  trainingIntensity: 'moderate', trainingTime: 'evening', trainingDayPlan: 'no',
  dietaryStyle: 'omnivore', mealCount: '4', breakfastType: 'mixed',
  preferredProteins: ['chicken', 'leanBeef', 'salmon'], preferredCarbs: ['rice', 'quinoa', 'bread'], preferredSnacks: ['dairy', 'fruit'],
  allergies: 'aucune', medical: 'aucun', digestion: 'aucun', exclusions: '', dislikedFoods: '',
  processAcknowledged: true, healthDataConsent: true, energySigns: ['none'],
};
const start = '2026-10-01T10:00:00.000Z';
const make = extra => ({ ...generateNutritionProfile({ ...base, ...extra }, 'user-1', { startedAt: start }), profile_id: 'member-user-1' });

test('libellés en français', () => {
  assert.equal(goalLabel('loss'), 'Perte de graisse');
  assert.equal(goalLabel('maintenance'), 'Maintien');
  assert.equal(goalLabel('gain'), 'Prise de muscle');
});

test('le point revient toutes les 8 semaines', () => {
  const p = make();
  assert.equal(goalReviewState(p, new Date('2026-11-20T10:00:00Z')).due, false);
  assert.equal(goalReviewState(p, new Date('2026-11-27T10:00:00Z')).due, true);
  const { profile } = applyGoalReview(p, 'loss', new Date('2026-11-27T10:00:00Z'));
  assert.equal(goalReviewState(profile, new Date('2026-12-16T10:00:00Z')).due, false);
  assert.equal(goalReviewState(profile, new Date('2027-01-23T10:00:00Z')).due, true);
});

test('garder le même objectif ne touche pas au plan', () => {
  const p = make();
  const { profile, changed } = applyGoalReview(p, 'loss', new Date('2026-11-27T10:00:00Z'));
  assert.equal(changed, false);
  assert.deepEqual(profile.plan_modes_json, p.plan_modes_json);
  assert.equal(profile.questionnaire_json.goalHistory.length, 1);
});

test('passer de perte de graisse à maintien recalcule les calories', () => {
  const p = make();
  const { profile, changed } = applyGoalReview(p, 'maintenance', new Date('2026-11-27T10:00:00Z'));
  assert.equal(changed, true);
  assert.equal(profile.questionnaire_json.goal, 'maintenance');
  const before = p.plan_modes_json.standard.target.cal;
  const after = profile.plan_modes_json.standard.target.cal;
  assert.ok(after > before, `${after} > ${before}`);
  assert.equal(profile.calibration_json.startedAt, p.calibration_json.startedAt);
  assert.equal(profile.calibration_json.planRevision, Number(p.calibration_json.planRevision || 0) + 1);
});

test('objectif inconnu refusé', () => {
  assert.throws(() => applyGoalReview(make(), 'n_importe'));
});

import { needsPlanEngineUpdate, recalculatePlanEngine, PLAN_ENGINE_VERSION } from '../src/lib/onboardingPlan.js';

test('ancien plan : recalculé une seule fois à l’ouverture, protéines corrigées', () => {
  const fresh = make({ weight: '110', height: '170' });
  // Simule un plan de l'ancien moteur : version absente, 196 g de protéines.
  const old = { ...fresh, onboarding_status: 'completed', calibration_json: { ...fresh.calibration_json, planEngineVersion: undefined, deficitProtocol: { status: 'active', endsAt: '2027-01-01T00:00:00Z' } },
    plan_modes_json: { ...fresh.plan_modes_json, standard: { ...fresh.plan_modes_json.standard, target: { cal: 2221, p: 196, g: 196, l: 74 } }, deficit: { id: 'deficit', plan: [], target: { cal: 1900 } } } };
  assert.equal(needsPlanEngineUpdate(old), true);
  const next = recalculatePlanEngine(old, new Date('2026-12-17T12:00:00Z'));
  assert.equal(next.calibration_json.planEngineVersion, PLAN_ENGINE_VERSION);
  assert.equal(next.calibration_json.planEngineUpdate.before.p, 196);
  assert.ok(next.calibration_json.planEngineUpdate.after.p < 175);
  assert.equal(next.calibration_json.startedAt, old.calibration_json.startedAt);
  assert.equal(next.calibration_json.deficitProtocol.status, 'active');
  assert.ok(next.plan_modes_json.deficit, 'le déficit en cours est gardé');
  assert.equal(needsPlanEngineUpdate(next), false);
  assert.equal(recalculatePlanEngine(next), next);
});

test('profils non concernés : pas de recalcul', () => {
  const fresh = make();
  assert.equal(needsPlanEngineUpdate({ ...fresh, onboarding_status: 'completed' }), false); // déjà à jour
  assert.equal(needsPlanEngineUpdate({ ...fresh, profile_id: 'luca', calibration_json: {} }), false);
});

test('IMC < 20 : pas de déficit, et un déficit en cours est arrêté au recalcul', () => {
  const thin = make({ weight: '46', height: '157', goal: 'maintenance' });
  assert.equal(thin.calibration_json.deficitProtocol.status, 'not_applicable');
  const old = { ...thin, onboarding_status: 'completed', calibration_json: { ...thin.calibration_json, planEngineVersion: undefined, defaultMode: 'deficit', deficitProtocol: { status: 'active', endsAt: '2027-01-01T00:00:00Z' } },
    plan_modes_json: { ...thin.plan_modes_json, deficit: { id: 'deficit', plan: [], target: { cal: 1429 } } } };
  const next = recalculatePlanEngine(old, new Date('2026-12-17T12:00:00Z'));
  assert.equal(next.calibration_json.deficitProtocol.status, 'not_applicable');
  assert.equal(next.plan_modes_json.deficit, undefined);
  assert.equal(next.calibration_json.defaultMode, 'standard');
});

test('ajustement coach : ±200 kcal max, plancher respecté, recalcul forcé', () => {
  const base = make({ goal: 'maintenance' });
  const plus = make({ goal: 'maintenance', coachAdjustKcal: 150 });
  const huge = make({ goal: 'maintenance', coachAdjustKcal: 900 });
  assert.equal(plus.calibration_json.formulaTarget.cal - base.calibration_json.formulaTarget.cal, 150);
  assert.equal(huge.calibration_json.formulaTarget.cal - base.calibration_json.formulaTarget.cal, 200);
  const floor = make({ goal: 'loss', coachAdjustKcal: -200, weight: '50', height: '160' });
  assert.ok(floor.calibration_json.formulaTarget.cal >= floor.calibration_json.formulaTarget.bmr * 1.08 - 13);
  // Le coach force le recalcul en remettant planEngineVersion à 1.
  const forced = { ...plus, questionnaire_json: { ...plus.questionnaire_json, coachAdjustKcal: 150 }, calibration_json: { ...plus.calibration_json, planEngineVersion: 1 } };
  assert.equal(needsPlanEngineUpdate(forced), true);
});
