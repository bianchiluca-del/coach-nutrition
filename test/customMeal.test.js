import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { balanceCustom, customItemFromFood, customMacros, dbFoodAllowed, searchFoods } from '../src/lib/customMeal.js';
import { buildShoppingList, customFromMeal, dayStats, weekEntries } from '../src/lib/weekPlanner.js';
import { buildPreferences, fitAssessment, suggestRecipes } from '../src/lib/recipeEngine.js';

const meal = { id: 'breakfast', name: 'Petit déjeuner', items: [
  { id: 'a', name: 'Protéine végétale', qty: '30 g', cal: 111, p: 24, g: 1.8, l: 0.9 },
  { id: 'b', name: 'Pain complet', qty: '60 g', cal: 148, p: 5.4, g: 24.6, l: 2.4 },
  { id: 'c', name: 'Fruit de saison', qty: '150 g', cal: 78, p: 1, g: 17, l: 0.3 },
  { id: 's', name: 'Créatine', qty: '5 g', cal: 0, p: 0, g: 0, l: 0, suppl: true },
] };
const target = { cal: 336, p: 31, g: 43, l: 4 };

test('petit déjeuner léger : du choix bien calé, même sans produit laitier', () => {
  for (const [allergies, minimum] of [['lactose', 5], ['lait, soja', 2], ['gluten', 2], ['œufs, lait', 4]]) {
    const ok = suggestRecipes(target, { slot: 'breakfast', preferences: buildPreferences({ allergies }) }).filter(row => row.fit.ok);
    assert.ok(ok.length >= minimum, `${allergies} : ${ok.length}`);
  }
  assert.ok(suggestRecipes(target, { slot: 'breakfast', preferences: buildPreferences({ dietaryStyle: 'vegan' }) }).length >= 4);
});

test('un repas composé part du plan et compte dans la journée et les courses', () => {
  const custom = customFromMeal(meal);
  assert.equal(custom.items.length, 3);
  assert.ok(Math.abs(customMacros(custom).p - 30.4) < 0.2);
  custom.items.push(customItemFromFood({ name: 'Cuisse de poulet', cal: 177, p: 19, g: 0, l: 11 }, 80));
  const stats = dayStats([meal], { breakfast: { custom } });
  assert.equal(stats.complete, true);
  assert.ok(stats.planned.p > 45);
  const week = { meals: { d: { breakfast: { custom } } } };
  const items = buildShoppingList(weekEntries({ days: ['d'], planForDay: () => [meal], week })).sections.flatMap(section => section.items);
  assert.equal(items.length, 4);
  assert.ok(items.some(item => item.name === 'Cuisse de poulet'));
  assert.ok(items.some(item => item.key === 'food:bread'));
});

test('ajuster les quantités rapproche le repas de la cible', () => {
  const custom = customFromMeal(meal);
  custom.items[0].amount = 15; custom.items[1].amount = 100;
  const fit = fitAssessment(customMacros(balanceCustom(custom, target)), target);
  assert.ok(fit.ok, JSON.stringify(fit));
});

const source = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const start = source.indexOf('const ALIMENTS_DB = ') + 'const ALIMENTS_DB = '.length;
const foodDb = new Function(`return ${source.slice(start, source.indexOf('\n};', start) + 2)}`)();

test('la recherche masque ce que le client ne peut pas manger', () => {
  const noDairy = buildPreferences({ allergies: 'lactose' });
  const names = (query, preferences) => searchFoods(foodDb, query, preferences, 50).results.map(food => food.name);
  assert.deepEqual(names('skyr', noDairy), []);
  assert.ok(searchFoods(foodDb, 'skyr', noDairy).hidden > 0);
  assert.ok(names('yaourt', noDairy).every(name => /soja|coco|vegetal/.test(name)));
  assert.ok(names('yaourt', noDairy).includes('Yaourt soja nature'));
  assert.ok(!foodDb.fromages.some(food => dbFoodAllowed(food.name, 'fromages', noDairy)));
  for (const name of ['Beurre', 'Pesto', 'Creme liquide legere 12%', 'Whey isolate']) assert.equal(Object.entries(foodDb).some(([category, foods]) => foods.some(food => food.name === name) && dbFoodAllowed(name, category, noDairy)), false, name);
  const vegan = buildPreferences({ dietaryStyle: 'vegan' });
  assert.deepEqual(names('poulet', vegan), []);
  assert.ok(names('tofu', vegan).length > 2);
  assert.ok(names('steak hache').length > 2);
  const noNuts = buildPreferences({ allergies: 'fruits à coque' });
  assert.equal(foodDb.oleagineux.filter(food => dbFoodAllowed(food.name, 'oleagineux', noNuts)).some(food => /noix|amande|cajou|pistache/i.test(food.name)), false);
});

test('grand choix : chaque régime a de quoi varier, et chaque aliment a son rayon', async () => {
  const { RECIPES, RECIPE_FOODS } = await import('../src/lib/recipeData.js');
  const { AISLES, buildShoppingList: build } = await import('../src/lib/weekPlanner.js');
  assert.ok(RECIPES.length >= 110);
  const main = { p: 35, g: 60, l: 10 };
  const snack = { p: 20, g: 30, l: 5 };
  for (const answers of [{}, { allergies: 'lactose' }, { allergies: 'gluten' }, { allergies: 'œufs' }, { dietaryStyle: 'vegetarian' }, { dietaryStyle: 'vegan' }]) {
    const count = (target, slot) => suggestRecipes(target, { slot, preferences: buildPreferences(answers) }).filter(row => row.fit.ok).length;
    assert.ok(count(main, 'main') >= 6, `repas ${JSON.stringify(answers)} : ${count(main, 'main')}`);
    assert.ok(count(snack, 'snack') >= 7, `collations ${JSON.stringify(answers)} : ${count(snack, 'snack')}`);
  }
  assert.ok(AISLES.length > 0);
  for (const recipe of RECIPES) {
    const list = build([{ day: 'd', meal, choice: { recipeId: recipe.id } }]);
    assert.ok(!list.sections.some(section => section.id === 'other'), recipe.id);
    for (const item of recipe.ingredients) assert.ok(RECIPE_FOODS[item.food].swaps?.every(key => RECIPE_FOODS[key]) ?? true, item.food);
  }
});
