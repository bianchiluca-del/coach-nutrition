import { useEffect, useState } from 'react';
import { Check, ChevronRight, Flame, Lock, Shield, Sparkles, Trophy, X } from 'lucide-react';
import Mascot from './Mascot.jsx';
import { LEVELS_PER_WORLD, WORLDS, XP_RULES, streakMessage } from '../lib/progression.js';

const LAST_LEVEL_KEY = 'coach-nutrition:journey-last-level';
const CELEBRATED_KEY = 'coach-nutrition:journey-full-day';
export const HIDE_JOURNEY_KEY = 'coach-nutrition:journey-hidden';

const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ } };

const MINT = '#5cffc8';

function moodFor(progression) {
  if (!progression?.todayDone) return progression?.streak > 0 ? 'idle' : 'sleepy';
  return 'happy';
}

function QuestChip({ quest }) {
  return (
    <li className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[12px] font-semibold ${quest.done ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-stone-200 bg-stone-50 text-stone-600'}`}>
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${quest.done ? 'bg-emerald-500 text-white' : 'border-2 border-stone-300'}`}>
        {quest.done && <Check size={12} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 leading-tight">{quest.label}{quest.goal && !quest.done ? ` · ${quest.progress}/${quest.goal}` : ''}</span>
    </li>
  );
}

// Message neutre quand les apports notés sont nettement sous le plan plusieurs jours.
export function LowIntakeNote({ className = 'mb-3 rounded-2xl border border-sky-200' }) {
  return (
    <div className={`bg-sky-50 px-3 py-3 text-[12.5px] leading-relaxed text-sky-900 ${className}`} role="note">
      <p className="font-bold">Pépine a remarqué quelque chose</p>
      <p className="mt-0.5">Ces derniers jours, tu as noté nettement moins que ton plan. Si c’est un oubli de saisie, pas de souci. Sinon, sache que manger moins ne fait pas progresser plus vite : ton plan est calculé pour ta santé et ton énergie. Parles-en à ton coach, il est là pour ajuster avec toi.</p>
    </div>
  );
}

// Carte compacte en haut du Journal.
export function JourneyCard({ progression, onOpen, lowIntake = false }) {
  if (!progression) return null;
  const { level, streak, jokers, today } = progression;
  const doneCount = today.quests.filter(quest => quest.done).length;
  return (
    <section data-tour="journey" className="mb-3 mt-3 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm" aria-label="Ton parcours du jour">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 p-3 text-left active:bg-stone-50">
        <div className="relative shrink-0">
          <Mascot stage={level.world.stage} mood={moodFor(progression)} size={48} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`inline-flex items-center gap-1 text-sm font-bold ${progression.todayDone ? 'text-orange-500' : 'text-stone-500'}`}>
              <Flame size={16} className={progression.todayDone ? 'fill-orange-400 text-orange-500' : ''} /> {streak} jour{streak > 1 ? 's' : ''}
            </span>
            <span className="text-[12px] font-semibold text-stone-500">Niveau {level.level} · {level.world.name}</span>
            {jokers > 0 && <span className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-sky-700"><Shield size={13} /> {jokers}</span>}
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            <div className="h-full rounded-full" style={{ width: `${Math.round(level.progress * 100)}%`, background: `linear-gradient(90deg, ${MINT}, #38d9ff)` }} />
          </div>
          <p className="mt-1 text-[11px] text-stone-500">{streakMessage(progression)}</p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-stone-400" />
      </button>
      {lowIntake && <LowIntakeNote className="border-t border-stone-100" />}
      <div className="border-t border-stone-100 px-3 pb-3 pt-2">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Quêtes du jour</p>
          <span className="font-mono text-[11px] text-stone-500">{doneCount}/3</span>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-3">
          {today.quests.map(quest => <QuestChip key={quest.id} quest={quest} />)}
        </ul>
      </div>
    </section>
  );
}

// Écran complet : le chemin de Pépine, les badges et les règles.
export function JourneySheet({ progression, open, onClose, hidden, onToggleHidden }) {
  if (!open || !progression) return null;
  const { level, streak, bestStreak, jokers, nextJokerIn, badges, lastDays, totalXp } = progression;
  const stations = Array.from({ length: LEVELS_PER_WORLD }, (_, index) => {
    const levelNumber = level.worldIndex * LEVELS_PER_WORLD + index + 1;
    return { levelNumber, state: levelNumber < level.level ? 'done' : levelNumber === level.level ? 'current' : 'locked' };
  });
  const nextWorld = WORLDS[level.worldIndex + 1];
  const dayLetter = key => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'narrow' });
  };

  return (
    <div className="fixed inset-0 z-[97] flex items-end justify-center bg-stone-950/60 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="journey-title">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Monde {level.worldIndex + 1} · {level.world.name}</p>
            <h2 id="journey-title" className="mt-1 text-2xl font-bold text-stone-900">Le parcours de Pépine</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-stone-400"><X size={20} /></button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-stone-50 p-3"><Flame size={18} className="mx-auto text-orange-500" /><p className="mt-1 text-lg font-bold text-stone-900">{streak}</p><p className="text-[11px] text-stone-500">série (record {bestStreak})</p></div>
          <div className="rounded-2xl bg-stone-50 p-3"><Sparkles size={18} className="mx-auto text-emerald-500" /><p className="mt-1 text-lg font-bold text-stone-900">{totalXp}</p><p className="text-[11px] text-stone-500">XP gagnés</p></div>
          <div className="rounded-2xl bg-stone-50 p-3"><Shield size={18} className="mx-auto text-sky-500" /><p className="mt-1 text-lg font-bold text-stone-900">{jokers}/2</p><p className="text-[11px] text-stone-500">{nextJokerIn ? `prochain dans ${nextJokerIn} j` : 'jokers pleins'}</p></div>
        </div>

        {/* Les 7 derniers jours */}
        <div className="mt-4 flex justify-between gap-1">
          {lastDays.map(day => (
            <div key={day.dateKey} className="flex flex-1 flex-col items-center gap-1">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${day.state === 'active' ? 'bg-orange-400 text-white' : day.state === 'joker' ? 'bg-sky-50 text-sky-700' : day.state === 'pending' ? 'border-2 border-dashed border-stone-300 text-stone-400' : 'bg-stone-100 text-stone-400'}`}>
                {day.state === 'active' ? <Flame size={15} /> : day.state === 'joker' ? <Shield size={14} /> : '·'}
              </span>
              <span className="text-[10px] uppercase text-stone-400">{dayLetter(day.dateKey)}</span>
            </div>
          ))}
        </div>

        {/* Le chemin */}
        <div className="relative mt-5 rounded-3xl border border-stone-200 bg-stone-50 px-4 py-5">
          <div className="flex flex-col gap-5">
            {stations.map((station, index) => {
              const offset = ['0%', '30%', '0%', '-30%', '0%'][index];
              const isCurrent = station.state === 'current';
              return (
                <div key={station.levelNumber} className="flex justify-center" style={{ transform: `translateX(${offset})` }}>
                  <div className="relative flex flex-col items-center">
                    {isCurrent && (
                      <div className="mb-1"><Mascot stage={level.world.stage} mood={moodFor(progression)} size={56} bounce /></div>
                    )}
                    <div className="relative">
                      {isCurrent && (
                        <svg width="68" height="68" viewBox="0 0 68 68" className="absolute -left-[6px] -top-[6px]" aria-hidden="true">
                          <circle cx="34" cy="34" r="31" fill="none" stroke="rgba(120,130,140,0.25)" strokeWidth="5" />
                          <circle cx="34" cy="34" r="31" fill="none" stroke={MINT} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 31}`} strokeDashoffset={`${2 * Math.PI * 31 * (1 - level.progress)}`} transform="rotate(-90 34 34)" />
                        </svg>
                      )}
                      <span className={`relative flex h-14 w-14 items-center justify-center rounded-full text-base font-bold ${station.state === 'done' ? 'text-[#00140d]' : station.state === 'current' ? 'bg-white text-stone-900 border-2 border-stone-200' : 'bg-stone-200 text-stone-400'}`} style={station.state === 'done' ? { background: `linear-gradient(135deg, ${MINT}, #38d9ff)` } : undefined}>
                        {station.state === 'done' ? <Check size={22} strokeWidth={3} /> : station.state === 'locked' ? <Lock size={18} /> : station.levelNumber}
                      </span>
                    </div>
                    <span className="mt-1 text-[11px] font-semibold text-stone-500">Niv. {station.levelNumber}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-center text-xs text-stone-500">
            {level.xpForLevel - level.xpInLevel} XP avant le niveau {level.level + 1}
            {nextWorld && level.station === LEVELS_PER_WORLD ? ` · prochain monde : ${nextWorld.name}` : ''}
          </p>
        </div>

        {/* Badges de série */}
        <h3 className="mt-5 text-sm font-bold text-stone-900">Badges de régularité</h3>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {badges.map(badge => (
            <div key={badge.id} className={`rounded-2xl border p-2.5 text-center ${badge.earned ? 'border-amber-200 bg-amber-50' : 'border-stone-200 bg-stone-50 opacity-60'}`}>
              <Trophy size={18} className={`mx-auto ${badge.earned ? 'text-amber-500' : 'text-stone-400'}`} />
              <p className="mt-1 text-[12px] font-bold text-stone-900">{badge.title}</p>
              <p className="text-[10px] text-stone-500">{badge.label}</p>
            </div>
          ))}
        </div>

        {/* Règles du jeu */}
        <details className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
          <summary className="cursor-pointer font-bold text-stone-900">Comment ça marche ?</summary>
          <ul className="mt-3 space-y-1.5 text-[13px] leading-relaxed">
            <li>🔥 <strong>Série</strong> : un jour compte dès que tu coches un aliment ou notes ta pesée. Pas besoin d’une journée parfaite.</li>
            <li>🛡️ <strong>Jokers</strong> : 1 joker tous les 7 jours actifs (2 au maximum). Un oubli utilise un joker au lieu de casser ta série.</li>
            <li>✨ <strong>XP</strong> : +{XP_RULES.dayActive} pour la journée, +{XP_RULES.perMeal} par repas suivi, +{XP_RULES.goodScore} si ton score atteint 70 (+{XP_RULES.greatScore} dès 85), +{XP_RULES.weighIn} par pesée, +{XP_RULES.fullDay} si les 3 quêtes sont faites.</li>
            <li>🌱 <strong>Pépine</strong> avance d’une étape à chaque niveau et change d’allure à chaque monde.</li>
            <li>⚖️ Manger moins que ton plan ne fait <strong>jamais</strong> gagner plus de points : le score récompense le fait de suivre ton plan, dans les deux sens.</li>
          </ul>
        </details>

        <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-stone-200 p-4 text-sm text-stone-700">
          <span>Afficher le parcours dans le Journal</span>
          <input type="checkbox" checked={!hidden} onChange={event => onToggleHidden(!event.target.checked)} className="h-5 w-5 accent-emerald-500" />
        </label>

        <button type="button" onClick={onClose} className="mt-4 min-h-12 w-full rounded-2xl bg-stone-900 text-base font-bold text-white active:bg-stone-800">Continuer</button>
      </div>
    </div>
  );
}

