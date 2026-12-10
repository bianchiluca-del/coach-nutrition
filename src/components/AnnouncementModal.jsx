import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, X } from 'lucide-react';
import Mascot from './Mascot.jsx';
import { markAnnouncementSeen, nextAnnouncement, readSeenAnnouncements } from '../lib/announcements.js';

// Pépine présente une nouveauté de l'app (une seule fois par annonce).
export default function AnnouncementModal({ todayKey, blocked = false, stage = 0, onOpenSection }) {
  const announcement = useMemo(() => nextAnnouncement({ seen: readSeenAnnouncements(), todayKey }), [todayKey]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!announcement || blocked) return undefined;
    const timer = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(timer);
  }, [announcement, blocked]);

  if (!open || !announcement || blocked) return null;
  const close = () => { markAnnouncementSeen(announcement.id); setOpen(false); };
  const discover = () => { close(); onOpenSection?.(announcement.section); };

  return (
    <div className="fixed inset-0 z-[97] flex items-end justify-center bg-stone-950/60 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="announcement-title">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="relative flex justify-center bg-gradient-to-b from-emerald-50 to-white px-5 pb-1 pt-6">
          <button type="button" onClick={close} aria-label="Fermer" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-stone-400"><X size={20} /></button>
          <Mascot stage={stage} mood="happy" size={84} bounce />
        </div>
        <div className="space-y-3 px-5 pb-5 pt-2">
          <p className="text-center"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-stone-950"><CalendarDays size={12} /> {announcement.badge}</span></p>
          <h2 id="announcement-title" className="text-center font-display text-[22px] font-semibold leading-tight text-stone-900">{announcement.title}</h2>
          <p className="rounded-2xl rounded-tl-sm bg-stone-100 px-3.5 py-3 text-sm leading-relaxed text-stone-700">{announcement.body}</p>
          <ul className="space-y-1.5">
            {announcement.points.map(point => <li key={point} className="flex gap-2 text-sm text-stone-700"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" strokeWidth={3} />{point}</li>)}
          </ul>
          <div className="grid gap-2 pt-1">
            <button type="button" onClick={discover} className="min-h-12 w-full rounded-2xl bg-stone-900 text-base font-bold text-white active:bg-stone-800">{announcement.cta}</button>
            <button type="button" onClick={close} className="min-h-11 w-full rounded-2xl text-sm font-semibold text-stone-500">Plus tard</button>
          </div>
        </div>
      </div>
    </div>
  );
}
