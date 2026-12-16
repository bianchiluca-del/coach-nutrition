// Portions à l'unité : certains aliments se comptent (« 2 gros œufs ») plutôt qu'en grammes.
// Le poids sert à convertir vers la base « pour 100 g » de la banque d'aliments.

const normalize = (value) => String(value || '')
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/['’]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// Poids d'une unité, sans la coquille.
const PORTIONS = [
  { match: /^oeufs? de caille/, one: 'œuf de caille', many: 'œufs de caille', grams: 9 },
  { match: /^blancs? d oeufs?/, one: 'blanc d’œuf', many: 'blancs d’œufs', grams: 33 },
  { match: /^jaunes? d oeufs?/, one: 'jaune d’œuf', many: 'jaunes d’œufs', grams: 17 },
  { match: /^oeufs?( entiers?)?$/, one: 'gros œuf', many: 'gros œufs', grams: 53 },
];

export function portionFor(name) {
  const n = normalize(name);
  return PORTIONS.find((p) => p.match.test(n)) || null;
}

// Lit « 2.5 pièces », « 120 g », « 2 gros œufs ».
export function parseQty(qtyStr) {
  const text = String(qtyStr || '').trim();
  const m = text.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return null;
  const value = parseFloat(m[1].replace(',', '.'));
  const unitText = normalize(m[2]);
  const unit = /^(pieces?|unites?|tranches?|gros oeufs?|oeufs?)\b/.test(unitText) ? 'piece' : /^(ml|cl|l)\b/.test(unitText) ? 'ml' : 'g';
  return { value, unit };
}

const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

export function portionLabel(portion, count) {
  if (!portion) return '';
  return `${fmt(count)} ${count > 1 ? portion.many : portion.one} (${Math.round(portion.grams * count)} g)`;
}

// Libellé de la case « Réel » pour un élément du plan.
export function realUnitLabel(item) {
  const q = parseQty(item?.qty);
  if (!q) return 'g';
  if (q.unit !== 'piece') return q.unit;
  const portion = portionFor(item.name);
  return portion ? `${portion.many.startsWith('gros') ? 'œuf(s)' : portion.many} · ${portion.grams} g` : 'pièce(s)';
}

// Une valeur tapée pour un élément compté à la pièce.
// Au-delà de 12, la personne a sûrement tapé des grammes : on convertit si on connaît le poids d'une unité.
export function realCountFromInput(item, value) {
  const q = parseQty(item?.qty);
  if (!q || q.unit !== 'piece' || !(value > 0)) return { value, converted: false };
  const portion = portionFor(item.name);
  if (portion && value > 12) return { value: Math.round((value / portion.grams) * 10) / 10, converted: true, grams: value };
  return { value, converted: false };
}

// Raccourcis pour choisir une quantité : 1, 2, 3, 4 unités, exprimées en grammes.
export function portionShortcuts(food, counts = [1, 2, 3, 4]) {
  const portion = portionFor(food?.name);
  if (!portion) return [];
  return counts.map((count) => ({ count, grams: portion.grams * count, label: portionLabel(portion, count) }));
}
