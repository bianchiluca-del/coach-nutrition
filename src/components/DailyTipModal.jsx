import { useEffect, useMemo, useState } from 'react';
import { Lightbulb, ShieldCheck, X } from 'lucide-react';
import { tipForDay } from '../lib/dailyTips.js';

const STORAGE_KEY = 'coach-nutrition:daily-tip-seen';
const IDS_KEY = 'coach-nutrition:daily-tip-ids';

function readSeen() {
  try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
}

function readSeenIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(IDS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function markSeen(dateKey, tipId) {
  try {
    localStorage.setItem(STORAGE_KEY, dateKey);
    const ids = readSeenIds().filter(id => id !== tipId);
    localStorage.setItem(IDS_KEY, JSON.stringify([...ids, tipId].slice(-60)));
  } catch { /* stockage indisponible : on n'insiste pas */ }
}

// Conseil du jour : s'affiche une seule fois par jour, à l'ouverture,
// et jamais par-dessus une autre fenêtre (blocked = true).
export default function DailyTipModal({ questionnaire, dateKey, blocked = false }) {
  const tip = useMemo(() => tipForDay(questionnaire || {}, dateKey, new Date(), readSeenIds()), [questionnaire, dateKey]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!tip || blocked) return undefined;
    if (readSeen() === dateKey) return undefined;
    const timer = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(timer);
  }, [tip, dateKey, blocked]);

  if (!open || !tip || blocked) return null;
  const close = () => { markSeen(dateKey, tip.id); setOpen(false); };

  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-950/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="daily-tip-title">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><Lightbulb size={20} /></span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-400">Conseil du jour · {tip.category}</p>
            </div>
          </div>
          <button type="button" onClick={close} aria-label="Fermer" className="-mr-2 -mt-1 flex h-11 w-11 items-center justify-center rounded-full text-stone-400"><X size={20} /></button>
        </div>
        <div className="space-y-3 px-5 pb-5 pt-2">
          <h2 id="daily-tip-title" className="font-display text-[22px] font-semibold leading-tight text-stone-900">{tip.title}</h2>
          <p className="text-sm leading-relaxed text-stone-600">{tip.body}</p>
          <p className="rounded-2xl bg-stone-50 px-3.5 py-3 text-sm font-semibold leading-snug text-stone-900">{tip.figure}</p>
          {tip.safety && <p className="flex gap-2 text-[11px] leading-relaxed text-stone-500"><ShieldCheck size={14} className="mt-0.5 shrink-0" /> {tip.safety} Sous traitement : demande à ton pharmacien.</p>}
          <button type="button" onClick={close} className="min-h-12 w-full rounded-2xl bg-stone-900 text-base font-bold text-white active:bg-stone-800">Merci, c’est noté</button>
        </div>
      </div>
    </div>
  );
}
