// Textes de la visite guidée de Pépine : affichés dans la bulle ET lus à voix haute.
// Ton : naturel, chaleureux, une touche d'humour de temps en temps.
// Les enregistrements sont dans public/audio/pepine/<audio>.mp3 :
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
const weighPhrase = (labels = []) => {
  if (labels.some(label => /facultatif/.test(label))) {
    const required = labels.filter(label => !/facultatif/.test(label));
    const optional = labels.filter(label => /facultatif/.test(label)).map(label => label.replace(/\s*\(facultatif\)/, ''));
    return `le ${joinFr(required)}, et le ${joinFr(optional)} si tu veux`;
  }
  return `le ${joinFr(labels)}`;
};

export function buildTourSteps({ firstName, modes = [], weighInLabels = ['lundi', 'mercredi', 'samedi'] } = {}) {
  return [
    {
      id: 'hello', audio: 'hello',
      title: firstName ? `Salut ${firstName}, moi c’est Pépine !` : 'Salut, moi c’est Pépine !',
      text: 'Je suis ta guide pour une petite minute. Je te montre où se trouve chaque chose et comment t’en servir. Promis, il n’y a pas d’interro à la fin.',
      // Version enregistrée : sans prénom, identique pour tout le monde.
      speech: 'Salut, moi c’est Pépine ! Je suis ta guide pour une petite minute. Je te montre où se trouve chaque chose et comment t’en servir. Promis, il n’y a pas d’interro à la fin.',
    },
    {
      id: 'summary', audio: 'summary', target: '[data-tour="summary"]',
      title: 'Ton compteur du jour',
      text: 'Ici, tu vois ce que tu as déjà mangé et ce qu’il te reste pour la journée. Range ta calculatrice : il se remplit tout seul quand tu coches, et il repart à zéro à minuit.',
    },
    {
      id: 'meal', audio: 'meal', target: '[data-tour="meal"]',
      title: 'Tes repas',
      text: 'Chaque carte, c’est un repas, avec les bonnes quantités pour toi. Touche son titre pour l’ouvrir ou le fermer.',
    },
    {
      id: 'item', audio: 'item', target: '[data-tour="meal"] [data-tour="item"]', action: 'tap',
      title: 'À toi de jouer !',
      text: 'Touche cet aliment. C’est le geste de l’app : tu manges, tu coches. Une fois, c’est mangé. Deux fois, pas pris. Trois fois, on annule.',
    },
    {
      id: 'item-done', audio: 'item-done', target: '[data-tour="meal"] [data-tour="item"]',
      title: 'Bravo, c’était pas sorcier !',
      text: 'L’aliment compte dans ta journée. Tu ne l’as pas encore mangé ? Touche-le encore deux fois. Tu en as mis un peu plus ou un peu moins ? Corrige le grammage juste en dessous.',
    },
    {
      id: 'validate', audio: 'validate', target: '[data-tour="meal"] [data-tour="validate"]',
      title: 'J’ai tout mangé',
      text: 'Tu as mangé le repas comme prévu ? Un seul toucher ici, et tout est coché d’un coup. Le repas suivant s’ouvre tout seul.',
    },
    {
      id: 'swap', audio: 'swap', target: '[data-tour="meal"] [data-tour="swap"]',
      title: 'Plus de poulet dans le frigo ?',
      text: 'Pas de panique. Le petit bouton à flèches, à droite de l’aliment, te propose un équivalent, poisson, dinde, tofu… et les quantités se recalculent toutes seules.',
    },
    {
      id: 'add', audio: 'add', target: '[data-tour="meal"] [data-tour="add"]',
      title: 'Un petit extra ?',
      text: 'Un café au lait, un resto, un carré de chocolat : ajoute-le ici, ou scanne le code-barres. Ce qui n’est pas noté n’est pas compté… et ici, personne ne juge.',
    },
    ...(modes.length > 1 ? [{
      id: 'modes', audio: 'modes', target: '[data-tour="modes"]',
      title: 'Ton mode du jour',
      text: `Tu as plusieurs plans : ${modes.join(', ')}. Un jour d’entraînement demande un peu plus de carburant qu’un jour de repos. Choisis le bon le matin, et si tu changes en route, ce que tu as mangé est gardé.`,
      speech: 'Tu as plusieurs plans selon ta journée. Un jour d’entraînement demande un peu plus de carburant qu’un jour de repos. Choisis le bon le matin, et si tu changes en route, ce que tu as mangé est gardé.',
    }] : []),
    {
      id: 'recipes', audio: 'recipes', target: '[data-tour="nav-recettes"]',
      title: 'Envie d’autre chose ?',
      text: 'Dans Recettes, choisis un plat qui te fait envie : les quantités sont calculées pour toi, selon ce qu’il te reste dans la journée. Touche « Je mange ça », et la recette remplace le repas dans ton journal, déjà comptée. Tu changes d’avis ? « Revenir au plan prévu », et tout redevient comme avant.',
    },
    {
      id: 'weigh', audio: weighAudioId(weighInLabels), target: '[data-tour="weigh"]', fallback: '[data-tour="nav-mesures"]',
      title: 'Côté balance',
      text: `On se pèse ${weighPhrase(weighInLabels)}, le matin à jeun, après les toilettes. Ces jours-là, une carte te le rappelle, et tu notes le poids dans Mesures. Ton plan suit la tendance, jamais une seule pesée : pas de panique pour un verre d’eau de trop !`,
    },
    {
      id: 'journey', audio: 'journey', target: '[data-tour="journey"]',
      title: 'Notre parcours',
      text: 'Chaque jour où tu coches au moins un aliment, ta série avance… et moi aussi ! La régularité compte bien plus que la perfection.',
    },
    {
      id: 'analyze', audio: 'analyze', target: '[data-tour="analyze"]',
      title: 'En cas de doute',
      text: 'Et si un jour tu ne sais vraiment plus quoi faire, ce bouton peut te donner un coup de main. Mais la plupart du temps, ton plan suffit largement.',
    },
    {
      id: 'help', audio: 'help', target: '[data-tour="help"]',
      title: 'Et si tu m’oublies…',
      text: 'Ce point d’interrogation me fait revenir quand tu veux. Ta routine : le matin, ton mode. Après chaque repas, tu coches. Le soir, un œil sur ce qu’il te reste. Allez, à demain !',
    },
  ];
}

