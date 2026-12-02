import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, RECIPE_FOODS } from '../src/lib/recipeData.js';
import {
  buildPreferences, dynamicMealTarget, fitRecipe, formatAmount, friendlyQty,
  ideasForMeal, recipeAllowed, slotForMeal, suggestRecipes,
} from '../src/lib/recipeEngine.js';

const TARGETS = {
  breakfast: [{ p: 30, g: 75, l: 14 }, { p: 22, g: 55, l: 10 }],
  main: [{ p: 40, g: 85, l: 16 }, { p: 30, g: 60, l: 12 }, { p: 45, g: 110, l: 20 }],
  snack: [{ p: 20, g: 30, l: 8 }, { p: 15, g: 25, l: 5 }],
};

test('chaque recette référence des aliments connus et des créneaux valides', () => {
  const ids = new Set();
  for (const recipe of RECIPES) {
    assert.ok(!ids.has(recipe.id), `id en double : ${recipe.id}`);
    ids.add(recipe.id);
    assert.ok(recipe.steps.length > 0, recipe.id);
    assert.ok(recipe.slots.every(slot => ['breakfast', 'main', 'snack'].includes(slot)), recipe.id);
    for (const item of recipe.ingredients) {
      assert.ok(RECIPE_FOODS[item.food], `${recipe.id} : aliment inconnu ${item.food}`);
      assert.ok(['protein', 'carb', 'fat', 'fixed'].includes(item.role), `${recipe.id} : rôle ${item.role}`);
      assert.ok(item.base > 0, `${recipe.id} : quantité de base nulle pour ${item.food}`);
    }
    assert.ok(recipe.ingredients.some(item => item.role === 'protein'), `${recipe.id} : aucune protéine ajustable`);
  }
  assert.ok(RECIPES.length >= 30);
});

test('chaque repas a toujours plusieurs recettes bien calées', () => {
  const minimum = { breakfast: 2, main: 8, snack: 5 };
  for (const [slot, targets] of Object.entries(TARGETS)) {
    for (const target of targets) {
      const ok = suggestRecipes(target, { slot }).filter(result => result.fit.ok).length;
      assert.ok(ok >= minimum[slot], `${slot} ${JSON.stringify(target)} : ${ok} recettes calées`);
    }
  }
  // Et globalement, la grande majorité des combinaisons recette/cible passent.
  let ok = 0;
  let total = 0;
  for (const recipe of RECIPES) {
    for (const slot of recipe.slots) {
      for (const target of TARGETS[slot]) {
        total += 1;
        if (fitRecipe(recipe, target).fit.ok) ok += 1;
      }
    }
  }
  assert.ok(ok / total >= 0.8, `${ok}/${total} seulement`);
});

test('les quantités sont réalistes : pièces entières et grammes arrondis', () => {
  for (const recipe of RECIPES) {
    const { items, totals } = fitRecipe(recipe, { p: 40, g: 85, l: 16 });
    for (const item of items) {
      const food = RECIPE_FOODS[item.food];
      assert.equal(item.amount % food.step, 0, `${recipe.id} : ${item.food} = ${item.amount}`);
      if (food.piece) assert.ok(Number.isInteger(item.amount));
    }
    assert.ok(Number.isFinite(totals.cal) && totals.cal > 0);
  }
});

test('les calories du repas suivent les macros (4/4/9)', () => {
  const { totals } = fitRecipe(RECIPES.find(r => r.id === 'poulet-teriyaki-riz'), { p: 40, g: 85, l: 16 });
  const estimate = totals.p * 4 + totals.g * 4 + totals.l * 9;
  assert.ok(Math.abs(estimate - totals.cal) / totals.cal < 0.08);
});

test('les régimes et allergies excluent les bonnes recettes', () => {
  const vegan = buildPreferences({ dietaryStyle: 'vegan' });
  const allowed = RECIPES.filter(recipe => recipeAllowed(recipe, vegan));
  assert.ok(allowed.length >= 3);
  for (const recipe of allowed) {
    for (const item of recipe.ingredients) {
      const tags = RECIPE_FOODS[item.food].tags;
      assert.ok(!tags.some(tag => ['poultry', 'meat', 'fish', 'dairy', 'egg'].includes(tag)), `${recipe.id} contient ${item.food}`);
    }
  }
  const glutenFree = buildPreferences({ allergies: 'Intolérance au gluten' });
  assert.ok(RECIPES.filter(recipe => recipeAllowed(recipe, glutenFree)).every(recipe => recipe.ingredients.every(item => !RECIPE_FOODS[item.food].tags.includes('gluten'))));
  const noFish = buildPreferences({ exclusions: 'poisson, crevettes' });
  assert.equal(RECIPES.filter(recipe => recipeAllowed(recipe, noFish)).some(recipe => recipe.id === 'poke-saumon-avocat'), false);
});

