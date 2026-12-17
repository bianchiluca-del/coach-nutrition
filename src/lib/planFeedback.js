// Questionnaire « Ton plan te convient ? » (≈ 45 s). Le client l'envoie, le coach le lit dans la fiche.
export const FEEDBACK_EVERY_WEEKS = 4;
export const FEEDBACK_VERSION = 1;
const WEEK_MS = 7 * 86400000;

export const FEEDBACK_QUESTIONS = [
  { id: 'satisfaction', type: 'scale', label: 'Ton plan te convient ?', options: [['1', '😣'], ['2', '😕'], ['3', '😐'], ['4', '🙂'], ['5', '😍']] },
  { id: 'hunger', type: 'single', label: 'Ta faim au quotidien', options: [['hungry', 'J’ai souvent faim'], ['ok', 'C’est juste bien'], ['too_much', 'C’est trop à manger']] },
  { id: 'energy', type: 'single', label: 'Ton énergie (journée et entraînement)', options: [['low', 'Basse'], ['ok', 'Correcte'], ['high', 'Au top']] },
  { id: 'ease', type: 'single', label: 'Facile à suivre ?', options: [['easy', 'Oui'], ['medium', 'Moyen'], ['hard', 'Difficile']] },
  { id: 'missing', type: 'multi', label: 'Qu’est-ce qui te manque ? (facultatif)', options: [
    ['variety', 'Plus de variété'], ['quick', 'Recettes plus rapides'], ['liked', 'Des aliments que j’aime'],
    ['snacks', 'D’autres collations'], ['outside', 'Manger dehors / au resto'], ['budget', 'Moins cher'],
    ['explain', 'Comprendre le pourquoi'], ['nothing', 'Rien, c’est parfait'],
  ] },
  { id: 'question', type: 'text', label: 'Une question, un doute, quelque chose que tu comprends mal ? (facultatif)', placeholder: 'Ex. : pourquoi autant de glucides le soir ?' },
];

export const feedbackComplete = answers => ['satisfaction', 'hunger', 'energy', 'ease'].every(key => Boolean(answers?.[key]));

export function feedbackState(profile, now = new Date()) {
  const history = profile?.questionnaire_json?.planFeedback || [];
  const last = history[history.length - 1] || null;
  const lastAt = last ? new Date(last.at) : null;
  const due = !lastAt || Number.isNaN(lastAt.getTime()) || now - lastAt >= FEEDBACK_EVERY_WEEKS * WEEK_MS;
  return { due, last, count: history.length };
}

export function withFeedback(profile, answers, now = new Date()) {
  if (!feedbackComplete(answers)) throw new Error('Réponds aux 4 premières questions.');
  const clean = {
    satisfaction: String(answers.satisfaction), hunger: answers.hunger, energy: answers.energy, ease: answers.ease,
    missing: (answers.missing || []).slice(0, 8), question: String(answers.question || '').trim().slice(0, 600),
  };
  const entry = { at: now.toISOString(), version: FEEDBACK_VERSION, goal: profile?.questionnaire_json?.goal || null, answers: clean };
  const history = [...(profile?.questionnaire_json?.planFeedback || []), entry].slice(-12);
  return { ...profile, questionnaire_json: { ...profile.questionnaire_json, planFeedback: history } };
}

const label = (questionId, value) => FEEDBACK_QUESTIONS.find(q => q.id === questionId)?.options?.find(([id]) => id === value)?.[1] || value;

// Lecture coach : phrases courtes + signaux à traiter.
export function summarizeFeedback(entry) {
  if (!entry?.answers) return null;
  const a = entry.answers;
  const flags = [];
  if (Number(a.satisfaction) <= 2) flags.push('Pas satisfait du plan');
  if (a.hunger === 'hungry') flags.push('A souvent faim');
  if (a.hunger === 'too_much') flags.push('Trouve que c’est trop à manger');
  if (a.energy === 'low') flags.push('Énergie basse');
  if (a.ease === 'hard') flags.push('Plan difficile à suivre');
  if (a.question) flags.push('Pose une question');
  return {
    at: entry.at,
    lines: [
      ['Satisfaction', `${a.satisfaction}/5 ${label('satisfaction', a.satisfaction)}`],
      ['Faim', label('hunger', a.hunger)],
      ['Énergie', label('energy', a.energy)],
      ['Facile à suivre', label('ease', a.ease)],
      ['Ce qui manque', (a.missing || []).map(id => label('missing', id)).join(', ') || '—'],
    ],
    question: a.question || '',
    flags,
  };
}
