import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Target, X } from 'lucide-react';
import { GOAL_OPTIONS, applyGoalReview, goalLabel, goalReviewState } from '../lib/goalReview.js';
import { saveNutritionProfile } from '../lib/cloudSync.js';

// Carte dans l'onglet Plan : grande quand le point est dû, petite ligne sinon.
export function GoalReviewCard({ profile, onOpen }) {
  const state = goalReviewState(profile);
  if (state.due) {
    return (
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4 text-left active:scale-[0.99]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white"><Target size={24} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">Point objectif · 30 s</span>
          <span className="block text-base font-extrabold text-slate-900">On refait le point ?</span>
          <span className="block text-xs text-slate-600">Ton objectif actuel : {goalLabel(state.goal)}. Toujours le bon ?</span>
        </span>
      </button>
    );
  }
  return (
    <button type="button" onClick={onOpen} className="flex w-full min-h-11 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm active:scale-[0.99]">
      <span className="text-slate-600">Mon objectif : <span className="font-bold text-slate-900">{goalLabel(state.goal)}</span></span>
      <span className="text-xs font-bold text-emerald-700">Changer</span>
    </button>
  );
}

export default function GoalReview({ profile, onClose, onSaved }) {
  const current = profile?.questionnaire_json?.goal || 'maintenance';
  const [goal, setGoal] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = goal !== current;

  const confirm = async () => {
    setSaving(true); setError('');
    try {
      const { profile: next } = applyGoalReview(profile, goal);
      const saved = await saveNutritionProfile(next);
      onSaved?.(saved || next);
    } catch (reason) {
      setError(reason?.message || 'Enregistrement impossible. Réessaie dans un instant.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="goal-review-title">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">Point objectif</p>
            <h2 id="goal-review-title" className="text-xl font-extrabold text-slate-900">Ton objectif pour les 8 prochaines semaines</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500"><X size={20} /></button>
        </div>
        <div className="mt-4 space-y-2">
          {GOAL_OPTIONS.map(option => (
            <button key={option.id} type="button" onClick={() => setGoal(option.id)} aria-pressed={goal === option.id}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left ${goal === option.id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900">{option.label}{option.id === current ? <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">actuel</span> : null}</span>
                <span className="block text-xs text-slate-500">{option.desc}</span>
              </span>
              {goal === option.id && <Check size={20} className="text-emerald-600" />}
            </button>
          ))}
        </div>
        <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          {changed
            ? 'Ton plan sera recalculé tout de suite (calories, protéines, menus). Tes pesées et ton historique sont gardés. Ton coach verra le changement.'
            : 'Tu gardes ton objectif. On te reposera la question dans 8 semaines.'}
        </p>
        {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}
        <button type="button" onClick={confirm} disabled={saving}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-base font-bold text-white disabled:opacity-60">
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
          {changed ? 'Changer et recalculer mon plan' : 'Je garde cet objectif'}
        </button>
      </div>
    </div>,
    document.body,
  );
}
