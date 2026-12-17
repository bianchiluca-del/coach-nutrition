import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, MessageSquareHeart, X } from 'lucide-react';
import { FEEDBACK_QUESTIONS, feedbackComplete, feedbackState, withFeedback } from '../lib/planFeedback.js';
import { saveNutritionProfile } from '../lib/cloudSync.js';

export function PlanFeedbackCard({ profile, onOpen }) {
  if (!feedbackState(profile).due) return null;
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-3xl border-2 border-sky-300 bg-sky-50 p-4 text-left active:scale-[0.99]">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white"><MessageSquareHeart size={24} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">Ton avis · 1 min</span>
        <span className="block text-base font-extrabold text-slate-900">Ton plan te convient ?</span>
        <span className="block text-xs text-slate-600">Dis-le à ton coach : faim, énergie, ce qui manque, tes questions.</span>
      </span>
    </button>
  );
}

export default function PlanFeedback({ profile, onClose, onSaved }) {
  const [answers, setAnswers] = useState({ missing: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (id, value) => setAnswers(prev => ({ ...prev, [id]: value }));
  const toggle = (id, value) => setAnswers(prev => {
    const list = prev[id] || [];
    if (value === 'nothing') return { ...prev, [id]: list.includes('nothing') ? [] : ['nothing'] };
    const without = list.filter(v => v !== 'nothing');
    return { ...prev, [id]: without.includes(value) ? without.filter(v => v !== value) : [...without, value] };
  });

  const send = async () => {
    setSaving(true); setError('');
    try {
      const next = withFeedback(profile, answers);
      const saved = await saveNutritionProfile(next);
      setDone(true);
      onSaved?.(saved || next);
    } catch (reason) {
      setError(reason?.message || 'Envoi impossible. Réessaie dans un instant.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="plan-feedback-title">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">Ton avis · 1 min</p>
            <h2 id="plan-feedback-title" className="text-xl font-extrabold text-slate-900">Comment ça se passe avec ton plan ?</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500"><X size={20} /></button>
        </div>

        {done ? (
          <div className="mt-6 space-y-4 text-center">
            <p className="text-4xl">🙏</p>
            <p className="font-bold text-slate-900">Merci, c’est envoyé à ton coach.</p>
            <p className="text-sm text-slate-600">Il regarde tes réponses et ajuste ton plan si besoin. Tu recevras sa réponse dans l’appli.</p>
            <button type="button" onClick={onClose} className="min-h-12 w-full rounded-2xl bg-slate-900 font-bold text-white">Fermer</button>
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-5">
              {FEEDBACK_QUESTIONS.map(q => (
                <fieldset key={q.id}>
                  <legend className="mb-2 text-sm font-bold text-slate-800">{q.label}</legend>
                  {q.type === 'scale' && (
                    <div className="grid grid-cols-5 gap-2">
                      {q.options.map(([value, emoji]) => (
                        <button key={value} type="button" onClick={() => set(q.id, value)} aria-pressed={answers[q.id] === value} aria-label={`${value} sur 5`}
                          className={`min-h-12 rounded-2xl border-2 text-2xl ${answers[q.id] === value ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'}`}>{emoji}</button>
                      ))}
                    </div>
                  )}
                  {(q.type === 'single' || q.type === 'multi') && (
                    <div className="flex flex-wrap gap-2">
                      {q.options.map(([value, text]) => {
                        const active = q.type === 'single' ? answers[q.id] === value : (answers[q.id] || []).includes(value);
                        return (
                          <button key={value} type="button" aria-pressed={active}
                            onClick={() => (q.type === 'single' ? set(q.id, value) : toggle(q.id, value))}
                            className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${active ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{text}</button>
                        );
                      })}
                    </div>
                  )}
                  {q.type === 'text' && (
                    <textarea value={answers[q.id] || ''} onChange={e => set(q.id, e.target.value)} placeholder={q.placeholder} rows={3} maxLength={600}
                      className="w-full rounded-2xl border border-slate-200 p-3 text-base text-slate-800 focus:border-sky-500 focus:outline-none" />
                  )}
                </fieldset>
              ))}
            </div>
            {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}
            <button type="button" onClick={send} disabled={saving || !feedbackComplete(answers)}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-base font-bold text-white disabled:opacity-40">
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Envoyer à mon coach
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
