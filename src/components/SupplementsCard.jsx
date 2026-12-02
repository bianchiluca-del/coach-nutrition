import { useMemo, useState } from 'react';
import { ChevronDown, Pill, ShieldCheck } from 'lucide-react';
import { PRIORITY_LABELS, recommendSupplements } from '../lib/supplements.js';

const PRIORITY_STYLE = {
  essential: 'bg-stone-900 text-white',
  recommended: 'bg-emerald-50 text-emerald-800',
  optional: 'bg-sky-50 text-sky-800',
  conditional: 'bg-stone-100 text-stone-600',
};

export default function SupplementsCard({ questionnaire, date }) {
  const [openId, setOpenId] = useState(null);
  const day = date || new Date();
  const { items, healthFlag, disclaimer } = useMemo(() => recommendSupplements(questionnaire || {}, day), [questionnaire, day.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
      <header className="flex items-center gap-2.5 px-4 pt-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-stone-700"><Pill size={18} /></span>
        <div>
          <h3 className="text-[15px] font-bold text-stone-900">Tes compléments</h3>
          <p className="text-[11px] text-stone-500">Adaptés à la saison, à ton alimentation et à ton entraînement</p>
        </div>
      </header>
      {healthFlag && (
        <p className="mx-4 mt-3 flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> Tu as indiqué un traitement ou un suivi de santé : montre cette liste à ton pharmacien avant de commencer.</p>
      )}
      <ul className="mt-3 divide-y divide-stone-100 border-t border-stone-100">
        {items.map(item => {
          const open = openId === item.id;
          return (
            <li key={item.id}>
              <button type="button" onClick={() => setOpenId(open ? null : item.id)} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-stone-900">{item.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLE[item.priority]}`}>{PRIORITY_LABELS[item.priority]}</span>
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-stone-700">{item.dose}</span>
                  <span className="block text-[11px] text-stone-500">{item.badge}</span>
                </span>
                <ChevronDown size={16} className={`shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <div className="space-y-2 px-4 pb-4 text-xs leading-relaxed text-stone-600">
                  <p><strong className="text-stone-900">Pourquoi :</strong> {item.why}</p>
                  <p><strong className="text-stone-900">Quand :</strong> {item.timing}</p>
                  <p className="rounded-xl bg-stone-50 p-2.5"><strong className="text-stone-900">Sécurité :</strong> {item.safety}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-stone-100 px-4 py-3 text-[11px] leading-relaxed text-stone-400">{disclaimer}</p>
    </section>
  );
}