// Fête discrète : nouveau niveau ou journée complète. Une seule fois par événement.
export function JourneyCelebration({ progression, todayKey, blocked = false }) {
  const [event, setEvent] = useState(null);
  const level = progression?.level?.level;
  const fullDay = Boolean(progression?.today?.quests?.every(quest => quest.done));

  useEffect(() => {
    if (!progression || blocked || event) return;
    const lastLevel = Number(read(LAST_LEVEL_KEY) || 0);
    if (!lastLevel) { write(LAST_LEVEL_KEY, String(level)); return; } // premier passage : pas de fête rétroactive
    if (level > lastLevel) {
      write(LAST_LEVEL_KEY, String(level));
      setEvent({ type: 'level', level, world: progression.level.world, stage: progression.level.world.stage });
      return;
    }
    if (fullDay && read(CELEBRATED_KEY) !== todayKey) {
      write(CELEBRATED_KEY, todayKey);
      setEvent({ type: 'fullDay', stage: progression.level.world.stage });
    }
  }, [progression, level, fullDay, todayKey, blocked, event]);

  if (!event) return null;
  const isLevel = event.type === 'level';
  return (
    <div className="fixed inset-0 z-[98] flex items-center justify-center bg-stone-950/60 p-5" role="dialog" aria-modal="true" aria-labelledby="celebration-title" onClick={() => setEvent(null)}>
      <div className="pepin-pop w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl" onClick={eventClick => eventClick.stopPropagation()}>
        <div className="flex justify-center"><Mascot stage={event.stage} mood="happy" size={90} bounce /></div>
        <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-600">{isLevel ? 'Niveau supérieur' : 'Journée complète'}</p>
        <h2 id="celebration-title" className="mt-1 text-2xl font-bold text-stone-900">{isLevel ? `Niveau ${event.level} !` : '3 quêtes sur 3'}</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          {isLevel ? `Pépine avance sur le chemin « ${event.world.name} ». Ta régularité paie.` : `Bonus de ${XP_RULES.fullDay} XP. Reviens demain, Pépine t’attend.`}
        </p>
        <button type="button" onClick={() => setEvent(null)} className="mt-5 min-h-12 w-full rounded-2xl bg-stone-900 font-bold text-white">Super</button>
      </div>
    </div>
  );
}
