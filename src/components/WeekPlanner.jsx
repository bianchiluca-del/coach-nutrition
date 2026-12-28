import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Clock, Copy, Eye, Plus, RefreshCw, Repeat2, Share2, ShoppingCart, Sparkles, Trash2, X } from 'lucide-react';
import Mascot from './Mascot.jsx';
import { FitBadge, MealIcon, RecipeDetailSheet, RecipeImage } from './RecipeKit.jsx';
import { FILTERS, fitAssessment, friendlyQty, mealMacros, slotForMeal, suggestRecipes } from '../lib/recipeEngine.js';
import { DAY_TOLERANCE, WEEKDAY_SHORT, addDaysKey, autoFillWeek, buildShoppingList, carriedTarget, countPlanned, customFromMeal, dayStats, emptyWeek, fitDay, pruneWeeks, setChoice, shoppingListText, weekDays, weekEntries, weekRangeLabel, weekStartKey } from '../lib/weekPlanner.js';
import { balanceCustom, customAmountLabel, customItemFromFood, customMacros, searchFoods } from '../lib/customMeal.js';
import { portionFor } from '../lib/portions.js';
import { localDateKey, longDayLabel } from '../lib/date.js';

const STORAGE_PREFIX = 'coach-nutrition:';
const fmt = value => Math.round(Number(value) || 0);
const capitalize = text => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export function loadWeeks(storageKey) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + storageKey);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

function saveWeeks(storageKey, weeks) {
  try { localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(pruneWeeks(weeks))); } catch { /* stockage plein ou privé */ }
}

// Ce qui est prévu aujourd'hui (utilisé par l'onglet « Aujourd'hui » du Plan).
export function plannedForDay(storageKey, dateKey, plan, modeId, defaultModeId = modeId) {
  const week = loadWeeks(storageKey)[weekStartKey(dateKey)];
  if (!week?.meals?.[dateKey]) return {};
  // Le plat a été calé pour un autre type de journée : on ne l'affiche pas ici.
  if ((week.modes?.[dateKey] || defaultModeId) !== modeId) return {};
  const day = fitDay(plan, week.meals[dateKey]);
  return Object.fromEntries(Object.entries(day).filter(([, info]) => info.fitted).map(([mealId, info]) => [mealId, info.fitted]));
}

// Même recette, ou même repas composé à la main.
const sameDish = (a, b) => Boolean(a && b) && ((Boolean(b.recipeId) && a.recipeId === b.recipeId) || (Boolean(b.custom) && JSON.stringify(a.custom) === JSON.stringify(b.custom)));

function pepineMessage(planned, total, listCount) {
  if (planned === 0) return 'On prépare ta semaine ? Un tap et je propose tous les repas, calés sur tes macros. Tu changes ce que tu veux ensuite.';
  if (planned < total) return `Plus que ${total - planned} repas à prévoir. Ta liste de courses se remplit au fur et à mesure.`;
  return `Ta semaine est prête ! ${listCount} articles t’attendent dans ta liste de courses.`;
}

