import { RECIPE_FOODS, RECIPES } from './recipeData.js';
import { nameIsExcluded, normalizeRestrictionText, restrictionTagsFor } from './foodRestrictions.js';

// ---------------------------------------------------------------------------
// Calculateur de recettes
// Principe : chaque recette a des ingrédients « protéine », « féculent » et
// « matière grasse » ajustables, et des ingrédients fixes (légumes, sauces).
// On cherche les 3 multiplicateurs qui rapprochent le plus le repas des
// macros visées, puis on arrondit chaque quantité à une valeur réaliste
// (œufs entiers, 5 g d'huile, 10 g de riz…).
// ---------------------------------------------------------------------------

const MACROS = ['p', 'g', 'l'];
const ROLES = ['protein', 'carb', 'fat'];
const FACTOR_BOUNDS = { protein: [0.5, 2.6], carb: [0.3, 3], fat: [0.25, 3] };
export const FIT_TOLERANCE = 0.15;

const round1 = value => Math.round(value * 10) / 10;
const normalizeText = value => String(value || '').toLowerCase().normalize('NFD')
  .replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

export function macrosOf(foodKey, amount) {
  const food = RECIPE_FOODS[foodKey];
  if (!food || !amount) return { cal: 0, p: 0, g: 0, l: 0 };
  const ratio = food.piece ? amount : amount / 100;
  return { cal: food.cal * ratio, p: food.p * ratio, g: food.g * ratio, l: food.l * ratio };
}

function addMacros(a, b) {
  return { cal: a.cal + b.cal, p: a.p + b.p, g: a.g + b.g, l: a.l + b.l };
}

const ZERO = { cal: 0, p: 0, g: 0, l: 0 };

export function sumMacros(list) {
  return list.reduce((acc, item) => addMacros(acc, item), ZERO);
}

function roundAmount(foodKey, amount, role) {
  const food = RECIPE_FOODS[foodKey];
  const step = food?.step || 5;
  if (amount <= 0) return 0;
  let rounded = Math.round(amount / step) * step;
  // Un ingrédient ajustable qui « disparaît » au profit d'un autre est retiré,
  // sauf la protéine principale qui reste toujours présente.
  if (rounded === 0) rounded = step;
  if (food?.min && rounded < food.min) rounded = food.min;
  return rounded;
}

// Résout les multiplicateurs par descente de coordonnées bornée
// (moindres carrés pondérés : chaque macro pèse selon sa cible).
function solveFactors(groups, fixed, target) {
  const active = ROLES.filter(role => groups[role].some(macro => macro.p + macro.g + macro.l > 0));
  const contribution = Object.fromEntries(ROLES.map(role => [role, sumMacros(groups[role])]));
  const factors = Object.fromEntries(ROLES.map(role => [role, active.includes(role) ? 1 : 0]));
  const weight = Object.fromEntries(MACROS.map(m => [m, 1 / Math.max(Number(target[m]) || 0, 8) ** 2]));
  for (let iteration = 0; iteration < 80; iteration += 1) {
    for (const role of active) {
      let numerator = 0;
      let denominator = 0;
      for (const m of MACROS) {
        const others = fixed[m] + ROLES.filter(r => r !== role).reduce((sum, r) => sum + factors[r] * contribution[r][m], 0);
        numerator += weight[m] * contribution[role][m] * ((Number(target[m]) || 0) - others);
        denominator += weight[m] * contribution[role][m] ** 2;
      }
      if (denominator <= 0) continue;
      const [lo, hi] = FACTOR_BOUNDS[role];
      factors[role] = Math.min(hi, Math.max(lo, numerator / denominator));
    }
  }
  return factors;
}

