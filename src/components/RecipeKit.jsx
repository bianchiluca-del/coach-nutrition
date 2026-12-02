import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Clock, RefreshCw, Sparkles, X } from 'lucide-react';
import { RECIPE_FOODS, formatAmount, friendlyQty, ideasForMeal, mealMacros, recipeDietLabels } from '../lib/recipeEngine.js';

const MACRO_META = {
  p: { label: 'Protéines', bar: 'bg-emerald-500', text: 'text-emerald-700', soft: 'bg-emerald-50' },
  g: { label: 'Glucides', bar: 'bg-amber-500', text: 'text-amber-700', soft: 'bg-amber-50' },
  l: { label: 'Lipides', bar: 'bg-sky-500', text: 'text-sky-700', soft: 'bg-sky-50' },
};

const GRADIENTS = [
  'from-orange-100 via-amber-50 to-rose-100',
  'from-emerald-100 via-lime-50 to-teal-100',
  'from-violet-100 via-fuchsia-50 to-pink-100',
  'from-sky-100 via-cyan-50 to-indigo-100',
];

export function recipeGradient(id = '') {
  let hash = 0;
  for (const char of id) hash = (hash + char.charCodeAt(0)) % GRADIENTS.length;
  return GRADIENTS[hash];
}

const fmt = value => Math.round(Number(value) || 0);

