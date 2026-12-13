// Données de Coach Sport : sur l'appareil d'abord, puis copiées dans Supabase
// (table privée accessible seulement par des fonctions sécurisées) quand on est connecté.
import { supabase } from '../../../src/lib/supabaseClient.js';

const KEY = (userId) => `coach-sport:state:${userId || 'local'}`;

export const EMPTY_STATE = {
  answers: {},
  blocIndex: 0,
  program: null,
  startedAt: null,
  logs: [],
  shareWithCoach: true,
  updatedAt: null,
};

export function loadLocal(userId) {
  try {
    const raw = localStorage.getItem(KEY(userId));
    return raw ? { ...EMPTY_STATE, ...JSON.parse(raw) } : { ...EMPTY_STATE };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export function saveLocal(userId, state) {
  try {
    localStorage.setItem(KEY(userId), JSON.stringify(state));
  } catch {
    /* stockage plein ou bloqué : on garde l'état en mémoire */
  }
}

export async function loadCloud() {
  const { data, error } = await supabase.rpc('sport_get_my_state');
  if (error) throw error;
  return data || null;
}

export async function saveCloud(state) {
  const { error } = await supabase.rpc('sport_save_my_state', {
    p_state: {
      answers: state.answers,
      blocIndex: state.blocIndex,
      program: state.program,
      startedAt: state.startedAt,
      logs: (state.logs || []).slice(-200),
      updatedAt: state.updatedAt,
    },
    p_share_with_coach: Boolean(state.shareWithCoach),
  });
  if (error) throw error;
}

// Le plus récent gagne (même logique que la date des règles dans Coach Nutrition).
export function newest(local, cloud) {
  if (!cloud) return local;
  const l = Date.parse(local.updatedAt || 0) || 0;
  const c = Date.parse(cloud.updatedAt || 0) || 0;
  return c > l ? { ...EMPTY_STATE, ...cloud, shareWithCoach: cloud.shareWithCoach ?? local.shareWithCoach } : local;
}

export async function accessContext() {
  try {
    const { data, error } = await supabase.rpc('get_access_context');
    if (error) throw error;
    return data || {};
  } catch {
    return {};
  }
}

export async function coachClients() {
  const { data, error } = await supabase.rpc('coach_sport_clients');
  if (error) throw error;
  return data || [];
}

export async function coachClientState(clientId) {
  const { data, error } = await supabase.rpc('coach_sport_get_client', { p_client_id: clientId });
  if (error) throw error;
  return data || null;
}

export async function coachSaveProgram(clientId, program) {
  const { error } = await supabase.rpc('coach_sport_save_program', { p_client_id: clientId, p_program: program });
  if (error) throw error;
}

export { supabase };
