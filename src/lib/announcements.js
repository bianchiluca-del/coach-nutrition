// Nouveautés annoncées par Pépine : chaque annonce s'affiche une seule fois
// par appareil, à l'ouverture de l'app, puis plus jamais.
export const ANNOUNCEMENTS = [
  {
    id: 'batch-cooking-2026-12',
    until: '2027-01-31', // passé cette date, on ne l'annonce plus aux nouveaux arrivants
    badge: 'Nouveau',
    title: 'Planifie ta semaine en un tap',
    audio: 'batch-news',
    body: 'J’ai une nouveauté pour toi ! Avec la touche « Batch », je prépare tous tes repas de la semaine, calés sur tes macros. Tu changes ce que tu veux, et ta liste de courses se fait toute seule, rangée par rayon. Viens, je te montre !',
    points: ['7 jours de repas en un seul tap', 'Ta liste de courses prête pour le magasin', 'Pratique pour le batch cooking : répète un plat sur plusieurs jours'],
    cta: 'Montre-moi, Pépine !',
    section: 'semaine',
  },
];

const KEY = 'coach-nutrition:announcements-seen';

export function readSeenAnnouncements(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function markAnnouncementSeen(id, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify([...new Set([...readSeenAnnouncements(storage), id])].slice(-30))); } catch { /* stockage indisponible */ }
}

export function nextAnnouncement({ seen = [], todayKey, list = ANNOUNCEMENTS } = {}) {
  return list.find(item => !seen.includes(item.id) && (!item.until || !todayKey || todayKey <= item.until)) || null;
}
