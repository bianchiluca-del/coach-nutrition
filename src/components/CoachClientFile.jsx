import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ChefHat, ClipboardList, Loader2, MessageCircle, Ruler, Send, ShieldCheck, Utensils, X } from 'lucide-react';
import { createCoachClientUpdate, loadCoachClientFile } from '../lib/coachAccess';
import { buildPreferences, featuredAvoidLists } from '../lib/recipeEngine.js';
import { localDateKey } from '../lib/date';
import { MacroSummary, MealIcon, PlanMealCard, RecipeImage } from './RecipeKit.jsx';
import { RECIPES } from '../lib/recipeData.js';
import AdherencePanel from './AdherencePanel.jsx';
import RecipeCalculator from './RecipeCalculator.jsx';
import SupplementsCard from './SupplementsCard.jsx';
import { buildAdherenceHistory, dayAdherence, targetForPlan } from '../lib/adherence.js';
import { lowIntakePattern } from '../lib/wellbeing.js';
import { buildCoachDayView } from '../lib/coachDayView.js';
import { goalLabel, goalReviewState } from '../lib/goalReview.js';
import { summarizeFeedback } from '../lib/planFeedback.js';

const formatDate = value => {
  if (!value) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  return new Date(normalized).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
};
const formatDateTime = value => value
  ? new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—';
const round = value => Math.round(Number(value) || 0);
const parseGrams = qty => {
  const match = String(qty || '').replace(',', '.').match(/([\d.]+)\s*g\b/i);
  return match ? Number(match[1]) : null;
};
const emptyMacros = () => ({ cal: 0, p: 0, g: 0, l: 0 });

function consumedMacros(row) {
  const total = emptyMacros();
  const carry = row?.real_qty_json?.__modeCarryover;
  for (const key of Object.keys(total)) total[key] = Number(carry?.[key]) || 0;
  for (const meal of row?.plan_json || []) {
    for (const item of meal.items || []) {
      const itemKey = `${meal.id}-${item.id}`;
      if (row?.status_json?.[itemKey] !== 'done') continue;
      const plannedGrams = parseGrams(item.qty);
      const realGrams = Number(row?.real_qty_json?.[itemKey]);
      const ratio = plannedGrams && Number.isFinite(realGrams) && realGrams > 0 ? realGrams / plannedGrams : 1;
      for (const key of Object.keys(total)) total[key] += (Number(item[key]) || 0) * ratio;
    }
  }
  return total;
}

// Même présentation des macros que dans l'app du client.
const MacroCards = ({ values }) => <MacroSummary values={values || {}} compact />;

const RECIPE_BY_ID = Object.fromEntries(RECIPES.map(recipe => [recipe.id, recipe]));

// Une journée du client, présentée comme son Journal (lecture seule) :
// le plan complet, chaque aliment avec son état — fait, sauté ou pas encore coché.
const STATE_STYLE = {
  done: { box: 'bg-emerald-500 text-white', row: 'bg-emerald-50 border-emerald-200', text: 'text-stone-800' },
  skip: { box: 'bg-slate-400 text-white', row: 'bg-stone-50 border-stone-200 opacity-70', text: 'text-stone-500 line-through' },
  todo: { box: 'border-2 border-slate-300 bg-white', row: 'bg-white border-stone-100', text: 'text-stone-600' },
};
const MEAL_BADGE = {
  done: ['Fait', 'bg-emerald-100 text-emerald-700'],
  skip: ['Pas pris', 'bg-slate-100 text-slate-600'],
  partial: ['En cours', 'bg-amber-100 text-amber-700'],
  todo: ['Pas coché', 'bg-stone-100 text-stone-500'],
};

