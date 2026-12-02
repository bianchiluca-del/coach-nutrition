import { useState } from 'react';
import { Award, ChevronDown, Flame, TrendingDown, TrendingUp } from 'lucide-react';
import { encouragement } from '../lib/adherence.js';

const TONE = {
  emerald: { stroke: '#5cffc8', fill: 'bg-emerald-50 text-emerald-800', dot: '#5cffc8' },
  teal: { stroke: '#38d9ff', fill: 'bg-teal-50 text-teal-800', dot: '#38d9ff' },
  amber: { stroke: '#ffc561', fill: 'bg-amber-50 text-amber-800', dot: '#ffc561' },
  rose: { stroke: '#ff5c8a', fill: 'bg-rose-50 text-rose-800', dot: '#ff5c8a' },
  slate: { stroke: '#93a0b0', fill: 'bg-stone-100 text-stone-600', dot: '#93a0b0' },
};

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const dayLetter = dateKey => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return DAY_LETTERS[new Date(y, m - 1, d).getDay()];
};

function ScoreRing({ score, tone }) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={score === null ? 'Pas encore de score' : `Score ${score} sur 100`}>
      <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="8" />
      <circle cx="44" cy="44" r={r} fill="none" stroke={TONE[tone]?.stroke || TONE.slate.stroke} strokeWidth="8" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)} transform="rotate(-90 44 44)" />
      <text x="44" y="44" textAnchor="middle" dominantBaseline="central" className="fill-stone-900" style={{ font: '800 22px "JetBrains Mono", ui-monospace, monospace' }}>{score === null ? '—' : score}</text>
    </svg>
  );
}

