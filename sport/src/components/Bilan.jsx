import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { visibleBlocks, getPath, setPath, ZONES } from '../lib/questions.js';
import { WEEKDAYS } from '../lib/schedule.js';
import { Screen, Primary, Chip, Secondary } from './ui.jsx';

export default function Bilan({ answers, blocIndex, onChange, onIndex, onFinish }) {
  const [view, setView] = useState(blocIndex > 0 ? 'bloc' : 'overview');
  const blocks = visibleBlocks(answers);
  const i = Math.min(blocIndex, blocks.length - 1);
  const block = blocks[i];

  if (view === 'overview') {
    return (
      <Screen>
        <div className="safe-top px-5 flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold tracking-wider uppercase text-lime">Bilan de départ</span>
          <h1 className="font-display text-[26px] font-bold leading-tight">Ton bilan, en {blocks.length} étapes</h1>
          <p className="text-[13px] text-mute leading-relaxed">≈ 12 min. Tu peux t’arrêter et reprendre plus tard. Chaque réponse change ton programme.</p>
        </div>
        <div className="flex-1 px-5 py-4 flex flex-col gap-2">
          {blocks.map((b, k) => {
            const done = k < blocIndex, next = k === blocIndex;
            return (
              <button key={b.id} type="button" onClick={() => { onIndex(k); setView('bloc'); }}
                className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left min-h-[60px] ${next ? 'border-lime bg-card2' : 'border-line bg-card'}`}>
                <span className={`w-[30px] h-[30px] shrink-0 rounded-full flex items-center justify-center font-display text-[13px] font-bold ${done ? 'bg-lime text-ink' : next ? 'bg-limebg text-lime' : 'bg-line text-mute'}`}>
                  {done ? <Check size={16} strokeWidth={3} /> : k + 1}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold">{b.title}</span>
                  <span className="block text-[12px] text-mute leading-snug">{b.intro}</span>
                </span>
                <span className="text-[11px] text-mute whitespace-nowrap">{b.time}</span>
              </button>
            );
          })}
        </div>
        <div className="px-5 pt-2 safe-bottom border-t border-line bg-ink sticky bottom-0">
          <p className="text-center text-[12px] text-mute mb-2">{Math.min(blocIndex, blocks.length)} sur {blocks.length} étapes faites</p>
          {blocIndex >= blocks.length
            ? <Primary onClick={onFinish}>Créer mon programme</Primary>
            : <Primary onClick={() => setView('bloc')}>{blocIndex ? 'Continuer' : 'Commencer'} : {blocks[Math.min(blocIndex, blocks.length - 1)].title}</Primary>}
        </div>
      </Screen>
    );
  }

  const visibleQs = block.questions.filter((q) => !q.show || q.show(answers));
  const set = (path, value) => onChange(setPath(answers, path, value));
  const isLast = i === blocks.length - 1;

  return (
    <Screen>
      <div className="safe-top px-5 flex flex-col gap-2">
        <div className="flex justify-between text-[12px] text-mute">
          <button type="button" onClick={() => setView('overview')} className="underline underline-offset-2">Toutes les étapes</button>
          <span>Étape {i + 1} sur {blocks.length}</span>
        </div>
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${blocks.length}, minmax(0, 1fr))` }}>
          {blocks.map((b, k) => <span key={b.id} className={`h-[5px] rounded ${k <= i ? 'bg-lime' : 'bg-line'}`} />)}
        </div>
      </div>
      <div className="flex-1 px-5 py-4 flex flex-col gap-5">
        <div>
          <h1 className="font-display text-[25px] font-bold leading-tight">{block.title}</h1>
          <p className="text-[13px] text-mute leading-relaxed mt-1">{block.intro}</p>
        </div>
        {visibleQs.map((q) => <Question key={q.path} q={q} value={getPath(answers, q.path)} onChange={(v) => set(q.path, v)} />)}
      </div>
      <div className="px-5 pt-2.5 safe-bottom border-t border-line flex gap-2.5 bg-ink sticky bottom-0">
        <Secondary className="w-24" onClick={() => (i === 0 ? setView('overview') : onIndex(i - 1))}>Retour</Secondary>
        <Primary className="flex-1" onClick={() => {
          window.scrollTo(0, 0);
          if (isLast) { onIndex(blocks.length); onFinish(); } else onIndex(i + 1);
        }}>{isLast ? 'Créer mon programme' : 'Suivant'}</Primary>
      </div>
    </Screen>
  );
}

function Label({ q }) {
  return (
    <div className="flex justify-between items-baseline gap-2 mb-2">
      <span className="text-[14px] font-semibold text-soft leading-snug">{q.label}</span>
      {q.max && <span className="text-[11px] text-mute whitespace-nowrap">{q.max} max</span>}
    </div>
  );
}

function Question({ q, value, onChange }) {
  switch (q.type) {
    case 'single':
      return (
        <div><Label q={q} />
          <div className="grid grid-cols-2 gap-2">
            {q.options.map(([v, l]) => <Chip key={String(v)} on={value === v} onClick={() => onChange(v)} className={q.options.length <= 2 || l.length > 22 ? '' : ''}>{l}</Chip>)}
          </div>
        </div>
      );
    case 'multi': {
      const cur = Array.isArray(value) ? value : [];
      const exclusive = ['aucune', 'aucun', 'jamais', 'rien'];
      const toggle = (v) => {
        if (exclusive.includes(v)) return onChange(cur.includes(v) ? [] : [v]);
        let next = cur.filter((x) => !exclusive.includes(x));
        next = next.includes(v) ? next.filter((x) => x !== v) : [...next, v];
        if (q.max && next.length > q.max) next = next.slice(next.length - q.max);
        onChange(next);
      };
      return (
        <div><Label q={q} />
          <div className="grid grid-cols-2 gap-2">
            {q.options.map(([v, l]) => <Chip key={v} on={cur.includes(v)} onClick={() => toggle(v)}>{l}</Chip>)}
          </div>
        </div>
      );
    }
    case 'number':
      return (
        <label className="block"><Label q={q} />
          <div className="flex items-center gap-2">
            <input type="number" inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
              className="h-12 w-32 rounded-xl border border-edge bg-card px-3 text-[16px] font-semibold" />
            {q.unit && <span className="text-mute text-[14px]">{q.unit}</span>}
          </div>
        </label>
      );
    case 'slider': {
      const v = value ?? q.default ?? q.min;
      return (
        <label className="block"><Label q={q} />
          <div className="flex items-center gap-3">
            <input type="range" min={q.min} max={q.max} step={q.step} value={v} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 h-10" />
            <span className="font-display text-[20px] font-bold w-14 text-right">{String(v).replace('.', ',')}{q.unit ? ` ${q.unit}` : ''}</span>
          </div>
          {q.ends && <div className="flex justify-between text-[11px] text-mute -mt-1"><span>{q.ends[0]}</span><span>{q.ends[1]}</span></div>}
        </label>
      );
    }
    case 'text':
      return (
        <label className="block"><Label q={q} />
          <input type="text" value={value ?? ''} placeholder={q.placeholder} onChange={(e) => onChange(e.target.value)}
            className="h-12 w-full rounded-xl border border-edge bg-card px-3 text-[16px]" />
        </label>
      );
    case 'date':
      return (
        <label className="block"><Label q={q} />
          <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)}
            className="h-12 w-full rounded-xl border border-edge bg-card px-3 text-[16px]" />
        </label>
      );
    case 'days': {
      const cur = Array.isArray(value) ? value : [];
      const order = [1, 2, 3, 4, 5, 6, 0];
      return (
        <div><Label q={q} />
          <div className="grid grid-cols-7 gap-1.5">
            {order.map((d) => (
              <button key={d} type="button" aria-pressed={cur.includes(d)} onClick={() => onChange(cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d])}
                className={`h-12 rounded-xl border text-[13px] font-semibold ${cur.includes(d) ? 'border-lime bg-limebg text-lime' : 'border-line bg-card'}`}>{WEEKDAYS[d]}</button>
            ))}
          </div>
          <p className="text-[12px] text-mute mt-2">{cur.length} séance{cur.length > 1 ? 's' : ''} par semaine</p>
        </div>
      );
    }
    case 'mastery': {
      const cur = value || {};
      const levels = [['jamais', 'Jamais fait'], ['connais', 'Je connais'], ['maitrise', 'Je maîtrise']];
      return (
        <div><Label q={q} />
          <div className="flex flex-col gap-2">
            {q.items.map(([k, l]) => (
              <div key={k} className="rounded-2xl bg-card p-3">
                <div className="text-[14px] font-semibold mb-2">{l}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {levels.map(([v, t]) => (
                    <button key={v} type="button" aria-pressed={cur[k] === v} onClick={() => onChange({ ...cur, [k]: v })}
                      className={`h-11 rounded-xl border text-[12px] font-semibold ${cur[k] === v ? 'border-lime bg-limebg text-lime' : 'border-line bg-ink'}`}>{t}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case 'pains':
      return <Pains value={value} onChange={onChange} />;
    case 'list':
      return <ListField q={q} value={value} onChange={onChange} />;
    default:
      return null;
  }
}

function Pains({ value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const find = (zone) => list.find((p) => p.zone === zone);
  const toggleZone = (zone) => onChange(find(zone) ? list.filter((p) => p.zone !== zone) : [...list, { zone, intensite: 3, depuis: '2s3m', quand: ['effort'], mouvements: [] }]);
  const update = (zone, patch) => onChange(list.map((p) => (p.zone === zone ? { ...p, ...patch } : p)));
  const toggleIn = (zone, key, v) => {
    const cur = find(zone)[key] || [];
    update(zone, { [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  return (
    <div>
      <div className="text-[14px] font-semibold text-soft mb-2">Où as-tu mal en ce moment ? (aucune zone = pas de douleur)</div>
      <div className="grid grid-cols-3 gap-1.5">
        {ZONES.map((z) => (
          <button key={z} type="button" aria-pressed={Boolean(find(z))} onClick={() => toggleZone(z)}
            className={`min-h-[48px] rounded-xl border text-[12px] font-semibold px-1.5 ${find(z) ? 'border-warn bg-warnbg text-warn' : 'border-line bg-card'}`}>{z}</button>
        ))}
      </div>
      {list.map((p) => (
        <div key={p.zone} className="mt-3 rounded-2xl bg-card border border-[#4A2E1C] p-3.5 flex flex-col gap-3">
          <div className="font-semibold">{p.zone}</div>
          <label className="block">
            <div className="flex justify-between text-[13px] text-soft"><span>Intensité</span><span className="font-display font-bold text-[18px]">{p.intensite}/10</span></div>
            <input type="range" min="0" max="10" value={p.intensite} onChange={(e) => update(p.zone, { intensite: Number(e.target.value) })} className="w-full h-10" />
          </label>
          <div>
            <div className="text-[13px] text-soft mb-1.5">Depuis quand ?</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[['lt2s', '< 2 sem.'], ['2s3m', '2 sem. – 3 mois'], ['gt3m', '> 3 mois']].map(([v, l]) => (
                <button key={v} type="button" aria-pressed={p.depuis === v} onClick={() => update(p.zone, { depuis: v })}
                  className={`h-11 rounded-xl border text-[12px] font-semibold ${p.depuis === v ? 'border-lime bg-limebg text-lime' : 'border-line bg-ink'}`}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[13px] text-soft mb-1.5">Quand ça fait mal ?</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[['effort', 'À l’effort'], ['apres', 'Après'], ['repos', 'Au repos'], ['nuit', 'La nuit'], ['matin', 'Le matin']].map(([v, l]) => (
                <button key={v} type="button" aria-pressed={(p.quand || []).includes(v)} onClick={() => toggleIn(p.zone, 'quand', v)}
                  className={`h-11 rounded-xl border text-[12px] font-semibold ${(p.quand || []).includes(v) ? 'border-lime bg-limebg text-lime' : 'border-line bg-ink'}`}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[13px] text-soft mb-1.5">Quels mouvements font mal ?</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[['accroupir', 'S’accroupir'], ['escaliers', 'Escaliers'], ['bras', 'Lever le bras'], ['pencher', 'Se pencher'], ['courir', 'Courir'], ['sauter', 'Sauter'], ['porter', 'Porter']].map(([v, l]) => (
                <button key={v} type="button" aria-pressed={(p.mouvements || []).includes(v)} onClick={() => toggleIn(p.zone, 'mouvements', v)}
                  className={`h-11 rounded-xl border text-[12px] font-semibold ${(p.mouvements || []).includes(v) ? 'border-lime bg-limebg text-lime' : 'border-line bg-ink'}`}>{l}</button>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ListField({ q, value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const empty = Object.fromEntries(q.fields.map(([k]) => [k, '']));
  return (
    <div>
      <div className="text-[14px] font-semibold text-soft mb-2">{q.label}</div>
      <div className="flex flex-col gap-2">
        {list.map((row, idx) => (
          <div key={idx} className="rounded-2xl bg-card p-3 flex flex-col gap-2">
            {q.fields.map(([k, l]) => (
              <input key={k} type={k === 'annee' ? 'number' : 'text'} inputMode={k === 'annee' ? 'numeric' : undefined} placeholder={l} value={row[k] ?? ''}
                onChange={(e) => onChange(list.map((r, j) => (j === idx ? { ...r, [k]: e.target.value } : r)))}
                className="h-11 rounded-xl border border-edge bg-ink px-3 text-[16px]" aria-label={l} />
            ))}
            <button type="button" onClick={() => onChange(list.filter((_, j) => j !== idx))} className="self-end text-[13px] text-danger flex items-center gap-1 h-10 px-2"><Trash2 size={14} /> Retirer</button>
          </div>
        ))}
        <button type="button" onClick={() => onChange([...list, empty])} className="h-11 rounded-xl border border-dashed border-[#3A4552] text-[14px] text-soft flex items-center justify-center gap-2"><Plus size={16} /> Ajouter</button>
      </div>
    </div>
  );
}
