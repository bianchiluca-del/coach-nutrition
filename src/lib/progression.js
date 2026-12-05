import { consumedForMeal, dayAdherence, targetForMeal } from './adherence.js';

// ---------------------------------------------------------------------------
// Parcours quotidien (gamification)
//
// Principes retenus (voir docs/etude-motivation-quotidienne.md) :
//  - La série récompense la RÉGULARITÉ, pas la performance : une journée compte
//    dès qu'un aliment est coché ou qu'une pesée est notée (leçon Duolingo :
//    séparer la série de l'objectif du jour a fait monter les séries).
//  - Jokers : 1 joker gagné par tranche de 7 jours actifs, 2 maximum. Un jour
//    oublié consomme un joker au lieu de casser la série (rater un jour ne
//    freine pas la formation d'une habitude).
//  - L'XP ne récompense jamais le fait de manger MOINS : le score d'assiduité
//    pénalise autant un manque qu'un excès de calories.
//  - Tout est recalculé à partir des données déjà enregistrées : aucune table
//    à créer, rien à tricher, identique sur tous les appareils.
// ---------------------------------------------------------------------------

export const XP_RULES = {
  dayActive: 10,      // premier aliment coché ou pesée notée
  perMeal: 5,         // par repas suivi (au moins la moitié de la cible du repas)
  mealCap: 6,         // repas comptés au maximum par jour
  goodScore: 15,      // score d'assiduité ≥ 70
  greatScore: 10,     // bonus si score ≥ 85
  weighIn: 15,        // pesée enregistrée
  fullDay: 10,        // les 3 quêtes du jour réussies
};

export const JOKER_EVERY = 7;
export const JOKER_MAX = 2;

export const WORLDS = [
  { id: 'graine', name: 'Les fondations', stage: 0 },
  { id: 'pousse', name: 'Le rythme', stage: 1 },
  { id: 'tige', name: 'La régularité', stage: 2 },
  { id: 'arbre', name: 'La maîtrise', stage: 3 },
  { id: 'sommet', name: 'Le sommet', stage: 4 },
];
export const LEVELS_PER_WORLD = 5;

export const STREAK_BADGES = [
  { days: 3, id: 'streak-3', label: '3 jours', title: 'Ça démarre' },
  { days: 7, id: 'streak-7', label: '1 semaine', title: 'Semaine complète' },
  { days: 14, id: 'streak-14', label: '2 semaines', title: 'Bien lancé' },
  { days: 30, id: 'streak-30', label: '30 jours', title: 'Un mois tenu' },
  { days: 66, id: 'streak-66', label: '66 jours', title: 'Habitude ancrée' },
  { days: 100, id: 'streak-100', label: '100 jours', title: 'Centurion' },
];

// XP nécessaire pour passer du niveau L au niveau L+1 : 100, 150, 200…
export const xpToNext = level => 100 + 50 * (Math.max(1, level) - 1);

export function levelFromXp(totalXp = 0) {
  let level = 1;
  let floor = 0;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    floor += xpToNext(level);
    level += 1;
  }
  const worldIndex = Math.min(WORLDS.length - 1, Math.floor((level - 1) / LEVELS_PER_WORLD));
  return {
    level,
    xpInLevel: remaining,
    xpForLevel: xpToNext(level),
    levelFloorXp: floor,
    progress: remaining / xpToNext(level),
    world: WORLDS[worldIndex],
    worldIndex,
    station: ((level - 1) % LEVELS_PER_WORLD) + 1,
  };
}

const keyToDate = key => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const dateToKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const addDaysToKey = (key, delta) => {
  const date = keyToDate(key);
  date.setDate(date.getDate() + delta);
  return dateToKey(date);
};

const validWeight = value => {
  const weight = Number.parseFloat(String(value ?? '').replace(',', '.'));
  return weight > 20 && weight < 350;
};

// Résumé d'une journée à partir des lignes enregistrées (plusieurs modes possibles).
export function summarizeDay(rows = [], { targetForMode = () => null, weighedIn = false, weighInExpected = false } = {}) {
  let best = null;
  for (const row of rows) {
    if (!Array.isArray(row?.plan)) continue;
    const status = row.status || {};
    const realQty = row.realQty || {};
    const adherence = dayAdherence({ plan: row.plan, status, realQty, target: targetForMode(row.modeId), carryover: realQty.__modeCarryover });
    const plannedMeals = row.plan.filter(meal => !meal.conditional && targetForMeal(meal).cal > 0);
    const mealsFollowed = plannedMeals.filter(meal => {
      const target = targetForMeal(meal).cal;
      return target > 0 && consumedForMeal(meal, status, realQty).cal / target >= 0.5;
    }).length;
    const checked = Object.values(status).some(value => value === 'done');
    const candidate = { checked, mealsFollowed, mealsPlanned: plannedMeals.length, score: adherence.score, consumedCal: adherence.consumed.cal };
    if (!best || candidate.consumedCal > best.consumedCal || (candidate.checked && !best.checked)) best = candidate;
  }
  const base = best || { checked: false, mealsFollowed: 0, mealsPlanned: 0, score: null, consumedCal: 0 };
  const active = base.checked || weighedIn;
  const quests = dailyQuests({ ...base, weighedIn, weighInExpected });
  const xp = !active ? 0 : (
    XP_RULES.dayActive
    + Math.min(base.mealsFollowed, XP_RULES.mealCap) * XP_RULES.perMeal
    + (base.score !== null && base.score >= 70 ? XP_RULES.goodScore : 0)
    + (base.score !== null && base.score >= 85 ? XP_RULES.greatScore : 0)
    + (weighedIn && weighInExpected ? XP_RULES.weighIn : 0) // pas de points pour se peser tous les jours
    + (quests.every(quest => quest.done) ? XP_RULES.fullDay : 0)
  );
  return { ...base, weighedIn, weighInExpected, active, xp, quests };
}

