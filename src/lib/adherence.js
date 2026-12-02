// ---------------------------------------------------------------------------
// Score d'assiduité du jour (0 à 100)
//   45 pts : repas du plan réellement pris (au prorata de ce qui a été mangé)
//   35 pts : précision calorique (pleine note à ±7 %, 0 au-delà de ±30 %)
//   20 pts : protéines atteintes (pleine note dès 90 % de la cible)
// Un jour sans rien de noté n'est pas compté : on ne punit pas un oubli,
// on ne montre simplement pas de point ce jour-là.
// ---------------------------------------------------------------------------

const ZERO = () => ({ cal: 0, p: 0, g: 0, l: 0 });

function parseGrams(qty) {
  const match = String(qty || '').match(/^(\d+(?:[.,]\d+)?)/);
  return match ? Number.parseFloat(match[1].replace(',', '.')) : null;
}

function add(acc, item, ratio = 1) {
  acc.cal += (Number(item.cal) || 0) * ratio;
  acc.p += (Number(item.p) || 0) * ratio;
  acc.g += (Number(item.g) || 0) * ratio;
  acc.l += (Number(item.l) || 0) * ratio;
  return acc;
}

// Même règle que le Journal : un aliment coché compte, avec le grammage réel s'il a été saisi.
export function consumedForMeal(meal, status = {}, realQty = {}) {
  return (meal?.items || []).reduce((acc, item) => {
    const key = `${meal.id}-${item.id}`;
    if (status[key] !== 'done') return acc;
    const planned = parseGrams(item.qty);
    const real = realQty?.[key];
    const ratio = real !== undefined && real !== null && planned > 0 ? Number(real) / planned : 1;
    return add(acc, item, Number.isFinite(ratio) ? ratio : 1);
  }, ZERO());
}

export function targetForMeal(meal) {
  return (meal?.items || []).filter(item => !item.aiAdded && !item.suppl).reduce((acc, item) => add(acc, item), ZERO());
}

export function targetForPlan(plan = []) {
  return plan.filter(meal => !meal.conditional).reduce((acc, meal) => {
    const target = targetForMeal(meal);
    return { cal: acc.cal + target.cal, p: acc.p + target.p, g: acc.g + target.g, l: acc.l + target.l };
  }, ZERO());
}

export function scoreLevel(score) {
  if (score === null || score === undefined) return { id: 'none', label: 'Pas de données', tone: 'slate' };
  if (score >= 85) return { id: 'excellent', label: 'Excellent', tone: 'emerald' };
  if (score >= 70) return { id: 'good', label: 'Très bien', tone: 'teal' };
  if (score >= 50) return { id: 'ok', label: 'Correct', tone: 'amber' };
  return { id: 'restart', label: 'À relancer', tone: 'rose' };
}

const clamp01 = value => Math.max(0, Math.min(1, value));

export function dayAdherence({ plan = [], status = {}, realQty = {}, target, carryover } = {}) {
  const goal = target && Number(target.cal) > 0 ? target : targetForPlan(plan);
  const consumed = plan.reduce((acc, meal) => {
    const eaten = consumedForMeal(meal, status, realQty);
    return { cal: acc.cal + eaten.cal, p: acc.p + eaten.p, g: acc.g + eaten.g, l: acc.l + eaten.l };
  }, {
    cal: Number(carryover?.cal) || 0,
    p: Number(carryover?.p) || 0,
    g: Number(carryover?.g) || 0,
    l: Number(carryover?.l) || 0,
  });
  const plannedMeals = plan.filter(meal => !meal.conditional && targetForMeal(meal).cal > 0);
  const mealCredits = plannedMeals.map(meal => {
    const mealTarget = targetForMeal(meal).cal;
    const eaten = consumedForMeal(meal, status, realQty).cal;
    return mealTarget > 0 ? clamp01(eaten / mealTarget) : 0;
  });
  const mealsFollowed = mealCredits.filter(credit => credit >= 0.5).length;
  const anythingLogged = consumed.cal > 0 || Object.values(status || {}).some(value => value === 'done');
  if (!anythingLogged || !(goal.cal > 0)) {
    return { score: null, level: scoreLevel(null), consumed, target: goal, mealsFollowed, mealsPlanned: plannedMeals.length, calRatio: 0, proteinRatio: 0 };
  }
  const mealsPart = plannedMeals.length ? mealCredits.reduce((sum, credit) => sum + credit, 0) / plannedMeals.length : 0;
  const calRatio = consumed.cal / goal.cal;
  const calGap = Math.abs(calRatio - 1);
  const calPart = calGap <= 0.07 ? 1 : clamp01(1 - (calGap - 0.07) / 0.23);
  const proteinRatio = goal.p > 0 ? consumed.p / goal.p : 1;
  const proteinPart = clamp01(proteinRatio / 0.9);
  const score = Math.round(mealsPart * 45 + calPart * 35 + proteinPart * 20);
  return { score, level: scoreLevel(score), consumed, target: goal, mealsFollowed, mealsPlanned: plannedMeals.length, calRatio, proteinRatio };
}

