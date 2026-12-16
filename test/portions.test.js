import test from 'node:test';
import assert from 'node:assert/strict';
import { portionFor, parseQty, realUnitLabel, realCountFromInput, portionShortcuts, portionLabel } from '../src/lib/portions.js';

test('les œufs se comptent à l’unité (gros œuf 53 g)', () => {
  assert.equal(portionFor('Oeuf entier').grams, 53);
  assert.equal(portionFor('Œufs entiers').grams, 53);
  assert.equal(portionFor("Blanc d'oeuf").grams, 33);
  assert.equal(portionFor('Oeuf de caille').grams, 9);
  assert.equal(portionFor('Oeufs cocotte'), null);
  assert.equal(portionFor('Oeufs de saumon'), null);
  assert.equal(portionFor('Blanc de poulet'), null);
});

test('lecture des quantités', () => {
  assert.deepEqual(parseQty('2.5 pièces'), { value: 2.5, unit: 'piece' });
  assert.deepEqual(parseQty('120 g'), { value: 120, unit: 'g' });
  assert.deepEqual(parseQty('250 ml'), { value: 250, unit: 'ml' });
  assert.deepEqual(parseQty('2 gros œufs'), { value: 2, unit: 'piece' });
});

test('case « Réel » : unité claire', () => {
  assert.equal(realUnitLabel({ name: 'Œufs entiers', qty: '3 pièces' }), 'œuf(s) · 53 g');
  assert.equal(realUnitLabel({ name: 'Riz', qty: '80 g' }), 'g');
  assert.equal(realUnitLabel({ name: 'Wrap', qty: '1 pièce' }), 'pièce(s)');
});

test('bug « 100 g d’œufs = 7000 kcal » : 100 tapé devient ≈ 1,9 œuf', () => {
  const egg = { name: 'Œufs entiers', qty: '3 pièces' };
  assert.deepEqual(realCountFromInput(egg, 100), { value: 1.9, converted: true, grams: 100 });
  assert.deepEqual(realCountFromInput(egg, 2), { value: 2, converted: false });
  assert.deepEqual(realCountFromInput({ name: 'Riz', qty: '80 g' }, 100), { value: 100, converted: false });
});

test('raccourcis d’ajout : 1 gros œuf (53 g)', () => {
  const s = portionShortcuts({ name: 'Oeuf entier' });
  assert.equal(s[0].label, '1 gros œuf (53 g)');
  assert.equal(s[1].grams, 106);
  assert.equal(portionShortcuts({ name: 'Riz' }).length, 0);
  assert.equal(portionLabel(portionFor('Oeuf entier'), 2), '2 gros œufs (106 g)');
});
