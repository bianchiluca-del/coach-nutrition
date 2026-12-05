import { supabase } from './supabaseClient';

// Monter ce numéro pour remontrer le tutoriel à TOUS les clients (nouvelle version).
export const TOUR_VERSION = 2; // v2 : visite guidée avec Pépine dans la vraie interface
const LOCAL_KEY = 'coach-nutrition:tour-version';

const localVersion = () => {
  try { return Number(localStorage.getItem(LOCAL_KEY) || 0); } catch { return 0; }
};

// Mémorisé sur le compte (user_metadata Supabase) : le tutoriel ne revient pas
// sur un autre téléphone. Le stockage local sert de secours hors ligne.
export function hasSeenTour(session) {
  const accountVersion = Number(session?.user?.user_metadata?.tour_version || 0);
  return Math.max(accountVersion, localVersion()) >= TOUR_VERSION;
}

export async function markTourSeen() {
  try { localStorage.setItem(LOCAL_KEY, String(TOUR_VERSION)); } catch { /* stockage indisponible */ }
  const { error } = await supabase.auth.updateUser({ data: { tour_version: TOUR_VERSION, tour_seen_at: new Date().toISOString() } });
  if (error) throw error;
}