export default function WeekPlanner({ storageKey, modes = [], defaultModeId, defaultModeForDay = null, planForMode, preferences, foodDb = {} }) {
  const todayKey = localDateKey();
  const [weeks, setWeeks] = useState(() => loadWeeks(storageKey));
  const [weekStart, setWeekStart] = useState(() => weekStartKey(todayKey));
  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const [selectedDay, setSelectedDay] = useState(() => (days.includes(todayKey) ? todayKey : days[0]));
  const [picker, setPicker] = useState(null); // { day, meal }
  const [viewing, setViewing] = useState(null); // recette calée
  const [repeatFor, setRepeatFor] = useState(null); // `${day}:${mealId}`
  const [listOpen, setListOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [bump, setBump] = useState(false);
  const toastTimer = useRef(null);

  useEffect(() => { setWeeks(loadWeeks(storageKey)); }, [storageKey]);
  useEffect(() => { if (!days.includes(selectedDay)) setSelectedDay(days.includes(todayKey) ? todayKey : days[0]); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  const week = weeks[weekStart] || emptyWeek();
  // Type de journée : choix du client, sinon proposition (ex. 🌙 en fin de cycle), sinon mode habituel.
  const modeFor = day => week.modes?.[day] || (modes.some(mode => mode.id === defaultModeForDay?.(day)) ? defaultModeForDay(day) : null) || defaultModeId || modes[0]?.id;
  const planForDay = day => planForMode(modeFor(day)) || [];

  const updateWeek = (updater, message) => {
    setWeeks(current => {
      const next = { ...current, [weekStart]: updater(current[weekStart] || emptyWeek()) };
      saveWeeks(storageKey, next);
      return next;
    });
    if (message) {
      setToast(message);
      setBump(true);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => { setToast(''); setBump(false); }, 2200);
    }
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const totalSlots = days.reduce((sum, day) => sum + planForDay(day).length, 0);
  const planned = countPlanned(week, days);
  const entries = useMemo(() => weekEntries({ days, planForDay, week }), [week, days, weeks]); // eslint-disable-line react-hooks/exhaustive-deps
  const shopping = useMemo(() => buildShoppingList(entries), [entries]);

  const fillWeek = () => updateWeek(current => autoFillWeek({ days, planForDay, week: current, preferences }), 'Semaine remplie · liste de courses prête');
  const clearDay = day => updateWeek(current => ({ ...current, meals: { ...current.meals, [day]: {} } }), 'Journée vidée');
  const choose = (day, mealId, choice) => updateWeek(current => setChoice(current, day, mealId, choice), choice ? 'Ajouté · liste de courses mise à jour' : 'Repas retiré');
  const setDayMode = (day, modeId) => updateWeek(current => ({ ...current, modes: { ...current.modes, [day]: modeId } }));
  const toggleRepeat = (fromDay, mealId, toDay) => {
    const source = week.meals?.[fromDay]?.[mealId];
    if (!source) return;
    const already = sameDish(week.meals?.[toDay]?.[mealId], source);
    updateWeek(current => setChoice(current, toDay, mealId, already ? null : source), already ? 'Retiré de ce jour' : 'Copié · liste de courses mise à jour');
  };

  const plan = planForDay(selectedDay);
  const dayChoices = week.meals?.[selectedDay] || {};
  const fittedDay = fitDay(plan, dayChoices);
  const stats = dayStats(plan, dayChoices);
  const isThisWeek = weekStart === weekStartKey(todayKey);

  return (
    <div className="space-y-4 pb-40">
      {/* Semaine */}
      <div className="flex items-center justify-between gap-2 px-1">
        <button type="button" onClick={() => setWeekStart(addDaysKey(weekStart, -7))} aria-label="Semaine précédente" className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600"><ChevronLeft size={20} /></button>
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">{isThisWeek ? 'Cette semaine' : weekStart > weekStartKey(todayKey) ? 'Semaine prochaine' : 'Semaine passée'}</p>
          <p className="font-display text-lg font-semibold text-stone-900">{weekRangeLabel(weekStart)}</p>
        </div>
        <button type="button" onClick={() => setWeekStart(addDaysKey(weekStart, 7))} aria-label="Semaine suivante" className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600"><ChevronRight size={20} /></button>
      </div>

      {/* Pépine + progression */}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="shrink-0"><Mascot stage={0} mood="happy" size={52} bounce={planned === totalSlots && planned > 0} /></div>
          <p className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-stone-100 px-3 py-2.5 text-[13px] leading-snug text-stone-700">{pepineMessage(planned, totalSlots, shopping.total)}</p>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>{planned} / {totalSlots} repas prévus</span>
            {planned > 0 && planned === totalSlots && <span className="inline-flex items-center gap-1 text-emerald-700"><Check size={13} /> Semaine complète</span>}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${totalSlots ? (planned / totalSlots) * 100 : 0}%` }} /></div>
        </div>
        {planned < totalSlots && (
          <button type="button" data-tour="batch-fill" onClick={fillWeek} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-[15px] font-bold text-white active:bg-stone-800">
            <Sparkles size={18} /> {planned === 0 ? 'Remplir ma semaine automatiquement' : 'Compléter les repas vides'}
          </button>
        )}
        {planned === 0 && <p className="mt-2 text-center text-[11px] text-stone-400">Ou choisis toi-même : touche un repas ci-dessous.</p>}
      </div>

      {/* Jours */}
      <div data-tour="batch-days" className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="Jours de la semaine">
        {days.map((day, index) => {
          const dayPlan = planForDay(day);
          const count = Object.keys(week.meals?.[day] || {}).filter(id => dayPlan.some(meal => meal.id === id)).length;
          const full = dayPlan.length > 0 && count >= dayPlan.length;
          const on = day === selectedDay;
          return (
            <button key={day} type="button" role="tab" aria-selected={on} onClick={() => setSelectedDay(day)}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-2xl border text-center transition-colors ${on ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-700'}`}>
              <span className={`text-[11px] font-bold ${on ? 'text-white/70' : 'text-stone-400'}`}>{WEEKDAY_SHORT[index]}</span>
              <span className="text-base font-extrabold tabular-nums leading-none">{Number(day.slice(8))}</span>
              <span className="mt-0.5 flex h-3 items-center">
                {full ? <Check size={12} className={on ? 'text-emerald-300' : 'text-emerald-600'} strokeWidth={3} />
                  : <span className="flex gap-0.5">{dayPlan.map((meal, dot) => <span key={meal.id} className={`h-1 w-1 rounded-full ${dot < count ? (on ? 'bg-emerald-300' : 'bg-emerald-500') : on ? 'bg-white/30' : 'bg-stone-200'}`} />)}</span>}
              </span>
              {day === todayKey && <span className={`sr-only`}>aujourd’hui</span>}
            </button>
          );
        })}
      </div>

      {/* Journée sélectionnée */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-2 px-1">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold text-stone-900">{capitalize(longDayLabel(selectedDay))}</h3>
            {selectedDay === todayKey && <p className="text-[11px] font-semibold text-emerald-700">Aujourd’hui · ces plats apparaissent aussi dans ton plan du jour</p>}
          </div>
          {stats.filled > 0 && <button type="button" onClick={() => clearDay(selectedDay)} className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-stone-500"><Trash2 size={14} /> Vider</button>}
        </div>

        {modes.length > 1 && (
          <div data-tour="batch-mode">
            <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Type de journée</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {modes.map(mode => (
                <button key={mode.id} type="button" onClick={() => setDayMode(selectedDay, mode.id)}
                  className={`min-h-11 shrink-0 rounded-xl px-3.5 text-sm font-bold ${modeFor(selectedDay) === mode.id ? 'bg-stone-900 text-white' : 'border border-stone-200 bg-white text-stone-600'}`}>
                  {mode.emoji ? `${mode.emoji} ` : ''}{mode.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <DayMacros stats={stats} />

        {plan.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-stone-500">Aucun plan pour ce type de journée.</p>}
        {plan.map((meal, mealIndex) => {
          const choice = dayChoices[meal.id];
          const info = fittedDay[meal.id];
          const slotKey = `${selectedDay}:${meal.id}`;
          return (
            <MealSlot key={slotKey} tourTarget={mealIndex === 0} meal={meal} choice={choice} info={info}
              onPick={() => setPicker({ day: selectedDay, meal })}
              onView={() => info?.fitted && setViewing({ fitted: info.fitted, meal })}
              onRemove={() => choose(selectedDay, meal.id, null)}
              repeatOpen={repeatFor === slotKey}
              onToggleRepeatPanel={() => setRepeatFor(current => (current === slotKey ? null : slotKey))}
              repeatDays={days.filter(day => day !== selectedDay).map(day => ({ day, label: WEEKDAY_SHORT[days.indexOf(day)], active: sameDish(week.meals?.[day]?.[meal.id], choice), available: planForDay(day).some(row => row.id === meal.id) }))}
              onRepeat={toDay => toggleRepeat(selectedDay, meal.id, toDay)}
            />
          );
        })}
      </section>

      {/* Bouton liste de courses : grandit à chaque repas ajouté */}
      <div className="pointer-events-none fixed inset-x-0 z-40 px-4" style={{ bottom: 'calc(84px + env(safe-area-inset-bottom))' }}>
        <div className="mx-auto max-w-lg">
          {toast && <p className="pointer-events-none mx-auto mb-2 w-fit rounded-full bg-stone-900/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg" role="status">{toast}</p>}
          <button type="button" data-tour="batch-cart" onClick={() => setListOpen(true)} disabled={shopping.total === 0}
            className={`pointer-events-auto flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left font-bold shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition-transform ${shopping.total ? 'bg-emerald-500 text-stone-950' : 'bg-stone-300 text-stone-500'} ${bump ? 'scale-[1.03]' : ''}`}>
            <span className="flex items-center gap-2.5"><ShoppingCart size={20} /> Liste de courses</span>
            <span className="rounded-full bg-stone-950/15 px-2.5 py-0.5 text-sm tabular-nums">{shopping.total ? `${shopping.total} article${shopping.total > 1 ? 's' : ''}` : 'vide'}</span>
          </button>
        </div>
      </div>

      {picker && <PickerSheet day={picker.day} meal={picker.meal} plan={planForDay(picker.day)} dayChoices={week.meals?.[picker.day] || {}} current={week.meals?.[picker.day]?.[picker.meal.id]} preferences={preferences} foodDb={foodDb}
        onClose={() => setPicker(null)}
        onChoose={choice => { choose(picker.day, picker.meal.id, choice); setPicker(null); }} />}
      {viewing && <RecipeDetailSheet fitted={viewing.fitted} preferences={preferences} mealLabel={viewing.meal.name} onClose={() => setViewing(null)} onUse={null} />}
      {listOpen && <ShoppingSheet list={shopping} weekLabel={weekRangeLabel(weekStart)} mealCount={planned} checked={week.checked || {}}
        onToggle={key => updateWeek(current => { const next = { ...(current.checked || {}) }; if (next[key]) delete next[key]; else next[key] = true; return { ...current, checked: next }; })}
        onReset={() => updateWeek(current => ({ ...current, checked: {} }))}
        onClose={() => setListOpen(false)} />}
    </div>
  );
}

function DayMacros({ stats }) {
  if (!stats.total) return null;
  const within = ['p', 'g', 'l'].every(key => Math.abs(stats.planned[key] - stats.target[key]) <= Math.max(6, stats.target[key] * DAY_TOLERANCE));
  const rows = [['p', 'Protéines', 'bg-emerald-600'], ['g', 'Glucides', 'bg-amber-500'], ['l', 'Lipides', 'bg-sky-600']];
  return (
    <div data-tour="batch-macros" className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-stone-700">Macros prévues <span className="font-medium text-stone-400">· {fmt(stats.planned.cal)} / {fmt(stats.target.cal)} kcal</span></p>
        {stats.complete
          ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${within ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{within ? '✓ Calé sur ton plan' : 'Proche de ton plan'}</span>
          : <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-500">{stats.filled}/{stats.total} repas</span>}
      </div>
      <div className="space-y-2">
        {rows.map(([key, label, bar]) => {
          const goal = stats.target[key];
          const ratio = goal > 0 ? Math.min(1.2, stats.planned[key] / goal) : 0;
          return (
            <div key={key} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 shrink-0 font-semibold text-stone-600">{label}</span>
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-stone-100"><div className={`h-full rounded-full ${bar} transition-all duration-500`} style={{ width: `${(ratio / 1.2) * 100}%` }} /><div className="absolute inset-y-0 w-0.5 bg-stone-900/30" style={{ left: `${100 / 1.2}%` }} /></div>
              <span className="w-[74px] shrink-0 text-right tabular-nums text-stone-500"><b className="text-stone-900">{fmt(stats.planned[key])}</b> / {fmt(goal)} g</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MealSlot({ tourTarget = false, meal, choice, info, onPick, onView, onRemove, repeatOpen, onToggleRepeatPanel, repeatDays, onRepeat }) {
  const goal = mealMacros(meal);
  const header = (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5"><MealIcon meal={meal} /><div className="min-w-0"><p className="truncate text-[15px] font-bold text-stone-900">{meal.name}</p>{meal.time && <p className="text-[11px] font-medium text-stone-400">{meal.time}</p>}</div></div>
      <p className="shrink-0 text-right text-[11px] font-medium tabular-nums text-stone-400">cible {fmt(goal.cal)} kcal</p>
    </div>
  );
  if (!choice) {
    return (
      <button type="button" data-tour={tourTarget ? 'batch-slot' : undefined} onClick={onPick} className="block w-full rounded-3xl border-2 border-dashed border-stone-300 bg-white/70 p-4 text-left active:bg-stone-50">
        {header}
        <span className="mt-3 flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-stone-100 text-sm font-bold text-stone-700"><Plus size={16} /> Choisir un plat</span>
      </button>
    );
  }
  const fitted = info?.fitted;
  return (
    <article data-tour={tourTarget ? 'batch-slot' : undefined} className="overflow-hidden rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
      {header}
      {fitted ? (
        <button type="button" onClick={onView} className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-stone-50 p-2 text-left">
          <RecipeImage recipe={fitted.recipe} width={200} rounded="rounded-xl" className="h-16 w-16 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[15px] font-semibold leading-snug text-stone-900">{fitted.recipe.name}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-stone-500"><span className="inline-flex items-center gap-0.5"><Clock size={11} /> {fitted.recipe.minutes} min</span><span className="font-semibold tabular-nums text-stone-800">{fitted.totals.cal} kcal</span><span className="tabular-nums">P {fmt(fitted.totals.p)} · G {fmt(fitted.totals.g)} · L {fmt(fitted.totals.l)}</span></span>
          </span>
          <Eye size={17} className="shrink-0 text-stone-400" />
        </button>
      ) : (
        <div className="mt-3 rounded-2xl bg-stone-50 p-3">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-stone-400">{choice.custom ? `Mon repas composé · ${fmt(info?.macros?.cal)} kcal` : 'Version simple de ton plan'}</p>
          <ul className="space-y-1">{(choice.custom ? choice.custom.items.map((item, index) => ({ id: index, name: item.name, qty: customAmountLabel(item) })) : (meal.items || []).filter(item => !item.aiAdded && !item.suppl)).map(item => <li key={item.id} className="flex justify-between gap-2 text-[13px]"><span className="text-stone-700">{item.name}</span><span className="shrink-0 font-bold tabular-nums text-stone-900">{friendlyQty(item.qty)}</span></li>)}</ul>
        </div>
      )}
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <button type="button" onClick={onPick} className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700"><RefreshCw size={14} /> Changer</button>
        <button type="button" onClick={onToggleRepeatPanel} disabled={!fitted && !choice.custom} aria-expanded={repeatOpen} className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border text-xs font-semibold disabled:opacity-40 ${repeatOpen ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 text-stone-700'}`}><Repeat2 size={14} /> Répéter</button>
        <button type="button" onClick={onRemove} className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-stone-200 text-xs font-semibold text-stone-500"><X size={14} /> Retirer</button>
      </div>
      {repeatOpen && (fitted || choice.custom) && (
        <div className="mt-2 rounded-2xl bg-stone-50 p-3">
          <p className="mb-2 text-xs font-semibold text-stone-600">Le même plat d’autres jours (pratique pour le batch cooking) :</p>
          <div className="flex flex-wrap gap-1.5">
            {repeatDays.map(({ day, label, active, available }) => (
              <button key={day} type="button" disabled={!available} onClick={() => onRepeat(day)} aria-pressed={active}
                className={`flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2.5 text-sm font-bold disabled:opacity-30 ${active ? 'bg-emerald-500 text-stone-950' : 'border border-stone-200 bg-white text-stone-600'}`}>
                {active && <Check size={13} strokeWidth={3} />}{label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-stone-400">{choice.custom ? 'Les quantités que tu as choisies restent les mêmes.' : 'Les grammages restent calés sur chaque journée.'}</p>
        </div>
      )}
    </article>
  );
}

function Sheet({ title, subtitle, onClose, children, footer }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-stone-950/60 sm:items-center" role="dialog" aria-modal="true" aria-label={title} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 pb-3 pt-4">
          <div className="min-w-0"><h2 className="font-display text-xl font-semibold text-stone-900">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>}</div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600"><X size={20} /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4" style={{ overscrollBehavior: 'contain' }}>{children}</div>
        {footer && <div className="border-t border-stone-100 px-5 pt-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

const PICKER_FILTERS = FILTERS.filter(filter => ['quick', 'no-cook', 'nomade', 'batch', 'vegetarian'].includes(filter.id));

function PickerSheet({ day, meal, plan, dayChoices, current, preferences, foodDb, onClose, onChoose }) {
  const [composing, setComposing] = useState(Boolean(current?.custom));
  const [filters, setFilters] = useState([]);
  const [query, setQuery] = useState('');
  // Cible corrigée des repas déjà prévus avant celui-ci ce jour-là.
  const target = useMemo(() => {
    const others = { ...dayChoices };
    delete others[meal.id];
    const fitted = fitDay(plan, others);
    const carry = { p: 0, g: 0, l: 0 };
    for (const row of plan) {
      if (row.id === meal.id) break;
      const info = fitted[row.id];
      if (info?.macros) for (const key of ['p', 'g', 'l']) carry[key] += info.macros[key] - info.goal[key];
    }
    return carriedTarget(mealMacros(meal), carry);
  }, [plan, dayChoices, meal]);
  const options = useMemo(() => suggestRecipes(target, { slot: slotForMeal(meal), preferences, filters, query, limit: 200 }), [target, meal, preferences, filters, query]);
  const goal = mealMacros(meal);
  const toggle = id => setFilters(list => (list.includes(id) ? list.filter(item => item !== id) : [...list, id]));
  return (
    <Sheet title={meal.name} subtitle={`${capitalize(longDayLabel(day))} · cible ${fmt(goal.cal)} kcal · P ${fmt(goal.p)} · G ${fmt(goal.g)} · L ${fmt(goal.l)}`} onClose={onClose}>
      {composing ? <CustomMealEditor meal={meal} target={target} initial={current?.custom} foodDb={foodDb} preferences={preferences} onBack={() => setComposing(false)} onSave={onChoose} /> : <>
      <button type="button" onClick={() => onChoose({ simple: true })} className={`mb-2 flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${current?.simple ? 'border-emerald-500 bg-emerald-50' : 'border-stone-200 bg-stone-50'}`}>
        <MealIcon meal={meal} />
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-stone-900">Version simple de mon plan</span><span className="block truncate text-[11px] text-stone-500">{(meal.items || []).filter(item => !item.aiAdded && !item.suppl).map(item => item.name).join(' · ')}</span></span>
        {current?.simple ? <Check size={18} className="text-emerald-600" /> : <ChevronRight size={18} className="text-stone-300" />}
      </button>
      <button type="button" onClick={() => setComposing(true)} className={`mb-4 flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${current?.custom ? 'border-emerald-500 bg-emerald-50' : 'border-stone-200 bg-stone-50'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-900 text-white"><Plus size={20} /></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-stone-900">Composer mon repas</span><span className="block text-[11px] text-stone-500">Pars de ton plan, ajoute ou retire des aliments</span></span>
        <ChevronRight size={18} className="text-stone-300" />
      </button>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Recettes calées sur ce repas · {options.length}</p>
      <input type="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} placeholder="Chercher un plat ou un aliment…" aria-label="Chercher un plat ou un aliment" className="mb-3 h-12 w-full rounded-2xl border border-stone-200 bg-white px-4 text-base text-stone-900" />
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {PICKER_FILTERS.map(filter => (
          <button key={filter.id} type="button" onClick={() => toggle(filter.id)} aria-pressed={filters.includes(filter.id)}
            className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-semibold ${filters.includes(filter.id) ? 'bg-stone-900 text-white' : 'border border-stone-200 bg-white text-stone-600'}`}>{filter.label}</button>
        ))}
      </div>
      {options.length === 0 && <p className="rounded-2xl bg-stone-50 p-4 text-center text-sm text-stone-500">Aucune recette trouvée. Change ta recherche, retire un filtre ou compose ton repas.</p>}
      <div className="space-y-2">
        {options.map(fitted => {
          const selected = current?.recipeId === fitted.recipe.id;
          return (
            <button key={fitted.recipe.id} type="button" onClick={() => onChoose({ recipeId: fitted.recipe.id })}
              className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left active:scale-[0.99] ${selected ? 'border-emerald-500 bg-emerald-50' : 'border-stone-200 bg-white'}`}>
              <RecipeImage recipe={fitted.recipe} width={200} rounded="rounded-xl" className="h-16 w-16 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[15px] font-semibold leading-snug text-stone-900">{fitted.recipe.name}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-stone-500"><span className="inline-flex items-center gap-0.5"><Clock size={11} /> {fitted.recipe.minutes} min</span><span className="font-semibold tabular-nums text-stone-800">{fitted.totals.cal} kcal</span><span className="tabular-nums">P {fmt(fitted.totals.p)} · G {fmt(fitted.totals.g)} · L {fmt(fitted.totals.l)}</span></span>
                <span className="mt-1 block"><FitBadge fit={fitted.fit} /></span>
              </span>
              {selected ? <Check size={18} className="shrink-0 text-emerald-600" /> : <Plus size={18} className="shrink-0 text-stone-400" />}
            </button>
          );
        })}
      </div>
      </>}
    </Sheet>
  );
}

// Composer son repas : on part des aliments du plan, le client ajoute, retire
// et règle les quantités ; les macros se comparent à la cible en direct.
function CustomMealEditor({ meal, target, initial, foodDb, preferences, onBack, onSave }) {
  const [custom, setCustom] = useState(() => initial || customFromMeal(meal));
  const [query, setQuery] = useState('');
  const totals = customMacros(custom);
  const fit = fitAssessment(totals, target);
  const { results, hidden } = useMemo(() => searchFoods(foodDb, query, preferences), [foodDb, query, preferences]);
  const setItems = updater => setCustom(current => ({ ...current, items: updater(current.items) }));
  const setAmount = (index, amount) => setItems(items => items.map((item, row) => (row === index ? { ...item, amount: Math.max(0, amount) } : item)));
  const add = food => { setItems(items => [...items, customItemFromFood(food, portionFor(food.name)?.grams || 100)]); setQuery(''); };
  const usable = custom.items.filter(item => item.amount > 0);
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-stone-600"><ChevronLeft size={18} /> Retour aux recettes</button>
      <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3">
        <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-stone-900">{fmt(totals.cal)} / {fmt(target.cal)} kcal</p><FitBadge fit={fit} /></div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-stone-500">
          {[['p', 'Protéines'], ['g', 'Glucides'], ['l', 'Lipides']].map(([key, label]) => <p key={key}>{label}<br /><b className="text-sm tabular-nums text-stone-900">{fmt(totals[key])}</b> / {fmt(target[key])} g</p>)}
        </div>
        <button type="button" disabled={!usable.length} onClick={() => setCustom(current => balanceCustom({ ...current, items: current.items.filter(item => item.amount > 0) }, target))}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white text-sm font-bold text-stone-700 disabled:opacity-40"><Sparkles size={16} /> Ajuster les quantités à ma cible</button>
      </div>
      <ul className="space-y-2">
        {custom.items.map((item, index) => {
          const step = item.unit === 'piece' ? 0.5 : 10;
          return (
            <li key={`${item.name}-${index}`} className="rounded-2xl border border-stone-200 bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0"><span className="block text-sm font-semibold text-stone-900">{item.name}</span><span className="block text-[11px] text-stone-500">{fmt((item.per.cal || 0) * item.amount)} kcal</span></span>
                <button type="button" onClick={() => setItems(items => items.filter((_, row) => row !== index))} aria-label={`Retirer ${item.name}`} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-stone-400"><Trash2 size={17} /></button>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAmount(index, item.amount - step)} aria-label={`Moins de ${item.name}`} className="h-11 w-11 rounded-xl border border-stone-200 text-lg font-bold text-stone-700">−</button>
                <input type="number" inputMode="decimal" min="0" value={item.amount ? Math.round(item.amount * 10) / 10 : ''} onChange={event => setAmount(index, Number.parseFloat(event.target.value) || 0)} aria-label={`Quantité de ${item.name}`}
                  className="h-11 w-20 rounded-xl border border-stone-200 bg-white text-center text-base font-bold tabular-nums text-stone-900" />
                <button type="button" onClick={() => setAmount(index, item.amount + step)} aria-label={`Plus de ${item.name}`} className="h-11 w-11 rounded-xl border border-stone-200 text-lg font-bold text-stone-700">+</button>
                <span className="text-sm text-stone-500">{item.unit === 'piece' ? 'pièce(s)' : item.unit}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <div>
        <label className="mb-1.5 block text-sm font-bold text-stone-900" htmlFor="custom-food-search">Ajouter un aliment</label>
        <input id="custom-food-search" type="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ex. dinde, avoine, kiwi…" className="h-12 w-full rounded-2xl border border-stone-200 bg-white px-4 text-base text-stone-900" />
        {results.length > 0 && <ul className="mt-2 divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200">
          {results.map(food => <li key={food.name}><button type="button" onClick={() => add(food)} className="flex min-h-12 w-full items-center gap-2 bg-white px-3 py-2 text-left">
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-stone-900">{food.name}</span><span className="block text-[11px] tabular-nums text-stone-500">100 g : {fmt(food.cal)} kcal · P {fmt(food.p)} · G {fmt(food.g)} · L {fmt(food.l)}</span></span><Plus size={18} className="shrink-0 text-stone-400" />
          </button></li>)}
        </ul>}
        {query.trim().length >= 2 && results.length === 0 && hidden === 0 && <p className="mt-2 text-xs text-stone-500">Aucun aliment trouvé. Essaie un mot plus court.</p>}
        {hidden > 0 && <p className="mt-2 text-xs text-stone-500">{hidden} aliment{hidden > 1 ? 's' : ''} masqué{hidden > 1 ? 's' : ''} selon tes allergies et exclusions.</p>}
        <p className="mt-2 text-[11px] text-stone-400">En cas d’allergie, vérifie toujours l’étiquette du produit.</p>
      </div>
      <button type="button" disabled={!usable.length} onClick={() => onSave({ custom: { ...custom, items: usable } })} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-[15px] font-bold text-white disabled:opacity-40"><Check size={18} /> Enregistrer ce repas</button>
    </div>
  );
}

function ShoppingSheet({ list, weekLabel, mealCount, checked, onToggle, onReset, onClose }) {
  const [copied, setCopied] = useState(false);
  const done = list.sections.reduce((sum, section) => sum + section.items.filter(item => checked[item.key]).length, 0);
  const share = async () => {
    const text = shoppingListText(list, { title: `Courses · semaine du ${weekLabel}`, checked });
    try {
      if (navigator.share) { await navigator.share({ title: 'Liste de courses', text }); return; }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* partage annulé */ }
  };
  return (
    <Sheet title="Liste de courses" subtitle={`Semaine du ${weekLabel} · ${mealCount} repas · ${done}/${list.total} cochés`} onClose={onClose}
      footer={(
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={share} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-stone-900 text-sm font-bold text-white">{copied ? <><Copy size={16} /> Copiée !</> : <><Share2 size={16} /> Partager</>}</button>
          <button type="button" onClick={onReset} disabled={!done} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-stone-200 text-sm font-bold text-stone-600 disabled:opacity-40"><RefreshCw size={15} /> Tout décocher</button>
        </div>
      )}>
      <p className="mb-4 rounded-2xl bg-emerald-50 px-3 py-2.5 text-xs leading-relaxed text-emerald-900">Touche un article quand il est dans ton panier, ou si tu l’as déjà à la maison. Féculents indiqués en poids <b>sec</b>, à acheter.</p>
      <div className="space-y-5">
        {list.sections.map(section => {
          const ordered = [...section.items.filter(item => !checked[item.key]), ...section.items.filter(item => checked[item.key])];
          return (
            <section key={section.id}>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">{section.label}</h3>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200">
                {ordered.map(item => {
                  const on = Boolean(checked[item.key]);
                  return (
                    <li key={item.key}>
                      <button type="button" onClick={() => onToggle(item.key)} aria-pressed={on} className={`flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left ${on ? 'bg-stone-50' : 'bg-white'}`}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-stone-300'}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm font-semibold ${on ? 'text-stone-400 line-through' : 'text-stone-900'}`}>{item.name}</span>
                          <span className="block text-[11px] text-stone-400">{[item.detail, `${item.mealCount} repas`].filter(Boolean).join(' · ')}</span>
                        </span>
                        <span className={`shrink-0 text-sm font-bold tabular-nums ${on ? 'text-stone-400' : 'text-stone-900'}`}>{item.main}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="mt-5 text-center text-[11px] text-stone-400">{list.pantryHint}</p>
    </Sheet>
  );
}
