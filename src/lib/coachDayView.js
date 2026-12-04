// Vue coach d'une journée client : le plan COMPLET du jour, chaque aliment
// avec son état tel que le client le voit dans son Journal.
//   done → coché (fait)   skip → sauté (non pris)   todo → pas encore coché

const parseGrams = qty => {
  const match = String(qty || '').replace(',', '.').match(/([\d.]+)\s*g\b/i);
  return match ? Number(match[1]) : null;
};

export function itemState(status, mealId, itemId) {
  const value = status?.[`${mealId}-${itemId}`];
  return value === 'done' || value === 'skip' ? value : 'todo';
}

export function buildCoachDayView(row) {
  const plan = Array.isArray(row?.plan_json) ? row.plan_json : [];
  const status = row?.status_json || {};
  const realQty = row?.real_qty_json || {};
  const totals = { done: 0, skip: 0, todo: 0, total: 0 };

  const meals = plan
    .filter(meal => Array.isArray(meal?.items) && meal.items.length > 0)
    .map(meal => {
      const counts = { done: 0, skip: 0, todo: 0 };
      const items = meal.items.map(item => {
        const state = itemState(status, meal.id, item.id);
        counts[state] += 1;
        totals[state] += 1;
        totals.total += 1;
        const planned = parseGrams(item.qty);
        const real = Number(realQty[`${meal.id}-${item.id}`]);
        const hasRealQty = state === 'done' && Number.isFinite(real) && real > 0 && planned !== null && real !== planned;
        return { item, state, realQty: hasRealQty ? real : null };
      });
      const mealState = counts.todo === items.length
        ? 'todo'
        : counts.done + counts.skip === items.length
          ? (counts.done === 0 ? 'skip' : 'done')
          : 'partial';
      return { meal, items, counts, mealState };
    });

  return { meals, totals };
}
