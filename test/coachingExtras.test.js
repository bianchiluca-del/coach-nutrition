import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdherenceHistory, dayAdherence, encouragement, scoreLevel, targetForPlan } from '../src/lib/adherence.js';
import { ageFrom, isLowSunSeason, recommendSupplements } from '../src/lib/supplements.js';
import { tipForDay, tipsFor } from '../src/lib/dailyTips.js';
import { RECIPES } from '../src/lib/recipeData.js';
import { RECIPES_WITH_PHOTO, recipePhoto } from '../src/lib/recipePhotos.js';

const item = (id, cal, p, g, l, qty = '100 g') => ({ id, name: id, qty, cal, p, g, l });
const plan = [
  { id: 'breakfast', name: 'Petit déjeuner', items: [item('a', 500, 30, 60, 15)] },
  { id: 'lunch', name: 'Midi', items: [item('b', 700, 40, 80, 20)] },
  { id: 'snack', name: 'Collation', items: [item('c', 300, 20, 30, 10)] },
  { id: 'dinner', name: 'Soir', items: [item('d', 700, 40, 80, 20)] },
  { id: 'intra', name: 'Intra', conditional: true, items: [item('e', 100, 0, 25, 0)] },
];
const allDone = { 'breakfast-a': 'done', 'lunch-b': 'done', 'snack-c': 'done', 'dinner-d': 'done' };

test('journée parfaite = 100, rien de noté = pas de score', () => {
  assert.equal(targetForPlan(plan).cal, 2200);
  assert.equal(dayAdherence({ plan, status: allDone }).score, 100);
  const empty = dayAdherence({ plan, status: {} });
  assert.equal(empty.score, null);
  assert.equal(empty.level.id, 'none');
});

test('le score baisse avec un repas sauté et les écarts caloriques', () => {
  const skipDinner = dayAdherence({ plan, status: { ...allDone, 'dinner-d': 'skip' } });
  assert.ok(skipDinner.score < 75 && skipDinner.score > 30, String(skipDinner.score));
  assert.equal(skipDinner.mealsFollowed, 3);
  // Grammage réel doublé au midi : trop de calories → moins de points calories.
  const bigLunch = dayAdherence({ plan, status: allDone, realQty: { 'lunch-b': 200 } });
  assert.ok(bigLunch.score < 100 && bigLunch.score >= 60, String(bigLunch.score));
  // Le repas conditionnel n'est jamais exigé.
  assert.equal(dayAdherence({ plan, status: allDone }).mealsPlanned, 4);
});

test('les niveaux et messages restent positifs', () => {
  assert.equal(scoreLevel(90).label, 'Excellent');
  assert.equal(scoreLevel(72).label, 'Très bien');
  assert.equal(scoreLevel(55).label, 'Correct');
  assert.equal(scoreLevel(20).label, 'À relancer');
  for (const text of [encouragement(null), encouragement({ daysLogged: 3, streak: 0, trend: null, weekAverage: 30 })]) {
    assert.ok(!/échec|mauvais|nul/i.test(text));
  }
});

test('historique : série, moyenne, jours manquants et plusieurs modes', () => {
  const rows = [
    { dateKey: '2026-12-01', modeId: 'standard', plan, status: allDone },
    { dateKey: '2026-12-01', modeId: 'hard', plan, status: { 'breakfast-a': 'done' } },
    { dateKey: '2026-11-30', modeId: 'standard', plan, status: allDone },
    { dateKey: '2026-11-28', modeId: 'standard', plan, status: { 'breakfast-a': 'done' } },
    { dateKey: '2026-12-02', modeId: 'standard', plan, status: { 'breakfast-a': 'done' } },
  ];
  const history = buildAdherenceHistory(rows, { todayKey: '2026-12-02', days: 14 });
  assert.equal(history.series.length, 14);
  assert.equal(history.series.at(-1).dateKey, '2026-12-02');
  assert.equal(history.series.at(-1).inProgress, true);
  assert.equal(history.series.find(day => day.dateKey === '2026-12-01').score, 100);
  assert.equal(history.series.find(day => day.dateKey === '2026-11-29').score, null);
  // Aujourd'hui est en cours (< 70) : il ne casse pas la série des 2 jours réussis.
  assert.equal(history.streak, 2);
  assert.equal(history.daysLogged, 4);
  // Changement de mois/année sans erreur.
  const jan = buildAdherenceHistory([], { todayKey: '2027-01-03', days: 14 });
  assert.equal(jan.series[0].dateKey, '2026-12-21');
});