export function fitAssessment(actual, target) {
  const details = MACROS.map(m => {
    const goal = Math.max(0, Number(target[m]) || 0);
    const diff = actual[m] - goal;
    const tolerance = Math.max(goal * FIT_TOLERANCE, 5);
    return { macro: m, goal, actual: actual[m], diff, ok: Math.abs(diff) <= tolerance, score: Math.abs(diff) / Math.max(goal, 10) };
  });
  return { ok: details.every(item => item.ok), score: details.reduce((sum, item) => sum + item.score, 0), details };
}

export function fitRecipe(recipe, target) {
  // Un ingrédient qui atteint sa portion maximale réaliste devient fixe,
  // et on recalcule les autres pour compenser (3 passes suffisent).
  const capped = new Map();
  let factors = { protein: 1, carb: 1, fat: 1 };
  for (let pass = 0; pass < 3; pass += 1) {
    const groups = { protein: [], carb: [], fat: [] };
    let fixed = ZERO;
    recipe.ingredients.forEach((ingredient, index) => {
      if (ingredient.role === 'fixed' || capped.has(index)) fixed = addMacros(fixed, macrosOf(ingredient.food, capped.get(index) ?? ingredient.base));
      else groups[ingredient.role].push(macrosOf(ingredient.food, ingredient.base));
    });
    factors = solveFactors(groups, fixed, target);
    let changed = false;
    recipe.ingredients.forEach((ingredient, index) => {
      if (ingredient.role === 'fixed' || capped.has(index)) return;
      const cap = RECIPE_FOODS[ingredient.food]?.max ?? Infinity;
      if (ingredient.base * factors[ingredient.role] > cap) { capped.set(index, cap); changed = true; }
    });
    if (!changed) break;
  }
  const items = recipe.ingredients.map((ingredient, index) => {
    let amount;
    if (ingredient.role === 'fixed') amount = ingredient.base;
    else if (capped.has(index)) amount = roundAmount(ingredient.food, capped.get(index), ingredient.role);
    else amount = roundAmount(ingredient.food, Math.min(RECIPE_FOODS[ingredient.food]?.max ?? Infinity, ingredient.base * factors[ingredient.role]), ingredient.role);
    const macros = macrosOf(ingredient.food, amount);
    return { ...ingredient, amount, macros: { cal: round1(macros.cal), p: round1(macros.p), g: round1(macros.g), l: round1(macros.l) } };
  }).filter(item => item.amount > 0);
  const totalsRaw = sumMacros(items.map(item => item.macros));
  const totals = { cal: Math.round(totalsRaw.cal), p: round1(totalsRaw.p), g: round1(totalsRaw.g), l: round1(totalsRaw.l) };
  return { recipe, items, totals, fit: fitAssessment(totals, target) };
}

// ----- Recette personnalisée par le client -----
// Cible du repas retrouvée depuis le calibrage d'une recette déjà calée.
export function targetFromFit(fit) {
  const target = { p: 0, g: 0, l: 0 };
  for (const detail of fit?.details || []) target[detail.macro] = detail.goal;
  return target;
}

// Remplace des ingrédients (par index) en gardant leur rôle dans la recette.
export function substituteRecipe(recipe, swaps = {}) {
  return { ...recipe, ingredients: recipe.ingredients.map((ingredient, index) => (swaps[index] ? { ...ingredient, food: swaps[index] } : ingredient)) };
}

// Variantes possibles d'un ingrédient, en respectant allergies et régime.
export function swapOptions(foodKey, preferences) {
  return (RECIPE_FOODS[foodKey]?.swaps || []).filter(key => RECIPE_FOODS[key] && foodAllowed(key, preferences));
}

