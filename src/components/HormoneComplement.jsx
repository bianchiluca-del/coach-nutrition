import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, Loader2, Sparkles, X } from 'lucide-react';
import { HormoneQuestions } from './HormoneQuestions.jsx';
import { PlanReasons } from './PlanReasons.jsx';
import { hormoneAnswersValid } from '../lib/hormoneProfile.js';
import { previewHormoneComplement } from '../lib/onboardingPlan.js';
import { saveNutritionProfile } from '../lib/cloudSync.js';

const KEYS = ['lifeStage', 'pregnancyTrimester', 'periodPattern', 'cycleLength', 'lastPeriodStart', 'heavyPeriods', 'knownConditions', 'energySigns'];

// Carte d'invitation (onglet Plan) : seulement pour les membres qui n'ont pas encore répondu.
export function HormoneComplementCard({ sex, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-3xl border-2 border-violet-300 bg-violet-50 p-4 text-left active:scale-[0.99]">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-2xl text-white">{sex === 'female' ? '🌙' : '🔋'}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-violet-600">Complément · 1 min</span>
        <span className="block text-base font-extrabold text-slate-900">{sex === 'female' ? 'Hormones, cycle et énergie' : 'Hormones et énergie'}</span>
        <span className="block text-xs text-slate-600">{sex === 'female' ? 'Ton assiette s’adapte à ton cycle et à tes hormones.' : 'Ton assiette s’adapte à tes hormones et à ton énergie.'}</span>
      </span>
    </button>
  );
}

export default function HormoneComplement({ profile, onClose, onSaved }) {
  const old = profile?.questionnaire_json || {};
  const [form, setForm] = useState(() => ({ sex: old.sex || 'male', goal: old.goal, ...Object.fromEntries(KEYS.map(key => [key, old[key] ?? (['knownConditions', 'energySigns'].includes(key) ? [] : key === 'heavyPeriods' ? 'no' : '')])) }));
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const female = form.sex === 'female';

  const buildPreview = () => {
    setError('');
    try { setPreview(previewHormoneComplement(profile, Object.fromEntries(KEYS.map(key => [key, form[key]])))); }
    catch (reason) { setError(reason?.message || 'Impossible de préparer l’aperçu.'); }
  };
  const confirm = async () => {
    setSaving(true); setError('');
    try { onSaved(await saveNutritionProfile(preview)); }
    catch (reason) { setError(reason?.message || 'La mise à jour n’a pas pu être enregistrée.'); setSaving(false); }
  };

  const before = profile?.plan_modes_json?.standard?.target?.cal;
  const after = preview?.plan_modes_json?.standard?.target?.cal;
  const modes = preview ? Object.values(preview.plan_modes_json || {}) : [];

  return createPortal(
    <div className="fixed inset-0 z-[98] overflow-y-auto bg-gradient-to-b from-violet-50 via-white to-slate-50 px-4 py-5 text-slate-800" role="dialog" aria-modal="true" aria-labelledby="complement-title" style={{ overscrollBehavior: 'contain' }}>
      <main className="mx-auto max-w-xl rounded-[2rem] border border-violet-200 bg-white p-5 shadow-xl" style={{ marginBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-2xl">{preview ? <Check className="text-emerald-600" /> : female ? '🌙' : '🔋'}</div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><X size={20} /></button>
        </div>
        {!preview ? <>
          <p className="mt-4 text-xs font-black uppercase tracking-[.2em] text-violet-600">Complément de questionnaire</p>
          <h1 id="complement-title" className="mt-1 text-2xl font-black text-slate-950">{female ? 'Hormones, cycle et énergie' : 'Hormones et énergie'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Ce que tu manges agit directement sur tes hormones{female ? ', et tes besoins changent au fil de ton cycle' : ''}. Quelques questions, et ton plan s’adapte. Le reste de tes réponses ne change pas.</p>
          <div className="mt-5"><HormoneQuestions answers={form} setAnswers={setForm} /></div>
          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
          <button type="button" disabled={!hormoneAnswersValid(form)} onClick={buildPreview} className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 font-black text-white disabled:opacity-40"><Sparkles size={18} /> Voir ce qui change</button>
          <button type="button" onClick={onClose} className="mt-2 min-h-11 w-full text-sm font-bold text-slate-500">Plus tard</button>
        </> : <>
          <p className="mt-4 text-xs font-black uppercase tracking-[.2em] text-violet-600">Aperçu avant validation</p>
          <h1 id="complement-title" className="mt-1 text-2xl font-black text-slate-950">Voici ce qui change dans ton assiette</h1>
          {before && after && <p className="mt-2 text-sm text-slate-600">Journée Standard : <b className="text-slate-900">{before} → {after} kcal</b>{modes.some(mode => mode.id === 'cycle') ? ' · nouveau mode 🌙 Fin de cycle' : ''}</p>}
          <div className="mt-4"><PlanReasons reasons={preview.calibration_json?.planReasons} defaultOpen /></div>
          <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950"><b>Ton historique est conservé.</b> Seule la base de tes prochains plans change.</p>
          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
          <div className="mt-5 grid grid-cols-[auto_1fr] gap-3">
            <button type="button" onClick={() => setPreview(null)} disabled={saving} aria-label="Modifier mes réponses" className="flex min-h-12 items-center rounded-2xl border border-slate-200 px-4 font-bold text-slate-600"><ArrowLeft size={18} /></button>
            <button type="button" onClick={confirm} disabled={saving} className="min-h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 font-black text-white disabled:opacity-50">{saving ? <><Loader2 className="mr-2 inline animate-spin" size={18} />Enregistrement…</> : 'Confirmer mon nouveau plan'}</button>
          </div>
        </>}
      </main>
    </div>,
    document.body,
  );
}
