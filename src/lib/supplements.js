// ---------------------------------------------------------------------------
// Compléments alimentaires recommandés
// Repères : apports nutritionnels de référence de Santé Canada (ANREF/DRI)
// et limites supérieures (AMT/UL). Ce sont des conseils d'hygiène de vie pour
// adultes en bonne santé : jamais un traitement, jamais au-delà des limites
// sûres, et toujours un renvoi vers le pharmacien en cas de traitement.
// ---------------------------------------------------------------------------

const normalize = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const NO_ISSUE = /^(aucun|aucune|rien|neant|ras|non|no|none)?$/;

export function ageFrom(birthDate, now = new Date()) {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday = now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

// Hémisphère nord (Canada, Europe) : peu ou pas de synthèse de vitamine D
// par le soleil d'octobre à avril.
export function isLowSunSeason(date = new Date()) {
  const month = date.getMonth(); // 0 = janvier
  return month >= 9 || month <= 3;
}

export function hasHealthFlag(questionnaire = {}) {
  return [questionnaire.medical, questionnaire.digestion].some(value => !NO_ISSUE.test(normalize(value)));
}

const FISH_KEYS = ['salmon', 'trout', 'sardines', 'mackerel'];

export function recommendSupplements(questionnaire = {}, date = new Date()) {
  const q = questionnaire || {};
  const age = ageFrom(q.birthDate, date);
  const diet = q.dietaryStyle || 'omnivore';
  const trainingDays = Number.parseInt(q.trainingDays, 10) || 0;
  const intense = q.trainingIntensity === 'intense';
  const winter = isLowSunSeason(date);
  const eatsFattyFish = (q.preferredProteins || []).some(key => FISH_KEYS.includes(key));
  const list = [];

  list.push({
    id: 'vitamin-d',
    name: 'Vitamine D3',
    dose: age !== null && age >= 50 ? '1000 à 2000 UI par jour' : '1000 UI par jour (25 µg)',
    timing: 'Avec un repas qui contient un peu de gras (meilleure absorption).',
    priority: winter ? 'essential' : 'conditional',
    badge: winter ? 'Indispensable cet hiver' : 'Si tu t’exposes peu au soleil',
    why: 'D’octobre à avril, le soleil est trop bas au Canada pour que la peau fabrique de la vitamine D. Elle sert à fixer le calcium dans les os, au bon fonctionnement des muscles et à l’immunité.',
    safety: 'Ne dépasse pas 4000 UI par jour sans suivi médical (limite supérieure de Santé Canada).',
  });

  list.push({
    id: 'magnesium',
    name: 'Magnésium (bisglycinate)',
    dose: '200 mg de magnésium élément par jour',
    timing: 'Le soir, 30 à 60 minutes avant le coucher.',
    priority: trainingDays >= 3 || intense ? 'recommended' : 'conditional',
    badge: trainingDays >= 3 || intense ? 'Recommandé avec ton entraînement' : 'Utile si stress, crampes ou sommeil léger',
    why: 'Le magnésium participe à la contraction musculaire, à la récupération et à la qualité du sommeil. Les pertes augmentent avec la transpiration et le stress. La forme bisglycinate est la mieux tolérée par l’intestin.',
    safety: 'Pas plus de 350 mg par jour en complément. À éviter en cas de maladie rénale. Espace de 2 h avec certains antibiotiques ou traitements de la thyroïde.',
  });

  if (!eatsFattyFish || diet === 'vegetarian' || diet === 'vegan') {
    list.push({
      id: 'omega-3',
      name: diet === 'vegan' || diet === 'vegetarian' ? 'Oméga-3 d’algues (EPA + DHA)' : 'Oméga-3 (EPA + DHA)',
      dose: '250 à 500 mg d’EPA + DHA par jour',
      timing: 'Pendant un repas.',
      priority: 'recommended',
      badge: 'Tu manges peu de poisson gras',
      why: 'Les oméga-3 EPA et DHA soutiennent le cœur, le cerveau et la gestion de l’inflammation liée à l’entraînement. Sans 2 portions de poisson gras par semaine (saumon, truite, sardines), l’apport est souvent trop faible.',
      safety: 'Demande l’avis de ton pharmacien si tu prends un anticoagulant.',
    });
  }

  if (diet === 'vegan' || diet === 'vegetarian') {
    list.push({
      id: 'b12',
      name: 'Vitamine B12',
      dose: diet === 'vegan' ? '25 à 100 µg par jour (ou 1000 µg deux fois par semaine)' : '25 µg par jour',
      timing: 'À n’importe quel moment de la journée.',
      priority: 'essential',
      badge: diet === 'vegan' ? 'Indispensable en alimentation végétale' : 'Fortement conseillée',
      why: 'La B12 se trouve presque uniquement dans les produits animaux. Elle est essentielle aux globules rouges et au système nerveux. Une carence s’installe lentement et sans bruit.',
      safety: 'Sans risque connu aux doses indiquées.',
    });
  }

  if (trainingDays >= 3 && (intense || q.trainingIntensity === 'moderate')) {
    list.push({
      id: 'creatine',
      name: 'Créatine monohydrate',
      dose: '3 à 5 g par jour, tous les jours',
      timing: 'À n’importe quel moment, avec de l’eau. Pas besoin de phase de charge.',
      priority: 'optional',
      badge: 'Option performance',
      why: 'Le complément sportif le plus étudié : il améliore la force, la puissance sur les efforts courts et répétés (comme en HYROX) et la récupération.',
      safety: 'À éviter en cas de maladie rénale. Bois suffisamment d’eau.',
    });
  }

  list.push({
    id: 'vitamin-c',
    name: 'Vitamine C',
    dose: '100 à 200 mg par jour',
    timing: 'Le matin, avec le petit déjeuner.',
    priority: 'conditional',
    badge: winter ? 'Utile l’hiver si peu de fruits' : 'Seulement si peu de fruits',
    why: 'La vitamine C soutient l’immunité et aide à absorber le fer des végétaux. Deux fruits et des légumes chaque jour suffisent souvent. Le complément est utile si tu en manges moins, surtout en hiver.',
    safety: 'Inutile de dépasser 1000 mg : l’excès est éliminé et peut irriter l’estomac (limite supérieure 2000 mg).',
  });

  const order = { essential: 0, recommended: 1, optional: 2, conditional: 3 };
  return {
    items: list.sort((a, b) => order[a.priority] - order[b.priority]),
    healthFlag: hasHealthFlag(q),
    disclaimer: 'Ces repères conviennent à un adulte en bonne santé. Enceinte, allaitante, sous traitement ou avec une maladie chronique : valide-les d’abord avec ton médecin ou ton pharmacien.',
  };
}

export const PRIORITY_LABELS = {
  essential: 'Essentiel',
  recommended: 'Recommandé',
  optional: 'Optionnel',
  conditional: 'Selon tes besoins',
};
