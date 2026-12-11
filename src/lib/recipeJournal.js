// Lien recettes ↔ journal : une recette choisie remplace le repas prévu,
// compte dans le compteur du jour, et peut être annulée pour revenir au plan.
import { formatAmount } from './recipeEngine.js';
import { RECIPE_FOODS } from './recipeData.js';

const round1 = value => Math.round((Number(value) || 0) * 10) / 10;

export const PORTION_CHOICES = [0.5, 0.75, 1, 1.25, 1.5];
export const portionLabel = value => {
  const labels = { 0.5: '½', 0.75: '¾', 1: '1', 1.25: '1¼', 1.5: '1½', 2: '2' };
  return labels[value] || String(value).replace('.', ',');
};

export const isRecipeItem = item => Boolean(item?.recipeId);

// Élément du journal créé à partir d'une recette calculée (quantités incluses).
export function buildRecipeItem(fitted, { now = Date.now() } = {}) {
  return {
    id: `recipe-${now}`,
    name: fitted.recipe.name,
    qty: '1 portion',
    cal: Math.round(fitted.totals.cal),
    p: round1(fitted.totals.p),
    g: round1(fitted.totals.g),
    l: round1(fitted.totals.l),
    manualAdded: true,
    aiAdded: true,
    recipeId: fitted.recipe.id,
    recipeIngredients: (fitted.items || []).map(item => ({
      name: RECIPE_FOODS[item.food]?.name || item.food,
      amount: formatAmount(item.food, item.amount),
    })),
  };
}

/**
 * Applique une recette au repas `mealId`.
 * - les aliments du plan pas encore cochés passent en « pas pris » ;
 * - une recette déjà choisie pour ce repas est remplacée (pas de double comptage) ;
 * - ce qui a déjà été coché reste compté (le client l'a vraiment mangé) ;
 * - les statuts d'avant sont mémorisés pour pouvoir revenir au plan.
 */
export function applyRecipe({ plan = [], status = {}, realQty = {} }, mealId, fitted, options = {}) {
  const meal = plan.find(row => row.id === mealId);
  if (!meal || !fitted?.recipe) return null;
  const { coverRestOfDay = false, ...itemOptions } = options || {};
  const item = buildRecipeItem(fitted, itemOptions);
  const nextStatus = { ...status };
  const nextRealQty = { ...realQty };
  const previous = {};
  let removed = [];
  // « Reste du jour » : la recette remplace tout ce qui n'a pas été coché
  // dans la journée, sinon le reste serait compté deux fois.
  if (coverRestOfDay) {
    plan.forEach(row => {
      if (row.id === mealId || row.conditional) return;
      row.items.forEach(entry => {
        const key = `${row.id}-${entry.id}`;
        if (entry.aiAdded || nextStatus[key] === 'done' || nextStatus[key] === 'skip') return;
        previous[key] = status[key] ?? null;
        nextStatus[key] = 'skip';
      });
    });
  }
  meal.items.forEach(row => {
    const key = `${mealId}-${row.id}`;
    if (isRecipeItem(row)) {
      // L'ancienne recette disparaît, mais on garde ce qu'elle avait remplacé.
      Object.assign(previous, row.replacedStatus || {});
      removed.push(row.id);
      delete nextStatus[key];
      delete nextRealQty[key];
      return;
    }
    if (!row.aiAdded && nextStatus[key] !== 'done') {
      if (!(key in previous)) previous[key] = status[key] ?? null;
      nextStatus[key] = 'skip';
    }
  });
  item.replacedStatus = previous;
  const nextPlan = plan.map(row => (row.id !== mealId ? row : { ...row, items: [...row.items.filter(entry => !removed.includes(entry.id)), item] }));
  nextStatus[`${mealId}-${item.id}`] = 'done';
  return { plan: nextPlan, status: nextStatus, realQty: nextRealQty, item };
}

// Revenir au plan : retire la recette et remet les aliments comme avant.
export function undoRecipe({ plan = [], status = {}, realQty = {} }, mealId, itemId) {
  const meal = plan.find(row => row.id === mealId);
  const item = meal?.items.find(row => row.id === itemId);
  if (!item || !isRecipeItem(item)) return null;
  const nextStatus = { ...status };
  const nextRealQty = { ...realQty };
  delete nextStatus[`${mealId}-${itemId}`];
  delete nextRealQty[`${mealId}-${itemId}`];
  Object.entries(item.replacedStatus || {}).forEach(([key, value]) => {
    if (value === null || value === undefined) delete nextStatus[key];
    else nextStatus[key] = value;
  });
  const nextPlan = plan.map(row => (row.id !== mealId ? row : { ...row, items: row.items.filter(entry => entry.id !== itemId) }));
  return { plan: nextPlan, status: nextStatus, realQty: nextRealQty };
}