const addDays = (dateKey, delta) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

// rows : [{ dateKey, modeId, plan, status, realQty }] (plusieurs modes possibles par jour)
// targetForMode(modeId) : cible fixe du mode, ou null pour la déduire du plan.
export function buildAdherenceHistory(rows = [], { todayKey, days = 14, targetForMode = () => null } = {}) {
  const best = new Map();
  for (const row of rows) {
    if (!row?.dateKey || !Array.isArray(row.plan)) continue;
    const result = dayAdherence({ plan: row.plan, status: row.status || {}, realQty: row.realQty || {}, target: targetForMode(row.modeId), carryover: row.realQty?.__modeCarryover });
    const current = best.get(row.dateKey);
    // Plusieurs modes le même jour : on garde celui qui a vraiment été utilisé.
    if (!current || result.consumed.cal > current.consumed.cal) best.set(row.dateKey, { ...result, dateKey: row.dateKey, modeId: row.modeId });
  }
  const series = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dateKey = addDays(todayKey, -offset);
    const day = best.get(dateKey);
    series.push(day ? { ...day, inProgress: dateKey === todayKey } : { dateKey, score: null, level: scoreLevel(null), inProgress: dateKey === todayKey });
  }
  const scored = series.filter(day => day.score !== null && !(day.inProgress && day.score < 70));
  // La journée en cours n'entre pas dans la moyenne tant qu'elle n'est pas finie.
  const last7 = series.slice(-7).filter(day => day.score !== null && !day.inProgress);
  const prev7 = series.slice(-14, -7).filter(day => day.score !== null);
  const average = list => (list.length ? Math.round(list.reduce((sum, day) => sum + day.score, 0) / list.length) : null);
  // Série en cours : jours consécutifs à 70+ (aujourd'hui compte s'il est déjà réussi).
  let streak = 0;
  for (let index = series.length - 1; index >= 0; index -= 1) {
    const day = series[index];
    if (day.inProgress && (day.score === null || day.score < 70)) continue;
    if (day.score !== null && day.score >= 70) streak += 1;
    else break;
  }
  const week = average(last7);
  const previousWeek = average(prev7);
  return {
    series,
    weekAverage: week,
    previousWeekAverage: previousWeek,
    trend: week !== null && previousWeek !== null ? week - previousWeek : null,
    streak,
    bestScore: scored.length ? Math.max(...scored.map(day => day.score)) : null,
    daysLogged: series.filter(day => day.score !== null).length,
  };
}

// Message positif adapté, jamais culpabilisant.
export function encouragement(history) {
  if (!history || history.daysLogged === 0) return 'Coche tes repas dans le Journal : ton score du jour apparaîtra ici.';
  if (history.streak >= 5) return `${history.streak} jours d’affilée au-dessus de 70. C’est exactement comme ça qu’on obtient des résultats.`;
  if (history.trend !== null && history.trend >= 5) return `Ta moyenne progresse de ${history.trend} points par rapport à la semaine dernière. Continue.`;
  if (history.weekAverage !== null && history.weekAverage >= 80) return 'Semaine très solide : la régularité est ton meilleur atout.';
  if (history.weekAverage !== null && history.weekAverage >= 60) return 'Bonne base. Un repas de plus bien respecté par jour et tu passes au niveau supérieur.';
  return 'Chaque repas compte. Concentre-toi sur le prochain, pas sur le dernier.';
}
