import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNutritionProfile } from '../src/lib/onboardingPlan.js';
import { hormoneAnswersValid, hormoneAdjustments, prioritize } from '../src/lib/hormoneProfile.js';
import { buildAiHealthContext } from '../src/lib/healthContext.js';

const base = {
  firstName: 'Test', birthDate: '1994-03-02', sex: 'female', height: '165', weight: '62', goal: 'loss',
  activity: 'light', trainingDays: '3', steps: '6500', jobActivity: 'mixed', sleep: '7',
  trainingIntensity: 'moderate', trainingTime: 'evening', trainingDayPlan: 'no',
  dietaryStyle: 'omnivore', mealCount: '4', breakfastType: 'mixed',
  preferredProteins: ['chicken', 'leanBeef', 'salmon'], preferredCarbs: ['rice', 'quinoa', 'bread'], preferredSnacks: ['dairy', 'fruit'],
  allergies: 'aucune', medical: 'aucun', digestion: 'aucun', exclusions: '', dislikedFoods: '',
  processAcknowledged: true, healthDataConsent: true, energySigns: ['none'],
};
const make = extra => generateNutritionProfile({ ...base, ...extra }, 'user-1', { startedAt: '2026-12-10T10:00:00.000Z' });
const kcal = profile => profile.calibration_json.formulaTarget.cal;
const reasons = profile => profile.calibration_json.planReasons.map(item => item.id);

test('le questionnaire hormones exige les bonnes réponses selon le profil', () => {
  assert.equal(hormoneAnswersValid({ sex: 'male', energySigns: [] }), false);
  assert.equal(hormoneAnswersValid({ sex: 'male', energySigns: ['none'] }), true);
  assert.equal(hormoneAnswersValid({ sex: 'female', energySigns: ['none'] }), false);
  assert.equal(hormoneAnswersValid({ sex: 'female', lifeStage: 'cycles', energySigns: ['none'] }), false);
  assert.equal(hormoneAnswersValid({ sex: 'female', lifeStage: 'cycles', periodPattern: 'regular', energySigns: ['none'] }), false);
  assert.equal(hormoneAnswersValid({ sex: 'female', lifeStage: 'cycles', periodPattern: 'regular', cycleLength: 'unknown', energySigns: ['none'] }), true);
  assert.equal(hormoneAnswersValid({ sex: 'female', lifeStage: 'pregnant', energySigns: ['none'] }), false);
});

test('lipides jamais sous 25 % des calories', () => {
  for (const sex of ['male', 'female']) {
    const target = make({ sex, lifeStage: 'skip', weight: '58' }).calibration_json.formulaTarget;
    assert.ok((target.l * 9) / target.cal >= 0.245, `${sex} : ${target.l} g pour ${target.cal} kcal`);
  }
});

test('règles absentes : plus de déficit, +200 kcal, orientation médecin', () => {
  const regular = make({ lifeStage: 'cycles', periodPattern: 'regular' });
  const absent = make({ lifeStage: 'cycles', periodPattern: 'absent' });
  assert.equal(kcal(absent) - kcal(regular), 500); // –300 retiré + 200 ajoutés
  assert.equal(absent.calibration_json.deficitProtocol.status, 'not_applicable');
  const note = absent.calibration_json.planReasons.find(item => item.id === 'amenorrhea');
  assert.ok(note.referral && note.important);
  assert.equal(absent.plan_modes_json.cycle, undefined);
});

test('cycles naturels : mode « Fin de cycle » un peu plus énergétique', () => {
  const profile = make({ lifeStage: 'cycles', periodPattern: 'regular' });
  const { standard, cycle } = profile.plan_modes_json;
  assert.ok(cycle, 'mode cycle absent');
  assert.ok(cycle.target.cal - standard.target.cal >= 80 && cycle.target.cal - standard.target.cal <= 170, `${cycle.target.cal} vs ${standard.target.cal}`);
  assert.equal(make({ lifeStage: 'contraception' }).plan_modes_json.cycle, undefined);
});