// Visite « Batch cooking » : Pépine explique la planif de la semaine.
export function buildBatchTourSteps() {
  return [
    {
      id: 'batch-hello', audio: 'batch-hello',
      title: 'Bienvenue dans Batch cooking !',
      text: 'Ici, tu prépares toute ta semaine d’un coup : tes repas et ta liste de courses. Je te montre comment ça marche, en moins d’une minute.',
    },
    {
      id: 'batch-fill', audio: 'batch-fill', target: '[data-tour="batch-fill"]', action: 'tap',
      title: 'Le bouton magique',
      text: 'Essaie, touche ce bouton ! Je remplis les sept jours avec des recettes calées sur tes macros. Rien ne te plaît ? Pas grave, tu pourras tout changer.',
    },
    {
      id: 'batch-days', audio: 'batch-days', target: '[data-tour="batch-days"]',
      title: 'Tes sept jours',
      text: 'Touche un jour pour voir ses repas. Le petit crochet vert veut dire que la journée est complète.',
    },
    {
      id: 'batch-mode', audio: 'batch-mode', target: '[data-tour="batch-mode"]',
      title: 'Entraînement ou repos ?',
      text: 'Choisis le type de chaque journée. Les portions s’adaptent toutes seules, et ta liste de courses aussi.',
    },
    {
      id: 'batch-macros', audio: 'batch-macros', target: '[data-tour="batch-macros"]',
      title: 'Tes macros, au gramme près',
      text: 'Ces barres comparent ta journée prévue à ta cible. Si un repas a un peu plus de lipides, le suivant en prévoit un peu moins. Ça s’équilibre tout seul.',
    },
    {
      id: 'batch-slot', audio: 'batch-slot', target: '[data-tour="batch-slot"]',
      title: 'Un repas, trois boutons',
      text: '« Changer », pour choisir une autre recette. « Répéter », pour cuisiner une fois et manger plusieurs jours : c’est ça, le batch cooking ! Et « Retirer », si tu manges dehors.',
    },
    {
      id: 'batch-cart', audio: 'batch-cart', target: '[data-tour="batch-cart"]',
      title: 'Ta liste de courses',
      text: 'Elle se remplit à chaque repas ajouté, rangée par rayon, avec le riz et les pâtes en poids sec. Au magasin, tu coches au fur et à mesure, et tu peux la partager.',
    },
    {
      id: 'batch-bye', audio: 'batch-bye', target: '[data-tour="batch-help"]',
      title: 'À toi de jouer !',
      text: 'Cinq minutes le dimanche, et tu n’as plus à te demander quoi manger de la semaine. Si tu m’oublies, touche ce point d’interrogation, et je reviens tout t’expliquer.',
    },
  ];
}

const withStop = text => (/[.!?…:]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
export const spokenText = step => (step.speech || [withStop(step.title), step.text].filter(Boolean).join(' '))
  .replace(/[«»]/g, '')
  .replace(/\s+/g, ' ')
  .replace(/ ([.,])/g, '$1')
  .trim();

// Toutes les phrases à enregistrer (une par fichier audio).
export function tourAudioScript() {
  const entries = new Map();
  const add = steps => steps.forEach(step => { if (step.audio && !entries.has(step.audio)) entries.set(step.audio, spokenText(step)); });
  for (const labels of Object.values(WEIGH_VARIANTS)) add(buildTourSteps({ modes: ['Standard', 'Hard'], weighInLabels: labels }));
  add(buildBatchTourSteps());
  return [...entries].map(([audio, text]) => ({ audio, text }));
}