// Courbe des 14 derniers jours avec une bande « objectif » à 70+.
function AdherenceChart({ series }) {
  const width = 320;
  const height = 140;
  const pad = { top: 12, right: 10, bottom: 22, left: 26 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = index => pad.left + (series.length <= 1 ? innerW / 2 : (index / (series.length - 1)) * innerW);
  const y = score => pad.top + innerH - (score / 100) * innerH;
  // Segments continus (un jour sans données coupe la ligne).
  const segments = [];
  let current = [];
  series.forEach((day, index) => {
    if (day.score === null) { if (current.length) segments.push(current); current = []; return; }
    current.push([x(index), y(day.score)]);
  });
  if (current.length) segments.push(current);
  const path = points => points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Évolution de ton score sur 14 jours">
      <defs>
        <linearGradient id="ck-adh-line" x1="0" x2="1"><stop offset="0" stopColor="#a77bff" /><stop offset="1" stopColor="#5cffc8" /></linearGradient>
        <linearGradient id="ck-adh-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgba(92,255,200,.28)" /><stop offset="1" stopColor="rgba(92,255,200,0)" /></linearGradient>
      </defs>
      <rect x={pad.left} y={y(100)} width={innerW} height={y(70) - y(100)} fill="rgba(92,255,200,0.07)" />
      {[0, 50, 70, 100].map(tick => (
        <g key={tick}>
          <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={tick === 70 ? 'rgba(92,255,200,.45)' : 'rgba(255,255,255,.07)'} strokeDasharray={tick === 70 ? '4 3' : '0'} strokeWidth="1" />
          <text x={pad.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="central" style={{ font: '500 9px "JetBrains Mono", ui-monospace, monospace' }} fill="#6c7888">{tick}</text>
        </g>
      ))}
      {segments.map((points, index) => points.length > 1 && (
        <g key={index}>
          <path d={`${path(points)} L${points[points.length - 1][0]},${y(0)} L${points[0][0]},${y(0)} Z`} fill="url(#ck-adh-fill)" />
          <path d={path(points)} fill="none" stroke="url(#ck-adh-line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 4px rgba(92,255,200,.6))' }} />
        </g>
      ))}
      {series.map((day, index) => (
        <g key={day.dateKey}>
          {day.score !== null && <circle cx={x(index)} cy={y(day.score)} r={day.inProgress ? 4.5 : 3.5} fill={day.inProgress ? '#04060a' : TONE[day.level.tone].dot} stroke={day.inProgress ? '#38d9ff' : TONE[day.level.tone].dot} strokeWidth={day.inProgress ? 2 : 0} />}
          <text x={x(index)} y={height - 6} textAnchor="middle" style={{ font: `${day.inProgress ? 800 : 500} 9px "JetBrains Mono", ui-monospace, monospace` }} fill={day.inProgress ? '#eef3f8' : '#6c7888'}>{dayLetter(day.dateKey)}</text>
        </g>
      ))}
    </svg>
  );
}

export default function AdherencePanel({ history, title = 'Ton assiduité', loading = false, compact = false, showEncouragement = true }) {
  const [showHow, setShowHow] = useState(false);
  if (!history) return null;
  const today = history.series[history.series.length - 1];
  // Journée en cours pas encore réussie : ton neutre, jamais de rouge à midi.
  const pending = Boolean(today?.inProgress && today?.score !== null && today.score < 70);
  const tone = pending ? 'slate' : today?.level?.tone || 'slate';
  const headline = today?.score === null || today?.score === undefined ? 'Aujourd’hui' : pending ? 'Journée en cours' : today.level.label;
  return (
    <section className="ck-glow space-y-4 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <ScoreRing score={today?.score ?? null} tone={tone} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-400">{title}</p>
          <p className="font-display text-xl font-semibold leading-tight text-stone-900">{headline}</p>
          <p className="mt-0.5 text-xs text-stone-500">{today?.score === null || today?.score === undefined ? 'Pas encore de repas noté aujourd’hui.' : pending ? `${today.mealsFollowed}/${today.mealsPlanned} repas notés · le score monte à chaque repas` : `${today.mealsFollowed}/${today.mealsPlanned} repas suivis`}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-stone-50 px-2 py-2.5 text-center">
          <p className="text-lg font-extrabold tabular-nums text-stone-900">{history.weekAverage ?? '—'}</p>
          <p className="text-[10px] font-semibold text-stone-500">Moyenne 7 jours</p>
        </div>
        <div className="rounded-2xl bg-stone-50 px-2 py-2.5 text-center">
          <p className="flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums text-stone-900"><Flame size={16} className={history.streak > 0 ? 'text-orange-500' : 'text-stone-300'} />{history.streak}</p>
          <p className="text-[10px] font-semibold text-stone-500">Jours à 70+ d’affilée</p>
        </div>
        <div className="rounded-2xl bg-stone-50 px-2 py-2.5 text-center">
          <p className="flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums text-stone-900">
            {history.trend === null ? <><Award size={16} className="text-stone-400" />{history.bestScore ?? '—'}</> : <>{history.trend >= 0 ? <TrendingUp size={16} className="text-emerald-600" /> : <TrendingDown size={16} className="text-stone-400" />}{history.trend > 0 ? `+${history.trend}` : history.trend}</>}
          </p>
          <p className="text-[10px] font-semibold text-stone-500">{history.trend === null ? 'Meilleur score' : 'vs semaine passée'}</p>
        </div>
      </div>

      {!compact && (
        <div className="rounded-2xl border border-stone-100 px-1 pt-1">
          {loading ? <div className="h-[140px] animate-pulse rounded-xl bg-stone-50" /> : <AdherenceChart series={history.series} />}
          <p className="flex items-center gap-1.5 px-2 pb-2 text-[10px] font-medium text-stone-500"><span className="inline-block h-2.5 w-4 rounded-sm border border-emerald-300 bg-emerald-50 opacity-70" /> Zone objectif : 70 et plus · 14 derniers jours</p>
        </div>
      )}

      {showEncouragement && <p className="rounded-2xl bg-emerald-50 px-3.5 py-3 text-sm font-medium leading-relaxed text-emerald-900">{encouragement(history)}</p>}

      {!compact && (
        <div>
          <button type="button" onClick={() => setShowHow(value => !value)} className="flex min-h-10 w-full items-center justify-between text-xs font-semibold text-stone-500">
            Comment est calculé mon score ?
            <ChevronDown size={15} className={`transition-transform ${showHow ? 'rotate-180' : ''}`} />
          </button>
          {showHow && (
            <ul className="space-y-1.5 pb-1 text-xs leading-relaxed text-stone-600">
              <li><strong className="text-stone-900">45 points</strong> : les repas de ton plan réellement pris.</li>
              <li><strong className="text-stone-900">35 points</strong> : tes calories proches de ta cible (pleine note à ±7 %).</li>
              <li><strong className="text-stone-900">20 points</strong> : tes protéines atteintes (dès 90 % de la cible).</li>
              <li className="text-stone-500">Un jour sans rien de noté n’est pas compté : il n’apparaît simplement pas sur la courbe.</li>
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
