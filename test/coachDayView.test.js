import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachDayView, itemState } from '../src/lib/coachDayView.js';

const row = {
  plan_json: [
    { id: 'breakfast', name: 'Petit déjeuner', items: [{ id: 'a', name: 'Oeuf', qty: '3' }, { id: 'b', name: 'Banane', qty: '120 g' }] },
    { id: 'lunch', name: 'Midi', items: [{ id: 'c', name: 'Riz', qty: '200 g' }] },
    { id: 'dinner', name: 'Soir', items: [{ id: 'd', name: 'Poulet', qty: '150 g' }, { id: 'e', name: 'Huile', qty: '10 g' }] },
    { id: 'empty', name: 'Vide', items: [] },
  ],
  status_json: { 'breakfast-a': 'done', 'breakfast-b': 'done', 'dinner-d': 'done', 'dinner-e': 'skip' },
  real_qty_json: { 'breakfast-b': 150, 'dinner-d': 150 },
};

test('le coach voit aussi les aliments pas encore cochés', () => {
  const { meals, totals } = buildCoachDayView(row);
  assert.deepEqual(totals, { done: 3, skip: 1, todo: 1, total: 5 });
  assert.equal(meals.length, 3, 'un repas sans aliment est ignoré');
  const lunch = meals.find(m => m.meal.id === 'lunch');
  assert.equal(lunch.mealState, 'todo');
  assert.equal(lunch.items[0].state, 'todo');
});

test('état du repas : fait, en cours, pas pris', () => {
  const { meals } = buildCoachDayView(row);
  assert.equal(meals[0].mealState, 'done');
  assert.equal(meals[2].mealState, 'done');
  const partial = buildCoachDayView({ ...row, status_json: { 'breakfast-a': 'done' } });
  assert.equal(partial.meals[0].mealState, 'partial');
  const skipped = buildCoachDayView({ ...row, status_json: { 'lunch-c': 'skip' } });
  assert.equal(skipped.meals[1].mealState, 'skip');
});

test('le grammage réel n’est affiché que s’il diffère du plan', () => {
  const { meals } = buildCoachDayView(row);
  assert.equal(meals[0].items[1].realQty, 150);
  assert.equal(meals[2].items[0].realQty, null);
});

test('données vides ou incomplètes ne cassent pas la vue', () => {
  assert.deepEqual(buildCoachDayView(null).totals, { done: 0, skip: 0, todo: 0, total: 0 });
  assert.equal(itemState(undefined, 'x', 'y'), 'todo');
  assert.equal(itemState({ 'x-y': 'weird' }, 'x', 'y'), 'todo');
});
