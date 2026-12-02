import { useMemo, useState } from 'react';
import { ChefHat, Search, SlidersHorizontal } from 'lucide-react';
import { FILTERS, dynamicMealTarget, mealMacros, slotForMeal, suggestRecipes } from '../lib/recipeEngine.js';
import { MacroSummary, RecipeDetailSheet, RecipeRow } from './RecipeKit.jsx';

const SOURCE_OPTIONS = [
  ['dynamic', 'Selon ce qu’il me reste', 'Selon ce qu’il lui reste'],
  ['plan', 'Selon mon plan', 'Selon son plan'],
  ['manual', 'Macros libres', 'Macros libres'],
];

const toNumber = value => {
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

// clientName : affichage côté coach (lecture seule, textes à la 3e personne).
export default function RecipeCalculator({ plan = [], basePlan = [], status = {}, consumed, dayTarget, preferences, onUseRecipe, clientName }) {
  const coach = Boolean(clientName);
  const meals = useMemo(() => (basePlan.length ? basePlan : plan).filter(meal => !meal.conditional && mealMacros(meal).cal > 0), [basePlan, plan]);
  const firstOpenMeal = useMemo(() => {
    const taken = meal => (plan.find(row => row.id === meal.id)?.items || []).some(item => status[`${meal.id}-${item.id}`] === 'done');
    return (meals.find(meal => !taken(meal)) || meals[0])?.id || '';
  }, [meals, plan, status]);
  const [mealId, setMealId] = useState(firstOpenMeal);
  const [source, setSource] = useState('dynamic');
  const [manual, setManual] = useState({ p: '', g: '', l: '' });
  const [filters, setFilters] = useState([]);
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState(null);
  const [confirmation, setConfirmation] = useState('');

  const meal = meals.find(row => row.id === mealId) || meals[0];
  const dynamic = useMemo(() => meal ? dynamicMealTarget({ basePlan: meals, plan, status, consumed, dayTarget, mealId: meal.id }) : null, [meal, meals, plan, status, consumed, dayTarget]);
  const target = useMemo(() => {
    if (!meal) return { cal: 0, p: 0, g: 0, l: 0 };
    if (source === 'plan') return mealMacros(meal);
    if (source === 'manual') {
      const values = { p: toNumber(manual.p), g: toNumber(manual.g), l: toNumber(manual.l) };
      return { ...values, cal: Math.round(values.p * 4 + values.g * 4 + values.l * 9) };
    }
    return dynamic?.target || mealMacros(meal);
  }, [meal, source, manual, dynamic]);
  const results = useMemo(() => meal && target.cal >= 60 ? suggestRecipes(target, { slot: slotForMeal(meal), preferences, filters, query }) : [], [meal, target, preferences, filters, query]);
  const nearlyDone = source === 'dynamic' && dynamic && dynamic.remaining.cal < 150;
  const alreadyLogged = meal && (plan.find(row => row.id === meal.id)?.items || []).some(item => status[`${meal.id}-${item.id}`] === 'done');

  if (!meal) return <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">{coach ? 'Le plan de ce client n’est pas encore créé.' : 'Ton plan doit être créé pour utiliser le calculateur.'}</p>;

  const toggleFilter = id => setFilters(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const useRecipe = fitted => {
    onUseRecipe?.(meal.id, fitted);
    setOpened(null);
    const next = meals[meals.findIndex(row => row.id === meal.id) + 1];
    setConfirmation(`${fitted.recipe.name} ajouté à ton journal (${meal.name}).${next ? ` On passe au repas suivant : ${next.name}.` : ''}`);
    if (next) setMealId(next.id);
  };

  return (
    <div className="space-y-4 pb-28 pt-2">
      <header className="px-1 pt-1">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500"><ChefHat size={14} /> Calculateur de recettes</p>
        <h1 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-900">{coach ? `Recettes de ${clientName}` : 'Que veux-tu manger ?'}</h1>
        <p className="mt-1 text-sm text-stone-500">{coach ? 'Exactement ce que voit ton client : quantités calées sur ses besoins, sur ce qui est déjà noté aujourd’hui et sur ses exclusions. Lecture seule.' : 'Choisis ton repas : les quantités de chaque recette s’ajustent à ce qu’il te reste à manger aujourd’hui.'}</p>
      </header>

      <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Quel repas ?</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {meals.map(row => <button key={row.id} type="button" onClick={() => { setMealId(row.id); setConfirmation(''); }} className={`min-h-11 shrink-0 rounded-xl px-3 text-sm font-bold ${row.id === meal.id ? 'bg-stone-900 text-white' : 'border border-stone-200 bg-white text-stone-600'}`}>{row.name}</button>)}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Calculer</p>
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-100 p-1">
            {SOURCE_OPTIONS.map(([id, label, coachLabel]) => <button key={id} type="button" onClick={() => setSource(id)} className={`min-h-11 rounded-xl px-1 text-[11px] font-bold leading-tight ${source === id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>{coach ? coachLabel : label}</button>)}
          </div>
          {source === 'dynamic' && dynamic && <p className="mt-2 text-[11px] text-slate-500">{coach ? 'Il lui reste' : 'Il te reste'} {Math.max(0, Math.round(dynamic.remaining.cal))} kcal aujourd’hui, répartis sur {dynamic.openMeals} repas.</p>}
          {source === 'manual' && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[['p', 'Protéines'], ['g', 'Glucides'], ['l', 'Lipides']].map(([key, label]) => (
                <label key={key} className="block"><span className="text-[10px] font-black uppercase text-slate-400">{label} (g)</span><input inputMode="decimal" value={manual[key]} onChange={event => setManual(current => ({ ...current, [key]: event.target.value }))} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-bold outline-none focus:border-violet-400" placeholder="0" /></label>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Cible du repas</p>
          <MacroSummary values={target} compact />
        </div>
      </section>

      {confirmation && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700" role="status">✅ {confirmation}</div>}
      {alreadyLogged && !confirmation && <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">{coach ? 'Ce repas est déjà noté dans son journal.' : 'Tu as déjà noté quelque chose pour ce repas. Une recette choisie ici remplacera ce qui n’a pas encore été coché, ainsi qu’une recette déjà choisie pour ce repas.'}</div>}
      {nearlyDone && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{coach ? 'Sa cible du jour est presque atteinte.' : 'Tu as presque atteint ta cible du jour. Si tu as encore faim, privilégie des légumes et une source de protéines maigre.'}</div>}

      <section className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white px-3"><Search size={17} className="text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Chercher une recette ou un ingrédient…" className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none" /></div>
        <div className="flex gap-2 overflow-x-auto pb-1"><SlidersHorizontal size={16} className="mt-3 shrink-0 text-slate-400" />{FILTERS.map(filter => <button key={filter.id} type="button" onClick={() => toggleFilter(filter.id)} className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-bold ${filters.includes(filter.id) ? 'bg-stone-900 text-white' : 'border border-stone-200 bg-white text-stone-600'}`}>{filter.label}</button>)}</div>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-stone-400">{results.length} recette{results.length > 1 ? 's' : ''} · {results.filter(item => item.fit.ok).length} calée{results.filter(item => item.fit.ok).length > 1 ? 's' : ''}</p>
        {target.cal < 60
          ? <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">{source === 'manual' ? 'Entre tes macros pour voir les recettes.' : 'Plus assez de marge pour un repas complet sur ce créneau.'}</p>
          : results.length === 0
            ? <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">Aucune recette ne correspond à ces filtres.</p>
            : <div className="space-y-2">{results.map(fitted => <RecipeRow key={fitted.recipe.id} fitted={fitted} onOpen={setOpened} />)}</div>}
      </section>

      {opened && <RecipeDetailSheet fitted={opened} preferences={preferences} mealLabel={meal.name} onClose={() => setOpened(null)} onUse={onUseRecipe ? useRecipe : null} useLabel="Je mange ça · ajouter au journal" />}
    </div>
  );
}
