import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ExternalLink, Info } from 'lucide-react';
import { weekPrescription, suggestLoad, fmtKg } from '../lib/engine.js';
import { dateKey } from '../lib/schedule.js';
import { ExerciseMedia, youtubeUrl, Primary } from './ui.jsx';
import { ExerciseDetail } from './ProgramEditor.jsx';

function fmtTime(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export default function Session({ day, week, byId, logs, onExit, onFinish }) {
  const blocks = useMemo(() => day.blocks.map((b) => weekPrescription(b, week)), [day, week]);
  const startRef = useRef(Date.now());
  const [idx, setIdx] = useState(0);
  const [entries, setEntries] = useState(() => blocks.map((b) => {
    const sug = suggestLoad(logs, b);
    const reps = parseInt(b.reps, 10);
    return { exerciseId: b.exerciseId, sets: Array.from({ length: b.sets }, () => ({ kg: sug?.kg ?? '', reps: Number.isNaN(reps) ? '' : reps, done: false })) };
  }));
  const [rest, setRest] = useState(null); // secondes restantes
  const [detail, setDetail] = useState(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
      setRest((r) => {
        if (r === null) return r;
        if (r <= 1) { try { navigator.vibrate?.([200, 100, 200]); } catch { /* pas de vibration */ } return null; }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const b = blocks[idx];
  const ex = byId.get(b.exerciseId);
  const entry = entries[idx];
  const sug = suggestLoad(logs, b);
  const doneCount = entry.sets.filter((s) => s.done).length;
  const isLast = idx === blocks.length - 1;
  const LOADED = ['barre', 'halteres', 'kettlebell', 'machine', 'poulie', 'barre_ez', 'ballon_medicinal', 'sandbag', 'sled'];
  const bodyweight = !ex || !ex.equipment.some((e) => LOADED.includes(e));
  const usesKg = !bodyweight && !['cardio', 'perinee', 'respiration', 'mobilite'].includes(b.pattern);

  const setField = (si, patch) => setEntries((all) => all.map((e, i) => (i !== idx ? e : { ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })));
  const toggle = (si) => {
    const willBeDone = !entry.sets[si].done;
    setField(si, { done: willBeDone });
    if (willBeDone && b.rest) setRest(b.rest);
  };
  const finish = () => onFinish({ date: dateKey(), dayId: day.id, dayName: day.name, week, duration: elapsed, finished: true, entries });

  return (
    <div className="min-h-screen bg-ink text-[#F2F5F7] flex flex-col">
      <div className="safe-top px-5 flex items-center gap-3">
        <button type="button" aria-label="Quitter la séance" onClick={() => (window.confirm('Quitter la séance ? Les séries cochées ne seront pas enregistrées.') ? onExit() : null)} className="w-11 h-11 rounded-full bg-card flex items-center justify-center"><ChevronLeft size={20} /></button>
        <div className="flex-1 flex flex-col gap-1.5">
          <div className="flex justify-between text-[12px] text-mute"><span>Exercice {idx + 1} sur {blocks.length} · {day.name}</span><span>{fmtTime(elapsed)}</span></div>
          <div className="h-1.5 rounded bg-line overflow-hidden"><div className="h-full bg-lime" style={{ width: `${((idx + doneCount / Math.max(1, entry.sets.length)) / blocks.length) * 100}%` }} /></div>
        </div>
      </div>

      <div className="flex-1 px-5 pt-4 pb-3 flex flex-col gap-3">
        <ExerciseMedia ex={ex} className="h-[200px]" />
        <div>
          <div className="flex items-start justify-between gap-2">
            <h1 className="font-display text-[24px] font-bold leading-tight">{b.name}</h1>
            <button type="button" aria-label="Voir les consignes" onClick={() => setDetail(ex)} className="w-11 h-11 shrink-0 rounded-full bg-card flex items-center justify-center"><Info size={18} /></button>
          </div>
          <div className="text-[14px] text-mute mt-0.5">
            {b.sets} séries × {b.reps}{b.rest ? ` · récup ${b.rest >= 60 ? `${String(b.rest / 60).replace('.', ',')} min` : `${b.rest} s`}` : ''}{b.rir !== null && b.rir !== undefined ? ` · garde ${b.rir} rep${b.rir > 1 ? 's' : ''} en réserve` : ''}{b.tempo ? ` · tempo ${b.tempo}` : ''}
          </div>
        </div>
        {(sug?.text || b.note || b.weekNote) && (
          <div className="rounded-2xl bg-cyanbg text-[#9FE3F7] text-[13px] leading-relaxed px-3.5 py-2.5 flex flex-col gap-0.5">
            {sug?.text && <span>{sug.text}</span>}
            {b.weekNote && <span>{b.weekNote}</span>}
            {b.note && <span>Note du coach : {b.note}</span>}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[36px_1fr_1fr_48px] gap-2 text-[11px] text-mute uppercase tracking-wide px-1">
            <span>Série</span><span>{usesKg ? 'Kg' : bodyweight ? 'Charge' : ''}</span><span>Reps</span><span />
          </div>
          {entry.sets.map((s, si) => (
            <div key={si} className={`grid grid-cols-[36px_1fr_1fr_48px] gap-2 items-center rounded-2xl px-1 py-1.5 ${s.done ? 'bg-[#15241A]' : 'bg-card'}`}>
              <span className="font-display font-bold text-center">{si + 1}</span>
              {usesKg
                ? <input aria-label={`Kilos série ${si + 1}`} inputMode="decimal" value={s.kg} onChange={(e) => setField(si, { kg: e.target.value.replace(',', '.') })} placeholder="kg" className="h-11 w-full min-w-0 rounded-xl bg-[#1A232E] text-center font-semibold" />
                : <span className="text-[13px] text-mute text-center">{bodyweight ? (ex?.equipment.includes('elastiques') ? 'Élastique' : 'Poids du corps') : ''}</span>}
              <input aria-label={`Reps série ${si + 1}`} inputMode="numeric" value={s.reps} onChange={(e) => setField(si, { reps: e.target.value })} placeholder={String(b.reps)} className="h-11 w-full min-w-0 rounded-xl bg-[#1A232E] text-center font-semibold" />
              <button type="button" aria-label={s.done ? `Série ${si + 1} faite` : `Valider la série ${si + 1}`} onClick={() => toggle(si)}
                className={`w-11 h-11 rounded-xl flex items-center justify-center ${s.done ? 'bg-lime text-ink' : 'bg-line text-[#5C6875]'}`}><Check size={20} strokeWidth={3} /></button>
            </div>
          ))}
        </div>
        <a href={youtubeUrl(ex || b)} target="_blank" rel="noreferrer" className="text-[13px] text-lime font-semibold flex items-center gap-1.5 h-10"><ExternalLink size={14} /> Voir des vidéos de cet exercice</a>
      </div>

      <div className="sticky bottom-0 px-5 pt-3 safe-bottom bg-bar border-t border-[#1C2630] flex flex-col gap-2.5">
        <div className="flex justify-between items-center">
          <div>
            <div className="text-[12px] text-mute">Repos</div>
            <div className="font-display text-[26px] font-bold text-cyan">{rest !== null ? fmtTime(rest) : fmtTime(b.rest || 0)}</div>
            {rest === null && <div className="text-[11px] text-mute">démarre quand tu coches une série</div>}
          </div>
          {rest !== null
            ? <button type="button" onClick={() => setRest(null)} className="h-10 px-3 rounded-xl bg-line text-[13px] font-semibold">Passer le repos</button>
            : <span className="text-[13px] text-mute">{doneCount} / {entry.sets.length} séries faites</span>}
        </div>
        <div className="flex gap-2">
          {idx > 0 && <button type="button" onClick={() => setIdx(idx - 1)} className="h-[54px] w-20 rounded-2xl border border-edge bg-card font-semibold">Préc.</button>}
          {isLast
            ? <Primary className="flex-1" onClick={finish}>Terminer la séance</Primary>
            : <Primary className="flex-1" onClick={() => { setIdx(idx + 1); setRest(null); window.scrollTo(0, 0); }}>Suivant · {blocks[idx + 1].name}</Primary>}
        </div>
      </div>
      {detail && <ExerciseDetail ex={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

export { fmtKg };
