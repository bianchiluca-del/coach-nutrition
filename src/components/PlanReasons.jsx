import { useState } from 'react';
import { ChevronDown, Stethoscope, UtensilsCrossed } from 'lucide-react';

// « Pourquoi ton assiette est comme ça » : chaque règle appliquée au plan,
// expliquée simplement, avec ce que ça change concrètement dans l'assiette.
export function PlanReasons({ reasons = [], defaultOpen = false, onEdit = null }) {
  const [open, setOpen] = useState(defaultOpen);
  const [expanded, setExpanded] = useState(() => (reasons || []).find(item => item.important)?.id || null);
  if (!reasons?.length) return null;
  const important = reasons.filter(item => item.important);
  return (
    <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm" data-tour="plan-reasons">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Ton plan expliqué</span>
          <span className="block font-display text-[17px] font-semibold text-stone-900">Pourquoi ton assiette est comme ça</span>
          {!open && <span className="mt-0.5 block text-xs text-stone-500">{reasons.map(item => item.icon).join(' ')} · {reasons.length} adaptation{reasons.length > 1 ? 's' : ''}{important.length ? ' · à lire' : ''}</span>}
        </span>
        <ChevronDown size={20} className={`shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="space-y-2 px-3 pb-3">
          {reasons.map(item => {
            const isOpen = expanded === item.id;
            return (
              <li key={item.id} className={`rounded-2xl border ${item.important ? 'border-amber-300 bg-amber-50' : 'border-stone-200 bg-stone-50'}`}>
                <button type="button" onClick={() => setExpanded(isOpen ? null : item.id)} aria-expanded={isOpen} className="flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left">
                  <span className="text-xl leading-none" aria-hidden="true">{item.icon}</span>
                  <span className="min-w-0 flex-1 text-sm font-bold text-stone-900">{item.title}</span>
                  <ChevronDown size={16} className={`shrink-0 text-stone-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="space-y-2 px-3 pb-3 text-[13px] leading-relaxed">
                    <p className="text-stone-600">{item.why}</p>
                    <p className="flex gap-2 rounded-xl bg-white p-2.5 font-semibold text-stone-900"><UtensilsCrossed size={15} className="mt-0.5 shrink-0 text-emerald-600" /><span><span className="text-emerald-700">Dans ton assiette : </span>{item.plate}</span></p>
                    {item.referral && <p className="flex gap-2 rounded-xl bg-white p-2.5 text-stone-700"><Stethoscope size={15} className="mt-0.5 shrink-0 text-amber-600" /><span>{item.referral}</span></p>}
                  </div>
                )}
              </li>
            );
          })}
          {onEdit && <li><button type="button" onClick={onEdit} className="min-h-11 w-full rounded-xl border border-stone-200 text-xs font-semibold text-stone-600">Ma situation a changé : modifier mes réponses</button></li>}
          <li className="px-1 pt-1 text-[11px] leading-relaxed text-stone-400">Ces adaptations s’appuient sur des études et recommandations récentes. Elles ne posent aucun diagnostic et ne remplacent pas un professionnel de santé.</li>
        </ul>
      )}
    </section>
  );
}