// Applique variantes puis grammages choisis par le client. Une variante
// recalcule les quantités pour rester calé ; un grammage saisi à la main est
// gardé tel quel et le calibrage (macros, badge) est recalculé.
export function customizeRecipe(fitted, { swaps = {}, amounts = {} } = {}) {
  const target = targetFromFit(fitted.fit);
  const hasSwaps = Object.keys(swaps).length > 0;
  const base = hasSwaps ? fitRecipe(substituteRecipe(fitted.recipe, swaps), target) : fitted;
  const items = base.items.map((item, index) => {
    const override = amounts[index];
    if (override === undefined || override === null) return item;
    const food = RECIPE_FOODS[item.food];
    const step = food?.step || 5;
    const amount = Math.max(step, Math.round(Number(override) / step) * step);
    const macros = macrosOf(item.food, amount);
    return { ...item, amount, macros: { cal: round1(macros.cal), p: round1(macros.p), g: round1(macros.g), l: round1(macros.l) }, edited: true };
  });
  const totalsRaw = sumMacros(items.map(item => item.macros));
  const totals = { cal: Math.round(totalsRaw.cal), p: round1(totalsRaw.p), g: round1(totalsRaw.g), l: round1(totalsRaw.l) };
  const modified = hasSwaps || Object.keys(amounts).length > 0;
  return { ...base, items, totals, fit: fitAssessment(totals, target), modified };
}

// ----- Préférences alimentaires du client -----

export function buildPreferences(answers = {}) {
  const text = normalizeRestrictionText([answers.allergies, answers.exclusions, answers.dislikedFoods].filter(Boolean).join(' '));
  return { dietaryStyle: answers.dietaryStyle || 'omnivore', forbiddenTags: restrictionTagsFor(text), text };
}

const DIET_EXCLUSIONS = {
  pescetarian: ['poultry', 'meat'],
  vegetarian: ['poultry', 'meat', 'fish', 'shellfish'],
  vegan: ['poultry', 'meat', 'fish', 'shellfish', 'dairy', 'egg', 'vegetarian'],
};

export function foodAllowed(foodKey, preferences) {
  const food = RECIPE_FOODS[foodKey];
  if (!food) return false;
  if (!preferences) return true;
  const excluded = DIET_EXCLUSIONS[preferences.dietaryStyle] || [];
  if (food.tags.some(tag => excluded.includes(tag) || preferences.forbiddenTags?.has(tag))) return false;
  return !nameIsExcluded(food.name, preferences.text);
}

export function recipeDietLabels(recipe) {
  const tags = new Set(recipe.ingredients.flatMap(item => RECIPE_FOODS[item.food]?.tags || []));
  const hasMeat = tags.has('poultry') || tags.has('meat');
  const hasFish = tags.has('fish') || tags.has('shellfish');
  const vegan = !hasMeat && !hasFish && !tags.has('dairy') && !tags.has('egg') && !tags.has('vegetarian');
  if (vegan) return ['vegan', 'vegetarian'];
  if (!hasMeat && !hasFish) return ['vegetarian'];
  if (!hasMeat) return ['pescetarian'];
  return [];
}

export function recipeAllowed(recipe, preferences) {
  return recipe.ingredients.every(item => foodAllowed(item.food, preferences));
}

// ----- Repas et créneaux -----

export function slotForMeal(meal) {
  const id = String(meal?.id || '');
  const name = normalizeText(meal?.name);
  if (id === 'breakfast' || /petit dej|premiere prise/.test(name)) return 'breakfast';
  if (id.includes('snack') || /collation|gouter|encas/.test(name)) return 'snack';
  return 'main';
}

export function mealMacros(meal) {
  return sumMacros((meal?.items || []).filter(item => !item.aiAdded && !item.suppl).map(item => ({ cal: Number(item.cal) || 0, p: Number(item.p) || 0, g: Number(item.g) || 0, l: Number(item.l) || 0 })));
}

export const FILTERS = [
  { id: 'quick', label: 'Moins de 15 min', test: recipe => recipe.minutes <= 15 },
  { id: 'no-cook', label: 'Sans cuisson', test: recipe => recipe.tags.includes('no-cook') },
  { id: 'nomade', label: 'À emporter', test: recipe => recipe.tags.includes('nomade') },
  { id: 'batch', label: 'Batch cooking', test: recipe => recipe.tags.includes('batch') },
  { id: 'vegetarian', label: 'Végétarien', test: recipe => recipeDietLabels(recipe).includes('vegetarian') },
];

