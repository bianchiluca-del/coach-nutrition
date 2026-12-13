// Place les séances du programme sur les jours choisis par la personne.

export const WEEKDAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
export const WEEKDAYS_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function programWeek(startedAt, today = new Date()) {
  if (!startedAt) return 1;
  const start = new Date(startedAt);
  const diff = Math.floor((today - start) / (7 * 24 * 3600 * 1000));
  return Math.max(1, diff + 1);
}

export function trainingDays(answers) {
  const jours = answers?.semaine?.jours;
  return (jours?.length ? [...jours] : [1, 3, 5]).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
}

// Retourne la séance prévue pour une date (ou null si jour de repos).
export function sessionForDate(program, answers, date = new Date()) {
  if (!program?.days?.length) return null;
  const days = trainingDays(answers);
  const idx = days.indexOf(date.getDay());
  if (idx < 0) return null;
  return program.days[idx % program.days.length];
}

// Les 7 jours de la semaine en cours (lundi → dimanche) avec la séance prévue.
export function weekPlan(program, answers, logs = [], today = new Date()) {
  const monday = new Date(today);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = dateKey(d);
    const session = sessionForDate(program, answers, d);
    const done = logs.some((l) => l.date === key && l.finished);
    return { date: d, key, label: WEEKDAYS[d.getDay()], dayNum: d.getDate(), session, done, isToday: key === dateKey(today), isPast: d < today && key !== dateKey(today) };
  });
}

export function nextSession(program, answers, today = new Date()) {
  for (let i = 0; i < 14; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const s = sessionForDate(program, answers, d);
    if (s) return { date: d, session: s, inDays: i };
  }
  return null;
}

export function formatDateFr(d) {
  return d.toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' });
}