test('compléments : vitamine D essentielle en hiver, doses sûres', () => {
  const winter = new Date(2026, 11, 2);
  const summer = new Date(2026, 6, 2);
  assert.equal(isLowSunSeason(winter), true);
  assert.equal(isLowSunSeason(summer), false);
  const base = recommendSupplements({ birthDate: '1990-05-01', trainingDays: '4', trainingIntensity: 'intense', preferredProteins: ['chicken'] }, winter);
  const ids = base.items.map(entry => entry.id);
  assert.equal(base.items[0].id, 'vitamin-d');
  assert.equal(base.items[0].priority, 'essential');
  for (const id of ['magnesium', 'omega-3', 'creatine', 'vitamin-c']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('b12'));
  assert.match(base.items[0].safety, /4000 UI/);
  assert.equal(recommendSupplements({}, summer).items.find(entry => entry.id === 'vitamin-d').priority, 'conditional');
  const vegan = recommendSupplements({ dietaryStyle: 'vegan', preferredProteins: ['tofu'] }, winter);
  assert.ok(vegan.items.some(entry => entry.id === 'b12' && entry.priority === 'essential'));
  assert.match(vegan.items.find(entry => entry.id === 'omega-3').name, /algues/);
  const fishEater = recommendSupplements({ preferredProteins: ['salmon'] }, winter);
  assert.ok(!fishEater.items.some(entry => entry.id === 'omega-3'));
  assert.equal(recommendSupplements({ medical: 'aucun' }, winter).healthFlag, false);
  assert.equal(recommendSupplements({ medical: 'Hypothyroïdie, Levothyrox' }, winter).healthFlag, true);
  assert.equal(ageFrom('1970-12-31', winter), 55);
  assert.match(recommendSupplements({ birthDate: '1970-01-01' }, winter).items[0].dose, /2000/);
});

test('conseil du jour : un par jour, jamais deux fois de suite', () => {
  const winter = new Date(2026, 11, 2);
  const tips = tipsFor({}, winter);
  assert.ok(tips.length >= 12);
  assert.ok(tips.some(tip => tip.id === 'supplement-vitamin-d'));
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const seen = ['supplement-vitamin-d'];
  const picked = days.map(day => tipForDay({}, day, winter, seen).id);
  for (let index = 1; index < picked.length; index += 1) assert.notEqual(picked[index], picked[index - 1]);
  assert.equal(tipForDay({}, '2026-12-02', winter).id, tipForDay({}, '2026-12-02', winter).id);
  for (const tip of tips) assert.ok(tip.title && tip.body && tip.figure, tip.id);
});

test('chaque recette a sa photo', () => {
  for (const recipe of RECIPES) {
    assert.ok(RECIPES_WITH_PHOTO.includes(recipe.id), `photo manquante : ${recipe.id}`);
    assert.match(recipePhoto(recipe.id), /^https:\/\/images\.unsplash\.com\/photo-[0-9]+-[0-9a-f]+\?/);
  }
  assert.equal(recipePhoto('inconnue'), '');
});

test('la vitamine D est le premier conseil de l’hiver, puis la rotation reprend', () => {
  const winter = new Date(2026, 11, 2);
  assert.equal(tipForDay({}, '2026-12-02', winter, []).id, 'supplement-vitamin-d');
  assert.notEqual(tipForDay({}, '2026-12-03', winter, ['supplement-vitamin-d']).id, undefined);
  const vegan = { dietaryStyle: 'vegan' };
  assert.equal(tipForDay(vegan, '2026-12-03', winter, ['supplement-vitamin-d']).id, 'supplement-b12');
  const summer = new Date(2026, 6, 2);
  assert.notEqual(tipForDay({}, '2026-07-02', summer, []).id, 'supplement-vitamin-d');
});

test('la journée en cours ne fait pas baisser la moyenne de la semaine', () => {
  const rows = [
    { dateKey: '2026-12-01', modeId: 's', plan, status: allDone },
    { dateKey: '2026-12-02', modeId: 's', plan, status: { 'breakfast-a': 'done' } },
  ];
  const history = buildAdherenceHistory(rows, { todayKey: '2026-12-02', days: 14 });
  assert.equal(history.weekAverage, 100);
  assert.equal(buildAdherenceHistory([rows[1]], { todayKey: '2026-12-02' }).weekAverage, null);
});