// Trois quêtes simples et atteignables chaque jour.
export function dailyQuests({ checked = false, mealsFollowed = 0, mealsPlanned = 0, score = null, weighedIn = false, weighInExpected = false } = {}) {
  const mealGoal = Math.max(1, Math.min(2, mealsPlanned || 2));
  return [
    { id: 'first', label: 'Coche ton premier aliment', done: checked },
    { id: 'meals', label: `Suis ${mealGoal} repas du plan`, done: mealsFollowed >= mealGoal, progress: Math.min(mealsFollowed, mealGoal), goal: mealGoal },
    weighInExpected
      ? { id: 'weigh', label: 'Note ta pesée du matin', done: weighedIn }
      : { id: 'score', label: 'Atteins un score de 70', done: score !== null && score >= 70 },
  ];
}

/**
 * rows         : [{ dateKey, modeId, plan, status, realQty }]
 * measurements : [{ date: 'YYYY-MM-DD', poids }]
 * weighInDays  : (dateKey) => boolean — jour de pesée prévu
 */
export function buildProgression(rows = [], { todayKey, measurements = [], targetForMode = () => null, weighInDays = () => false } = {}) {
  if (!todayKey) throw new Error('todayKey requis');
  const byDay = new Map();
  for (const row of rows) {
    if (!row?.dateKey || row.dateKey > todayKey) continue;
    if (!byDay.has(row.dateKey)) byDay.set(row.dateKey, []);
    byDay.get(row.dateKey).push(row);
  }
  const weighed = new Set((measurements || []).filter(item => item?.date && validWeight(item.poids)).map(item => item.date));
  const allKeys = [...byDay.keys(), ...[...weighed].filter(key => key <= todayKey)].sort();

  const days = [];
  let streak = 0;
  let bestStreak = 0;
  let jokers = 0;
  let activeRun = 0; // jours actifs depuis le dernier joker gagné
  let jokersUsed = 0;
  let totalXp = 0;
  let activeDays = 0;

  if (allKeys.length) {
    for (let key = allKeys[0]; key <= todayKey; key = addDaysToKey(key, 1)) {
      const isToday = key === todayKey;
      const day = summarizeDay(byDay.get(key) || [], {
        targetForMode,
        weighedIn: weighed.has(key),
        weighInExpected: Boolean(weighInDays(key)),
      });
      let state;
      if (day.active) {
        streak += 1;
        activeDays += 1;
        activeRun += 1;
        totalXp += day.xp;
        if (activeRun >= JOKER_EVERY) {
          activeRun = 0;
          jokers = Math.min(JOKER_MAX, jokers + 1);
        }
        state = 'active';
      } else if (isToday) {
        state = 'pending'; // la journée n'est pas finie : rien n'est perdu
      } else if (streak > 0 && jokers > 0) {
        jokers -= 1;
        jokersUsed += 1;
        state = 'joker';
      } else {
        streak = 0;
        activeRun = 0;
        state = 'missed';
      }
      bestStreak = Math.max(bestStreak, streak);
      days.push({ dateKey: key, state, ...day });
    }
  }

  const today = days.find(day => day.dateKey === todayKey) || { dateKey: todayKey, state: 'pending', ...summarizeDay([], { weighInExpected: Boolean(weighInDays(todayKey)) }) };
  const level = levelFromXp(totalXp);
  return {
    totalXp,
    level,
    streak,
    bestStreak,
    jokers,
    jokersUsed,
    activeDays,
    nextJokerIn: jokers >= JOKER_MAX ? null : JOKER_EVERY - activeRun,
    today,
    todayDone: today.active,
    lastDays: days.slice(-7),
    badges: STREAK_BADGES.map(badge => ({ ...badge, earned: bestStreak >= badge.days })),
    nextBadge: STREAK_BADGES.find(badge => bestStreak < badge.days) || null,
  };
}

// Message court, jamais culpabilisant.
export function streakMessage(progression) {
  if (!progression) return '';
  const { streak, todayDone, jokers, today } = progression;
  if (!todayDone && streak > 0) return `Coche un aliment aujourd’hui pour passer à ${streak + 1} jour${streak + 1 > 1 ? 's' : ''}.`;
  if (!todayDone) return 'Coche ton premier aliment : ta série démarre aujourd’hui.';
  if (today.quests.every(quest => quest.done)) return 'Journée complète. Reviens demain pour faire avancer Pépine.';
  if (jokers > 0 && streak >= 7) return `${jokers} joker${jokers > 1 ? 's' : ''} en réserve : un oubli ne cassera pas ta série.`;
  return 'Série validée pour aujourd’hui. Termine tes quêtes pour un bonus.';
}
