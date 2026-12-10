import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_TOLERANCE, autoFillWeek, weekEntries, buildShoppingList, countPlanned, dayStats, fittedChoice, foodKeyForName, setChoice, shoppingListText, shoppingQuantity, weekDays, weekStartKey } from '../src/lib/weekPlanner.js';
import { buildPreferences } from '../src/lib/recipeEngine.js';

const plan = [
  { id: 'breakfast', name: 'Petit déjeuner', items: [
    { id: 'b1', name: 'Skyr nature', qty: '200 g', cal: 124, p: 21, g: 8, l: 0.4 },
    { id: 'b2', name: 'Flocons d’avoine', qty: '50 g', cal: 186, p: 6.5, g: 30, l: 3.5 },
    { id: 'b3', name: 'Banane', qty: '120 g', cal: 107, p: 1.3, g: 27.6, l: 0.4 },
  ] },
  { id: 'lunch', name: 'Repas midi', items: [
    { id: 'l1', name: 'Filet de poulet', qty: '160 g', cal: 176, p: 35.5, g: 1.6, l: 3.2 },
    { id: 'l2', name: 'Riz basmati cuit', qty: '200 g', cal: 260, p: 5.4, g: 56, l: 0.6 },
    { id: 'l3', name: 'Légumes variés', qty: '250 g', cal: 75, p: 3.75, g: 12.5, l: 0.75 },
    { id: 'l4', name: 'Huile d’olive', qty: '10 g', cal: 88, p: 0, g: 0, l: 10 },
  ] },
  { id: 'snack', name: 'Goûter', items: [
    { id: 's1', name: 'Skyr nature', qty: '170 g', cal: 105, p: 17.9, g: 6.8, l: 0.3 },
    { id: 's2', name: 'Fruit de saison', qty: '160 g', cal: 83, p: 1, g: 19, l: 0.3 },
    { id: 'sup', name: 'Créatine', qty: '5 g', cal: 0, p: 0, g: 0, l: 0, suppl: true },
  ] },
  { id: 'dinner', name: 'Repas soir', items: [
    { id: 'd1', name: 'Cabillaud', qty: '170 g', cal: 139, p: 30.6, g: 0, l: 1.2 },
    { id: 'd2', name: 'Pommes de terre cuites', qty: '280 g', cal: 238, p: 5, g: 50.4, l: 1.1 },
    { id: 'd3', name: 'Légumes variés', qty: '300 g', cal: 90, p: 4.5, g: 15, l: 0.9 },
    { id: 'd4', name: 'Huile d’olive', qty: '6 g', cal: 53, p: 0, g: 0, l: 6 },
  ] },
];
const preferences = buildPreferences({});

test('la semaine commence le lundi', () => {
  assert.equal(weekStartKey('2026-12-10'), '2026-12-07'); // jeudi → lundi
  assert.equal(weekStartKey('2026-12-13'), '2026-12-07'); // dimanche → lundi
  assert.equal(weekStartKey('2026-12-07'), '2026-12-07');
  assert.deepEqual(weekDays('2026-12-28').slice(-2), ['2027-01-02', '2027-01-03']);
});

test('remplir la semaine couvre chaque repas, varie les plats et respecte les choix existants', () => {
  const days = weekDays('2026-12-07');
  const start = setChoice({ meals: {}, modes: {}, checked: {} }, days[0], 'lunch', { simple: true });
  const week = autoFillWeek({ days, planForDay: () => plan, week: start, preferences });
  assert.equal(countPlanned(week, days), 28);
  assert.deepEqual(week.meals[days[0]].lunch, { simple: true });
  const counts = {};
  for (const day of days) {
    const ids = Object.values(week.meals[day]).map(choice => choice.recipeId).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, `même plat deux fois le ${day}`);
    ids.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
  }
  assert.ok(Object.keys(counts).length >= 8, 'pas assez de variété');
});

