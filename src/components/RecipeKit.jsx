import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Apple, CheckCircle2, ChevronDown, ChevronRight, Clock, Leaf, Minus, Moon, Plus, RefreshCw, RotateCcw, Snowflake, Soup, Sunrise, UtensilsCrossed, X } from 'lucide-react';
import { RECIPE_FOODS, customizeRecipe, formatAmount, friendlyQty, ideasForMeal, ideasForRemaining, mealMacros, recipeDietLabels, slotForMeal, swapOptions } from '../lib/recipeEngine.js';
import { recipePhoto } from '../lib/recipePhotos.js';

const MACRO_META = {
  p: { label: 'Protéines', short: 'P', bar: 'bg-emerald-600', text: 'text-emerald-700' },
  g: { label: 'Glucides', short: 'G', bar: 'bg-amber-500', text: 'text-amber-700' },
  l: { label: 'Lipides', short: 'L', bar: 'bg-sky-600', text: 'text-sky-700' },
};

const fmt = value => Math.round(Number(value) || 0);

// Icône sobre selon le moment du repas (à la place des emojis).
export function MealIcon({ meal, size = 18 }) {
  const slot = slotForMeal(meal);
  const name = String(meal?.name || '').toLowerCase();
  const Icon = slot === 'breakfast' ? Sunrise : slot === 'snack' ? Apple : /soir|diner|dîner|souper/.test(name) || /dinner/.test(meal?.id || '') ? Moon : /midi|lunch|dejeuner|déjeuner/.test(name) ? Soup : UtensilsCrossed;
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-700"><Icon size={size} strokeWidth={2} /></span>;
}

