import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Coins, HeartHandshake, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { creditsApiBase, currencyLabel, formatCreditCost, formatMoney } from '../lib/aiCredits';

// Chemin réel de l'app (ex. /coach-nutrition/) : le « ./ » de Vite serait refusé par le Worker.
const returnPath = () => (typeof window === 'undefined' ? '/' : window.location.pathname.replace(/[^/]*$/, '')) || '/';

async function authorizedFetch(path, options = {}) {
  const base = creditsApiBase();
  if (!base) throw new Error('Le proxy IA n’est pas configuré.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Session expirée. Reconnecte-toi.');
  return fetch(`${base}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
}

// Solde + retour de paiement Stripe (confirmation, solde rafraîchi, URL nettoyée).
export function useAiCredits(enabled = true) {
  const [status, setStatus] = useState(null);
  const [paymentNotice, setPaymentNotice] = useState(null);
  const handledReturn = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const response = await authorizedFetch('/credits/status', { method: 'GET' });
      if (!response.ok) return null;
      const next = await response.json();
      setStatus(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refresh();
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || handledReturn.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get('credits');
    const sessionId = params.get('session_id');
    if (!result) return;
    handledReturn.current = true;
    params.delete('credits');
    params.delete('session_id');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    if (result === 'cancel') {
      setPaymentNotice({ type: 'cancel', text: 'Paiement annulé : rien n’a été débité.' });
      return;
    }
    if (result !== 'success') return;
    setPaymentNotice({ type: 'pending', text: 'Paiement reçu, ajout de tes crédits…' });
    // Le webhook Stripe crédite le compte en quelques secondes : on attend que
    // CETTE session de paiement apparaisse dans ton historique, puis on relit le solde.
    (async () => {
      for (const delay of [0, 1500, 2500, 4000, 6000, 8000]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        const { data } = sessionId
          ? await supabase.from('ai_credit_ledger').select('delta').eq('stripe_session_id', sessionId).maybeSingle()
          : { data: null };
        if (data) {
          const next = await refresh();
          setPaymentNotice({ type: 'success', text: `Merci ! ${data.delta} crédits ajoutés${next ? ` · nouveau solde : ${next.balance}` : ''}.` });
          return;
        }
      }
      await refresh();
      setPaymentNotice({ type: 'success', text: 'Paiement reçu. Tes crédits arrivent dans un instant (recharge la page si ton solde n’a pas bougé).' });
    })();
    // Pas d'annulation au démontage : en mode strict React, l'effet est rejoué
    // et handledReturn empêcherait sinon toute confirmation.
  }, [enabled, refresh]);

  const applyBilling = useCallback((billing) => {
    if (!billing || typeof billing.balance !== 'number') return;
    setStatus(current => (current ? { ...current, balance: billing.balance } : current));
  }, []);

  return { status, refresh, applyBilling, paymentNotice, clearPaymentNotice: () => setPaymentNotice(null) };
}

// Petit bandeau sous le bouton d'analyse.
export function CreditsBadge({ status, onOpen }) {
  if (!status) return null;
  const dailyCost = formatCreditCost(status.costs?.daily_analysis ?? 1, status.creditValue);
  let label;
  if (status.unlimited) label = 'IA illimitée (compte coach)';
  else if (status.freePool?.active) label = 'IA offerte pendant le lancement';
  else label = `${status.balance} crédit${status.balance > 1 ? 's' : ''} IA`;
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
      <div className="flex min-w-0 items-start gap-1.5">
        <Coins size={14} className="mt-0.5 shrink-0 text-amber-500" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-stone-800">{label}</p>
          {!status.unlimited && (
            <p className="text-[10px] font-medium text-stone-500">{status.freePool?.active ? 'Puis' : 'Prix coûtant :'} 1 analyse = {status.costs?.daily_analysis ?? 1} crédit ({dailyCost})</p>
          )}
        </div>
      </div>
      {!status.unlimited && (
        <button type="button" onClick={onOpen} className="min-h-9 shrink-0 rounded-lg px-2.5 text-[11px] font-bold text-violet-700 active:bg-violet-50">
          {status.freePool?.active ? 'Comment ça marche ?' : 'Ajouter des crédits'}
        </button>
      )}
    </div>
  );
}

export function PaymentNotice({ notice, onClose }) {
  if (!notice) return null;
  const tone = notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : notice.type === 'cancel' ? 'border-stone-200 bg-stone-50 text-stone-700' : 'border-violet-200 bg-violet-50 text-violet-800';
  return (
    <div className={`mb-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${tone}`} role="status">
      {notice.type === 'pending' ? <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" /> : <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
      <span className="flex-1">{notice.text}</span>
      {notice.type !== 'pending' && <button type="button" onClick={onClose} aria-label="Fermer"><X size={14} /></button>}
    </div>
  );
}

// Fenêtre « Ajouter des crédits » avec le mot de transparence.
export function CreditsModal({ open, status, reason, onClose }) {
  const [busyPack, setBusyPack] = useState(null);
  const [error, setError] = useState(null);
  if (!open || typeof document === 'undefined') return null;

  const costs = status?.costs || { daily_analysis: 1, meal_replacement: 4 };
  const value = status?.creditValue;
  const cur = status?.currency || 'cad';
  const money = amount => formatMoney(amount, cur);
  const pool = status?.freePool;

  const buy = async (pack) => {
    setError(null);
    setBusyPack(pack.id);
    try {
      const response = await authorizedFetch('/credits/checkout', { method: 'POST', body: JSON.stringify({ packId: pack.id, returnPath: returnPath() }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.url) throw new Error('Le paiement n’est pas disponible pour le moment. Réessaie plus tard.');
      window.location.assign(body.url);
    } catch (e) {
      setError(e.message);
      setBusyPack(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Crédits IA" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-stone-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-400">Crédits IA</p>
            <h2 className="font-display text-2xl font-semibold text-stone-900">{status ? `${status.balance} crédit${status.balance > 1 ? 's' : ''}` : 'Ton solde'}</h2>
          </div>
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 active:bg-stone-100" aria-label="Fermer"><X size={18} /></button>
        </div>

        {reason === 'no_credits' && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-800">Tu n’as plus assez de crédits pour cette analyse.</p>
        )}

        <section className="ck-glow mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-2 font-bold text-emerald-900"><HeartHandshake size={18} /> Non, je ne gagne rien sur tes crédits</p>
          <p className="mt-2 text-sm leading-relaxed text-emerald-900">L’IA a un coût réel. Tu paies uniquement ce que tu utilises, au prix coûtant, sans aucun bénéfice pour l’app.</p>
          <p className="mt-2 text-xs leading-relaxed text-emerald-800">Chaque dollar payé part directement chez OpenAI (le fournisseur de l’IA) et chez Stripe (les frais de paiement). Il reste <strong>0 {currencyLabel(cur)}</strong> pour moi : je ne prends aucune marge.</p>
        </section>

        <section className="mt-3 rounded-2xl border border-stone-200 p-4">
          <p className="text-sm font-bold text-stone-900">Combien coûte une analyse ?</p>
          <ul className="mt-2 space-y-1.5 text-sm text-stone-700">
            <li className="flex justify-between gap-2"><span>Analyse de ta journée</span><strong className="shrink-0 whitespace-nowrap tabular-nums">{costs.daily_analysis} crédit · {formatCreditCost(costs.daily_analysis, value)}</strong></li>
            <li className="flex justify-between gap-2"><span>Remplacement de repas</span><strong className="shrink-0 whitespace-nowrap tabular-nums">{costs.meal_replacement} crédits · {formatCreditCost(costs.meal_replacement, value)}</strong></li>
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-stone-500">Le crédit est calculé sur le cas le plus coûteux (réponse longue + relance automatique comprise), pour ne jamais te demander plus en cours de route. Si une analyse échoue, ton crédit est remboursé automatiquement.</p>
        </section>

        <section className="mt-3 flex items-start gap-2 rounded-2xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />
          <span><strong className="text-stone-900">Toujours gratuit :</strong> ton journal, tes recettes, ton plan, ton suivi et tes mesures. Seule l’analyse IA utilise des crédits. Aucun prélèvement automatique : tu recharges seulement quand tu le décides.</span>
        </section>

        {pool && (
          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-violet-50 p-3 text-xs leading-relaxed text-violet-800">
            <Sparkles size={15} className="mt-0.5 shrink-0" />
            {pool.active
              ? `Pour le lancement, j’offre les premiers ${pool.limitUsd} $ d’IA à tout le monde. Tant que cette enveloppe n’est pas vide, tes analyses ne te coûtent rien (déjà utilisé : ${pool.spentUsd} $).`
              : `L’enveloppe de ${pool.limitUsd} $ que j’offrais pour le lancement est épuisée. À partir de maintenant, chacun paie sa propre utilisation, au centime près.`}
          </p>
        )}

        {status?.packs?.length > 0 && status.paymentsEnabled && (
          <div className="mt-4 space-y-2">
            {status.packs.map(pack => (
              <button key={pack.id} type="button" disabled={busyPack !== null} onClick={() => buy(pack)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left active:scale-[0.99] disabled:opacity-60">
                <span>
                  <span className="block font-bold text-stone-900">{pack.credits} crédits</span>
                  <span className="block text-[11px] text-stone-500">{money(pack.openai)} pour OpenAI + {money(pack.stripeFees)} de frais Stripe + 0 {currencyLabel(cur)} pour l’app</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-sm font-black text-white">
                  {busyPack === pack.id && <Loader2 size={14} className="animate-spin" />}{money(pack.price)}
                </span>
              </button>
            ))}
            <p className="text-center text-[11px] text-stone-500">Carte, Apple Pay ou Google Pay · paiement sécurisé par Stripe</p>
            <p className="text-[11px] leading-relaxed text-stone-500">Pourquoi pas un pack à 1 {currencyLabel(cur)} ? Stripe prend 0,30 {currencyLabel(cur)} fixe par paiement : sur un petit montant, ces frais mangeraient une grosse part de ce que tu paies. À partir de {money(status.packs[0].price)}, ils restent raisonnables.</p>
            {status.testMode && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">Mode test : aucun vrai paiement. Carte de test : 4242 4242 4242 4242, date future, n’importe quel code.</p>}
          </div>
        )}
        {status && !status.paymentsEnabled && (
          <p className="mt-4 rounded-xl bg-stone-50 px-3 py-2.5 text-xs text-stone-600">L’achat de crédits n’est pas encore ouvert. Reviens bientôt !</p>
        )}
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
      </div>
    </div>,
    document.body,
  );
}
