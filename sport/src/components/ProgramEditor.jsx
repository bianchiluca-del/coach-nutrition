import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Search, Trash2, Plus, ChevronRight, ExternalLink } from 'lucide-react';
import { alternatives, buildProfile, isAllowed, PATTERN_LABELS, MUSCLE_LABELS, EQUIPMENT_LABELS } from '../lib/engine.js';
import { Sheet, Chip, Primary, ExerciseMedia, youtubeUrl, Badge } from './ui.jsx';

const RESTS = [[30, '30 s'], [45, '45 s'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min']];
const TEMPO_LABELS = ['Descente', 'Pause bas', 'Montée', 'Pause haut'];

export function blockSummary(b) {
  const parts = [`${b.sets} × ${b.reps}`];
  if (b.rest) parts.push(b.rest >= 60 ? `${b.rest % 60 ? (b.rest / 60).toFixed(1).replace('.', ',') : b.rest / 60} min` : `${b.rest} s`);
  if (b.tempo) parts.push(b.tempo);
  return parts.join(' · ');
}

// Liste des séances d'un programme ; chaque exercice s'ouvre dans l'éditeur.
export default function ProgramEditor({ program, onChange, bank, byId, answers, editable = true }) {
  const [editing, setEditing] = useState(null); // { dayIdx, blockIdx } ou { dayIdx, add: true }
  const [dayIdx, setDayIdx] = useState(0);
  const day = program.days[dayIdx];

  const updateBlock = (di, bi, patch) => {
    const days = program.days.map((d, i) => (i !== di ? d : { ...d, blocks: d.blocks.map((b, j) => (j === bi ? { ...b, ...patch } : b)) }));
    onChange({ ...program, days, editedAt: new Date().toISOString() });
  };
  const removeBlock = (di, bi) => {
    const days = program.days.map((d, i) => (i !== di ? d : { ...d, blocks: d.blocks.filter((_, j) => j !== bi) }));
    onChange({ ...program, days, editedAt: new Date().toISOString() });
  };
  const addBlock = (di, ex) => {
    const nb = { uid: `${ex.id}-${Date.now()}`, exerciseId: ex.id, name: ex.name, pattern: ex.pattern, role: 'accessoire', sets: 3, reps: '10', rest: 60, rir: 2, tempo: '2-0-1-0', note: '' };
    const days = program.days.map((d, i) => (i !== di ? d : { ...d, blocks: [...d.blocks, nb] }));
    onChange({ ...program, days, editedAt: new Date().toISOString() });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5">
        {program.days.map((d, i) => (
          <button key={d.id} type="button" onClick={() => setDayIdx(i)} aria-pressed={i === dayIdx}
            className={`shrink-0 h-10 px-3.5 rounded-full text-[13px] font-semibold ${i === dayIdx ? 'bg-lime text-ink' : 'bg-card text-soft'}`}>{d.name}</button>
        ))}
      </div>
      {day.blocks.map((b, bi) => {
        const ex = byId.get(b.exerciseId);
        return (
          <button key={b.uid} type="button" disabled={!editable} onClick={() => setEditing({ dayIdx, blockIdx: bi })}
            className="flex items-center gap-3 rounded-2xl bg-card2 border border-edge p-2.5 text-left active:scale-[0.99]">
            <div className="w-14 h-14 shrink-0 rounded-xl bg-white overflow-hidden flex items-center justify-center">
              {ex?.images?.[0] ? <img src={ex.images[0]} alt="" className="w-full h-full object-contain" loading="lazy" /> : <span className="text-[10px] text-[#5C6875]">{PATTERN_LABELS[b.pattern] || ''}</span>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold leading-snug">{b.name}</div>
              <div className="text-[12px] text-mute mt-0.5">{blockSummary(b)}{b.rir !== null && b.rir !== undefined ? ` · RIR ${b.rir}` : ''}</div>
              {b.note && <div className="text-[12px] text-[#9FE3F7] mt-0.5 truncate">{b.note}</div>}
            </div>
            {editable && <ChevronRight size={18} className="text-mute shrink-0" />}
          </button>
        );
      })}
      {editable && (
        <button type="button" onClick={() => setEditing({ dayIdx, add: true })}
          className="h-12 rounded-2xl border border-dashed border-[#3A4552] text-soft text-[14px] font-semibold flex items-center justify-center gap-2"><Plus size={16} /> Ajouter un exercice</button>
      )}

      {editing && !editing.add && (
        <BlockSheet
          block={program.days[editing.dayIdx].blocks[editing.blockIdx]}
          bank={bank} byId={byId} answers={answers}
          onClose={() => setEditing(null)}
          onSave={(patch) => { updateBlock(editing.dayIdx, editing.blockIdx, patch); setEditing(null); }}
          onRemove={() => { removeBlock(editing.dayIdx, editing.blockIdx); setEditing(null); }}
        />
      )}
      {editing?.add && (
        <Sheet open title="Ajouter un exercice" onClose={() => setEditing(null)}>
          <BankSearch bank={bank} answers={answers} onPick={(ex) => { addBlock(editing.dayIdx, ex); setEditing(null); }} />
        </Sheet>
      )}
    </div>
  );
}

function Stepper({ label, value, onChange, min = 1, max = 30 }) {
  return (
    <div className="rounded-2xl bg-ink p-3 flex flex-col gap-1.5">
      <span className="text-[12px] text-mute">{label}</span>
      <div className="flex items-center justify-between">
        <button type="button" aria-label={`${label} : moins`} onClick={() => onChange(Math.max(min, value - 1))} className="w-11 h-11 rounded-xl bg-line text-[22px]">−</button>
        <span className="font-display text-[24px] font-bold">{value}</span>
        <button type="button" aria-label={`${label} : plus`} onClick={() => onChange(Math.min(max, value + 1))} className="w-11 h-11 rounded-xl bg-line text-[22px]">+</button>
      </div>
    </div>
  );
}

export function BlockSheet({ block, bank, byId, answers, onClose, onSave, onRemove }) {
  const [draft, setDraft] = useState(block);
  const [mode, setMode] = useState('edit');
  const ex = byId.get(draft.exerciseId);
  const profile = useMemo(() => buildProfile(answers || {}), [answers]);
  const alts = useMemo(() => alternatives(bank, profile, ex, 8), [bank, profile, ex]);
  const tempo = (draft.tempo || '2-0-1-0').split('-');
  const repsNum = parseInt(draft.reps, 10);
  const swap = (x) => { setDraft({ ...draft, exerciseId: x.id, name: x.name, pattern: x.pattern }); setMode('edit'); };

  if (mode === 'search') {
    return (
      <Sheet open title="Remplacer par…" onClose={() => setMode('edit')}>
        <BankSearch bank={bank} answers={answers} initialPattern={ex?.pattern} onPick={swap} />
      </Sheet>
    );
  }

  return (
    <Sheet open title="Modifier l’exercice" onClose={onClose}>
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 shrink-0 rounded-xl bg-white overflow-hidden">{ex?.images?.[0] && <img src={ex.images[0]} alt="" className="w-full h-full object-contain" />}</div>
          <div className="min-w-0">
            <div className="font-display text-[18px] font-bold leading-snug">{draft.name}</div>
            <div className="text-[12px] text-mute">{(ex?.muscles || []).map((m) => MUSCLE_LABELS[m] || m).join(' · ')}</div>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-baseline mb-2"><span className="text-[13px] font-semibold text-soft">Remplacer par</span><span className="text-[11px] text-mute">mêmes muscles</span></div>
          <div className="grid grid-cols-2 gap-2">
            {alts.slice(0, 6).map((x) => <Chip key={x.id} onClick={() => swap(x)} className="text-[13px]">{x.name}</Chip>)}
          </div>
          <button type="button" onClick={() => setMode('search')} className="mt-2 h-11 text-lime text-[14px] font-semibold flex items-center gap-1.5"><Search size={16} /> Chercher dans toute la banque</button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Stepper label="Séries" value={draft.sets} onChange={(v) => setDraft({ ...draft, sets: v })} max={10} />
          {Number.isNaN(repsNum)
            ? <label className="rounded-2xl bg-ink p-3 flex flex-col gap-1.5"><span className="text-[12px] text-mute">Reps / durée</span><input value={draft.reps} onChange={(e) => setDraft({ ...draft, reps: e.target.value })} className="h-11 rounded-xl bg-line px-3 font-semibold" /></label>
            : <Stepper label="Reps" value={repsNum} onChange={(v) => setDraft({ ...draft, reps: String(v) })} max={50} />}
        </div>

        <div>
          <div className="text-[13px] font-semibold text-soft mb-2">Temps de récup</div>
          <div className="grid grid-cols-3 gap-1.5">
            {RESTS.map(([v, l]) => <Chip key={v} on={draft.rest === v} onClick={() => setDraft({ ...draft, rest: v })} className="text-center">{l}</Chip>)}
          </div>
        </div>

        <div>
          <div className="flex justify-between items-baseline mb-2"><span className="text-[13px] font-semibold text-soft">Tempo</span><span className="font-display font-bold text-cyan">{draft.tempo || 'libre'}</span></div>
          <div className="grid grid-cols-4 gap-1.5">
            {TEMPO_LABELS.map((l, k) => (
              <button key={l} type="button" aria-label={`${l} : ${tempo[k]} secondes, toucher pour changer`} onClick={() => {
                const t = [...tempo]; const cur = t[k] === 'X' ? -1 : Number(t[k] || 0);
                const next = cur >= 5 ? 'X' : String(cur + 1);
                t[k] = cur === -1 ? '0' : next; setDraft({ ...draft, tempo: t.join('-') });
              }} className="h-16 rounded-xl border border-edge bg-ink flex flex-col items-center justify-center">
                <span className="font-display text-[20px] font-bold">{tempo[k] ?? 0}{tempo[k] === 'X' ? '' : ' s'}</span>
                <span className="text-[10px] text-mute">{l}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-mute mt-1.5">Touche un chiffre pour le changer (0 à 5 s, X = explosif).</p>
        </div>

        <div>
          <div className="text-[13px] font-semibold text-soft mb-2">Reps en réserve (effort)</div>
          <div className="grid grid-cols-5 gap-1.5">
            {[[null, '—'], [0, 'Échec'], [1, '1'], [2, '2'], [3, '3']].map(([v, l]) => <Chip key={String(v)} on={draft.rir === v} onClick={() => setDraft({ ...draft, rir: v })} className="text-center px-1">{l}</Chip>)}
          </div>
        </div>

        <label className="block">
          <span className="text-[13px] font-semibold text-soft">Note pour la séance</span>
          <input value={draft.note || ''} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Ex. : descends lentement, genoux vers l’extérieur"
            className="mt-2 h-12 w-full rounded-xl border border-edge bg-ink px-3 text-[16px]" />
        </label>

        <p className="text-[12px] text-mute">Le changement s’applique aux 8 semaines du programme. La progression semaine par semaine se calcule toute seule.</p>
        <Primary onClick={() => onSave(draft)}>Enregistrer</Primary>
        <button type="button" onClick={onRemove} className="h-11 text-danger text-[14px] font-semibold flex items-center justify-center gap-1.5"><Trash2 size={16} /> Retirer de la séance</button>
      </div>
    </Sheet>
  );
}

const FILTERS = [['tous', 'Tous'], ['squat', 'Squat'], ['charniere', 'Charnière'], ['fente', 'Fentes'], ['poussee_h', 'Pousser'], ['tirage_h', 'Tirer'], ['tirage_v', 'Tractions'], ['poussee_v', 'Épaules'], ['gainage', 'Gainage'], ['isolation_bras', 'Bras'], ['cardio', 'Cardio'], ['mobilite', 'Mobilité'], ['perinee', 'Périnée'], ['pliometrie', 'Pliométrie']];

export function BankSearch({ bank, answers, onPick, initialPattern = 'tous', showAll = false }) {
  const [q, setQ] = useState('');
  const [pattern, setPattern] = useState(initialPattern || 'tous');
  const [onlyMine, setOnlyMine] = useState(!showAll);
  const [limit, setLimit] = useState(40);
  const profile = useMemo(() => buildProfile(answers || {}), [answers]);
  const results = useMemo(() => {
    const words = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
    return bank.filter((x) => {
      if (pattern !== 'tous' && x.pattern !== pattern && !(pattern === 'perinee' && x.tags.includes('perinee'))) return false;
      if (onlyMine && answers && !isAllowed(x, profile)) return false;
      if (!words.length) return true;
      const hay = `${x.name} ${x.nameEn || ''} ${(x.muscles || []).map((m) => MUSCLE_LABELS[m]).join(' ')}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      return words.every((w) => hay.includes(w));
    }).sort((a, b) => (b.images.length > 0) - (a.images.length > 0));
  }, [bank, q, pattern, onlyMine, profile, answers]);

  return (
    <div className="flex flex-col gap-3 pb-2">
      <label className="sr-only" htmlFor="bank-q">Chercher un exercice</label>
      <input id="bank-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(40); }} placeholder="Chercher : squat, wall ball, fessiers…"
        className="h-12 rounded-xl border border-edge bg-ink px-3.5 text-[16px]" />
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {FILTERS.map(([v, l]) => (
          <button key={v} type="button" onClick={() => setPattern(v)} aria-pressed={pattern === v}
            className={`shrink-0 h-9 px-3 rounded-full text-[12px] font-semibold ${pattern === v ? 'bg-lime text-ink' : 'bg-line text-soft'}`}>{l}</button>
        ))}
      </div>
      {answers && (
        <label className="flex items-center gap-2 text-[13px] text-soft">
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="w-5 h-5 accent-lime" />
          Seulement les exercices adaptés (matériel, douleurs, niveau)
        </label>
      )}
      <div className="text-[12px] text-mute">{results.length} exercice{results.length > 1 ? 's' : ''}</div>
      <div className="flex flex-col gap-1">
        {results.slice(0, limit).map((x) => (
          <button key={x.id} type="button" onClick={() => onPick(x)} className="flex items-center gap-3 py-1.5 text-left">
            <div className="w-12 h-12 shrink-0 rounded-xl bg-white overflow-hidden flex items-center justify-center">
              {x.images[0] ? <img src={x.images[0]} alt="" className="w-full h-full object-contain" loading="lazy" /> : <ArrowLeftRight size={14} className="text-[#9AA6B2]" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold leading-snug">{x.name}</div>
              <div className="text-[12px] text-mute truncate">{PATTERN_LABELS[x.pattern]} · {x.equipment.map((e) => EQUIPMENT_LABELS[e] || e).join(', ')}</div>
            </div>
          </button>
        ))}
      </div>
      {results.length > limit && <button type="button" onClick={() => setLimit(limit + 60)} className="h-11 rounded-xl bg-line text-[14px] font-semibold">Voir plus</button>}
    </div>
  );
}

export function ExerciseDetail({ ex, onClose }) {
  if (!ex) return null;
  return (
    <Sheet open title={ex.name} onClose={onClose}>
      <div className="flex flex-col gap-3 pb-2">
        <ExerciseMedia ex={ex} className="h-[240px]" />
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="lime">{PATTERN_LABELS[ex.pattern]}</Badge>
          {ex.muscles.map((m) => <Badge key={m}>{MUSCLE_LABELS[m] || m}</Badge>)}
          {ex.equipment.map((e) => <Badge key={e} tone="cyan">{EQUIPMENT_LABELS[e] || e}</Badge>)}
        </div>
        {ex.nameEn && ex.nameEn !== ex.name && <div className="text-[12px] text-mute">Nom anglais : {ex.nameEn}</div>}
        <ol className="list-decimal pl-5 flex flex-col gap-1.5 text-[14px] leading-relaxed text-soft">
          {ex.instructions.map((t, i) => <li key={i}>{t}</li>)}
        </ol>
        {ex.instructionsLang === 'en' && <p className="text-[12px] text-mute">Consignes en anglais pour l’instant (banque gratuite).</p>}
        <a href={youtubeUrl(ex)} target="_blank" rel="noreferrer" className="h-12 rounded-xl bg-line flex items-center justify-center gap-2 text-[14px] font-semibold"><ExternalLink size={16} /> Voir des vidéos sur YouTube</a>
        <p className="text-[11px] text-mute">Source : {ex.source} · {ex.license}</p>
      </div>
    </Sheet>
  );
}
