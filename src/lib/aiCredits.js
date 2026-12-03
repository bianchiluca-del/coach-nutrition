// Crédits IA côté client : affichage et appels au Worker uniquement.
// Le client ne peut JAMAIS modifier un solde : tout passe par le Worker et Supabase.

export function creditsApiBase(endpoint = import.meta.env?.VITE_API_ENDPOINT) {
  if (!endpoint) return null;
  return String(endpoint).replace(/\/messages\/?$/, '');
}

// Coût en centimes lisible (« ≈ 1 ct »).
export function formatCreditCost(credits, creditValue) {
  const cents = credits * (Number(creditValue) || 0) * 100;
  if (!cents) return '';
  return cents < 1 ? '< 1 ct' : `≈ ${Math.round(cents)} ct`;
}

const CURRENCY_LABEL = { cad: '$CA', chf: 'CHF', eur: '€', usd: '$US' };
export const currencyLabel = currency => CURRENCY_LABEL[String(currency || 'cad').toLowerCase()] || String(currency).toUpperCase();
export const formatMoney = (value, currency) => `${Number(value).toFixed(2).replace('.', ',')} ${currencyLabel(currency)}`;

export function taskTypeForQuestion(question) {
  return Boolean(question && /remplac|alternative|adap|substitu|autre repas|changer.*repas/i.test(question))
    ? 'meal_replacement'
    : 'daily_analysis';
}

// Messages clairs pour chaque code renvoyé par le Worker.
export function creditErrorMessage(code, extra = {}) {
  const refundNote = extra.refunded ? ' Ton crédit a été remboursé.' : ' Aucun crédit n’a été débité.';
  switch (code) {
    case 'no_credits':
      return `Il te faut ${extra.required || 1} crédit${(extra.required || 1) > 1 ? 's' : ''} pour cette analyse. Ajoute des crédits pour continuer : ton journal, tes recettes et ton plan restent gratuits.`;
    case 'global_quota_reached':
      return `L’IA a atteint sa limite de sécurité pour aujourd’hui. Elle revient demain.${refundNote}`;
    case 'ai_disabled':
      return 'L’IA est en pause pour le moment. Tout le reste de l’app fonctionne normalement.';
    case 'openai_no_credit':
      return `L’IA est momentanément indisponible : le compte OpenAI de l’app doit être rechargé.${refundNote}`;
    case 'billing_unavailable':
      return `Le compteur de crédits est momentanément injoignable. Réessaie dans un instant.${refundNote}`;
    case 'free_prompt_rejected':
    case 'invalid_context':
      return 'Ta journée contient des données inhabituelles que l’IA ne peut pas analyser. Recharge l’app puis réessaie.';
    default:
      return null;
  }
}

// Données structurées envoyées au Worker (plus aucune instruction libre).
export function buildAiContext({ profile, time, plan, status, target, consumed, remaining, healthContext, modeTransition }) {
  const round = value => Math.round((Number(value) || 0) * 10) / 10;
  const macros = m => ({ cal: round(m.cal), p: round(m.p), g: round(m.g), l: round(m.l) });
  return {
    profile: String(profile || '').slice(0, 1500),
    time,
    plan: plan.map(meal => ({
      id: String(meal.id),
      name: String(meal.name || '').slice(0, 80),
      conditional: Boolean(meal.conditional),
      items: meal.items
        .filter(item => !modeTransition || (!status[`${meal.id}-${item.id}`] && !item.suppl))
        .map(item => {
          const s = status[`${meal.id}-${item.id}`];
          return {
            id: String(item.id),
            name: String(item.name || '').slice(0, 80),
            qty: String(item.qty ?? '').slice(0, 40),
            suppl: Boolean(item.suppl),
            cal: round(item.cal), p: round(item.p), g: round(item.g), l: round(item.l),
            state: s === 'done' ? 'D' : s === 'skip' ? 'S' : 'P',
          };
        }),
    })),
    target: macros(target),
    consumed: macros(consumed),
    remaining: macros(remaining),
    healthContext: String(healthContext || '').slice(0, 1500),
    modeTransition: Boolean(modeTransition),
  };
}

export function needsCreditsBeforeCall(creditStatus, taskType) {
  if (!creditStatus || creditStatus.unlimited || creditStatus.freePool?.active) return false;
  const cost = creditStatus.costs?.[taskType] ?? 1;
  return (creditStatus.balance ?? 0) < cost;
}