test('la cible dynamique répartit ce qu’il reste sur les repas pas encore pris', () => {
  const item = (id, cal, p, g, l) => ({ id, name: id, qty: '100 g', cal, p, g, l });
  const basePlan = [
    { id: 'breakfast', items: [item('b', 500, 30, 60, 15)] },
    { id: 'lunch', items: [item('m', 700, 40, 80, 20)] },
    { id: 'dinner', items: [item('d', 700, 40, 80, 20)] },
  ];
  const dayTarget = { cal: 1900, p: 110, g: 220, l: 55 };
  // Petit-déjeuner pris mais plus copieux que prévu : il reste 1100 kcal pour 2 repas.
  const consumed = { cal: 800, p: 35, g: 100, l: 30 };
  const status = { 'breakfast-b': 'done' };
  const { target, openMeals } = dynamicMealTarget({ basePlan, plan: basePlan, status, consumed, dayTarget, mealId: 'lunch' });
  assert.equal(openMeals, 2);
  assert.equal(target.cal, 550);
  assert.equal(target.p, 38);
  assert.equal(target.g, 60);
  // Si on a déjà dépassé, la cible ne devient jamais négative.
  const over = dynamicMealTarget({ basePlan, plan: basePlan, status, consumed: { cal: 2500, p: 150, g: 300, l: 90 }, dayTarget, mealId: 'dinner' });
  assert.ok(Object.values(over.target).every(value => value === 0));
});

test('les suggestions respectent le créneau et classent les recettes calées en premier', () => {
  const results = suggestRecipes({ p: 20, g: 30, l: 8 }, { slot: 'snack' });
  assert.ok(results.length > 0);
  assert.ok(results.every(result => result.recipe.slots.includes('snack')));
  const firstNotOk = results.findIndex(result => !result.fit.ok);
  if (firstNotOk >= 0) assert.ok(results.slice(firstNotOk).every(result => !result.fit.ok));
  assert.equal(slotForMeal({ id: 'morning-snack', name: 'Collation matin' }), 'snack');
  assert.equal(slotForMeal({ id: 'breakfast', name: 'Petit déjeuner' }), 'breakfast');
  assert.equal(slotForMeal({ id: 'dinner', name: 'Repas soir' }), 'main');
});

test('les idées du plan sont stables pour un jour donné et variées', () => {
  const meal = { id: 'dinner', name: 'Repas soir', items: [{ id: 'x', name: 'x', qty: '1', cal: 640, p: 40, g: 80, l: 16 }] };
  const a = ideasForMeal(meal, { dateKey: '2026-12-02' }).map(item => item.recipe.id);
  const b = ideasForMeal(meal, { dateKey: '2026-12-02' }).map(item => item.recipe.id);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 3);
  assert.equal(ideasForMeal({ id: 'empty', items: [] }).length, 0);
});

test('l’affichage des quantités est lisible', () => {
  assert.equal(formatAmount('eggs', 3), '3 œufs');
  assert.equal(formatAmount('tortilla', 1), '1 tortilla complète');
  assert.equal(formatAmount('oliveOil', 10), '10 g (1 c. à soupe)');
  assert.equal(formatAmount('oliveOil', 5), '5 g (1 c. à café)');
  assert.equal(friendlyQty('192.6 g'), '190 g');
  assert.equal(friendlyQty('10.6 g'), '11 g');
  assert.equal(friendlyQty('2.6 pièces'), '2,5 pièces');
  assert.equal(friendlyQty('68.3 g'), '70 g');
});

test('aucune portion ne dépasse le maximum réaliste, même avec une grosse cible', () => {
  for (const recipe of RECIPES) {
    for (const target of [{ p: 60, g: 160, l: 30 }, { p: 45, g: 110, l: 20 }]) {
      for (const item of fitRecipe(recipe, target).items) {
        const max = RECIPE_FOODS[item.food].max;
        if (max && item.role !== 'fixed') assert.ok(item.amount <= max, `${recipe.id} : ${item.food} ${item.amount} > ${max}`);
      }
    }
  }
});

test('une recette garde toujours tous ses ingrédients (pas de curry coco sans coco)', () => {
  for (const recipe of RECIPES) {
    for (const target of [{ p: 40, g: 110, l: 6 }, { p: 30, g: 40, l: 30 }]) {
      const { items } = fitRecipe(recipe, target);
      assert.equal(items.length, recipe.ingredients.length, `${recipe.id} perd un ingrédient`);
    }
  }
});

