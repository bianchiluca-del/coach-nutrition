// Brouillon du questionnaire : le client peut fermer l'app et reprendre là où il en était.
// Stocké uniquement sur le téléphone, effacé dès que le plan est créé.
const keyFor = userId => `coach-nutrition:onboarding-draft:${userId || 'anonymous'}`;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function loadOnboardingDraft(userId) {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft?.answers || Date.now() - (draft.savedAt || 0) > MAX_AGE_MS) return null;
    return draft;
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(userId, { step, answers }) {
  try { localStorage.setItem(keyFor(userId), JSON.stringify({ step, answers, savedAt: Date.now() })); } catch { /* stockage indisponible */ }
}

export function clearOnboardingDraft(userId) {
  try { localStorage.removeItem(keyFor(userId)); } catch { /* stockage indisponible */ }
}
