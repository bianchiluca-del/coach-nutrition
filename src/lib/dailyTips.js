import { isLowSunSeason, recommendSupplements } from './supplements.js';

// ---------------------------------------------------------------------------
// Conseil du jour : un conseil court, expliqué, avec un repère chiffré.
// Les conseils défilent dans l'ordre (un par jour) pour ne jamais se répéter
// deux jours de suite ; ceux sur les compléments sont personnalisés.
// ---------------------------------------------------------------------------

const GENERAL_TIPS = [
  {
    id: 'protein-spread',
    category: 'Protéines',
    title: 'Répartis tes protéines sur la journée',
    body: 'Ton corps construit et répare le muscle plusieurs fois par jour. 20 à 40 g de protéines à chaque repas, c’est plus efficace qu’une grosse portion le soir.',
    figure: '20 à 40 g par repas',
  },
  {
    id: 'hydration',
    category: 'Hydratation',
    title: 'Bois avant d’avoir soif',
    body: 'Même une légère déshydratation fait baisser l’énergie, la concentration et la performance. L’hiver, le chauffage assèche l’air : on boit souvent moins sans s’en rendre compte.',
    figure: '30 à 35 ml par kg de poids par jour, + 500 ml par heure d’entraînement',
  },
  {
    id: 'fiber',
    category: 'Digestion',
    title: 'Les fibres, ton allié satiété',
    body: 'Légumes, fruits, légumineuses et céréales complètes ralentissent la digestion, stabilisent la glycémie et nourrissent ton microbiote. Tu as moins faim entre les repas.',
    figure: '25 g (femmes) à 38 g (hommes) par jour',
  },
  {
    id: 'sleep',
    category: 'Récupération',
    title: 'Le sommeil fait partie du plan',
    body: 'Moins de 7 h de sommeil augmente l’appétit pour le sucré et le gras, et freine la récupération musculaire. Un horaire régulier compte autant que la durée.',
    figure: '7 à 9 h par nuit',
  },
  {
    id: 'post-workout',
    category: 'Entraînement',
    title: 'Après l’effort, recharge',
    body: 'Après une séance, un repas avec protéines et glucides relance la réparation musculaire et refait les réserves d’énergie. Pas besoin de te précipiter : dans les 2 heures suffit.',
    figure: '20 à 40 g de protéines + une portion de féculents',
  },
  {
    id: 'pre-workout',
    category: 'Entraînement',
    title: 'Ne t’entraîne pas à vide',
    body: 'Une collation facile à digérer avant une séance intense améliore la qualité de l’effort. Une banane, du skyr ou des galettes de riz font très bien l’affaire.',
    figure: '1 à 2 h avant la séance',
  },
  {
    id: 'vegetables',
    category: 'Micronutriments',
    title: 'La moitié de l’assiette en légumes',
    body: 'Les légumes apportent vitamines, minéraux et fibres pour très peu de calories. C’est la façon la plus simple de manger plus en volume sans dépasser ta cible.',
    figure: 'Au moins 400 g de fruits et légumes par jour',
  },
  {
    id: 'caffeine',
    category: 'Énergie',
    title: 'Le café, oui, mais au bon moment',
    body: 'La caféine améliore la vigilance et la performance, mais elle reste active 5 à 6 heures. Après 14 h, elle peut abîmer ton sommeil sans que tu le sentes.',
    figure: 'Maximum 400 mg par jour (environ 3 à 4 cafés)',
  },
  {
    id: 'iron',
    category: 'Micronutriments',
    title: 'Le fer : jamais de complément à l’aveugle',
    body: 'Fatigue inhabituelle ou essoufflement ? Le fer peut être en cause, surtout chez les femmes et les sportifs d’endurance. Mais trop de fer est nocif : on complémente seulement après une prise de sang.',
    figure: 'Associe les aliments riches en fer à une source de vitamine C',
  },
  {
    id: 'alcohol',
    category: 'Récupération',
    title: 'L’alcool freine la récupération',
    body: 'L’alcool apporte 7 kcal par gramme, perturbe le sommeil profond et ralentit la reconstruction musculaire. Si tu bois, garde-le loin de tes séances importantes.',
    figure: '1 verre = environ 100 à 150 kcal',
  },
  {
    id: 'consistency',
    category: 'Mental',
    title: 'La régularité bat la perfection',
    body: 'Un écart ne ruine pas une semaine. Ce qui compte, c’est ce que tu fais la majorité du temps. Reprends simplement au repas suivant, sans compenser.',
    figure: 'Vise 80 % de repas respectés',
  },
  {
    id: 'sodium',
    category: 'Entraînement',
    title: 'La sueur, ce n’est pas que de l’eau',
    body: 'Lors d’un effort long ou très intense, tu perds aussi du sodium. Si tu transpires beaucoup, une pincée de sel dans ta boisson ou un repas un peu plus salé après la séance aide à récupérer.',
    figure: 'Effort de plus de 60 à 90 minutes',
  },
];

function supplementTips(questionnaire, date) {
  const { items } = recommendSupplements(questionnaire, date);
  return items
    .filter(item => item.priority !== 'conditional' || (item.id === 'vitamin-c' && isLowSunSeason(date)))
    .map(item => ({
      id: `supplement-${item.id}`,
      category: 'Complément',
      title: item.id === 'vitamin-d' && isLowSunSeason(date) ? 'Vitamine D : l’hiver canadien en manque' : item.name,
      body: item.why,
      figure: `${item.dose} · ${item.timing}`,
      safety: item.safety,
    }));
}

const dayNumber = dateKey => {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
};

export function tipsFor(questionnaire = {}, date = new Date()) {
  const supplements = supplementTips(questionnaire, date);
  const general = [...GENERAL_TIPS];
  // On intercale un conseil complément tous les 3 conseils.
  const mixed = [];
  let s = 0;
  for (let index = 0; index < general.length; index += 1) {
    if (index % 3 === 0 && s < supplements.length) mixed.push(supplements[s++]);
    mixed.push(general[index]);
  }
  while (s < supplements.length) mixed.push(supplements[s++]);
  return mixed;
}

export function tipForDay(questionnaire = {}, dateKey, date = new Date(), seenIds = []) {
  const tips = tipsFor(questionnaire, date);
  if (!tips.length) return null;
  // Un complément essentiel jamais encore montré passe en premier
  // (ex. la vitamine D dès le premier jour d'hiver).
  const essentialIds = recommendSupplements(questionnaire, date).items.filter(item => item.priority === 'essential').map(item => `supplement-${item.id}`);
  const firstUnseen = tips.find(tip => essentialIds.includes(tip.id) && !seenIds.includes(tip.id));
  if (firstUnseen) return firstUnseen;
  const index = ((dayNumber(dateKey) % tips.length) + tips.length) % tips.length;
  return tips[index];
}
