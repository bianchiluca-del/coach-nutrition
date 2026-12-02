// Lecture des allergies, exclusions et aliments refusés écrits librement par
// le client. On compare des débuts de mots, jamais des bouts de mots :
// « bœuf » ne doit pas exclure les œufs, « marathon » le thon,
// « possible » le gluten (blé) ni « s'il te plaît » les produits laitiers.

export const normalizeRestrictionText = value => String(value || '').toLowerCase().normalize('NFD')
  .replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim();

const TAG_KEYWORDS = {
  dairy: ['lactose', 'lait', 'produit laitier', 'produits laitiers', 'aplv', 'caseine'],
  gluten: ['gluten', 'ble', 'froment', 'coeliaque', 'celiaque', 'seigle', 'orge', 'epeautre'],
  egg: ['oeuf', 'ovalbumine'],
  fish: ['poisson', 'saumon', 'thon', 'cabillaud', 'truite'],
  shellfish: ['crustace', 'crevette', 'fruits de mer', 'fruit de mer', 'mollusque'],
  soy: ['soja', 'soy'],
  nuts: ['amande', 'noix', 'noisette', 'cajou', 'pistache', 'oleagineu', 'arachide', 'cacahuete', 'fruits a coque', 'fruit a coque'],
  sesame: ['sesame'],
};

// Vrai si le texte contient un mot qui commence par `keyword`
// (« oeuf » trouve « oeufs », mais pas « boeuf »).
// Les mots très courts (« blé ») doivent être cités en entier, sinon
// « bleu » ou « blessure » excluraient le gluten.
export function textMentions(normalizedText, keyword) {
  if (!normalizedText || !keyword) return false;
  if (keyword.length < 4) return ` ${normalizedText} `.includes(` ${keyword} `) || ` ${normalizedText} `.includes(` ${keyword}s `);
  return ` ${normalizedText}`.includes(` ${keyword}`);
}

export function restrictionTagsFor(normalizedText) {
  const tags = new Set();
  for (const [tag, keywords] of Object.entries(TAG_KEYWORDS)) {
    if (keywords.some(keyword => textMentions(normalizedText, keyword))) tags.add(tag);
  }
  return tags;
}

// Mots de description qui ne désignent pas un aliment (« sans gluten » ne doit
// pas exclure la « compote sans sucre », ni « légumes cuits » le riz cuit).
const GENERIC_WORDS = new Set(['sans', 'avec', 'cuit', 'cuite', 'cuits', 'cuites', 'nature', 'naturel', 'ferme', 'entier', 'entiers',
  'varies', 'complet', 'complete', 'complets', 'completes', 'saison', 'egoutte', 'light', 'allege', 'blanc', 'blancs', 'liquide', 'liquides',
  'pave', 'filet', 'escalope', 'reduite', 'salee']);

// Un aliment est exclu si un mot significatif de son nom est cité
// (singulier ou pluriel : « poivrons » est exclu par « poivron »).
export function nameIsExcluded(foodName, normalizedText) {
  if (!normalizedText) return false;
  return normalizeRestrictionText(foodName).split(' ')
    .filter(token => token.length >= 4 && !GENERIC_WORDS.has(token))
    .some(token => {
      const singular = token.replace(/(s|x)$/, '');
      return textMentions(normalizedText, singular.length >= 4 ? singular : token);
    });
}