test('les exclusions lisent des mots entiers (bœuf ≠ œuf, marathon ≠ thon)', () => {
  const david = buildPreferences({ dislikedFoods: 'Porc, bœuf.' });
  assert.equal(david.forbiddenTags.has('egg'), false);
  assert.ok(RECIPES.some(recipe => recipeAllowed(recipe, david) && recipe.ingredients.some(item => item.food === 'eggs')));
  assert.ok(RECIPES.filter(recipe => recipe.ingredients.some(item => item.food === 'leanBeef')).every(recipe => !recipeAllowed(recipe, david)));
  assert.equal(buildPreferences({ medical: '', exclusions: 'Je cours le marathon, s’il te plaît' }).forbiddenTags.size, 0);
  assert.equal(buildPreferences({ allergies: 'Aucune, problème possible, fromage bleu' }).forbiddenTags.size, 0);
  assert.ok(buildPreferences({ allergies: 'Allergie au blé' }).forbiddenTags.has('gluten'));
  assert.ok(buildPreferences({ allergies: 'fruits à coque' }).forbiddenTags.has('nuts'));
  assert.ok(buildPreferences({ allergies: 'noisettes et arachides' }).forbiddenTags.has('nuts'));
  assert.ok(buildPreferences({ allergies: 'Œufs' }).forbiddenTags.has('egg'));
  const noPeppers = buildPreferences({ dislikedFoods: 'poivron' });
  assert.ok(RECIPES.filter(recipe => recipe.ingredients.some(item => item.food === 'peppers')).every(recipe => !recipeAllowed(recipe, noPeppers)));
  const noGluten = buildPreferences({ allergies: 'sans gluten svp' });
  assert.ok(RECIPES.some(recipe => recipeAllowed(recipe, noGluten)));
});

test('midi et soir ne proposent pas le même plat le même jour', async () => {
  const { featuredAvoidLists } = await import('../src/lib/recipeEngine.js');
  const item = (cal, p, g, l) => [{ id: 'x', name: 'x', qty: '1', cal, p, g, l }];
  const meals = [
    { id: 'lunch', name: 'Repas midi', items: item(739, 49, 92, 18) },
    { id: 'dinner', name: 'Repas soir', items: item(755, 45, 84, 26) },
  ];
  const preferences = buildPreferences({ dislikedFoods: 'Porc, bœuf.' });
  for (let day = 1; day <= 28; day += 1) {
    const dateKey = `2026-12-${String(day).padStart(2, '0')}`;
    const avoid = featuredAvoidLists(meals, { preferences, dateKey });
    const lunch = ideasForMeal(meals[0], { preferences, dateKey: `${dateKey}-0`, avoid: avoid.lunch })[0].recipe.id;
    const dinner = ideasForMeal(meals[1], { preferences, dateKey: `${dateKey}-0`, avoid: avoid.dinner })[0].recipe.id;
    assert.notEqual(lunch, dinner, dateKey);
  }
});

test('recette personnalisée : variantes et grammages recalculent les macros', async () => {
  const { customizeRecipe, swapOptions, targetFromFit } = await import('../src/lib/recipeEngine.js');
  const recipe = RECIPES.find(r => r.id === 'smoothie-bowl-proteine');
  const target = { p: 20, g: 39, l: 9 };
  const fitted = fitRecipe(recipe, target);
  assert.deepEqual(targetFromFit(fitted.fit), target);
  // Sans changement : identique à la recette calée.
  const same = customizeRecipe(fitted, {});
  assert.equal(same.modified, false);
  assert.equal(same.totals.cal, fitted.totals.cal);
  // Variante : la whey devient protéine végétale, quantités recalculées et toujours calées.
  const wheyIndex = recipe.ingredients.findIndex(item => item.food === 'whey');
  assert.ok(swapOptions('whey').includes('soyProtein'));
  const vegan = customizeRecipe(fitted, { swaps: { [wheyIndex]: 'soyProtein' } });
  assert.equal(vegan.items[wheyIndex].food, 'soyProtein');
  assert.equal(vegan.modified, true);
  assert.ok(vegan.fit.ok);
  // Grammage manuel : la banane passe à 200 g, les glucides montent, le reste ne bouge pas.
  const bananaIndex = recipe.ingredients.findIndex(item => item.food === 'banana');
  const more = customizeRecipe(fitted, { amounts: { [bananaIndex]: 200 } });
  assert.equal(more.items[bananaIndex].amount, 200);
  assert.ok(more.totals.g > fitted.totals.g);
  assert.equal(more.items[wheyIndex].amount, fitted.items[wheyIndex].amount);
  // Grammage arrondi au pas de l'aliment et jamais nul.
  assert.equal(customizeRecipe(fitted, { amounts: { [bananaIndex]: 0 } }).items[bananaIndex].amount, 10);
  assert.equal(customizeRecipe(fitted, { amounts: { [bananaIndex]: 123 } }).items[bananaIndex].amount, 120);
  // Les variantes respectent les allergies (pas de soja pour une allergie au soja).
  assert.ok(!swapOptions('whey', buildPreferences({ allergies: 'soja' })).includes('soyProtein'));
});
