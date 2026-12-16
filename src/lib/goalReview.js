// Point objectif : toutes les 8 semaines, le client confirme ou change son objectif.
// Changer d'objectif recalcule tout le plan (calories, protéines, menus) ; l'historique des pesées reste.
import { previewPersonalizationUpgrade } from './onboardingPlan.js';

export const REVIEW_EVERY_WEEKS = 8;
const WEEK_MS = 7 * 86400000;

export const GOAL_OPTIONS = [
  { id: 'maintenance', label: 'Maintien / stabilisation', short: 'Maintien', desc: 'Garder ton poids, manger mieux, avoir de l’énergie' },
  { id: 'loss', label: 'Perte de graisse', short: 'Perte de graisse', desc: 'Progressive, sans affamer ton corps' },
  { id: 'gain', label: 'Prise de muscle', short: 'Prise de muscle', desc: 'Plus de force et de masse musculaire' },
];

export function goalLabel(goal) {
  return GOAL_OPTIONS.find(option => option.id === goal)?.short || (goal ? 'Maintien' : '—');
}

const validDate = value => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export function goalReviewState(profile, now = new Date()) {
  const q = profile?.questionnaire_json || {};
  const last = validDate(q.goalReviewedAt)
    || validDate(profile?.calibration_json?.startedAt)
    || validDate(q.personalizationCompletedAt)
    || validDate(profile?.updated_at);
  if (!last) return { due: false, goal: q.goal || 'maintenance', lastReviewAt: null, nextReviewAt: null };
  const next = new Date(last.getTime() + REVIEW_EVERY_WEEKS * WEEK_MS);
  return {
    due: now >= next,
    goal: q.goal || 'maintenance',
    lastReviewAt: q.goalReviewedAt || null,
    nextReviewAt: next.toISOString(),
    weeksSince: Math.floor((now - last) / WEEK_MS),
  };
}

// Applique le point : même objectif = on note juste la date ; autre objectif = nouveau plan.
export function applyGoalReview(profile, goal, now = new Date()) {
  if (!GOAL_OPTIONS.some(option => option.id === goal)) throw new Error('Objectif inconnu.');
  const previous = profile?.questionnaire_json?.goal || 'maintenance';
  const changed = goal !== previous;
  const base = changed ? previewPersonalizationUpgrade(profile, { goal }) : profile;
  const history = [...(base.questionnaire_json?.goalHistory || []), { goal, at: now.toISOString(), changed }].slice(-20);
  return {
    profile: {
      ...base,
      questionnaire_json: { ...base.questionnaire_json, goal, goalReviewedAt: now.toISOString(), goalHistory: history },
    },
    changed,
  };
}