export function suggestRecipes(target, { slot = 'main', preferences, filters = [], query = '', limit = 50 } = {}) {
  const search = normalizeText(query);
  const activeFilters = FILTERS.filter(filter => filters.includes(filter.id));
  return RECIPES
    .filter(recipe => recipe.slots.includes(slot))
    .filter(recipe => recipeAllowed(recipe, preferences))
    .filter(recipe => activeFilters.every(filter => filter.test(recipe)))
    .filter(recipe => !search || normalizeText(`${recipe.name} ${recipe.category} ${recipe.ingredients.map(item => RECIPE_FOODS[item.food]?.name).join(' ')}`).includes(search))
    .map(recipe => fitRecipe(recipe, target))
    .sort((a, b) => Number(b.fit.ok) - Number(a.fit.ok) || a.fit.score - b.fit.score)
    .slice(0, limit);
}

// ----- Reste du jour : sucré ou salé -----
// Le soir, le client choisit l'envie (sucré / salé) et on cale une recette
// sur ce qu'il lui reste à manger. Calcul 100 % local, aucun appel IA.
const SAVORY_SNACKS = new Set(['houmous-crudites-galettes', 'oeufs-durs-pomme-galettes']);

export function recipeTaste(recipe) {
  if (recipe.category === 'Sucré') return 'sweet';
  if (recipe.category === 'Collations') return SAVORY_SNACKS.has(recipe.id) ? 'savory' : 'sweet';
  return 'savory';
}

export function ideasForRemaining(remaining, { taste = 'savory', preferences, count = 3 } = {}) {
  const target = {
    cal: Math.max(0, Number(remaining?.cal) || 0),
    p: Math.max(0, Number(remaining?.p) || 0),
    g: Math.max(0, Number(remaining?.g) || 0),
    l: Math.max(0, Number(remaining?.l) || 0),
  };
  if (target.cal < 150) return [];
  return RECIPES
    .filter(recipe => recipeTaste(recipe) === taste)
    .filter(recipe => recipeAllowed(recipe, preferences))
    .map(recipe => fitRecipe(recipe, target))
    .sort((a, b) => Number(b.fit.ok) - Number(a.fit.ok) || a.fit.score - b.fit.score)
    .slice(0, count);
}

