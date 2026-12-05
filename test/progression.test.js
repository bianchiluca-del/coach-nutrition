import test from 'node:test';
import assert from 'node:assert/strict';
import { addDaysToKey, buildProgression, dailyQuests, levelFromXp, streakMessage, summarizeDay, XP_RULES } from '../src/lib/progression.js';

const item = (id, cal, p) => ({ id, name: id, qty: '100 g', cal, p, g: 10, l: 5 });
const plan = [
  { id: 'breakfast', name: 'Petit déjeuner', items: [item('a', 500, 30)] },
  { id: 'lunch', name: 'Midi', items: [item('b', 700, 40)] },
  { id: 'dinner', name: 'Soir', items: [item('c', 700, 40)] },
];
const full = { 'breakfast-a': 'done', 'lunch-b': 'done', 'dinner-c': 'done' };
const oneItem = { 'breakfast-a': 'done' };
const row = (dateKey, status) => ({ dateKey, modeId: 'standard', plan, status, realQty: {} });
const TODAY = '2026-12-05';

test('une journée vide ne rapporte rien, une journée complète rapporte le maximum', () => {
  const empty = summarizeDay([row(TODAY, {})]);
  assert.equal(empty.active, false);
  assert.equal(empty.xp, 0);
  const perfect = summarizeDay([row(TODAY, full)]);
  assert.equal(perfect.active, true);
  assert.equal(perfect.mealsFollowed, 3);
  assert.equal(perfect.xp, XP_RULES.dayActive + 3 * XP_RULES.perMeal + XP_RULES.goodScore + XP_RULES.greatScore + XP_RULES.fullDay);
});

test('manger moins que le plan ne rapporte jamais plus que suivre le plan', () => {
  const halfPortions = summarizeDay([{ ...row(TODAY, full), realQty: { 'breakfast-a': 40, 'lunch-b': 40, 'dinner-c': 40 } }]);
  const followed = summarizeDay([row(TODAY, full)]);
  assert.ok(halfPortions.xp < followed.xp, `${halfPortions.xp} < ${followed.xp}`);
});

test('une pesée seule suffit pour garder la série', () => {
  const day = summarizeDay([], { weighedIn: true, weighInExpected: true });
  assert.equal(day.active, true);
  assert.equal(day.quests.find(quest => quest.id === 'weigh').done, true);
});

test('la série compte les jours consécutifs et aujourd’hui ne casse rien tant qu’il n’est pas fini', () => {
  const rows = [0, 1, 2].map(offset => row(addDaysToKey(TODAY, -3 + offset), oneItem));
  const result = buildProgression(rows, { todayKey: TODAY });
  assert.equal(result.streak, 3);
  assert.equal(result.todayDone, false);
  assert.equal(result.today.state, 'pending');
  assert.match(streakMessage(result), /4 jours/);
});

test('un jour manqué sans joker remet la série à zéro', () => {
  const rows = [row(addDaysToKey(TODAY, -3), oneItem), row(addDaysToKey(TODAY, -1), oneItem)];
  const result = buildProgression(rows, { todayKey: TODAY });
  assert.equal(result.streak, 1);
  assert.equal(result.bestStreak, 1);
});

test('7 jours actifs donnent un joker qui protège la série lors d’un oubli', () => {
  const rows = [];
  for (let offset = 10; offset >= 4; offset -= 1) rows.push(row(addDaysToKey(TODAY, -offset), oneItem));
  // -3 : oublié ; -2, -1 et aujourd'hui : actifs
  rows.push(row(addDaysToKey(TODAY, -2), oneItem), row(addDaysToKey(TODAY, -1), oneItem), row(TODAY, oneItem));
  const result = buildProgression(rows, { todayKey: TODAY });
  assert.equal(result.jokersUsed, 1);
  assert.equal(result.jokers, 0);
  assert.equal(result.streak, 10);
  assert.equal(result.lastDays.find(day => day.dateKey === addDaysToKey(TODAY, -3)).state, 'joker');
});

