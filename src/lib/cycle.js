// ---------------------------------------------------------------------------
// Suivi du cycle menstruel (cycles naturels uniquement).
// Une estimation simple à partir du 1er jour des dernières règles et de la
// durée habituelle du cycle. Ce n'est PAS un outil de contraception ni de
// fertilité : l'ovulation varie d'un cycle à l'autre.
// ---------------------------------------------------------------------------
import { localDateKey } from './date.js';

export const CYCLE_LENGTHS = [['24', '21 à 25 j'], ['28', '26 à 30 j'], ['32', '31 à 35 j'], ['unknown', 'Je ne sais pas']];
const DAY_MS = 86400000;
const keyToTime = key => { const [y, m, d] = String(key).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (key, days) => new Date(keyToTime(key) + days * DAY_MS).toISOString().slice(0, 10);

export function cycleLengthOf(answers = {}) {
  const value = Number(answers.cycleLength);
  return value >= 21 && value <= 40 ? value : 28;
}

export const tracksCycle = answers => answers?.sex === 'female' && answers?.lifeStage === 'cycles' && answers?.periodPattern !== 'absent';

// Phases (repères moyens, la 2e moitié du cycle est la plus stable ≈ 14 jours).
export const PHASES = {
  menstrual: { label: 'Règles', emoji: '🩸', tip: 'Ton corps perd du fer : mise sur tes protéines riches en fer et un fruit riche en vitamine C (kiwi, orange, fraises). Bouge à ton rythme.' },
  follicular: { label: 'Phase folliculaire', emoji: '🌱', tip: 'L’énergie remonte souvent : c’est un bon moment pour tes séances les plus exigeantes. Ton plan Standard suffit.' },
  ovulation: { label: 'Autour de l’ovulation', emoji: '✨', tip: 'L’appétit est souvent plus bas ces jours-là. Garde quand même tes protéines à chaque repas.' },
  luteal: { label: 'Phase lutéale', emoji: '🌙', tip: 'Ton métabolisme au repos monte un peu. Une faim plus présente est normale : ce n’est pas un manque de volonté.' },
  lateLuteal: { label: 'Fin de cycle', emoji: '🌙', tip: 'C’est le moment du mode 🌙 : un peu plus de glucides et de calories, déjà calculés pour toi. Hydrate-toi bien.' },
};

// État du cycle à une date donnée (null si inconnu ou trop ancien).
export function cycleInfo({ lastStart, length = 28, today = localDateKey() } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(lastStart || ''))) return null;
  const elapsed = Math.floor((keyToTime(today) - keyToTime(lastStart)) / DAY_MS);
  if (elapsed < 0 || elapsed > length * 3) return null; // date future ou trop ancienne : on redemande
  const day = (elapsed % length) + 1;
  const ovulationDay = length - 14;
  const phase = day <= 5 ? 'menstrual'
    : day < ovulationDay - 1 ? 'follicular'
      : day <= ovulationDay + 1 ? 'ovulation'
        : day > length - 7 ? 'lateLuteal' : 'luteal';
  const daysToNext = length - day + 1;
  return { day, length, phase, ...PHASES[phase], daysToNext, nextStart: addDays(today, daysToNext), overdue: elapsed >= length };
}

// Le mode 🌙 est conseillé ce jour-là ?
export const suggestsCycleMode = info => Boolean(info && info.phase === 'lateLuteal');

// Date de début : la plus récente saisie (journal) ou celle du questionnaire.
const KEY = userId => `coach-nutrition:cycle-start:${userId || 'local'}`;
export function readCycleStart(userId, questionnaire = {}, storage = globalThis.localStorage) {
  let local = '';
  try { local = storage?.getItem(KEY(userId)) || ''; } catch { local = ''; }
  const fromProfile = questionnaire.lastPeriodStart || '';
  return [local, fromProfile].filter(Boolean).sort().at(-1) || '';
}
export function saveCycleStart(userId, dateKey, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY(userId), dateKey); } catch { /* stockage indisponible */ }
}