test('une recette planifiée reste calée sur les macros du repas', () => {
  const days = weekDays('2026-12-07');
  const week = autoFillWeek({ days, planForDay: () => plan, preferences });
  for (const day of days) {
  const stats = dayStats(plan, week.meals[day]);
  assert.equal(stats.complete, true);
  for (const key of ['p', 'g', 'l']) {
    const gap = Math.abs(stats.planned[key] - stats.target[key]);
    assert.ok(gap <= Math.max(6, stats.target[key] * DAY_TOLERANCE), `${day} ${key} trop éloigné : ${stats.planned[key]} vs ${stats.target[key]}`);
  }
  }
});

test('le végétarien ne reçoit ni viande ni poisson', () => {
  const days = weekDays('2026-12-07');
  const veggie = buildPreferences({ dietaryStyle: 'vegetarian' });
  const week = autoFillWeek({ days, planForDay: () => plan, preferences: veggie });
  for (const day of days) for (const meal of plan) {
    const fitted = fittedChoice(meal, week.meals[day][meal.id]);
    for (const item of fitted?.items || []) assert.ok(!['chicken', 'turkey', 'leanBeef', 'salmon', 'trout', 'whiteFish', 'shrimp', 'tuna', 'smokedSalmon', 'chickenHam'].includes(item.food), `${item.food} le ${day}`);
  }
});

test('la liste de courses additionne les quantités et regroupe par rayon', () => {
  const entries = ['2026-12-07', '2026-12-08'].map(day => ({ day, meal: plan[1], choice: { simple: true } }));
  const list = buildShoppingList(entries);
  const all = list.sections.flatMap(section => section.items);
  const chicken = all.find(item => item.key === 'food:chicken');
  assert.equal(chicken.main, '350 g'); // 2 × 160 g arrondis pour l'achat
  assert.equal(chicken.mealCount, 2);
  const rice = all.find(item => item.key === 'food:rice');
  assert.match(rice.main, /sec$/); // riz pesé cuit → acheté sec
  assert.ok(list.sections.find(section => section.id === 'protein').items.some(item => item.key === 'food:chicken'));
  assert.ok(!all.some(item => /cr[ée]atine/i.test(item.name)), 'les compléments ne sont pas des courses');
});

test('une recette ajoute ses propres ingrédients à la liste', () => {
  const list = buildShoppingList([{ day: 'd', meal: plan[1], choice: { recipeId: 'poulet-teriyaki-riz' } }]);
  const keys = list.sections.flatMap(section => section.items.map(item => item.key));
  for (const key of ['food:chicken', 'food:rice', 'food:broccoli', 'food:soySauce']) assert.ok(keys.includes(key), key);
  const text = shoppingListText(list, { checked: { 'food:broccoli': true } });
  assert.match(text, /Filet de poulet/);
  assert.doesNotMatch(text, /Brocolis/);
});

test('quantités pratiques en magasin', () => {
  assert.deepEqual(shoppingQuantity('eggs', 9, 'piece'), { main: '9 œufs', detail: '≈ 2 boîtes de 6' });
  assert.equal(shoppingQuantity('chickpeas', 300).main, '2 boîtes');
  assert.equal(shoppingQuantity('chicken', 1240).main, '1,3 kg');
  assert.equal(foodKeyForName('Steak haché 5 %'), 'leanBeef');
  assert.equal(foodKeyForName('Pommes de terre cuites'), 'potato');
  assert.equal(foodKeyForName('Blancs d’œufs liquides'), 'eggWhite');
});

test('la liste de la semaine suit les grammages calés jour par jour', () => {
  const days = weekDays('2026-12-07');
  const week = autoFillWeek({ days, planForDay: () => plan, preferences });
  const list = buildShoppingList(weekEntries({ days, planForDay: () => plan, week }));
  assert.ok(list.total >= 12, `liste trop courte : ${list.total}`);
  assert.ok(list.sections.length >= 4);
  const empty = buildShoppingList(weekEntries({ days, planForDay: () => plan, week: { meals: {} } }));
  assert.equal(empty.total, 0);
});
