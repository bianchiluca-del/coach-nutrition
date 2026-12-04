export function localDateKey(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Les N jours précédant `todayKey` (du plus récent au plus ancien).
export function previousDateKeys(todayKey, count) {
  const [y, m, d] = String(todayKey).split('-').map(Number);
  return Array.from({ length: count }, (_, index) => localDateKey(new Date(y, m - 1, d - index - 1)));
}

// Libellé court pour un sélecteur de jour : « Hier », « Mer 2 », …
export function shortDayLabel(dateKey, todayKey) {
  if (dateKey === todayKey) return 'Aujourd’hui';
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (previousDateKeys(todayKey, 1)[0] === dateKey) return 'Hier';
  const weekday = date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${d}`;
}

export function longDayLabel(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
