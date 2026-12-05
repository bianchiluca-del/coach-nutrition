// Garde-fous santé : repérer des apports nettement sous le plan, plusieurs jours de suite.
// On ne juge pas : il peut aussi s'agir d'oublis de saisie. On invite à en parler au coach.

export const LOW_INTAKE_RATIO = 0.7;   // moins de 70 % des calories prévues
export const LOW_INTAKE_WINDOW = 5;    // sur les 5 derniers jours terminés
export const LOW_INTAKE_MIN_DAYS = 3;  // au moins 3 jours concernés

/**
 * series : jours [{ dateKey, score, calRatio, inProgress }] (sortie de buildAdherenceHistory)
 * Retourne { flagged, lowDays, loggedDays } — la journée en cours est ignorée.
 */
export function lowIntakePattern(series = []) {
  const finished = series.filter(day => !day.inProgress).slice(-LOW_INTAKE_WINDOW);
  const logged = finished.filter(day => day.score !== null && day.score !== undefined);
  const lowDays = logged.filter(day => Number(day.calRatio) > 0 && Number(day.calRatio) < LOW_INTAKE_RATIO);
  return { flagged: lowDays.length >= LOW_INTAKE_MIN_DAYS, lowDays: lowDays.length, loggedDays: logged.length };
}
