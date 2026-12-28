// Repas composé à la main dans « Batch » : le client part des aliments de son
// plan (ou de zéro), en ajoute, en retire, et règle les quantités.
// Chaque aliment stocke ses macros pour 1 unité (1 g, 1 ml ou 1 pièce).
import { normalizeRestrictionText, nameIsExcluded } from './foodRestrictions.js';

const MACROS = ['p', 'g', 'l'];
const round1 = value => Math.round(value * 10) / 10;

export const stepFor = unit => (unit === 'piece' ? 0.5 : 5);

export function customMacros(custom) {
  const total = { cal: 0, p: 0, g: 0, l: 0 };
  for (const item of custom?.items || []) {
    for (const key of ['cal', ...MACROS]) total[key] += (Number(item.per?.[key]) || 0) * (Number(item.amount) || 0);
  }
  return { cal: Math.round(total.cal), p: round1(total.p), g: round1(total.g), l: round1(total.l) };
}

// Aliment de la base (valeurs pour 100 g) → ligne du repas.
export function customItemFromFood(food, grams = 100) {
  return { name: food.name, amount: grams, unit: 'g', per: Object.fromEntries(['cal', ...MACROS].map(key => [key, (Number(food[key]) || 0) / 100])) };
}

export function customAmountLabel(item) {
  const amount = String(round1(Number(item.amount) || 0)).replace('.', ',');
  if (item.unit === 'piece') return `${amount} ${item.amount > 1 ? 'pièces' : 'pièce'}`;
  return `${amount} ${item.unit}`;
}

// Règle les quantités pour se rapprocher des macros visées, sans dénaturer le
// repas : chaque aliment reste entre 40 % et 250 % de la quantité choisie.
export function balanceCustom(custom, target) {
  const items = custom?.items || [];
  const amounts = items.map(item => Number(item.amount) || 0);
  const weight = Object.fromEntries(MACROS.map(key => [key, 1 / Math.max(Number(target[key]) || 0, 8) ** 2]));
  const factors = items.map(() => 1);
  const PULL = 0.002; // léger rappel vers la quantité choisie par le client
  for (let round = 0; round < 200; round += 1) {
    items.forEach((item, index) => {
      let numerator = PULL;
      let denominator = PULL;
      for (const key of MACROS) {
        const own = (Number(item.per?.[key]) || 0) * amounts[index];
        const others = items.reduce((sum, row, other) => (other === index ? sum : sum + (Number(row.per?.[key]) || 0) * amounts[other] * factors[other]), 0);
        numerator += weight[key] * own * ((Number(target[key]) || 0) - others);
        denominator += weight[key] * own ** 2;
      }
      factors[index] = Math.min(2.5, Math.max(0.4, numerator / denominator));
    });
  }
  return { ...custom, items: items.map((item, index) => {
    const step = stepFor(item.unit);
    return { ...item, amount: Math.max(step, Math.round((amounts[index] * factors[index]) / step) * step) };
  }) };
}

// ----- Recherche d'aliments, en respectant allergies et régime -----

// Plats composés, boissons : trop d'ingrédients cachés pour une planif fiable.
const HIDDEN_CATEGORIES = new Set(['snacks', 'boissons']);
const PLANT_MILK = /soja|amande|coco|avoine|noisette|\briz\b|vegetal/;