export function MacroSummary({ values, compact = false }) {
  return (
    <div className={`grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
      <div className={`min-w-0 rounded-2xl bg-slate-900 text-center text-white ${compact ? 'px-1 py-2' : 'px-1 py-3'}`}>
        <p className={`${compact ? 'text-base' : 'text-lg'} font-black leading-tight`}>{fmt(values.cal)}</p>
        <p className="text-[9px] font-bold uppercase tracking-wide text-slate-300">kcal</p>
      </div>
      {['p', 'g', 'l'].map(key => (
        <div key={key} className={`min-w-0 rounded-2xl text-center ${MACRO_META[key].soft} ${compact ? 'px-1 py-2' : 'px-1 py-3'}`}>
          <p className={`${compact ? 'text-base' : 'text-lg'} font-black leading-tight ${MACRO_META[key].text}`}>{fmt(values[key])} g</p>
          <p className="truncate text-[9px] font-bold uppercase tracking-wide text-slate-500">{MACRO_META[key].label}</p>
        </div>
      ))}
    </div>
  );
}

export function CalibrationBars({ fit }) {
  return (
    <div className="space-y-2.5">
      {fit.details.map(detail => {
        const meta = MACRO_META[detail.macro];
        const ratio = detail.goal > 0 ? Math.min(1.25, detail.actual / detail.goal) : 1;
        return (
          <div key={detail.macro}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className={`font-black ${meta.text}`}>{meta.label}</span>
              <span className="font-bold text-slate-500"><span className="text-slate-900">{fmt(detail.actual)} g</span> / {fmt(detail.goal)} g</span>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${detail.ok ? meta.bar : 'bg-red-400'}`} style={{ width: `${Math.max(4, ratio * 80)}%` }} />
              <div className="absolute inset-y-0 w-0.5 bg-slate-900/40" style={{ left: '80%' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FitBadge({ fit }) {
  return fit.ok
    ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700"><CheckCircle2 size={11} /> Calée</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-700">≈ Proche</span>;
}

function DietChips({ recipe }) {
  const labels = recipeDietLabels(recipe);
  const chips = [];
  if (labels.includes('vegan')) chips.push('🌱 Vegan');
  else if (labels.includes('vegetarian')) chips.push('🌱 Végétarien');
  if (recipe.tags.includes('no-cook')) chips.push('❄️ Sans cuisson');
  if (recipe.tags.includes('nomade')) chips.push('🎒 Nomade');
  if (recipe.tags.includes('batch')) chips.push('🥡 Batch');
  return chips.map(chip => <span key={chip} className="rounded-full bg-white/80 px-2 py-1 text-[10px] font-bold text-slate-600">{chip}</span>);
}

export function RecipeRow({ fitted, onOpen }) {
  const { recipe, totals, fit } = fitted;
  return (
    <button type="button" onClick={() => onOpen(fitted)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-sm active:scale-[0.99]">
      <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-3xl ${recipeGradient(recipe.id)}`}>{recipe.emoji}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-black leading-tight text-slate-900">{recipe.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-0.5"><Clock size={11} /> {recipe.minutes} min</span>
          <span>{totals.cal} kcal</span>
          <span className="text-emerald-600">P {fmt(totals.p)}</span>
          <span className="text-amber-600">G {fmt(totals.g)}</span>
          <span className="text-sky-600">L {fmt(totals.l)}</span>
        </div>
        <div className="mt-1"><FitBadge fit={fit} /></div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-slate-300" />
    </button>
  );
}

export function RecipeDetailSheet({ fitted, mealLabel, onClose, onUse, useLabel = 'Je mange ça', busy = false }) {
  const { recipe, items, totals, fit } = fitted;
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/50 sm:items-center" role="dialog" aria-modal="true" aria-label={recipe.name}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl" style={{ overscrollBehavior: 'contain' }}>
        <div className={`relative bg-gradient-to-br px-5 pb-5 pt-6 text-center ${recipeGradient(recipe.id)}`}>
          <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-slate-600"><X size={20} /></button>
          <div className="text-6xl leading-none">{recipe.emoji}</div>
          {mealLabel && <p className="mt-3 text-[11px] font-black uppercase tracking-widest text-slate-500">{mealLabel} · {recipe.category}</p>}
          <h2 className="mt-1 text-xl font-black leading-tight text-slate-900">{recipe.name}</h2>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-1 text-[10px] font-bold text-slate-600"><Clock size={11} /> {recipe.minutes} min</span>
            <DietChips recipe={recipe} />
          </div>
        </div>

        <div className="space-y-4 p-5">
          <section className="rounded-2xl border border-slate-100 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-widest text-violet-600">Calibrage · {totals.cal} kcal</h3>
              <FitBadge fit={fit} />
            </div>
            <CalibrationBars fit={fit} />
            <p className="mt-3 text-[11px] text-slate-500">{fit.ok ? 'Les quantités sont ajustées sur tes besoins (tolérance ±15 % par macro).' : 'Recette la plus proche possible : certaines quantités sont fixes (pièces, sauce).'}</p>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-black uppercase tracking-widest text-violet-600">Tes quantités</h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {items.map(item => {
                const food = RECIPE_FOODS[item.food];
                const swaps = (food.swaps || []).map(key => RECIPE_FOODS[key]?.name).filter(Boolean);
                return (
                  <div key={`${item.food}-${item.role}`} className="flex items-start justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800">{food.name}{food.note && <span className="font-medium text-slate-400"> · {food.note}</span>}</p>
                      {swaps.length > 0 && <p className="text-[11px] text-slate-400">ou {swaps.join(', ')}</p>}
                      {food.hint && <p className="text-[11px] text-slate-400">{food.hint}</p>}
                    </div>
                    <span className="shrink-0 rounded-lg bg-violet-50 px-2 py-1 text-right text-xs font-black text-violet-700">{formatAmount(item.food, item.amount)}</span>
                  </div>
                );
              })}
              <div className="flex items-center justify-between px-3 py-2.5 text-sm"><span className="font-bold text-slate-500">Herbes, épices, citron, vinaigre</span><span className="text-xs font-black text-emerald-600">à volonté</span></div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-black uppercase tracking-widest text-violet-600">Préparation</h3>
            <ol className="space-y-2">
              {recipe.steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm text-slate-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-black text-white">{index + 1}</span><span className="pt-0.5">{step}</span></li>
              ))}
            </ol>
          </section>

          {onUse && <button type="button" disabled={busy} onClick={() => onUse(fitted)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 text-base font-black text-white disabled:opacity-50"><CheckCircle2 size={18} /> {useLabel}</button>}
        </div>
      </div>
    </div>
  );
}

// Carte d'un repas du plan : un vrai plat en vedette + 2 alternatives,
// et la composition de base (quantités arrondies) repliable.
const NO_AVOID = [];

export function PlanMealCard({ meal, preferences, dateKey, onUseRecipe, avoid = NO_AVOID }) {
  const [openRecipe, setOpenRecipe] = useState(null);
  const [showBase, setShowBase] = useState(false);
  const [shift, setShift] = useState(0);
  const ideas = useMemo(() => ideasForMeal(meal, { preferences, dateKey: `${dateKey}-${shift}`, count: 3, avoid }), [meal, preferences, dateKey, shift, avoid]);
  const macros = mealMacros(meal);
  const featured = ideas[0];
  const items = (meal.items || []).filter(item => !item.aiAdded && !item.suppl);
  const supplements = (meal.items || []).filter(item => item.suppl);
  return (
    <article className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex items-center gap-2"><span className="text-xl">{meal.icon || meal.emoji || '🍽️'}</span><div><h3 className="text-sm font-black text-slate-900">{meal.name}</h3>{(meal.time || meal.conditional) && <p className="text-[11px] font-semibold text-slate-400">{meal.time}{meal.conditional && <span className="ml-1 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-600">selon ta journée</span>}</p>}</div></div>
        <div className="text-right"><p className="text-sm font-black text-slate-900">{fmt(macros.cal)} kcal</p><p className="text-[10px] font-bold text-slate-400"><span className="text-emerald-600">P {fmt(macros.p)}</span> · <span className="text-amber-600">G {fmt(macros.g)}</span> · <span className="text-sky-600">L {fmt(macros.l)}</span></p></div>
      </header>

      {featured ? (
        <div className="p-4">
          <button type="button" onClick={() => setOpenRecipe(featured)} className={`flex w-full items-center gap-3 rounded-2xl bg-gradient-to-br p-3 text-left ${recipeGradient(featured.recipe.id)}`}>
            <span className="text-5xl leading-none">{featured.recipe.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-violet-700"><Sparkles size={11} /> Idée du jour</span>
              <span className="mt-0.5 block text-base font-black leading-tight text-slate-900">{featured.recipe.name}</span>
              <span className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-slate-600"><Clock size={11} /> {featured.recipe.minutes} min <FitBadge fit={featured.fit} /></span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-slate-500" />
          </button>
          {ideas.length > 1 && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ideas.slice(1).map(idea => (
                <button key={idea.recipe.id} type="button" onClick={() => setOpenRecipe(idea)} className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-2 text-left">
                  <span className="text-2xl leading-none">{idea.recipe.emoji}</span>
                  <span className="line-clamp-2 text-[11px] font-bold leading-tight text-slate-700">{idea.recipe.name}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => setShift(value => value + 1)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-violet-600"><RefreshCw size={13} /> Autres idées</button>
        </div>
      ) : <p className="px-4 pb-2 pt-3 text-xs text-slate-500">Compose ce repas avec les aliments ci-dessous.</p>}

      {items.length > 0 && (
        <div className="border-t border-slate-100">
          <button type="button" onClick={() => setShowBase(value => !value)} className="flex min-h-11 w-full items-center justify-between px-4 text-xs font-black text-slate-500">
            <span>Version simple · {items.length} aliments</span>
            <ChevronDown size={16} className={`transition-transform ${showBase ? 'rotate-180' : ''}`} />
          </button>
          {showBase && (
            <ul className="space-y-1.5 px-4 pb-4">
              {items.map(item => <li key={item.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-700">{item.name}</span><span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">{friendlyQty(item.qty)}</span></li>)}
              {supplements.map(item => <li key={item.id} className="flex items-center justify-between gap-3 text-xs text-slate-500"><span>💊 {item.name}</span><span>{item.qty}</span></li>)}
            </ul>
          )}
        </div>
      )}

      {openRecipe && <RecipeDetailSheet fitted={openRecipe} mealLabel={meal.name} onClose={() => setOpenRecipe(null)} onUse={onUseRecipe ? fitted => { onUseRecipe(meal.id, fitted); setOpenRecipe(null); } : null} useLabel="Je mange ça aujourd’hui" />}
    </article>
  );
}

export function planTotals(plan) {
  return (plan || []).reduce((acc, meal) => {
    const macros = mealMacros(meal);
    return { cal: acc.cal + macros.cal, p: acc.p + macros.p, g: acc.g + macros.g, l: acc.l + macros.l };
  }, { cal: 0, p: 0, g: 0, l: 0 });
}