// Photo du plat, avec un fond neutre si l'image ne charge pas.
export function RecipeImage({ recipe, width = 640, className = '', rounded = 'rounded-2xl' }) {
  const [failed, setFailed] = useState(false);
  const src = recipePhoto(recipe.id, width);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-white/[0.06] text-stone-400 ${rounded} ${className}`} aria-hidden="true">
        <UtensilsCrossed size={28} strokeWidth={1.6} />
      </div>
    );
  }
  return <img src={src} alt={recipe.name} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`bg-stone-100 object-cover ${rounded} ${className}`} />;
}

export function MacroSummary({ values, compact = false }) {
  return (
    <div className={`grid grid-cols-4 overflow-hidden rounded-2xl border border-stone-200 bg-white ${compact ? '' : 'shadow-sm'}`}>
      <div className={`min-w-0 bg-stone-900 text-center text-white ${compact ? 'px-1 py-2' : 'px-1 py-3'}`}>
        <p className={`${compact ? 'text-base' : 'text-lg'} font-extrabold tabular-nums leading-tight`}>{fmt(values.cal)}</p>
        <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-stone-400">kcal</p>
      </div>
      {['p', 'g', 'l'].map(key => (
        <div key={key} className={`min-w-0 border-l border-stone-100 text-center ${compact ? 'px-1 py-2' : 'px-1 py-3'}`}>
          <p className={`${compact ? 'text-base' : 'text-lg'} font-extrabold tabular-nums leading-tight text-stone-900`}>{fmt(values[key])}<span className="text-xs font-semibold text-stone-400"> g</span></p>
          <p className={`truncate text-[9px] font-semibold uppercase tracking-[0.12em] ${MACRO_META[key].text}`}>{MACRO_META[key].label}</p>
        </div>
      ))}
    </div>
  );
}

export function CalibrationBars({ fit }) {
  return (
    <div className="space-y-3">
      {fit.details.map(detail => {
        const meta = MACRO_META[detail.macro];
        const ratio = detail.goal > 0 ? Math.min(1.25, detail.actual / detail.goal) : 1;
        return (
          <div key={detail.macro}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-700">{meta.label}</span>
              <span className="tabular-nums text-stone-500"><span className="font-bold text-stone-900">{fmt(detail.actual)} g</span> / {fmt(detail.goal)} g</span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-stone-100">
              <div className={`h-full rounded-full ${detail.ok ? meta.bar : 'bg-rose-400'}`} style={{ width: `${Math.max(4, ratio * 80)}%` }} />
              <div className="absolute inset-y-0 w-0.5 bg-stone-900/30" style={{ left: '80%' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FitBadge({ fit, light = false }) {
  if (fit.ok) return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${light ? 'bg-white/90 text-emerald-800' : 'bg-emerald-50 text-emerald-700'}`}><CheckCircle2 size={11} /> Bien calée</span>;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${light ? 'bg-white/90 text-amber-800' : 'bg-amber-50 text-amber-700'}`}>Proche de la cible</span>;
}

function DietChips({ recipe }) {
  const labels = recipeDietLabels(recipe);
  const chips = [];
  if (labels.includes('vegan')) chips.push([Leaf, 'Végétalien']);
  else if (labels.includes('vegetarian')) chips.push([Leaf, 'Végétarien']);
  if (recipe.tags.includes('no-cook')) chips.push([Snowflake, 'Sans cuisson']);
  if (recipe.tags.includes('nomade')) chips.push([null, 'À emporter']);
  if (recipe.tags.includes('batch')) chips.push([null, 'Batch cooking']);
  return chips.map(([Icon, label]) => <span key={label} className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600">{Icon && <Icon size={11} />}{label}</span>);
}

export function RecipeRow({ fitted, onOpen }) {
  const { recipe, totals, fit } = fitted;
  return (
    <button type="button" onClick={() => onOpen(fitted)} className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white p-2.5 text-left shadow-sm active:scale-[0.99]">
      <RecipeImage recipe={recipe} width={200} rounded="rounded-xl" className="h-[72px] w-[72px] shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-semibold leading-snug text-stone-900">{recipe.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-stone-500">
          <span className="inline-flex items-center gap-0.5"><Clock size={11} /> {recipe.minutes} min</span>
          <span className="font-semibold tabular-nums text-stone-800">{totals.cal} kcal</span>
          <span className="tabular-nums">P {fmt(totals.p)} · G {fmt(totals.g)} · L {fmt(totals.l)}</span>
        </div>
        <div className="mt-1.5"><FitBadge fit={fit} /></div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-stone-300" />
    </button>
  );
}

export function RecipeDetailSheet({ fitted, mealLabel, onClose, onUse, useLabel = 'Je mange ça', busy = false, preferences }) {
  // Personnalisation : variantes d'ingrédients (index → aliment) et grammages (index → g).
  const [swaps, setSwaps] = useState({});
  const [amounts, setAmounts] = useState({});
  const view = useMemo(() => {
    const custom = customizeRecipe(fitted, { swaps, amounts });
    return custom.modified ? { ...custom, recipe: { ...custom.recipe, name: `${fitted.recipe.name} · ma version` } } : custom;
  }, [fitted, swaps, amounts]);
  const { recipe, items, totals, fit } = view;
  const chooseSwap = (index, foodKey) => {
    setSwaps(current => {
      const next = { ...current };
      if (foodKey === fitted.recipe.ingredients[index].food) delete next[index];
      else next[index] = foodKey;
      return next;
    });
    // Nouvel aliment : on repart des quantités recalculées pour lui.
    setAmounts(current => { const next = { ...current }; delete next[index]; return next; });
  };
  const nudge = (index, direction) => {
    const item = items[index];
    const step = RECIPE_FOODS[item.food]?.step || 5;
    // Part de la valeur la plus récente (plusieurs touches rapides = plusieurs pas).
    setAmounts(current => ({ ...current, [index]: Math.max(step, (current[index] ?? item.amount) + direction * step) }));
  };
  const reset = () => { setSwaps({}); setAmounts({}); };

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-stone-950/60 sm:items-center" role="dialog" aria-modal="true" aria-label={fitted.recipe.name}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl" style={{ overscrollBehavior: 'contain' }}>
        <div className="relative">
          <RecipeImage recipe={fitted.recipe} width={900} rounded="rounded-none" className="h-60 w-full sm:h-72 sm:rounded-t-3xl" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow"><X size={20} /></button>
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            {mealLabel && <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">{mealLabel} · {fitted.recipe.category}</p>}
            <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{recipe.name}</h2>
          </div>
        </div>

        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600"><Clock size={11} /> {fitted.recipe.minutes} min</span>
            <DietChips recipe={recipe} />
          </div>

          <section className="rounded-2xl border border-stone-200 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-stone-500">Ta portion · <span className="tabular-nums text-stone-900">{totals.cal} kcal</span></h3>
              <FitBadge fit={fit} />
            </div>
            <CalibrationBars fit={fit} />
            <p className="mt-3 text-[11px] leading-relaxed text-stone-500">{view.modified ? (fit.ok ? 'Ta version reste calée sur tes besoins.' : 'Ta version s’éloigne de ta cible : les barres montrent l’écart, macro par macro.') : fit.ok ? 'Les quantités sont ajustées à tes besoins (à ±15 % près sur chaque macro).' : 'Recette la plus proche possible : certaines quantités restent fixes (pièces, sauce).'}</p>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-stone-500">Ingrédients</h3>
              {view.modified
                ? <button type="button" onClick={reset} className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-stone-500"><RotateCcw size={12} /> Revenir à la recette</button>
                : <span className="text-[11px] text-stone-400">Touche − / + ou une variante</span>}
            </div>
            <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200">
              {items.map((item, index) => {
                const food = RECIPE_FOODS[item.food];
                const originalFood = fitted.recipe.ingredients[index].food;
                const options = [originalFood, ...swapOptions(originalFood, preferences)].filter((key, position, list) => RECIPE_FOODS[key] && list.indexOf(key) === position);
                return (
                  <div key={`${index}-${item.food}`} className="px-3.5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-800">{food.name}{food.note && <span className="font-normal text-stone-400"> · {food.note}</span>}</p>
                        {food.hint && <p className="text-[11px] text-stone-400">{food.hint}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => nudge(index, -1)} aria-label={`Moins de ${food.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-600"><Minus size={16} /></button>
                        <span className={`min-w-[64px] text-center text-sm font-bold tabular-nums ${item.edited ? 'text-emerald-700' : 'text-stone-900'}`}>{formatAmount(item.food, item.amount).replace(/ \(.*\)$/, '')}</span>
                        <button type="button" onClick={() => nudge(index, 1)} aria-label={`Plus de ${food.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-600"><Plus size={16} /></button>
                      </div>
                    </div>
                    {options.length > 1 && (
                      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Variantes pour ${RECIPE_FOODS[originalFood].name}`}>
                        {options.map(key => (
                          <button key={key} type="button" onClick={() => chooseSwap(index, key)} aria-pressed={item.food === key}
                            className={`min-h-9 rounded-full px-3 text-[11px] font-semibold ${item.food === key ? 'bg-stone-900 text-white' : 'border border-stone-200 text-stone-600'}`}>
                            {RECIPE_FOODS[key].name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="flex items-center justify-between px-3.5 py-3 text-sm"><span className="text-stone-500">Herbes, épices, citron, vinaigre</span><span className="text-xs font-bold text-emerald-600">à volonté</span></div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-stone-500">Préparation</h3>
            <ol className="space-y-3">
              {recipe.steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-relaxed text-stone-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-900 text-[11px] font-bold text-white">{index + 1}</span><span className="pt-0.5">{step}</span></li>
              ))}
            </ol>
          </section>

          {onUse && <button type="button" disabled={busy} onClick={() => onUse(view)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-base font-bold text-white active:bg-stone-800 disabled:opacity-50"><CheckCircle2 size={18} /> {useLabel}</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Carte d'un repas du plan : un vrai plat en vedette (photo) + 2 alternatives,
// et la composition de base (quantités arrondies) repliable.
const NO_AVOID = [];

function MealRing({ pct, state }) {
  const r = 15;
  const circ = 2 * Math.PI * r;
  const color = state === 'skip' ? '#6c7888' : pct > 1.1 ? '#ff5c8a' : '#5cffc8';
  return (
    <svg viewBox="0 0 38 38" className="h-10 w-10 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="19" cy="19" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="5" />
      <circle cx="19" cy="19" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - Math.min(1, pct))} className="transition-all duration-500" />
    </svg>
  );
}

// Suivi du repas dans le Plan : rondelle d'évolution + « Fait » / « Pas pris ».
function MealProgressRow({ progress, onMealState }) {
  const { state, eatenCal, targetCal } = progress;
  const pct = targetCal > 0 ? eatenCal / targetCal : 0;
  const label = state === 'done' ? 'Fait' : state === 'skip' ? 'Pas pris' : state === 'partial' ? 'En cours' : 'À faire';
  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-stone-50 p-2.5">
      <MealRing pct={pct} state={state} />
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold ${state === 'done' ? 'text-emerald-700' : state === 'skip' ? 'text-stone-500' : 'text-stone-900'}`}>{label}</p>
        <p className="text-[11px] tabular-nums text-stone-500">{Math.round(eatenCal)} / {Math.round(targetCal)} kcal</p>
      </div>
      {onMealState && (state === 'done' || state === 'skip'
        ? <button type="button" onClick={() => onMealState('reset')} className="min-h-11 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-600">Annuler</button>
        : <div className="flex gap-1.5">
            <button type="button" onClick={() => onMealState('skip')} className="min-h-11 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-600">Pas pris</button>
            <button type="button" onClick={() => onMealState('done')} className="flex min-h-11 items-center gap-1 rounded-xl bg-stone-900 px-3 text-xs font-bold text-white"><CheckCircle2 size={14} /> Fait</button>
          </div>)}
    </div>
  );
}

export function PlanMealCard({ meal, preferences, dateKey, onUseRecipe, avoid = NO_AVOID, progress = null, onMealState = null, planned = null }) {
  const [openRecipe, setOpenRecipe] = useState(null);
  const [showBase, setShowBase] = useState(false);
  const [shift, setShift] = useState(0);
  const suggested = useMemo(() => ideasForMeal(meal, { preferences, dateKey: `${dateKey}-${shift}`, count: 3, avoid }), [meal, preferences, dateKey, shift, avoid]);
  // Un plat prévu dans « Ma semaine » reste en avant, tant qu'on ne demande pas d'autres idées.
  const showPlanned = planned && shift === 0;
  const ideas = showPlanned ? [planned, ...suggested.filter(idea => idea.recipe.id !== planned.recipe.id)].slice(0, 3) : suggested;
  const macros = mealMacros(meal);
  const featured = ideas[0];
  const items = (meal.items || []).filter(item => !item.aiAdded && !item.suppl);
  const supplements = (meal.items || []).filter(item => item.suppl);
  return (
    <article className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <MealIcon meal={meal} />
          <div className="min-w-0"><h3 className="truncate text-[15px] font-bold text-stone-900">{meal.name}</h3>{(meal.time || meal.conditional) && <p className="text-[11px] font-medium text-stone-400">{meal.time}{meal.conditional && <span className="ml-1 rounded-full bg-stone-100 px-1.5 py-0.5 text-[9px] font-semibold text-stone-600">selon ta journée</span>}</p>}</div>
        </div>
        <div className="shrink-0 text-right"><p className="text-sm font-bold tabular-nums text-stone-900">{fmt(macros.cal)} kcal</p><p className="text-[10px] font-medium tabular-nums text-stone-400">P {fmt(macros.p)} · G {fmt(macros.g)} · L {fmt(macros.l)}</p></div>
      </header>

      {progress && <MealProgressRow progress={progress} onMealState={onMealState} />}

      {featured ? (
        <div className="p-4 pt-3">
          <button type="button" onClick={() => setOpenRecipe(featured)} className="group relative block w-full overflow-hidden rounded-2xl text-left">
            <RecipeImage recipe={featured.recipe} width={720} rounded="rounded-2xl" className="h-48 w-full sm:h-60" />
            <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"><span className="ck-scan" /></span>
            <span className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-t from-[rgba(4,6,10,0.95)] via-[rgba(4,6,10,0.2)] to-transparent" />
            <span className="absolute left-3 top-3 rounded-[10px] border border-white/15 bg-[rgba(4,6,10,0.55)] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#5cffc8] backdrop-blur-md">{showPlanned ? 'PRÉVU DANS TA SEMAINE' : 'IA · CALÉE SUR TES BESOINS'}</span>
            <span className="absolute inset-x-0 bottom-0 p-3.5 text-white">
              <span className="block font-display text-xl font-semibold leading-tight">{featured.recipe.name}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/85"><span className="inline-flex items-center gap-1"><Clock size={11} /> {featured.recipe.minutes} min</span><span className="tabular-nums">{featured.totals.cal} kcal</span><FitBadge fit={featured.fit} light /></span>
            </span>
          </button>
          {ideas.length > 1 && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ideas.slice(1).map(idea => (
                <button key={idea.recipe.id} type="button" onClick={() => setOpenRecipe(idea)} className="flex min-h-14 items-center gap-2 rounded-xl border border-stone-200 bg-white p-1.5 pr-2 text-left">
                  <RecipeImage recipe={idea.recipe} width={160} rounded="rounded-lg" className="h-11 w-11 shrink-0" />
                  <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-stone-700">{idea.recipe.name}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => setShift(value => value + 1)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-stone-600"><RefreshCw size={13} /> Voir d’autres idées</button>
        </div>
      ) : <p className="px-4 pb-2 pt-3 text-xs text-stone-500">Compose ce repas avec les aliments ci-dessous.</p>}

      {items.length > 0 && (
        <div className="border-t border-stone-100">
          <button type="button" onClick={() => setShowBase(value => !value)} className="flex min-h-11 w-full items-center justify-between px-4 text-xs font-semibold text-stone-500">
            <span>Version simple · {items.length} aliments</span>
            <ChevronDown size={16} className={`transition-transform ${showBase ? 'rotate-180' : ''}`} />
          </button>
          {showBase && (
            <ul className="space-y-1.5 px-4 pb-4">
              {items.map(item => <li key={item.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-stone-700">{item.name}</span><span className="shrink-0 text-xs font-bold tabular-nums text-stone-900">{friendlyQty(item.qty)}</span></li>)}
              {supplements.map(item => <li key={item.id} className="flex items-center justify-between gap-3 text-xs text-stone-500"><span>{item.name}</span><span>{item.qty}</span></li>)}
            </ul>
          )}
        </div>
      )}

      {openRecipe && <RecipeDetailSheet fitted={openRecipe} preferences={preferences} mealLabel={meal.name} onClose={() => setOpenRecipe(null)} onUse={onUseRecipe ? fitted => { onUseRecipe(meal.id, fitted); setOpenRecipe(null); } : null} useLabel="Je mange ça aujourd’hui" />}
    </article>
  );
}

// Bandeau compact pour le Journal : la suggestion du jour sous le repas.
export function MealRecipeStrip({ meal, preferences, dateKey, avoid = NO_AVOID, onUseRecipe }) {
  const [openRecipe, setOpenRecipe] = useState(null);
  const ideas = useMemo(() => ideasForMeal(meal, { preferences, dateKey: `${dateKey}-0`, count: 1, avoid }), [meal, preferences, dateKey, avoid]);
  const featured = ideas[0];
  if (!featured) return null;
  return (
    <>
      <button type="button" onClick={() => setOpenRecipe(featured)} className="flex w-full items-center gap-2.5 rounded-2xl border border-dashed border-stone-300 bg-white px-2.5 py-2 text-left">
        <RecipeImage recipe={featured.recipe} width={160} rounded="rounded-lg" className="h-10 w-10 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Idée recette</span>
          <span className="block truncate text-[13px] font-semibold text-stone-800">{featured.recipe.name}</span>
        </span>
        <span className="shrink-0 text-[11px] font-bold tabular-nums text-stone-500">{featured.totals.cal} kcal</span>
        <ChevronRight size={16} className="shrink-0 text-stone-300" />
      </button>
      {openRecipe && <RecipeDetailSheet fitted={openRecipe} preferences={preferences} mealLabel={meal.name} onClose={() => setOpenRecipe(null)} onUse={onUseRecipe ? fitted => { onUseRecipe(meal.id, fitted); setOpenRecipe(null); } : null} useLabel="Je mange ça · ajouter au journal" />}
    </>
  );
}

// Le soir : une assiette calée sur ce qu'il reste à manger, en sucré ou en salé.
// Calcul local, aucun appel IA.
export function RemainingDayCard({ remaining, preferences, mealLabel, onUseRecipe }) {
  const [taste, setTaste] = useState('savory');
  const [openRecipe, setOpenRecipe] = useState(null);
  const { cal = 0, p = 0, g = 0, l = 0 } = remaining || {};
  const ideas = useMemo(() => ideasForRemaining({ cal, p, g, l }, { taste, preferences, count: 3 }), [cal, p, g, l, taste, preferences]);
  const left = { cal: Math.max(0, cal), p: Math.max(0, p), g: Math.max(0, g), l: Math.max(0, l) };
  return (
    <div className="mb-4 rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Ton reste du jour en une assiette</p>
      <p className="mt-1 text-sm font-semibold text-stone-900">
        Il te reste <span className="tabular-nums">{fmt(left.cal)} kcal</span>
        <span className="font-medium text-stone-500 tabular-nums"> · P {fmt(left.p)} · G {fmt(left.g)} · L {fmt(left.l)}</span>
      </p>
      {/* Choix bien visible : actif = bouton « encre » (dégradé menthe en mode sombre),
          inactif = bouton contour lisible. Pas de fond gris translucide (non remappé en sombre). */}
      <div className="mt-3 grid grid-cols-2 gap-2" role="tablist" aria-label="Envie">
        {[['savory', 'Plutôt salé'], ['sweet', 'Plutôt sucré']].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={taste === id} onClick={() => setTaste(id)}
            className={`min-h-12 rounded-xl border text-sm font-bold transition active:scale-[0.98] ${taste === id ? 'border-transparent bg-stone-900 text-white' : 'border-stone-300 bg-white text-stone-700'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {ideas.length > 0
          ? ideas.map(fitted => <RecipeRow key={fitted.recipe.id} fitted={fitted} onOpen={setOpenRecipe} />)
          : <p className="py-2 text-center text-xs text-stone-500">Aucune recette de ce type ne colle à ton reste. Essaie l’autre envie.</p>}
      </div>
      {openRecipe && (
        <RecipeDetailSheet
          fitted={openRecipe}
          preferences={preferences}
          mealLabel={mealLabel}
          onClose={() => setOpenRecipe(null)}
          onUse={onUseRecipe ? fitted => { onUseRecipe(fitted); setOpenRecipe(null); } : null}
          useLabel="Je mange ça · ajouter au journal"
        />
      )}
    </div>
  );
}

export function planTotals(plan) {
  return (plan || []).reduce((acc, meal) => {
    const macros = mealMacros(meal);
    return { cal: acc.cal + macros.cal, p: acc.p + macros.p, g: acc.g + macros.g, l: acc.l + macros.l };
  }, { cal: 0, p: 0, g: 0, l: 0 });
}