function CoachDayCard({ row, target }) {
  const consumed = consumedMacros(row);
  const plan = Array.isArray(row.plan_json) ? row.plan_json : [];
  const status = row.status_json || {};
  const adherence = dayAdherence({ plan, status, realQty: row.real_qty_json || {}, target, carryover: row.real_qty_json?.__modeCarryover });
  const { meals, totals } = buildCoachDayView(row);
  return (
    <article className="space-y-3 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-stone-900">{formatDate(row.date_key)}</h2>
          <p className="text-xs font-semibold capitalize text-stone-500">Mode {row.mode_id}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold tabular-nums text-stone-900">{adherence.score === null ? '—' : `${adherence.score}/100`}</p>
          <p className="text-[10px] font-semibold text-stone-500">{adherence.score === null ? 'Rien de noté' : adherence.level.label}</p>
        </div>
      </div>
      <MacroCards values={consumed} />
      {totals.total > 0 && (
        <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
          <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><span className="block text-base tabular-nums">{totals.done}</span>faits</div>
          <div className="rounded-xl bg-slate-50 p-2 text-slate-600"><span className="block text-base tabular-nums">{totals.skip}</span>sautés</div>
          <div className="rounded-xl bg-stone-50 p-2 text-stone-500"><span className="block text-base tabular-nums">{totals.todo}</span>pas cochés</div>
        </div>
      )}
      {meals.length === 0
        ? <p className="rounded-2xl bg-stone-50 p-3 text-center text-xs text-stone-500">Aucun plan enregistré ce jour-là.</p>
        : <div className="space-y-2">
            {meals.map(({ meal, items, counts, mealState }) => {
              const [badgeLabel, badgeClass] = MEAL_BADGE[mealState];
              return (
                <section key={meal.id} className="rounded-2xl border border-stone-100 p-2">
                  <div className="flex items-center gap-2 px-1 pb-1.5">
                    <MealIcon meal={meal} size={16} />
                    <p className="min-w-0 flex-1 text-sm font-bold text-stone-900">{meal.name}</p>
                    <span className="text-[11px] tabular-nums text-stone-400">{counts.done}/{items.length}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${badgeClass}`}>{badgeLabel}</span>
                  </div>
                  <ul className="space-y-1">
                    {items.map(({ item, state, realQty }) => {
                      const style = STATE_STYLE[state];
                      const recipe = item.recipeId ? RECIPE_BY_ID[item.recipeId] : null;
                      return (
                        <li key={item.id} className={`flex items-center gap-2.5 rounded-lg border p-2 ${style.row}`}>
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${style.box}`} aria-label={state === 'done' ? 'Fait' : state === 'skip' ? 'Sauté' : 'Pas coché'}>
                            {state === 'done' && <Check size={12} />}
                            {state === 'skip' && <X size={12} />}
                          </span>
                          {recipe && <RecipeImage recipe={recipe} width={120} rounded="rounded-md" className="h-8 w-8 shrink-0" />}
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-semibold ${style.text}`}>
                              {recipe ? recipe.name : item.name}
                              {item.qty && <span className="font-normal text-stone-400"> · {realQty !== null ? `${realQty} g (prévu ${item.qty})` : item.qty}</span>}
                              {item.aiAdded && <span className="ml-1 inline-block rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">{item.manualAdded ? 'Manuel' : 'Hors plan'}</span>}
                            </p>
                            {!item.suppl && (() => { const ratio = realQty !== null && parseGrams(item.qty) ? realQty / parseGrams(item.qty) : 1; return <p className="text-[10px] tabular-nums text-stone-400">{round(item.cal * ratio)} kcal · P{round(item.p * ratio)} · G{round(item.g * ratio)} · L{round(item.l * ratio)}</p>; })()}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>}
    </article>
  );
}

const measureFields = [
  ['poids', 'Poids', 'kg'], ['bicepsD', 'Biceps D', 'cm'], ['bicepsG', 'Biceps G', 'cm'],
  ['poitrine', 'Poitrine', 'cm'], ['nombril', 'Nombril', 'cm'], ['fesses', 'Fesses', 'cm'],
  ['cuisseD', 'Cuisse D', 'cm'], ['cuisseG', 'Cuisse G', 'cm'],
];

export default function CoachClientFile({ client, onBack }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('summary');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const refresh = async () => {
    setError('');
    setLoading(true);
    try { setFile(await loadCoachClientFile(client.client_user_id)); }
    catch (reason) { setError(reason?.message || 'Impossible d’ouvrir ce dossier client.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, [client.client_user_id]);

  const measurements = useMemo(() => {
    const byId = new Map();
    for (const row of file?.tracking || []) for (const entry of row.measurements_json || []) byId.set(entry.id || `${entry.date}-${JSON.stringify(entry)}`, entry);
    return [...byId.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [file]);

  const planModes = Object.values(file?.profile?.plan_modes_json || {});
  const questionnaire = file?.profile?.questionnaire_json || {};
  const recipePreferences = useMemo(() => buildPreferences(file?.profile?.questionnaire_json || {}), [file?.profile?.questionnaire_json]);
  const planDateKey = localDateKey();
  const targetForMode = modeId => {
    const mode = Object.values(file?.profile?.plan_modes_json || {}).find(item => item.id === modeId);
    return mode?.plan ? targetForPlan(mode.plan) : null;
  };
  const adherenceHistory = useMemo(() => {
    if (!file) return null;
    const modes = file?.profile?.plan_modes_json || {};
    const rows = (file.daily || []).map(row => ({ dateKey: row.date_key, modeId: row.mode_id, plan: row.plan_json, status: row.status_json || {}, realQty: row.real_qty_json || {} }));
    return buildAdherenceHistory(rows, {
      todayKey: planDateKey,
      days: 14,
      targetForMode: modeId => {
        const mode = Object.values(modes).find(item => item.id === modeId);
        return mode?.plan ? targetForPlan(mode.plan) : null;
      },
    });
  }, [file, planDateKey]);
  const avoidByMode = useMemo(() => Object.fromEntries(Object.values(file?.profile?.plan_modes_json || {}).map(mode => [mode.id, featuredAvoidLists(mode.plan || [], { preferences: recipePreferences, dateKey: planDateKey })])), [file?.profile?.plan_modes_json, recipePreferences, planDateKey]);
  const currentMode = file?.preferences?.current_mode_id || 'standard';
  const latestDaily = (file?.daily || []).find(row => row.mode_id === currentMode) || file?.daily?.[0];
  const todayKey = localDateKey();
  const todayDaily = (file?.daily || []).find(row => row.mode_id === currentMode && row.date_key === todayKey)
    || (file?.daily || []).find(row => row.date_key === todayKey);
  // Calculateur côté coach : la journée d'aujourd'hui du client (ou son plan vierge).
  const calculatorData = useMemo(() => {
    const mode = Object.values(file?.profile?.plan_modes_json || {}).find(item => item.id === currentMode);
    const basePlan = Array.isArray(mode?.plan) ? mode.plan : [];
    const todayRow = (file?.daily || []).find(row => row.mode_id === currentMode && row.date_key === localDateKey());
    const plan = Array.isArray(todayRow?.plan_json) && todayRow.plan_json.length ? todayRow.plan_json : basePlan;
    return { basePlan, plan, status: todayRow?.status_json || {}, consumed: todayRow ? consumedMacros(todayRow) : emptyMacros(), dayTarget: targetForPlan(basePlan) };
  }, [file, currentMode]);

  const sendUpdate = async event => {
    event.preventDefault();
    if (message.trim().length < 3) return;
    setSending(true); setError('');
    try {
      await createCoachClientUpdate(client.client_user_id, message);
      setMessage('');
      await refresh();
      setTab('updates');
    } catch (reason) { setError(reason?.message || 'Impossible d’envoyer cet ajustement.'); }
    finally { setSending(false); }
  };

  const tabs = [
    ['summary', 'Résumé', ClipboardList], ['plan', 'Plan', Utensils], ['recipes', 'Recettes', ChefHat], ['journal', 'Journal', CalendarDays],
    ['measures', 'Mesures', Ruler], ['updates', 'Coach', MessageCircle],
  ];

  return (
    <div className="space-y-4 pb-28 pt-2">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600"><ArrowLeft size={17} /> Prospects</button>
        <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-[11px] font-black text-emerald-700"><ShieldCheck size={14} /> Consentement actif</span>
      </div>

      <header className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Dossier client</p>
        <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight text-stone-900">{file?.profile?.display_name || client.display_name || client.label}</h1>
        <p className="mt-1 break-all text-xs text-stone-500">{client.email}</p>
      </header>

      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-1 shadow-sm">
        {tabs.map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${tab === id ? 'bg-stone-900 text-white' : 'text-stone-500'}`}><Icon size={15} /> {label}</button>)}
      </nav>

      {loading && <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-sm text-slate-500"><Loader2 size={19} className="animate-spin" /> Chargement du dossier…</div>}
      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}

      {!loading && file && tab === 'summary' && <div className="space-y-4">
        <AdherencePanel history={adherenceHistory} title="Assiduité du client" showEncouragement={false} />
        {lowIntakePattern(adherenceHistory?.series).flagged && <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950" role="alert"><p className="font-black">À surveiller : apports nettement sous le plan</p><p className="mt-1 text-xs">{lowIntakePattern(adherenceHistory?.series).lowDays} des 5 derniers jours notés sont sous 70 % des calories prévues. Peut-être des oublis de saisie, peut-être une restriction volontaire : un échange bienveillant avec le client est recommandé. Le client voit un message neutre l’invitant à t’en parler.</p></section>}
        {todayDaily
          ? <div><p className="mb-2 px-1 text-xs font-black uppercase tracking-widest text-slate-400">Aujourd’hui · carte du jour</p><CoachDayCard row={todayDaily} target={targetForMode(todayDaily.mode_id)} /><p className="mt-2 px-1 text-xs text-slate-400">Dernière synchronisation : {formatDateTime(todayDaily.updated_at)}</p></div>
          : <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-black uppercase tracking-widest text-slate-400">Aujourd’hui · {currentMode}</p><h2 className="mt-1 font-black text-slate-900">Rien de coché aujourd’hui</h2><p className="mt-1 text-sm text-slate-500">Le client n’a pas encore ouvert ou coché son Journal aujourd’hui.</p><p className="mt-2 text-xs text-slate-400">Dernière synchronisation : {formatDateTime(latestDaily?.updated_at)}</p></section>}
        {(() => {
          const history = questionnaire.planFeedback || [];
          const fb = summarizeFeedback(history[history.length - 1]);
          if (!fb) return <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500"><p className="font-black text-slate-700">Avis sur le plan</p><p className="mt-1">Pas encore de réponse au questionnaire « Ton plan te convient ? ».</p></section>;
          return (
            <section className={`rounded-2xl border p-4 shadow-sm ${fb.flags.length ? 'border-sky-300 bg-sky-50' : 'border-slate-200 bg-white'}`}>
              <div className="flex items-center justify-between gap-2"><h2 className="font-black text-slate-900">Avis sur le plan</h2><span className="text-xs text-slate-500">{formatDate(fb.at)}{history.length > 1 ? ` · ${history.length} réponses` : ''}</span></div>
              {fb.flags.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{fb.flags.map(flag => <span key={flag} className="rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white">{flag}</span>)}</div>}
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">{fb.lines.map(([k, v]) => <div key={k} className="rounded-xl bg-white/80 p-3"><p className="text-[10px] font-bold uppercase text-slate-400">{k}</p><p className="mt-0.5 font-bold text-slate-800">{v}</p></div>)}</div>
              {fb.question && <blockquote className="mt-3 whitespace-pre-wrap rounded-xl border-l-4 border-sky-500 bg-white p-3 text-sm text-slate-800">{fb.question}</blockquote>}
            </section>
          );
        })()}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-black text-slate-900">Point de départ</h2><div className="mt-3 grid grid-cols-2 gap-2 text-sm">{[
          ['Objectif', goalLabel(questionnaire.goal)], ['Ajustement coach', questionnaire.coachAdjustKcal ? `${questionnaire.coachAdjustKcal > 0 ? '+' : ''}${questionnaire.coachAdjustKcal} kcal${questionnaire.coachAdjustReason ? ` · ${questionnaire.coachAdjustReason}` : ''}` : 'Aucun'], ['Plan recalculé', (() => { const u = file?.profile?.calibration_json?.planEngineUpdate; if (!u) return 'Pas encore (à la prochaine ouverture)'; return `${formatDate(u.at)}${u.before ? ` · ${Math.round(u.before.cal)}→${Math.round(u.after.cal)} kcal, ${Math.round(u.before.p)}→${Math.round(u.after.p)} g prot.` : ''}`; })()], ['Point objectif', (() => { const st = goalReviewState(file?.profile); return st.due ? 'À faire' : st.lastReviewAt ? `Fait le ${formatDate(st.lastReviewAt)}` : `Prévu le ${formatDate(st.nextReviewAt)}`; })()], ['Poids', questionnaire.weight ? `${questionnaire.weight} kg` : '—'],
          ['Taille', questionnaire.height ? `${questionnaire.height} cm` : '—'], ['Entraînements', questionnaire.trainingDays ? `${questionnaire.trainingDays}/semaine` : '—'],
          ['Activité', questionnaire.activity], ['Sommeil', questionnaire.sleep ? `${questionnaire.sleep} h` : '—'],
        ].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase text-slate-400">{label}</p><p className="mt-0.5 font-bold text-slate-800">{value || '—'}</p></div>)}</div></section>
        {(questionnaire.allergies || questionnaire.exclusions || questionnaire.medical) && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-black text-amber-950">Sécurité et exclusions</h2>{[['Allergies', questionnaire.allergies], ['Exclusions', questionnaire.exclusions], ['Santé / digestion', questionnaire.medical]].filter(([, value]) => value).map(([label, value]) => <div key={label} className="mt-3"><p className="text-[10px] font-black uppercase text-amber-600">{label}</p><p className="whitespace-pre-wrap text-sm text-amber-950">{value}</p></div>)}</section>}
      </div>}

      {!loading && file && tab === 'plan' && <div className="space-y-4">{planModes.map(mode => <section key={mode.id} className={`space-y-3 rounded-3xl border p-3 ${mode.id === currentMode ? 'border-violet-300 bg-violet-50/40 ring-2 ring-violet-100' : 'border-slate-200 bg-slate-50/60'}`}><div className="flex items-center justify-between px-1 pt-1"><h2 className="font-black text-slate-900">{mode.emoji} {mode.label}</h2>{mode.id === currentMode && <span className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-black text-violet-700">Mode actuel</span>}</div><MacroSummary values={mode.target || {}} compact />{(mode.plan || []).map(meal => <PlanMealCard key={`${mode.id}-${meal.id}`} meal={meal} preferences={recipePreferences} dateKey={planDateKey} avoid={avoidByMode[mode.id]?.[meal.id]} />)}</section>)}<SupplementsCard questionnaire={questionnaire} /></div>}

      {!loading && file && tab === 'recipes' && <RecipeCalculator key={currentMode} plan={calculatorData.plan} basePlan={calculatorData.basePlan} status={calculatorData.status} consumed={calculatorData.consumed} dayTarget={calculatorData.dayTarget} preferences={recipePreferences} clientName={file?.profile?.display_name || client.display_name || client.label || 'ton client'} />}

      {!loading && file && tab === 'journal' && <div className="space-y-3">{(file.daily || []).length === 0 ? <p className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500">Aucune journée synchronisée.</p> : (file.daily || []).map(row => <CoachDayCard key={`${row.date_key}-${row.mode_id}`} row={row} target={targetForMode(row.mode_id)} />)}</div>}

      {!loading && file && tab === 'measures' && <div className="space-y-3">{measurements.length === 0 ? <p className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Aucune mesure enregistrée.</p> : measurements.map(entry => <article key={entry.id || entry.date} className="rounded-2xl border border-slate-200 bg-white shadow-sm"><h2 className="border-b border-slate-100 p-4 font-black text-slate-900">{formatDate(entry.date)}</h2><div className="grid grid-cols-4">{measureFields.map(([key, label, unit]) => <div key={key} className="border-b border-r border-slate-100 p-2 text-center"><p className="text-[9px] text-slate-400">{label}</p><p className="text-sm font-black text-slate-800">{entry[key] || '—'}{entry[key] && <span className="ml-0.5 text-[9px] text-slate-400">{unit}</span>}</p></div>)}</div></article>)}</div>}

      {!loading && file && tab === 'updates' && <div className="space-y-4">
        <form onSubmit={sendUpdate} className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm"><h2 className="font-black text-slate-900">Nouvel ajustement coach</h2><p className="mt-1 text-xs leading-relaxed text-slate-500">Cette consigne sera visible par le client dans l’application et restera datée dans son dossier.</p><textarea value={message} onChange={event => setMessage(event.target.value)} maxLength={1000} placeholder="Ex. Aujourd’hui, conserve le petit déjeuner et réduis uniquement la portion de féculents du soir…" className="mt-3 min-h-28 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-base outline-none focus:border-violet-400"/><div className="mt-2 flex items-center justify-between"><span className="text-xs text-slate-400">{message.length}/1000</span><button disabled={sending || message.trim().length < 3} className="flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-4 font-black text-white disabled:opacity-40">{sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />} Envoyer</button></div></form>
        {(file.updates || []).map(update => <article key={update.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center gap-2 text-xs font-black text-emerald-600"><Check size={14} /> Visible par le client</div><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{update.message}</p><p className="mt-2 text-xs text-slate-400">{formatDate(update.created_at)}</p></article>)}
      </div>}
    </div>
  );
}
