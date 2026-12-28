import { RECIPE_FOODS, RECIPES, fitRecipe, mealMacros, slotForMeal, suggestRecipes } from './recipeEngine.js';
import { localDateKey } from './date.js';
import { customMacros } from './customMeal.js';

// ---------------------------------------------------------------------------
// Planif de la semaine
// Chaque case (jour × repas) contient soit une recette, soit la « version
// simple » du plan. Une recette est toujours recalculée sur les macros du
// repas du jour : on ne stocke que son identifiant, les grammages suivent
// automatiquement le plan (et le type de journée choisi).
// ---------------------------------------------------------------------------

const DAY_MS = 86400000;
// Écart toléré sur une journée planifiée, par macro.
export const DAY_TOLERANCE = 0.1;
const keyToDate = key => { const [y, m, d] = String(key).split('-').map(Number); return new Date(y, m - 1, d); };

export const WEEKDAY_SHORT = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

// Lundi de la semaine qui contient `dateKey`.
export function weekStartKey(dateKey = localDateKey()) {
  const date = keyToDate(dateKey);
  const offset = (date.getDay() + 6) % 7;
  return localDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset));
}

export function addDaysKey(dateKey, days) {
  const date = keyToDate(dateKey);
  return localDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

export function weekDays(startKey) {
  return Array.from({ length: 7 }, (_, index) => addDaysKey(startKey, index));
}

export function weekRangeLabel(startKey) {
  const start = keyToDate(startKey);
  const end = keyToDate(addDaysKey(startKey, 6));
  const sameMonth = start.getMonth() === end.getMonth();
  const startLabel = start.toLocaleDateString('fr-FR', sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' });
  const endLabel = end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `${startLabel} – ${endLabel}`.replace(/\./g, '');
}

export const emptyWeek = () => ({ meals: {}, modes: {}, checked: {} });

// Ne garde que les semaines récentes (4 semaines en arrière, 4 en avant).
export function pruneWeeks(weeks = {}, todayKey = localDateKey()) {
  const current = keyToDate(weekStartKey(todayKey)).getTime();
  return Object.fromEntries(Object.entries(weeks).filter(([start]) => {
    const diff = (keyToDate(start).getTime() - current) / DAY_MS;
    return diff >= -28 && diff <= 28;
  }));
}

const recipeById = id => RECIPES.find(recipe => recipe.id === id) || null;

// Repas « comptés » : on ignore les compléments et ajouts IA.
const baseItems = meal => (meal?.items || []).filter(item => !item.aiAdded && !item.suppl);

const ZERO = () => ({ cal: 0, p: 0, g: 0, l: 0 });
const addTotals = (a, b) => ({ cal: a.cal + (Number(b.cal) || 0), p: a.p + (Number(b.p) || 0), g: a.g + (Number(b.g) || 0), l: a.l + (Number(b.l) || 0) });

// Recette calée sur une cible (par défaut les macros du repas du plan).
export function fittedChoice(meal, choice, target = mealMacros(meal)) {
  if (!choice?.recipeId) return null;
  const recipe = recipeById(choice.recipeId);
  if (!recipe) return null;
  return fitRecipe(recipe, target);
}

// Cible d'un repas en tenant compte des écarts des repas précédents du jour :
// si le petit-déj a un peu plus de lipides, le midi en prévoit un peu moins.
// La correction reste bornée (± 50 % du repas) pour garder des portions normales.
export function carriedTarget(goal, carry) {
  const out = { cal: goal.cal };
  for (const key of ['p', 'g', 'l']) out[key] = Math.min(goal[key] * 1.5, Math.max(goal[key] * 0.5, goal[key] - carry[key]));
  out.cal = out.p * 4 + out.g * 4 + out.l * 9;
  return out;
}

// Calcule toute la journée dans l'ordre des repas.
export function fitDay(plan = [], dayChoices = {}) {
  const result = {};
  let carry = ZERO();
  for (const meal of plan) {
    const goal = mealMacros(meal);
    const choice = dayChoices[meal.id];
    let macros = null;
    let fitted = null;
    if (choice?.simple) macros = goal;
    else if (choice?.custom) macros = customMacros(choice.custom);
    else if (choice?.recipeId) {
      fitted = fittedChoice(meal, choice, carriedTarget(goal, carry));
      macros = fitted?.totals || null;
    }
    if (macros) for (const key of ['p', 'g', 'l']) carry[key] += (Number(macros[key]) || 0) - goal[key];
    result[meal.id] = { goal, fitted, macros };
  }
  return result;
}

export function choiceMacros(meal, choice) {
  if (!choice) return null;
  if (choice.simple) return mealMacros(meal);
  if (choice.custom) return customMacros(choice.custom);
  const fitted = fittedChoice(meal, choice);
  return fitted ? fitted.totals : null;
}

// Bilan d'un jour : ce qui est planifié face à la cible du plan.
export function dayStats(plan = [], dayChoices = {}) {
  let target = ZERO();
  let planned = ZERO();
  let filled = 0;
  const day = fitDay(plan, dayChoices);
  for (const meal of plan) {
    target = addTotals(target, day[meal.id].goal);
    if (!day[meal.id].macros) continue;
    filled += 1;
    planned = addTotals(planned, day[meal.id].macros);
  }
  return { target, planned, filled, total: plan.length, complete: plan.length > 0 && filled === plan.length };
}

function hashString(value) {
  let hash = 0;
  for (const char of String(value)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

// Recettes candidates pour un repas : les mieux calées d'abord.
export function candidatesForMeal(meal, preferences, { limit = 12, target = mealMacros(meal) } = {}) {
  if (target.cal < 60) return [];
  const ranked = suggestRecipes(target, { slot: slotForMeal(meal), preferences });
  const good = ranked.filter(item => item.fit.ok);
  return (good.length >= 3 ? good : ranked).slice(0, limit);
}

// Écart d'un repas à sa cible, en g de macros pondérés (0 = parfait).
const gapScore = fitted => fitted.fit.details.reduce((sum, detail) => sum + Math.abs(detail.diff) / Math.max(detail.goal, 10), 0);

// Remplit les cases vides de la semaine. Les cases déjà choisies ne bougent
// pas. Variété : un plat revient au plus deux fois dans la semaine et jamais
// deux fois le même jour, tant qu'il reste d'autres recettes bien calées.
export function autoFillWeek({ days, planForDay, week = emptyWeek(), preferences }) {
  const meals = { ...week.meals };
  const usage = new Map();
  for (const day of days) for (const choice of Object.values(meals[day] || {})) {
    if (choice?.recipeId) usage.set(choice.recipeId, (usage.get(choice.recipeId) || 0) + 1);
  }
  const cache = new Map();
  const autoPicked = new Map();
  for (const day of days) {
    const plan = planForDay(day) || [];
    const dayMeals = { ...(meals[day] || {}) };
    const usedToday = new Set(Object.values(dayMeals).map(choice => choice?.recipeId).filter(Boolean));
    for (const meal of plan) {
      if (dayMeals[meal.id]) continue;
      // Cible du repas corrigée des écarts des repas déjà choisis ce jour-là.
      const day0 = fitDay(plan, dayMeals);
      const carry = { p: 0, g: 0, l: 0 };
      for (const row of plan) {
        if (row.id === meal.id) break;
        const info = day0[row.id];
        if (info.macros) for (const key of ['p', 'g', 'l']) carry[key] += info.macros[key] - info.goal[key];
      }
      const target = carriedTarget(mealMacros(meal), carry);
      const cacheKey = `${meal.id}:${['p', 'g', 'l'].map(key => Math.round(target[key])).join('/')}`;
      if (!cache.has(cacheKey)) cache.set(cacheKey, candidatesForMeal(meal, preferences, { target }));
      const pool = cache.get(cacheKey);
      if (pool.length === 0) { dayMeals[meal.id] = { simple: true }; continue; }
      // Variété : plats peu utilisés cette semaine, puis le mieux calé parmi eux.
      const offset = hashString(`${day}-${meal.id}`) % pool.length;
      const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
      const fresh = rotated.filter(item => !usedToday.has(item.recipe.id) && (usage.get(item.recipe.id) || 0) < 2);
      const options = (fresh.length ? fresh : rotated.filter(item => !usedToday.has(item.recipe.id))).slice(0, 4);
      const pick = (options.length ? options : rotated).reduce((best, item) => (!best || gapScore(item) < gapScore(best) - 0.05 ? item : best), null);
      dayMeals[meal.id] = { recipeId: pick.recipe.id };
      autoPicked.set(day, [...(autoPicked.get(day) || []), meal.id]);
      usedToday.add(pick.recipe.id);
      usage.set(pick.recipe.id, (usage.get(pick.recipe.id) || 0) + 1);
    }
    // Garantie macros : si la journée s'écarte trop de la cible (catalogue
    // trop limité pour ce régime), on remplace le plat le moins bien calé par
    // la version simple du plan, qui elle tombe juste.
    for (let guard = 0; guard < plan.length; guard += 1) {
      const stats = dayStats(plan, dayMeals);
      const off = ['p', 'g', 'l'].some(key => Math.abs(stats.planned[key] - stats.target[key]) > Math.max(6, stats.target[key] * DAY_TOLERANCE));
      if (!off) break;
      const fitted = fitDay(plan, dayMeals);
      const worst = autoPicked.get(day)?.filter(id => dayMeals[id]?.recipeId)
        .sort((a, b) => gapScore(fitted[b].fitted) - gapScore(fitted[a].fitted))[0];
      if (!worst) break;
      usage.set(dayMeals[worst].recipeId, Math.max(0, (usage.get(dayMeals[worst].recipeId) || 1) - 1));
      dayMeals[worst] = { simple: true };
    }
    meals[day] = dayMeals;
  }
  return { ...week, meals };
}

export function setChoice(week, day, mealId, choice) {
  const dayMeals = { ...(week.meals?.[day] || {}) };
  if (choice) dayMeals[mealId] = choice;
  else delete dayMeals[mealId];
  return { ...week, meals: { ...week.meals, [day]: dayMeals } };
}

export function countPlanned(week, days) {
  return days.reduce((sum, day) => sum + Object.values(week.meals?.[day] || {}).filter(Boolean).length, 0);
}

// ---------------------------------------------------------------------------
// Liste de courses
// ---------------------------------------------------------------------------

export const AISLES = [
  { id: 'produce', label: 'Fruits & légumes' },
  { id: 'protein', label: 'Viandes, poissons & tofu' },
  { id: 'fresh', label: 'Frais : laitiers & œufs' },
  { id: 'pantry', label: 'Épicerie : féculents & conserves' },
  { id: 'extras', label: 'Huiles, noix & poudres' },
  { id: 'other', label: 'Autres' },
];

const AISLE_BY_FOOD = {
  produce: ['vegetables', 'broccoli', 'greenBeans', 'spinach', 'mushrooms', 'tomato', 'cucumber', 'salad', 'peppers', 'banana', 'berries', 'apple', 'avocado', 'potato', 'sweetPotato', 'fruit', 'kiwi', 'mango', 'pear', 'pineapple', 'clementine', 'carrot', 'zucchini', 'cauliflower', 'asparagus', 'peas'],
  protein: ['chicken', 'turkey', 'leanBeef', 'salmon', 'trout', 'whiteFish', 'shrimp', 'smokedSalmon', 'chickenHam', 'tofu', 'turkeyMince', 'beefStrips', 'pork', 'seitan', 'tempeh', 'edamame'],
  fresh: ['greekYogurt', 'eggs', 'eggWhite', 'skyr', 'cottage', 'feta', 'mozzarella', 'gratedCheese', 'parmesan', 'soyYogurt', 'hummus'],
  pantry: ['oats', 'bread', 'tortilla', 'burgerBun', 'pita', 'riceCakes', 'rice', 'pasta', 'soba', 'couscous', 'quinoa', 'lentils', 'chickpeas', 'redBeans', 'tuna', 'tomatoSauce', 'coconutLight', 'soySauce', 'honey', 'darkChoco', 'compote', 'soyChunks', 'greenLentils', 'blackBeans', 'englishMuffin', 'bagel', 'cornTortilla', 'riceNoodles', 'dates', 'cocoa', 'puffedRice', 'cranberries'],
  extras: ['oliveOil', 'sesameOil', 'almonds', 'walnuts', 'peanutButter', 'whey', 'soyProtein', 'chia', 'coconutFlakes', 'pumpkinSeeds'],
};
const aisleOf = key => Object.keys(AISLE_BY_FOOD).find(aisle => AISLE_BY_FOOD[aisle].includes(key)) || 'other';

// Féculents pesés cuits dans le plan : on achète du sec (≈ poids cuit / facteur).
const COOKED_FACTOR = { rice: 2.6, pasta: 2.3, soba: 2.3, couscous: 2.4, quinoa: 2.7, lentils: 2.4, greenLentils: 2.4, riceNoodles: 2.4 };
const CANNED = { chickpeas: 240, redBeans: 240, blackBeans: 240, tuna: 140 }; // grammes égouttés par boîte standard

// Noms libres du plan → aliment connu (l'ordre compte : le plus précis d'abord).
const NAME_ALIASES = [
  ['eggWhite', /blancs? d.?oeufs?/], ['eggs', /\boeufs?\b/],
  ['chickenHam', /jambon/], ['smokedSalmon', /saumon fume/], ['chicken', /poulet/], ['turkey', /dinde/],
  ['leanBeef', /boeuf|steak hache|viande hachee/], ['tuna', /\bthon\b/], ['salmon', /saumon/], ['trout', /truite/],
  ['whiteFish', /cabillaud|colin|merlu|lieu|poisson blanc/], ['shrimp', /crevette/], ['tofu', /tofu/],
  ['soyYogurt', /yaourt soja|yogourt soja/], ['skyr', /skyr/], ['cottage', /cottage/], ['whey', /whey/],
  ['soyProtein', /proteine vegetale/], ['hummus', /houmous|hummus/],
  ['sweetPotato', /patate douce/], ['potato', /pommes? de terre/], ['rice', /\briz\b/], ['pasta', /\bpates\b/],
  ['quinoa', /quinoa/], ['couscous', /semoule|couscous/], ['lentils', /lentille/], ['chickpeas', /pois chiche/],
  ['oats', /avoine/], ['bread', /\bpain\b/], ['banana', /banane/], ['berries', /fruits rouges|myrtille|framboise/],
  ['apple', /\bpommes?\b/], ['compote', /compote/], ['fruit', /fruit/], ['oliveOil', /huile d.?olive/],
  ['avocado', /avocat/], ['almonds', /amande/], ['walnuts', /\bnoix\b/], ['peanutButter', /cacahuete/],
  ['vegetables', /legumes/],
];

const normalize = value => String(value || '').toLowerCase().normalize('NFD')
  .replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

const exactFoodKey = name => Object.keys(RECIPE_FOODS).find(key => normalize(RECIPE_FOODS[key].name) === normalize(name)) || null;

export function foodKeyForName(name) {
  const text = normalize(name);
  const exact = exactFoodKey(name);
  if (exact) return exact;
  return NAME_ALIASES.find(([, pattern]) => pattern.test(text))?.[0] || null;
}

function parseQty(qty) {
  const match = String(qty || '').trim().match(/^([\d.,]+)\s*(.*)$/);
  if (!match) return null;
  const value = Number.parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  const unitText = normalize(match[2]);
  const unit = /piece|unite|tranche/.test(unitText) ? 'piece' : /\bml\b|\bcl\b|\bl\b/.test(unitText) ? 'ml' : 'g';
  return { value: /\bcl\b/.test(unitText) ? value * 10 : /^l$/.test(unitText) ? value * 1000 : value, unit };
}

// Repas du plan → repas modifiable à la main (point de départ du client).
export function customFromMeal(meal) {
  return { items: baseItems(meal).map(item => {
    const qty = parseQty(item.qty) || { value: 1, unit: 'piece' };
    const per = Object.fromEntries(['cal', 'p', 'g', 'l'].map(key => [key, (Number(item[key]) || 0) / qty.value]));
    return { name: item.name, amount: qty.value, unit: qty.unit, per, fromPlan: true };
  }) };
}

const ceilTo = (value, step) => Math.ceil(value / step) * step;
function niceWeight(grams, unit = 'g') {
  if (grams >= 1000) return `${String(Math.ceil(grams / 100) / 10).replace('.', ',')} ${unit === 'ml' ? 'L' : 'kg'}`;
  const rounded = grams < 30 ? ceilTo(grams, 5) : grams < 200 ? ceilTo(grams, 10) : ceilTo(grams, 50);
  return `${rounded} ${unit}`;
}

function spoonsLabel(grams) {
  const spoons = Math.max(1, Math.round(grams / 10));
  return `≈ ${spoons} c. à soupe`;
}

// Quantité « à acheter » lisible, avec une précision utile en second.
export function shoppingQuantity(foodKey, amount, unit = 'g') {
  const food = RECIPE_FOODS[foodKey];
  if (unit === 'piece' || food?.piece) {
    const count = Math.ceil(amount - 0.01);
    const label = food ? (count > 1 ? (food.plural || `${food.name}s`) : food.name) : '';
    if (foodKey === 'eggs') return { main: `${count} ${count > 1 ? 'œufs' : 'œuf'}`, detail: count >= 6 ? `≈ ${Math.ceil(count / 6)} boîte${Math.ceil(count / 6) > 1 ? 's' : ''} de 6` : '' };
    return { main: food ? `${count} ${label.toLowerCase()}` : `${count} pièce${count > 1 ? 's' : ''}`, detail: '' };
  }
  if (COOKED_FACTOR[foodKey]) {
    return { main: `${niceWeight(amount / COOKED_FACTOR[foodKey])} sec`, detail: `≈ ${niceWeight(amount)} une fois cuit` };
  }
  if (CANNED[foodKey]) {
    const cans = Math.max(1, Math.ceil(amount / CANNED[foodKey]));
    return { main: `${cans} boîte${cans > 1 ? 's' : ''}`, detail: `${niceWeight(amount)} égouttés` };
  }
  if (['oliveOil', 'sesameOil', 'soySauce'].includes(foodKey)) return { main: niceWeight(amount, unit), detail: spoonsLabel(amount) };
  if (foodKey === 'bread') return { main: niceWeight(amount), detail: `≈ ${Math.ceil(amount / 40)} tranches` };
  if (foodKey === 'banana') return { main: `${Math.max(1, Math.ceil(amount / 120))} banane${amount > 120 ? 's' : ''}`, detail: niceWeight(amount) };
  if (foodKey === 'avocado') return { main: `${Math.max(1, Math.ceil(amount / 140))} avocat${amount > 140 ? 's' : ''}`, detail: niceWeight(amount) };
  return { main: niceWeight(amount, unit), detail: '' };
}

// Aliments très courants qu'on ne liste pas (on les a en principe).
const PANTRY_HINT = 'Sel, poivre, épices, herbes, ail, oignon et citron : vérifie tes placards.';

// entries : [{ day, meal, choice, fitted? }] pour toute la semaine
// (`fitted` = la recette telle que calée dans la journée, voir fitDay).
export function buildShoppingList(entries = []) {
  const lines = new Map();
  const add = (key, { name, foodKey, amount, unit, mealRef }) => {
    const line = lines.get(key) || { key, name, foodKey, amount: 0, unit, meals: new Set() };
    line.amount += amount;
    line.meals.add(mealRef);
    lines.set(key, line);
  };
  entries.forEach(({ meal, choice, day, fitted: dayFitted }, index) => {
    if (!meal || !choice) return;
    const mealRef = `${day || index}:${meal.id}`;
    if (choice.recipeId) {
      const fitted = dayFitted || fittedChoice(meal, choice);
      for (const item of fitted?.items || []) {
        const food = RECIPE_FOODS[item.food];
        add(`food:${item.food}`, { name: food?.name || item.food, foodKey: item.food, amount: item.amount, unit: food?.piece ? 'piece' : 'g', mealRef });
      }
      return;
    }
    if (choice.simple || choice.custom) {
      const rows = choice.custom
        ? choice.custom.items.map(item => ({ name: item.name, qty: { value: item.amount, unit: item.unit }, exact: !item.fromPlan }))
        : baseItems(meal).map(item => ({ name: item.name, qty: parseQty(item.qty) }));
      for (const item of rows) {
        const qty = item.qty;
        if (!qty || !(qty.value > 0)) continue;
        // Aliment ajouté à la main : on garde son nom précis (« Cuisse de
        // poulet » ne doit pas devenir « Filet de poulet »).
        let foodKey = item.exact ? exactFoodKey(item.name) : foodKeyForName(item.name);
        const food = foodKey ? RECIPE_FOODS[foodKey] : null;
        // Unités incompatibles (ex. « 2 pièces » de riz) : on garde le nom tel quel.
        if (foodKey && Boolean(food?.piece) !== (qty.unit === 'piece') && !(qty.unit === 'piece' && foodKey === 'eggs')) foodKey = null;
        let amount = qty.value;
        // Féculent noté « cru » ou « sec » dans le plan : on le ramène en poids cuit.
        if (foodKey && COOKED_FACTOR[foodKey] && /\b(cru|crus|sec|secs)\b/.test(normalize(item.name))) amount *= COOKED_FACTOR[foodKey];
        if (foodKey) add(`food:${foodKey}`, { name: food?.name || item.name, foodKey, amount, unit: food?.piece || foodKey === 'eggs' ? 'piece' : qty.unit, mealRef });
        else add(`name:${normalize(item.name)}:${qty.unit}`, { name: item.name, foodKey: null, amount, unit: qty.unit, mealRef });
      }
    }
  });
  const sections = AISLES.map(aisle => ({ ...aisle, items: [] }));
  for (const line of lines.values()) {
    const aisle = line.foodKey ? aisleOf(line.foodKey) : (() => { const guess = foodKeyForName(line.name); return guess ? aisleOf(guess) : 'other'; })();
    const quantity = shoppingQuantity(line.foodKey, line.amount, line.unit);
    sections.find(section => section.id === aisle).items.push({ key: line.key, name: line.name, ...quantity, mealCount: line.meals.size });
  }
  for (const section of sections) section.items.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const visible = sections.filter(section => section.items.length);
  return { sections: visible, total: visible.reduce((sum, section) => sum + section.items.length, 0), pantryHint: PANTRY_HINT };
}

// Texte à partager (Messages, Notes, WhatsApp…).
export function shoppingListText(list, { title = 'Liste de courses', checked = {} } = {}) {
  const lines = [`🛒 ${title}`];
  for (const section of list.sections) {
    const items = section.items.filter(item => !checked[item.key]);
    if (!items.length) continue;
    lines.push('', section.label.toUpperCase());
    for (const item of items) lines.push(`☐ ${item.name} — ${item.main}`);
  }
  lines.push('', list.pantryHint);
  return lines.join('\n');
}

// Toutes les cases planifiées d'une semaine, prêtes pour la liste de courses.
export function weekEntries({ days, planForDay, week }) {
  const entries = [];
  for (const day of days) {
    const plan = planForDay(day) || [];
    const choices = week.meals?.[day] || {};
    const fitted = fitDay(plan, choices);
    for (const meal of plan) if (choices[meal.id]) entries.push({ day, meal, choice: choices[meal.id], fitted: fitted[meal.id]?.fitted || null });
  }
  return entries;
}
