// Textes de la visite guidée de Pépine (affichés et lus à voix haute).
// Les enregistrements audio sont dans public/audio/pepine/<audio>.mp3 :
// après toute modification d'un texte, relancer « npm run voix:pepine ».

export const joinFr = list => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} et ${list.at(-1)}`);

// Une version enregistrée par rythme de pesée (phases du protocole).
export const WEIGH_VARIANTS = {
  'weigh-lms': ['lundi', 'mercredi', 'samedi'],
  'weigh-ls': ['lundi', 'samedi'],
  'weigh-ls-opt': ['lundi', 'samedi (facultatif)'],
};
export function weighAudioId(labels = []) {
  const key = labels.join('|');
  return Object.entries(WEIGH_VARIANTS).find(([, value]) => value.join('|') === key)?.[0] || null;
}

export function buildTourSteps({ firstName, modes = [], weighInLabels = ['lundi', 'mercredi', 'samedi'] } = {}) {
  const weighDays = joinFr(weighInLabels);
  return [
    {
      id: 'hello', audio: 'hello',
      // Version enregistrée : sans prénom, identique pour tout le monde.
      speech: 'Salut, moi c’est Pépine ! Je suis ta guide. Je vais te montrer où se trouve chaque chose, à quoi elle sert, et comment l’utiliser. Ça prend une minute. Tu peux couper ma voix avec le haut-parleur.',
      title: firstName ? `Salut ${firstName}, moi c’est Pépine !` : 'Salut, moi c’est Pépine !',
      what: 'Je suis ta guide. Je vais te montrer où se trouve chaque chose, à quoi elle sert et comment l’utiliser.',
      how: 'Ça prend une minute. Tu peux couper ma voix avec le haut-parleur.',
    },
    {
      id: 'summary', audio: 'summary', target: '[data-tour="summary"]',
      title: 'Ici : ton compteur du jour',
      what: 'Ce que tu as déjà mangé, et ce qu’il te reste pour la journée.',
      why: 'Tu sais en un coup d’œil où tu en es, sans rien calculer.',
      how: 'Il se remplit tout seul quand tu coches tes aliments, et repart à zéro à minuit.',
    },
    {
      id: 'meal', audio: 'meal', target: '[data-tour="meal"]',
      title: 'Ici : tes repas',
      what: 'Chaque carte est un repas, avec les aliments et les quantités prévus pour toi.',
      why: 'Ton plan est calculé pour ton objectif : il suffit de le suivre.',
      how: 'Touche le titre d’un repas pour l’ouvrir ou le fermer.',
    },
    {
      id: 'item', audio: 'item', target: '[data-tour="meal"] [data-tour="item"]', action: 'tap',
      speech: 'À toi ! Touche cet aliment. C’est le geste principal de l’app : tu as mangé un aliment, tu le coches. Un toucher, c’est mangé. Deux touchers, pas pris. Trois touchers, on annule. Essaie maintenant !',
      title: 'À toi ! Touche cet aliment',
      what: 'C’est LE geste de l’app : tu as mangé un aliment, tu le coches.',
      why: 'C’est ce qui remplit ton compteur et fait avancer ta série.',
      how: '1 toucher = mangé. 2 = pas pris. 3 = on annule. Essaie maintenant.',
    },
    {
      id: 'item-done', audio: 'item-done', target: '[data-tour="meal"] [data-tour="item"]',
      title: 'Bravo, c’est aussi simple que ça',
      what: 'L’aliment est compté dans ta journée.',
      how: 'Pas encore mangé ? Touche-le encore 2 fois pour revenir à zéro. Autre quantité ? Corrige le grammage dans la case « Réel ».',
    },
    {
      id: 'validate', audio: 'validate', target: '[data-tour="meal"] [data-tour="validate"]',
      title: 'Ici : « Tout valider »',
      what: 'Coche d’un coup tous les aliments du repas.',
      why: 'Tu as mangé exactement le plan ? Un seul toucher suffit.',
      how: 'Touche-le juste après ton repas.',
    },
    {
      id: 'swap', audio: 'swap', target: '[data-tour="meal"] [data-tour="swap"]',
      title: 'Ici : « Changer »',
      what: 'Remplace un aliment par un équivalent : poulet par poisson, riz par pâtes…',
      why: 'Ton plan s’adapte à ton frigo et à tes envies, pas l’inverse.',
      how: 'Touche « Changer », puis choisis l’aliment : les quantités sont recalculées.',
    },
    {
      id: 'add', audio: 'add', target: '[data-tour="meal"] [data-tour="add"]',
      title: 'Ici : un aliment hors plan',
      what: 'Un café au lait, un resto, un extra : tu l’ajoutes ici. Il y a aussi un scanner de code-barres.',
      why: 'Ce qui n’est pas noté n’est pas compté. Pas de jugement : on note, c’est tout.',
      how: 'Touche ce bouton, puis cherche l’aliment ou scanne le produit.',
    },
    ...(modes.length > 1 ? [{
      id: 'modes', target: '[data-tour="modes"]', audio: 'modes',
      speech: 'Ici : ton mode du jour. Tu as plusieurs plans, selon ta journée. Pourquoi ? Un jour d’entraînement demande plus d’énergie qu’un jour de repos. Comment ? Chaque matin, choisis le bon mode. Si tu changes en cours de journée, ce que tu as mangé est gardé.',
      title: 'Ici : ton mode du jour',
      what: `Tu as plusieurs plans : ${modes.join(', ')}.`,
      why: 'Un jour d’entraînement demande plus d’énergie qu’un jour de repos.',
      how: 'Chaque matin, choisis le bon mode. Si tu changes en cours de journée, ce que tu as mangé est gardé.',
    }] : []),
    {
      id: 'weigh', target: '[data-tour="weigh"]', fallback: '[data-tour="nav-mesures"]', audio: weighAudioId(weighInLabels),
      title: 'Les pesées',
      what: `En ce moment, tu te pèses le ${weighDays}. Ces jours-là, une carte « Pesée requise » apparaît dans le Journal.`,
      why: 'Ton plan s’ajuste sur la tendance de plusieurs pesées, jamais sur une seule.',
      how: 'Au réveil, à jeun, après les toilettes. Tu notes le poids dans l’onglet Mesures.',
    },
    {
      id: 'journey', audio: 'journey', target: '[data-tour="journey"]',
      title: 'Ici : mon parcours',
      what: 'Ta série de jours, tes quêtes du jour et le chemin que je parcours avec toi.',
      why: 'La régularité compte plus que la perfection. Un aliment coché suffit pour garder ta série.',
      how: 'Touche la carte pour voir le chemin et tes badges.',
    },
    {
      id: 'analyze', audio: 'analyze', target: '[data-tour="analyze"]',
      title: 'Ici : le bilan IA',
      what: 'Une analyse de ta journée, avec des conseils pour ajuster.',
      why: 'Utile quand tu veux un avis, mais c’est facultatif.',
      how: 'Touche « Analyser » le soir. Ça utilise des crédits IA.',
    },
    {
      id: 'suivi', audio: 'suivi', target: '[data-tour="nav-suivi"]',
      title: 'En bas : le Suivi',
      what: 'Ton score d’assiduité sur 14 jours.',
      why: 'Il monte quand tu suis ton plan : ni trop, ni trop peu.',
      how: 'Jettes-y un œil une fois par semaine.',
    },
    {
      id: 'help', audio: 'help', target: '[data-tour="help"]',
      title: 'Et si tu oublies…',
      what: 'Ce point d’interrogation relance cette visite quand tu veux.',
      how: 'Ta routine : le matin, choisis ton mode. Après chaque repas, coche. Le soir, regarde ce qu’il te reste. À demain !',
    },
  ];
}

const withStop = text => (/[.!?…:]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
export const spokenText = step => (step.speech || [
  withStop(step.title),
  step.what,
  step.why && `Pourquoi ? ${step.why}`,
  step.how && `Comment ? ${step.how}`,
].filter(Boolean).join(' '))
  .replace(/[«»]/g, '')
  .replace(/\bLE geste\b/g, 'le geste')
  .replace(/\s+/g, ' ')
  .replace(/ ([.,])/g, '$1')
  .replace(/encore 2 fois/g, 'encore deux fois')
  .trim();


// Toutes les phrases à enregistrer (une par fichier audio).
export function tourAudioScript() {
  const entries = new Map();
  const add = steps => steps.forEach(step => { if (step.audio && !entries.has(step.audio)) entries.set(step.audio, spokenText(step)); });
  for (const labels of Object.values(WEIGH_VARIANTS)) add(buildTourSteps({ modes: ['Standard', 'Hard'], weighInLabels: labels }));
  return [...entries].map(([audio, text]) => ({ audio, text: text.replace(/\(facultatif\)/g, 'si tu veux') }));
}
