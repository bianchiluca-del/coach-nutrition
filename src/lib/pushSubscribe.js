// Abonnement push robuste.
// Cause connue de « InvalidAccessError » (Sentry JAVASCRIPT-REACT-4) : un ancien abonnement existe
// avec une autre clé serveur (clé changée, appli réinstallée), ou Safari garde un abonnement fantôme.
// On réutilise l'abonnement s'il a la bonne clé, sinon on le retire et on réessaie une seule fois.

const sameBytes = (a, b) => {
  if (!a || !b) return false;
  const x = new Uint8Array(a); const y = new Uint8Array(b);
  return x.length === y.length && x.every((value, index) => value === y[index]);
};

export const PUSH_REFUSED_MESSAGE = 'Ton téléphone a refusé l’abonnement aux rappels. Ferme complètement l’appli, rouvre-la depuis l’écran d’accueil et réessaie.';

export async function subscribeWithKey(pushManager, applicationServerKey) {
  const existing = await pushManager.getSubscription();
  const existingKey = existing?.options?.applicationServerKey;
  if (existing && (!existingKey || sameBytes(existingKey, applicationServerKey))) return existing;
  if (existing) await existing.unsubscribe().catch(() => false);
  const subscribe = () => pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  try {
    return await subscribe();
  } catch (error) {
    if (error?.name !== 'InvalidAccessError' && error?.name !== 'InvalidStateError') throw error;
    const stale = await pushManager.getSubscription().catch(() => null);
    if (stale) await stale.unsubscribe().catch(() => false);
    try {
      return await subscribe();
    } catch (retryError) {
      const friendly = new Error(PUSH_REFUSED_MESSAGE);
      friendly.cause = retryError;
      friendly.expected = true; // erreur d'appareil, pas un bug de l'appli
      throw friendly;
    }
  }
}
