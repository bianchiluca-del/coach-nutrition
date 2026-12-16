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
