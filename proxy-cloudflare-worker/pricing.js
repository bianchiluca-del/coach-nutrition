// Tarification IA au prix coûtant — source unique partagée par le Worker et l'app.
//
// Principe : 1 crédit = le coût OpenAI d'UNE analyse quotidienne dans le pire
// cas (contexte maximal + sortie maximale + relance de récupération incluse).
// Un pack = prix payé − frais Stripe, converti en crédits, arrondi vers le bas.
// Aucune marge n'est ajoutée nulle part.
//
// Prix OpenAI relevés le 2 décembre 2026 sur developers.openai.com (USD / 1M jetons).

export const OPENAI_PRICES_USD_PER_MTOK = {
  'gpt-5.6-luna': { input: 0.20, cached: 0.02, output: 1.20 },
  'gpt-5.6-terra': { input: 2.00, cached: 0.20, output: 12.00 },
  'gpt-4.1-mini': { input: 0.40, cached: 0.10, output: 1.60 },
};

// Plafonds appliqués par le Worker : la facture ne peut pas les dépasser.
export const MAX_INPUT_TOKENS = 7000; // contexte limité à ~24 000 caractères
export const MAX_OUTPUT_TOKENS = {
  daily: 1600, complex: 2200, dailyRecovery: 2800, complexRecovery: 3600, sport: 6000, sportRecovery: 8000,
};

// Monnaie de vente = celle du compte Stripe (compte canadien → dollars canadiens).
export const DEFAULT_CURRENCY = 'cad';

// Conversion USD → CAD : cours ~1,40 + ~2,5 % de frais de change de la carte
// qui paie OpenAI. À ajuster si le cours bouge (variable USD_TO_LOCAL du Worker).
export const DEFAULT_USD_TO_LOCAL = 1.435;

// Frais Stripe Canada (cartes, Apple Pay, Google Pay) : 2,9 % + 0,30 $CA.
export const STRIPE_PERCENT_FEE = 0.029;
export const STRIPE_FIXED_FEE = 0.30;

export function callCostUsd(model, inputTokens, outputTokens, cachedTokens = 0) {
  const price = OPENAI_PRICES_USD_PER_MTOK[model]
    || OPENAI_PRICES_USD_PER_MTOK[Object.keys(OPENAI_PRICES_USD_PER_MTOK).find(key => String(model || '').startsWith(key))]
    || OPENAI_PRICES_USD_PER_MTOK['gpt-5.6-terra']; // modèle inconnu : on prend le plus cher
  const uncached = Math.max(0, inputTokens - cachedTokens);
  return (uncached * price.input + cachedTokens * price.cached + outputTokens * price.output) / 1e6;
}

// Pire cas réaliste d'une demande : modèle principal indisponible → modèle de
// secours, puis réponse inexploitable → relance de récupération (une seule).
export function worstCaseUsd(complex) {
  const main = complex ? 'gpt-5.6-terra' : 'gpt-5.6-luna';
  const fallback = 'gpt-4.1-mini';
  const out = complex ? MAX_OUTPUT_TOKENS.complex : MAX_OUTPUT_TOKENS.daily;
  const recoveryOut = complex ? MAX_OUTPUT_TOKENS.complexRecovery : MAX_OUTPUT_TOKENS.dailyRecovery;
  const firstAttempt = Math.max(
    callCostUsd(main, MAX_INPUT_TOKENS, out),
    callCostUsd(fallback, MAX_INPUT_TOKENS, out),
  );
  return firstAttempt + callCostUsd(fallback, MAX_INPUT_TOKENS, recoveryOut);
}

export function creditValue(usdToLocal = DEFAULT_USD_TO_LOCAL) {
  // 1 crédit couvre exactement le pire cas d'une analyse quotidienne.
  return worstCaseUsd(false) * usdToLocal;
}

export const DEFAULT_TASK_CREDITS = { daily_analysis: 1, meal_replacement: 4, strategic_adjustment: 4, sport_program: 10 };

export function taskCredits(taskType, overrides = {}) {
  const value = Number(overrides[taskType] ?? DEFAULT_TASK_CREDITS[taskType]);
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_TASK_CREDITS.daily_analysis;
}

// Prix des packs dans la monnaie du compte (modifiables via PACK_PRICES="3,5,10").
export const DEFAULT_PACK_PRICES = [3, 5, 10];

export function packCredits(price, usdToLocal = DEFAULT_USD_TO_LOCAL) {
  const net = price * (1 - STRIPE_PERCENT_FEE) - STRIPE_FIXED_FEE;
  return Math.max(0, Math.floor(net / creditValue(usdToLocal)));
}

export function buildPacks(prices = DEFAULT_PACK_PRICES, usdToLocal = DEFAULT_USD_TO_LOCAL, currency = DEFAULT_CURRENCY) {
  return prices
    .map(Number)
    .filter(price => Number.isFinite(price) && price >= 1 && price <= 200)
    .map(price => {
      const credits = packCredits(price, usdToLocal);
      const stripeFees = price * STRIPE_PERCENT_FEE + STRIPE_FIXED_FEE;
      return {
        id: `${currency}_${Math.round(price * 100)}`,
        currency,
        price,
        amountCents: Math.round(price * 100),
        credits,
        stripeFees: Math.round(stripeFees * 100) / 100,
        openai: Math.round((price - stripeFees) * 100) / 100,
      };
    })
    .filter(pack => pack.credits > 0);
}

export function parsePackPrices(raw) {
  if (!raw) return DEFAULT_PACK_PRICES;
  const values = String(raw).split(',').map(value => Number(value.trim())).filter(Number.isFinite);
  return values.length ? values : DEFAULT_PACK_PRICES;
}