test('les jokers sont plafonnés à 2', () => {
  const rows = [];
  for (let offset = 29; offset >= 0; offset -= 1) rows.push(row(addDaysToKey(TODAY, -offset), oneItem));
  const result = buildProgression(rows, { todayKey: TODAY });
  assert.equal(result.streak, 30);
  assert.equal(result.jokers, 2);
  assert.equal(result.nextJokerIn, null);
  assert.equal(result.badges.find(badge => badge.days === 30).earned, true);
  assert.equal(result.nextBadge.days, 66);
});

test('les niveaux demandent un peu plus d’XP à chaque palier', () => {
  assert.equal(levelFromXp(0).level, 1);
  assert.equal(levelFromXp(99).level, 1);
  assert.equal(levelFromXp(100).level, 2);
  assert.equal(levelFromXp(250).level, 3);
  const lvl6 = levelFromXp(100 + 150 + 200 + 250 + 300);
  assert.equal(lvl6.level, 6);
  assert.equal(lvl6.worldIndex, 1);
  assert.equal(lvl6.station, 1);
});

test('les quêtes du jour s’adaptent au jour de pesée', () => {
  assert.deepEqual(dailyQuests({ weighInExpected: true }).map(quest => quest.id), ['first', 'meals', 'weigh']);
  assert.deepEqual(dailyQuests({}).map(quest => quest.id), ['first', 'meals', 'score']);
  assert.equal(dailyQuests({ mealsPlanned: 1, mealsFollowed: 1 })[1].done, true);
});

test('aucune donnée : niveau 1, série 0, pas d’erreur', () => {
  const result = buildProgression([], { todayKey: TODAY });
  assert.equal(result.level.level, 1);
  assert.equal(result.streak, 0);
  assert.equal(result.today.quests.length, 3);
});

import { lowIntakePattern } from '../src/lib/wellbeing.js';

test('garde-fou : 3 jours sous 70 % du plan sur 5 déclenchent un message bienveillant', () => {
  const day = (dateKey, calRatio) => ({ dateKey, score: 40, calRatio });
  assert.equal(lowIntakePattern([day('a', 0.6), day('b', 0.95), day('c', 0.5), day('d', 1)]).flagged, false);
  const series = [day('a', 0.6), day('b', 0.95), day('c', 0.5), day('d', 0.65), { dateKey: 'today', score: null, inProgress: true }];
  const result = lowIntakePattern(series);
  assert.equal(result.flagged, true);
  assert.equal(result.lowDays, 3);
});

test('garde-fou : la journée en cours ne compte jamais', () => {
  const series = [{ dateKey: 'a', score: 40, calRatio: 0.5 }, { dateKey: 'b', score: 40, calRatio: 0.5 }, { dateKey: 'today', score: 20, calRatio: 0.3, inProgress: true }];
  assert.equal(lowIntakePattern(series).flagged, false);
});

import { pickVoice } from '../src/lib/voice.js';

test('voix de Pépine : une voix féminine et naturelle est préférée à Thomas', () => {
  const voices = [
    { name: 'Thomas', lang: 'fr-FR', localService: true },
    { name: 'Amélie', lang: 'fr-CA', localService: true },
    { name: 'Audrey (améliorée)', lang: 'fr-FR', localService: true },
    { name: 'Bad News', lang: 'fr-FR', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true },
  ];
  assert.equal(pickVoice(voices, 'fr-fr').name, 'Audrey (améliorée)');
  assert.equal(pickVoice(voices.filter(v => !v.name.startsWith('Audrey')), 'fr-fr').name, 'Amélie');
  assert.equal(pickVoice([{ name: 'Samantha', lang: 'en-US' }]), null);
});

import { existsSync } from 'node:fs';
import { tourAudioScript, buildTourSteps } from '../src/lib/tourSteps.js';

test('voix de Pépine : chaque étape de la visite a son enregistrement audio', () => {
  for (const { audio } of tourAudioScript()) {
    assert.ok(existsSync(new URL(`../public/audio/pepine/${audio}.mp3`, import.meta.url)), `audio manquant : ${audio} (lancer npm run voix:pepine)`);
  }
  for (const labels of [['lundi', 'mercredi', 'samedi'], ['lundi', 'samedi'], ['lundi', 'samedi (facultatif)']]) {
    assert.ok(buildTourSteps({ weighInLabels: labels }).find(step => step.id === 'weigh').audio);
  }
});