export function foodTags(name, category) {
  const text = normalizeRestrictionText(name);
  const tags = new Set();
  const has = pattern => pattern.test(text);
  if (category === 'fromages') tags.add('dairy');
  if (category === 'laitiers' && (!PLANT_MILK.test(text) || /riz au lait/.test(text))) tags.add('dairy');
  if (has(/whey|caseine|gainer|barre proteinee|cordon bleu|quenelle|gnocchi|pain au lait|pain de mie|brioche|viennois|naan|risotto|pate feuilletee|pate brisee|beurre(?! de (cacahuete|coco))|creme (fraiche|liquide)|margarine|tarama|tzatziki|raita|pesto|yaourt(?! (soja|coco|vegetal))|sauce (blanche|au poivre|bearnaise|hollandaise|samourai)/)) tags.add('dairy');
  if (category === 'sucres' && has(/tartiner|chocolat|caramel|biscuit|sable|cookie|madeleine|quatre quarts|brownie|muffin|croissant|chausson|brioche|gaufre|crepe|pancake|beignet|barre|cake|tarte|eclair|macaron|glace|speculoos|galette|financier|donut|churros|tiramisu|cheesecake|panna|mille feuille|clafoutis|far|ile flottante|nougat|cacao sucre|praline|guimauve/) && !has(/glucose|sucre glace/)) {
    ['dairy', 'egg', 'gluten', 'nuts', 'soy'].forEach(tag => tags.add(tag));
  }
  if (has(/\boeufs?\b(?! de saumon)|omelette|mayonnaise|sauce (tartare|bearnaise|hollandaise|samourai)|aioli|quenelle|spatzle|pates fraiches|gnocchi|panee|cordon bleu|brioche|surimi|nouilles chinoises|\bnuggets|vegetal|vege\b|vegetales/)) tags.add('egg');
  if (has(/\bble\b|\bpates?\b(?! (sans gluten|d amande|de fruits|de campagne))|spaghetti|tagliatelle|lasagne|gnocchi|nouilles (chinoises|soba)|ravioli|semoule|couscous|boulgour|ebly|orge|epeautre|flocons d avoine|son d avoine|farine d avoine|muesli|granola|corn flakes|cereales|\bpain\b(?! sans gluten)|baguette|biscotte|\bwrap\b|cracker|crackotte|chapelure|seitan|freekeh|bagel|muffin|gressins|quenelle|spatzle|panee|cordon bleu|nuggets|boulettes|sauce (soja|hoisin|teriyaki|huitre|bearnaise|au poivre|satay)|levure maltee|bouillon|fond de veau|surimi|falafel|steak vegetal|hache vegetal|proteine de soja texturee|barre|tortilla ble/)) tags.add('gluten');
  if (has(/soja|soya|tofu|tempeh|edamame|teriyaki|hoisin|satay|surimi|proteine vegetale|vegetal|vegetales|vege\b|proteinee|gainer|margarine|bouillon/)) tags.add('soy');
  if (category === 'oleagineux' && !has(/graines|tahini|pignons/)) tags.add('nuts');
  if (has(/amande|noisette|\bnoix\b(?! de (coco|veau))|cajou|pistache|cacahuete|arachide|pecan|macadamia|satay|pesto|muesli|granola|fruits secs|barre|praline/)) tags.add('nuts');
  if (has(/sesame|tahini|houmous|gomasio|halva|falafel/)) tags.add('sesame');
  if (has(/crevette|gambas|saint jacques|moules|calamar|poulpe|huitre|crabe|homard|langoustine|bulots|surimi/)) { tags.add('shellfish'); tags.add('fish'); }
  if (category === 'proteines') {
    const plant = has(/tofu|tempeh|seitan|edamame|soja|falafel|vegetal|vegetales|vege\b|pois|chanvre|spiruline/);
    const powder = has(/whey|caseine|gainer|barre/);
    const egg = has(/\boeufs?\b(?! de saumon)|omelette/);
    const fish = has(/cabillaud|colin|lieu|merlu|\bsole\b|dorade|\bbar\b|limande|plie|raie|julienne|eglefin|lotte|rouget|saint pierre|espadon|fletan|\bthon\b|saumon|truite|maquereau|sardine|hareng|anchois|haddock|tilapia|pangasius|perche|sandre|brochet|carrelet|merou|vivaneau|tarama|rollmops/);
    if (fish) tags.add('fish');
    else if (!plant && !powder && !egg && !tags.has('shellfish')) {
      tags.add('meat');
      if (has(/poulet|dinde|volaille|canard|magret/)) tags.add('poultry');
    }
  }
  if (has(/nuoc mam|sauce huitre|surimi/)) tags.add('fish');
  if (has(/fond de veau|sauce bolognaise/)) tags.add('meat');
  if (has(/^miel$/)) tags.add('honey');
  return tags;
}

const DIET_TAGS = {
  pescetarian: ['meat', 'poultry'],
  vegetarian: ['meat', 'poultry', 'fish', 'shellfish'],
  vegan: ['meat', 'poultry', 'fish', 'shellfish', 'dairy', 'egg', 'honey'],
};

export function dbFoodAllowed(name, category, preferences) {
  if (!preferences) return true;
  const tags = foodTags(name, category);
  if ((DIET_TAGS[preferences.dietaryStyle] || []).some(tag => tags.has(tag))) return false;
  for (const tag of preferences.forbiddenTags || []) if (tags.has(tag)) return false;
  return !nameIsExcluded(name, preferences.text);
}

// Tous les mots cherchés doivent être présents ; les noms qui commencent par
// la recherche passent d'abord (« pomme » avant « compote de pomme »).
export function searchFoods(foodDb = {}, query = '', preferences, limit = 12) {
  const words = normalizeRestrictionText(query).split(' ').filter(Boolean);
  if (words.join('').length < 2) return { results: [], hidden: 0 };
  const seen = new Set();
  const results = [];
  let hidden = 0;
  for (const [category, foods] of Object.entries(foodDb)) {
    if (HIDDEN_CATEGORIES.has(category)) continue;
    for (const food of foods) {
      const text = normalizeRestrictionText(food.name);
      if (seen.has(text) || !words.every(word => ` ${text}`.includes(` ${word}`))) continue;
      seen.add(text);
      if (dbFoodAllowed(food.name, category, preferences)) results.push(food);
      else hidden += 1;
    }
  }
  const starts = food => (normalizeRestrictionText(food.name).startsWith(words[0]) ? 0 : 1);
  results.sort((a, b) => starts(a) - starts(b) || a.name.length - b.name.length);
  return { results: results.slice(0, limit), hidden };
}
