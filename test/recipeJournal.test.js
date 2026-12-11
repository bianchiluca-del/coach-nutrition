import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRecipe, undoRecipe } from '../src/lib/recipeJournal.js';
import { dayAdherence } from '../src/lib/adherence.js';
import { ideasForRemaining, recipeTaste } from '../src/lib/recipeEngine.js';

const plan = [{ id: 'lunch', name: 'Midi', items: [
  { id: 'rice', name: 'Riz', qty: '150 g', cal: 200, p: 4, g: 44, l: 1 },
  { id: 'chicken', name: 'Poulet', qty: '150 g', cal: 165, p: 33, g: 0, l: 3 },
] }];
const fitted = { recipe: { id: 'bowl', name: 'Bowl poulet' }, totals: { cal: 520, p: 40, g: 55, l: 14 }, items: [{ food: 'chicken', amount: 150 }, { food: 'rice', amount: 180 }] };

const consumed = state => dayAdherence({ plan: state.plan, status: state.status, realQty: state.realQty || {}, target: { cal: 2000, p: 150, g: 200, l: 60 } }).consumed.cal;

test('une recette compte dans le compteur et remplace le repas prévu (pas de double comptage)', () => {
  const next = applyRecipe({ plan, status: {}, realQty: {} }, 'lunch', fitted, { now: 1 });
  assert.equal(next.status['lunch-rice'], 'skip');
  assert.equal(next.status['lunch-chicken'], 'skip');
  assert.equal(next.status['lunch-recipe-1'], 'done');
  assert.equal(Math.round(consumed(next)), 520);
  assert.equal(next.item.recipeIngredients.length, 2);
  assert.match(next.item.recipeIngredients[0].amount, /150/);
});

test('ce qui était déjà coché reste compté', () => {
  const next = applyRecipe({ plan, status: { 'lunch-rice': 'done' } }, 'lunch', fitted, { now: 1 });
  assert.equal(next.status['lunch-rice'], 'done');
  assert.equal(Math.round(consumed(next)), 720);
});

test('changer de recette remplace la précédente', () => {
  const first = applyRecipe({ plan, status: {} }, 'lunch', fitted, { now: 1 });
  const second = applyRecipe(first, 'lunch', { ...fitted, recipe: { id: 'pasta', name: 'Pâtes' }, totals: { cal: 600, p: 30, g: 80, l: 12 } }, { now: 2 });
  assert.equal(second.plan[0].items.filter(item => item.recipeId).length, 1);
  assert.equal(Math.round(consumed(second)), 600);
});

test('une demi-portion compte pour moitié', () => {
  const next = applyRecipe({ plan, status: {} }, 'lunch', fitted, { now: 1 });
  next.realQty['lunch-recipe-1'] = 0.5;
  assert.equal(Math.round(consumed(next)), 260);
});

test('revenir au plan remet les aliments exactement comme avant', () => {
  const before = { plan, status: { 'lunch-rice': 'done' }, realQty: {} };
  const applied = applyRecipe(before, 'lunch', fitted, { now: 1 });
  const twice = applyRecipe(applied, 'lunch', { ...fitted, recipe: { id: 'pasta', name: 'Pâtes' } }, { now: 2 });
  const back = undoRecipe(twice, 'lunch', 'recipe-2');
  assert.deepEqual(back.status, { 'lunch-rice': 'done' });
  assert.equal(back.plan[0].items.length, 2);
  assert.equal(Math.round(consumed(back)), 200);
});

test('reste du jour : la recette remplace tout ce qui n’a pas été coché, et se retire proprement', () => {
  const plan = [
    { id: 'lunch', items: [{ id: 'a', cal: 300, p: 20, g: 30, l: 10 }] },
    { id: 'dinner', items: [{ id: 'b', cal: 400, p: 30, g: 40, l: 10 }, { id: 'c', cal: 100, p: 5, g: 5, l: 5 }] },
  ];
  const status = { 'dinner-c': 'done' };
  const fitted = ideasForRemaining({ cal: 700, p: 50, g: 70, l: 20 }, { taste: 'savory' })[0];
  const applied = applyRecipe({ plan, status, realQty: {} }, 'dinner', fitted, { coverRestOfDay: true, now: 1 });
  assert.equal(applied.status['lunch-a'], 'skip');
  assert.equal(applied.status['dinner-b'], 'skip');
  assert.equal(applied.status['dinner-c'], 'done');
  assert.equal(applied.status['dinner-recipe-1'], 'done');
  const undone = undoRecipe(applied, 'dinner', 'recipe-1');
  assert.deepEqual(undone.status, { 'dinner-c': 'done' });
});

test('reste du jour : le choix sucré / salé filtre bien les recettes', () => {
  const left = { cal: 600, p: 45, g: 60, l: 18 };
  assert.ok(ideasForRemaining(left, { taste: 'sweet' }).every(item => recipeTaste(item.recipe) === 'sweet'));
  assert.ok(ideasForRemaining(left, { taste: 'savory' }).every(item => recipeTaste(item.recipe) === 'savory'));
  assert.deepEqual(ideasForRemaining({ cal: 80, p: 5, g: 5, l: 2 }), []);
});