function hashString(value) {
  let hash = 0;
  for (const char of String(value)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

// Idées pour un repas du plan : on garde les recettes bien calées et on fait
// tourner la suggestion principale selon le jour, pour varier sans effort.
export function ideasForMeal(meal, { preferences, dateKey = '', count = 3, avoid = [] } = {}) {
  const target = mealMacros(meal);
  if (target.cal < 60) return [];
  const ranked = suggestRecipes(target, { slot: slotForMeal(meal), preferences });
  if (ranked.length === 0) return [];
  const good = ranked.filter(item => item.fit.ok).slice(0, Math.max(count * 2, 6));
  const rest = ranked.filter(item => !item.fit.ok);
  // La suggestion principale tourne chaque jour, mais uniquement parmi les
  // recettes bien calées ; on ne complète avec des « proches » qu'en dernier.
  const offset = good.length ? hashString(`${dateKey}-${meal.id}`) % good.length : 0;
  const rotated = [...good.slice(offset), ...good.slice(0, offset)];
  // Une recette déjà proposée à un autre repas du jour passe après les autres.
  const avoided = new Set(avoid);
  const ordered = [...rotated.filter(item => !avoided.has(item.recipe.id)), ...rotated.filter(item => avoided.has(item.recipe.id))];
  return [...ordered, ...rest].slice(0, count);
}

// Pour chaque repas du plan, la liste des recettes déjà mises en avant aux
// repas précédents : midi et soir ne proposent pas le même plat le même jour.
export function featuredAvoidLists(meals = [], { preferences, dateKey = '' } = {}) {
  const seen = [];
  const lists = {};
  for (const meal of meals) {
    lists[meal.id] = [...seen];
    const [first] = ideasForMeal(meal, { preferences, dateKey: `${dateKey}-0`, avoid: seen });
    if (first) seen.push(first.recipe.id);
  }
  return lists;
}

// ----- Cible dynamique selon ce qui a déjà été mangé -----
// Le reste de la journée est réparti entre les repas pas encore pris,
// au prorata de leur poids dans le plan.
export function dynamicMealTarget({ basePlan = [], plan = [], status = {}, consumed, dayTarget, mealId }) {
  const mealIsTaken = meal => (meal.items || []).some(item => status[`${meal.id}-${item.id}`] === 'done');
  const meals = basePlan.filter(meal => !meal.conditional);
  const current = plan.length ? plan : meals;
  const open = meals.filter(meal => meal.id === mealId || !mealIsTaken(current.find(row => row.id === meal.id) || meal));
  const shares = open.map(meal => ({ id: meal.id, macros: mealMacros(meal) }));
  const remaining = Object.fromEntries(['cal', ...MACROS].map(key => [key, (Number(dayTarget?.[key]) || 0) - (Number(consumed?.[key]) || 0)]));
  const selected = shares.find(item => item.id === mealId);
  if (!selected) return { target: { cal: 0, p: 0, g: 0, l: 0 }, remaining, openMeals: open.length };
  const target = {};
  for (const key of ['cal', ...MACROS]) {
    const total = shares.reduce((sum, item) => sum + item.macros[key], 0);
    const share = total > 0 ? selected.macros[key] / total : 1 / shares.length;
    target[key] = Math.max(0, Math.round(remaining[key] * share));
  }
  return { target, remaining, openMeals: open.length };
}

// ----- Affichage des quantités -----

function spoonHint(food, amount) {
  if (food.spoon === 'oil' || food.spoon === 'soupe') {
    if (amount === 5) return '1 c. à café';
    if (amount % 10 === 0) return `${amount / 10} c. à soupe`;
    return `${String(amount / 10).replace('.', ',')} c. à soupe`;
  }
  if (food.spoon === 'café') return amount === 5 ? '1 c. à café' : `${amount / 5} c. à café`;
  if (food.spoon === 'soupe15') return amount === 15 ? '1 c. à soupe' : amount === 10 ? '2 c. à café' : '';
  return '';
}

export function formatAmount(foodKey, amount) {
  const food = RECIPE_FOODS[foodKey];
  if (!food) return `${amount}`;
  if (food.piece) {
    const label = amount > 1 ? (food.plural || `${food.name}s`) : food.name;
    return `${amount} ${label.toLowerCase()}`;
  }
  const spoon = spoonHint(food, amount);
  return spoon ? `${amount} g (${spoon})` : `${amount} g`;
}

// Arrondit une quantité du plan « brut » pour un affichage humain
// (192,6 g → 190 g ; 2,6 pièces → 2,5).
export function friendlyQty(qty) {
  const text = String(qty || '').trim();
  const match = text.match(/^([\d.,]+)\s*(.*)$/);
  if (!match) return text;
  const value = Number.parseFloat(match[1].replace(',', '.'));
  const unit = match[2] || 'g';
  if (!Number.isFinite(value)) return text;
  if (/pi[eè]ce/i.test(unit)) {
    const rounded = Math.max(1, Math.round(value * 2) / 2);
    return `${String(rounded).replace('.', ',')} ${rounded > 1 ? 'pièces' : 'pièce'}`;
  }
  if (/^g$|^ml$/i.test(unit.trim())) {
    const step = value < 20 ? 1 : value < 100 ? 5 : 10;
    return `${Math.round(value / step) * step} ${unit.trim()}`;
  }
  return `${Math.round(value)} ${unit}`;
}

export { RECIPES, RECIPE_FOODS };
