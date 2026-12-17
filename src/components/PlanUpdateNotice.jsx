import { useState } from 'react';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import { saveNutritionProfile } from '../lib/cloudSync.js';

const round = value => Math.round(Number(value) || 0);

// Carte affichée une fois après le recalcul automatique du plan (nouveau moteur).
export default function PlanUpdateNotice({ profile, onSaved }) {
  const update = profile?.calibration_json?.planEngineUpdate;
  const [saving, setSaving] = useState(false);
  if (!update || update.seen) return null;
  const before = update.before;
  const after = update.after;

  const dismiss = async () => {
    setSaving(true);
    const next = { ...profile, calibration_json: { ...profile.calibration_json, planEngineUpdate: { ...update, seen: true, seenAt: new Date().toISOString() } } };
    try { onSaved?.(await saveNutritionProfile(next)); } catch { onSaved?.(next); } finally { setSaving(false); }
  };

  return (
    <section className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-4" role="status">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white"><RefreshCw size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-700">Plan mis à jour</p>
          <h3 className="text-base font-extrabold text-slate-900">Ton plan a été réajusté</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            {update.reason || 'Ton coach a revu les calculs : portions plus réalistes et protéines adaptées à ton corps.'} Tes réponses, ton historique et tes pesées ne changent pas.
          </p>
          {before && after && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-white p-2.5"><p className="text-[10px] font-bold uppercase text-slate-400">Calories / jour</p><p className="font-bold text-slate-800">{round(before.cal)} → {round(after.cal)}</p></div>
              <div className="rounded-xl bg-white p-2.5"><p className="text-[10px] font-bold uppercase text-slate-400">Protéines / jour</p><p className="font-bold text-slate-800">{round(before.p)} g → {round(after.p)} g</p></div>
            </div>
          )}
          <button type="button" onClick={dismiss} disabled={saving}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-bold text-white disabled:opacity-60">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} J’ai compris
          </button>
        </div>
      </div>
    </section>
  );
}