test('grossesse et allaitement : jamais de déficit, besoins augmentés', () => {
  const normal = make({ lifeStage: 'skip', goal: 'maintenance' });
  const t3 = make({ lifeStage: 'pregnant', pregnancyTrimester: '3' });
  assert.ok(Math.abs(kcal(t3) - kcal(normal) - 450) <= 25);
  const nursing = make({ lifeStage: 'breastfeeding', goal: 'maintenance' });
  assert.ok(kcal(nursing) >= 1800 && kcal(nursing) - kcal(normal) >= 425);
  const nursingLoss = make({ lifeStage: 'breastfeeding' });
  assert.ok(kcal(nursingLoss) >= 1800);
  assert.ok(kcal(nursingLoss) < kcal(nursing));
});

test('règles abondantes : une protéine riche en fer passe en premier, parmi celles que la cliente aime', () => {
  const plan = make({ lifeStage: 'cycles', periodPattern: 'regular', heavyPeriods: 'yes' }).plan_modes_json.standard.plan;
  const lunch = plan.find(row => row.id === 'lunch').items[0];
  assert.match(lunch.name, /bœuf|boeuf|steak|haché/i);
  assert.deepEqual(prioritize(['chicken', 'salmon'], ['leanBeef', 'lentils']), ['chicken', 'salmon']);
});

test('plusieurs signes de manque d’énergie : pas de déficit, chez l’homme aussi', () => {
  const ok = make({ sex: 'male', weight: '78', height: '180' });
  const tired = make({ sex: 'male', weight: '78', height: '180', energySigns: ['fatigue', 'libido'] });
  const diff = kcal(tired) - kcal(ok); // déficit (15 %, 300–750 kcal) retiré + 150
  assert.ok(diff - 150 >= 300 && diff - 150 <= 750, `écart ${diff}`);
  assert.ok(reasons(tired).includes('energy'));
});

test('homme mince très entraîné : déficit doux', () => {
  const casual = make({ sex: 'male', weight: '72', height: '180', trainingDays: '2' });
  const athlete = make({ sex: 'male', weight: '72', height: '180', trainingDays: '5' });
  assert.ok(reasons(athlete).includes('men-lean'));
  assert.ok(!reasons(casual).includes('men-lean'));
  assert.equal(hormoneAdjustments({ sex: 'male', goal: 'loss', weight: 72, height: 180, trainingDays: 5 }).deficitKcal, -200);
});

test('SOPK : féculents riches en fibres d’abord', () => {
  const plan = make({ lifeStage: 'cycles', periodPattern: 'regular', knownConditions: ['pcos'] }).plan_modes_json.standard.plan;
  assert.match(plan.find(row => row.id === 'lunch').items[1].name, /quinoa/i);
});

test('le contexte hormones part à l’IA seulement avec consentement', () => {
  const answers = { ...base, lifeStage: 'cycles', periodPattern: 'irregular', energySigns: ['fatigue'] };
  assert.equal(buildAiHealthContext(answers, false), '');
  assert.match(buildAiHealthContext(answers, true), /hormones_energie/);
});

test('complément pour les membres existants, sans refaire tout le questionnaire', async () => {
  const { needsHormoneComplement, previewHormoneComplement } = await import('../src/lib/onboardingPlan.js');
  const old = make({ energySigns: undefined, lifeStage: undefined });
  const member = { ...old, profile_id: 'member-user-1', questionnaire_json: { ...old.questionnaire_json, personalizationVersion: 2, hormoneQuestionnaireVersion: undefined } };
  assert.equal(needsHormoneComplement(member), true);
  const updated = previewHormoneComplement(member, { lifeStage: 'cycles', periodPattern: 'regular', cycleLength: '28', energySigns: ['none'], lastPeriodStart: '2026-12-01' });
  assert.equal(needsHormoneComplement(updated), false);
  assert.ok(updated.plan_modes_json.cycle);
  assert.equal(updated.questionnaire_json.preferredProteins.join(), member.questionnaire_json.preferredProteins.join());
  assert.equal(needsHormoneComplement(make({ lifeStage: 'skip' })), false);
});
