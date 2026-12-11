import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cycleInfo, cycleLengthOf, readCycleStart, saveCycleStart, suggestsCycleMode } from '../lib/cycle.js';
import { localDateKey } from '../lib/date.js';

const PHASE_ORDER = ['menstrual', 'follicular', 'ovulation', 'luteal', 'lateLuteal'];
const PHASE_COLORS = { menstrual: 'bg-rose-400', follicular: 'bg-emerald-400', ovulation: 'bg-amber-300', luteal: 'bg-violet-300', lateLuteal: 'bg-violet-500' };

// Suivi du cycle dans le journal : phase du jour, conseil concret, et passage
// au mode 🌙 « Fin de cycle » au bon moment.
export default function CycleCard({ userId, questionnaire, hasCycleMode, currentMode, onSwitchMode, onSyncStart }) {
  const today = localDateKey();
  const length = cycleLengthOf(questionnaire);
  const [start, setStart] = useState(() => readCycleStart(userId, questionnaire));
  const [syncFailed, setSyncFailed] = useState(false);
  // Une date saisie sur un autre appareil arrive avec le profil : on la reprend si elle est plus récente.
  useEffect(() => { setStart(readCycleStart(userId, questionnaire)); }, [userId, questionnaire?.lastPeriodStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const info = useMemo(() => cycleInfo({ lastStart: start, length, today }), [start, length, today]);
  const record = dateKey => {
    if (!dateKey) return;
    saveCycleStart(userId, dateKey); // copie locale : marche aussi hors ligne
    setStart(dateKey); setDraft('');
    if (onSyncStart) { setSyncFailed(false); Promise.resolve(onSyncStart(dateKey)).catch(() => setSyncFailed(true)); }
  };

  if (!info) {
    return (
      <section className="mb-3 rounded-2xl border border-violet-200 bg-white p-3.5 shadow-sm">
        <p className="text-sm font-bold text-stone-900">🌙 Suivons ton cycle</p>
        <p className="mt-0.5 text-xs leading-relaxed text-stone-500">Indique le 1er jour de tes dernières règles : ton assiette s’adaptera à chaque phase.</p>
        <div className="mt-2.5 flex gap-2">
          <input type="date" max={today} value={draft} onChange={event => setDraft(event.target.value)} aria-label="1er jour de tes dernières règles" className="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 text-base text-stone-900" />
          <button type="button" disabled={!draft} onClick={() => record(draft)} className="min-h-11 shrink-0 rounded-xl bg-stone-900 px-4 text-sm font-bold text-white disabled:opacity-40">OK</button>
        </div>
        <button type="button" onClick={() => record(today)} className="mt-2 min-h-10 text-xs font-semibold text-violet-700">Mes règles ont commencé aujourd’hui</button>
      </section>
    );
  }

  const suggest = hasCycleMode && suggestsCycleMode(info) && currentMode !== 'cycle';
  const leaveCycle = hasCycleMode && currentMode === 'cycle' && !suggestsCycleMode(info) && info.phase !== 'menstrual';
  const ovulationDay = length - 14;
  const segments = [
    ['menstrual', 5], ['follicular', Math.max(0, ovulationDay - 2 - 5)], ['ovulation', 3],
    ['luteal', Math.max(0, length - 7 - (ovulationDay + 1))], ['lateLuteal', 7],
  ];

  return (
    <section className="mb-3 overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm" data-tour="cycle">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left">
        <span className="text-2xl leading-none" aria-hidden="true">{info.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-stone-900">Jour {info.day} · {info.label}</span>
          <span className="block text-xs text-stone-500">{info.overdue ? 'Tes règles sont peut-être en avance ou en retard : mets à jour si besoin' : info.phase === 'menstrual' ? 'Prends soin de toi' : `Prochaines règles dans ~${info.daysToNext} j`}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className="px-3.5">
        <div className="relative flex h-2 overflow-hidden rounded-full" aria-hidden="true">
          {segments.filter(([, days]) => days > 0).map(([phase, days]) => <span key={phase} className={`${PHASE_COLORS[phase]} ${info.phase === phase ? '' : 'opacity-35'}`} style={{ width: `${(days / length) * 100}%` }} />)}
          <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-stone-900 shadow" style={{ left: `${((info.day - 0.5) / length) * 100}%` }} />
        </div>
      </div>
      {suggest && (
        <div className="px-3.5 pt-3">
          <button type="button" onClick={() => onSwitchMode('cycle')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-sm font-bold text-white">🌙 Passer en mode Fin de cycle aujourd’hui</button>
        </div>
      )}
      {leaveCycle && (
        <div className="px-3.5 pt-3">
          <button type="button" onClick={() => onSwitchMode('standard')} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-stone-200 text-xs font-semibold text-stone-600">Ta fin de cycle est passée : revenir au mode Standard</button>
        </div>
      )}
      <div className={`px-3.5 ${open ? 'pb-3.5 pt-3' : 'pb-3 pt-2'}`}>
        {open ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-violet-50 p-3 text-[13px] leading-relaxed text-violet-950">{info.tip}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => record(today)} className="min-h-11 rounded-xl bg-stone-900 px-3.5 text-xs font-bold text-white">Mes règles ont commencé aujourd’hui</button>
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-600">
                Autre date
                <input type="date" max={today} value={draft} onChange={event => { setDraft(event.target.value); record(event.target.value); }} className="w-[8.5rem] bg-transparent text-xs text-stone-900" />
              </label>
            </div>
            {syncFailed && <p className="text-[11px] font-semibold text-amber-700">Pas de connexion : la date est gardée sur ce téléphone et sera à ressaisir si tu changes d’appareil.</p>}
            <p className="text-[11px] leading-relaxed text-stone-400">Estimation selon un cycle de {length} jours, synchronisée sur tous tes appareils. Ce n’est pas une méthode de contraception.</p>
          </div>
        ) : (
          <p className="truncate text-xs text-stone-500">{info.tip}</p>
        )}
      </div>
    </section>
  );
}
