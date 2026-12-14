import React, { useEffect, useMemo, useState } from 'react';
import { Play, Sparkles, ShieldAlert, AlertTriangle, RefreshCw, Users, ChevronRight, Check } from 'lucide-react';
import { e1rm, fmtKg, progressSeries, generateProgram, estimateMinutes } from '../lib/engine.js';
import { weekPlan, nextSession, programWeek, formatDateFr, sessionForDate, trainingDays, WEEKDAYS_LONG } from '../lib/schedule.js';
import { engineAnswers } from '../lib/questions.js';
import { coachClients, coachClientState, coachSaveProgram, supabase } from '../lib/storage.js';
import { requestAiProgram } from '../lib/ai.js';
import { createBetaInvite } from '../../../src/lib/betaAccess.js';
import { Screen, TopBar, Primary, Secondary, Card, Badge } from './ui.jsx';
import ProgramEditor, { BankSearch, ExerciseDetail, blockSummary } from './ProgramEditor.jsx';

const LEVEL_FR = { debutant: 'débutant', intermediaire: 'intermédiaire', avance: 'avancé' };

export function TriageBanner({ triage, status }) {
  if (!triage || triage.level === 'vert') return null;
  const red = triage.level === 'rouge';
  return (
    <div className={`rounded-2xl px-4 py-3 text-[13px] leading-relaxed flex gap-3 ${red ? 'bg-dangerbg text-[#FFC9C9]' : 'bg-warnbg text-[#FFD2B0]'}`}>
      {red ? <ShieldAlert size={20} className="shrink-0 mt-0.5" /> : <AlertTriangle size={20} className="shrink-0 mt-0.5" />}
      <div>
        <div className="font-semibold mb-0.5">
          {red ? 'Ton coach doit te parler avant ta première séance.' : status === 'actif' ? 'Ton coach a validé ton programme.' : 'Ton coach vérifie ton programme avant que tu commences.'}
        </div>
        <ul className="list-disc pl-4">{triage.reasons.slice(0, 4).map((r) => <li key={r}>{r}</li>)}</ul>
        {red && <div className="mt-1">Si tu as une douleur à la poitrine ou un malaise, consulte un médecin rapidement.</div>}
      </div>
    </div>
  );
}

export function Ready({ program, onStart, onRedo }) {
  const exCount = new Set(program.days.flatMap((d) => d.blocks.map((b) => b.exerciseId))).size;
  const mins = program.days.length ? Math.round(program.days.reduce((s, d) => s + estimateMinutes(d.blocks), 0) / program.days.length) : 0;
  return (
    <Screen>
      <div className="safe-top px-5 flex flex-col gap-4 flex-1">
        <div className="flex items-center gap-2 text-[12px] font-semibold tracking-wider uppercase text-lime"><Sparkles size={16} /> {program.ai ? 'Composé pour toi par l’IA' : 'Calculé pour toi'}</div>
        <h1 className="font-display text-[30px] font-bold leading-tight">{program.status === 'bloque' ? 'Ton bilan est envoyé' : 'Ton programme est prêt'}</h1>
        <TriageBanner triage={program.triage} status={program.status} />
        {program.ai?.coachNote && <div className="rounded-2xl bg-limebg text-[#DDF7A0] px-4 py-3 text-[14px] leading-relaxed">{program.ai.coachNote}</div>}
        {program.aiError && <div className="rounded-2xl bg-card px-4 py-3 text-[12px] text-mute">Programme calculé par le moteur de règles (IA : {program.aiError}). Il respecte toutes tes réponses.</div>}
        <Card className="flex flex-col gap-3">
          <div className="font-display text-[20px] font-bold">{program.weeks} semaines · niveau {LEVEL_FR[program.level] || program.level}</div>
          <div className="grid grid-cols-3 gap-2">
            <Stat value={program.days.length} label="séances / sem." />
            <Stat value={`≈ ${mins}`} label="min par séance" />
            <Stat value={exCount} label="exercices" />
          </div>
          <div className="flex flex-wrap gap-1.5">{program.days.map((d) => <Badge key={d.id}>{d.name}</Badge>)}</div>
        </Card>
        <div className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold text-soft">Pourquoi ce programme</h2>
          {program.reasons.map((r) => (
            <div key={r} className="flex gap-2.5 text-[14px] leading-relaxed"><span className="w-2 h-2 mt-2 shrink-0 rounded-full bg-lime" /><span>{r}</span></div>
          ))}
        </div>
      </div>
      <div className="px-5 pt-3 safe-bottom flex flex-col gap-2">
        {program.status === 'actif' && <Primary onClick={onStart}>Voir ma première séance</Primary>}
        {program.status !== 'actif' && <Primary onClick={onStart}>D’accord</Primary>}
        <button type="button" onClick={onRedo} className="h-11 text-[14px] text-mute">Modifier mes réponses</button>
      </div>
    </Screen>
  );
}

function Stat({ value, label }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-display text-[20px] font-bold">{value}</span>
      <span className="text-[11px] text-mute">{label}</span>
    </div>
  );
}

export function Today({ state, byId, onStartSession, onOpenProgress, userLabel, isCoach, onSelfValidate }) {
  const { program, answers, logs } = state;
  const today = new Date();
  const week = programWeek(state.startedAt, today);
  const plan = weekPlan(program, answers, logs, today);
  const todaySession = sessionForDate(program, answers, today);
  const doneToday = logs.some((l) => l.date === plan.find((p) => p.isToday)?.key && l.finished);
  const next = nextSession(program, answers, today);
  const shown = todaySession && !doneToday ? todaySession : next?.session;
  const month = today.toISOString().slice(0, 7);
  const monthSessions = logs.filter((l) => l.finished && l.date.startsWith(month)).length;
  const planned = plan.filter((p) => p.session).length;
  const locked = program.status !== 'actif';

  const best = useMemo(() => {
    const principal = program.days[0]?.blocks[0];
    if (!principal) return null;
    const series = progressSeries(logs, principal.exerciseId);
    if (!series.length) return { name: principal.name, value: null };
    return { name: principal.name, value: series[series.length - 1].value, delta: series.length > 1 ? series[series.length - 1].value - series[0].value : 0 };
  }, [program, logs]);

  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
      <div className="flex justify-between items-center">
        <div>
          <div className="text-[13px] text-mute first-letter:uppercase">{formatDateFr(today)}</div>
          <h1 className="font-display text-[28px] font-bold">Salut{userLabel ? ` ${userLabel}` : ''}</h1>
        </div>
        <Badge tone="lime">Semaine {Math.min(week, 8)} / 8</Badge>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {plan.map((p) => (
          <div key={p.key} className={`flex flex-col items-center gap-1.5 py-2 rounded-xl ${p.isToday ? 'bg-lime text-ink' : 'bg-card'}`}>
            <span className={`text-[11px] ${p.isToday ? 'font-semibold' : 'text-mute'}`}>{p.label.slice(0, 1)}</span>
            <span className="text-[14px] font-semibold">{p.dayNum}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${p.done ? (p.isToday ? 'bg-ink' : 'bg-lime') : p.session ? (p.isToday ? 'bg-ink/50' : 'bg-[#3A4552]') : 'bg-transparent'}`} />
          </div>
        ))}
      </div>

      {locked && <TriageBanner triage={program.triage} status={program.status} />}
      {locked && isCoach && program.status === 'a_valider' && (
        <button type="button" onClick={onSelfValidate} className="h-12 rounded-2xl border border-lime text-lime font-semibold text-[15px]">
          Je suis coach : valider ce programme
        </button>
      )}

      {week > 8 && (
        <div className="rounded-2xl bg-cyanbg text-[#9FE3F7] p-4 text-[14px]">Bravo, ton cycle de 8 semaines est terminé. Refais ton bilan pour un nouveau programme.</div>
      )}

      {shown && (
        <Card className="flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <span className="text-[12px] font-semibold tracking-wider uppercase text-lime">{todaySession && !doneToday ? 'Séance du jour' : doneToday ? 'Bien joué ! Prochaine séance' : 'Prochaine séance'}</span>
            {(!todaySession || doneToday) && next && <span className="text-[12px] text-mute">{next.inDays === 0 ? 'aujourd’hui' : next.inDays === 1 ? 'demain' : WEEKDAYS_LONG[next.date.getDay()]}</span>}
          </div>
          <div className="font-display text-[24px] font-bold leading-tight">{shown.name}</div>
          <div className="text-[13px] text-mute -mt-2">{shown.blocks.length} exercices · ≈ {estimateMinutes(shown.blocks)} min avec l’échauffement</div>
          <div className="flex flex-col gap-2 text-[14px] text-soft">
            {shown.blocks.slice(0, 4).map((b) => (
              <div key={b.uid} className="flex justify-between gap-3"><span className="truncate">{b.name}</span><span className="text-mute shrink-0">{b.sets} × {b.reps}</span></div>
            ))}
            {shown.blocks.length > 4 && <div className="text-[13px] text-mute">+ {shown.blocks.length - 4} autres</div>}
          </div>
          <Primary disabled={locked} onClick={() => onStartSession(shown)}><Play size={18} fill="#0B0F14" /> {todaySession && !doneToday ? 'Commencer la séance' : 'Faire cette séance maintenant'}</Primary>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onOpenProgress} className="rounded-2xl bg-card p-3.5 text-left flex flex-col gap-1">
          <span className="text-[12px] text-mute truncate">{best?.name ? `${best.name} · max estimé` : 'Max estimé'}</span>
          <span className="font-display text-[22px] font-bold">{best?.value ? `${fmtKg(best.value)} kg` : '—'}</span>
          <span className="text-[12px] text-lime">{best?.delta ? `+${fmtKg(best.delta)} kg depuis le début` : 'Note tes charges en séance'}</span>
        </button>
        <div className="rounded-2xl bg-card p-3.5 flex flex-col gap-1">
          <span className="text-[12px] text-mute">Séances ce mois</span>
          <span className="font-display text-[22px] font-bold">{monthSessions}</span>
          <span className="text-[12px] text-cyan">{planned} prévues cette semaine</span>
        </div>
      </div>
    </div>
  );
}

export function ProgramTab({ state, bank, byId, onProgram, onRegenerate }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
      <div>
        <h1 className="font-display text-[26px] font-bold">Mon programme</h1>
        <p className="text-[13px] text-mute">Touche un exercice pour le remplacer, changer les séries, la récup ou le tempo. Jours : {trainingDays(state.answers).map((d) => WEEKDAYS_LONG[d]).join(', ')}.</p>
      </div>
      <ProgramEditor program={state.program} onChange={onProgram} bank={bank} byId={byId} answers={engineAnswers(state.answers)} />
      <div className="pt-2 flex flex-col gap-2">
        {!confirm
          ? <Secondary onClick={() => setConfirm(true)}><span className="flex items-center justify-center gap-2"><RefreshCw size={16} /> Générer d’autres exercices</span></Secondary>
          : (
            <div className="rounded-2xl bg-card p-3.5 flex flex-col gap-2 text-[14px]">
              <span>L’IA garde tes réponses mais choisit d’autres exercices. Tes modifications seront remplacées.</span>
              <div className="flex gap-2"><Secondary className="flex-1" onClick={() => setConfirm(false)}>Annuler</Secondary><Primary className="flex-1" onClick={() => { setConfirm(false); onRegenerate(); }}>Générer</Primary></div>
            </div>
          )}
      </div>
    </div>
  );
}

function LineChart({ series }) {
  if (series.length < 2) return <div className="h-[120px] flex items-center justify-center text-[13px] text-mute text-center px-6">La courbe apparaît après 2 séances avec des charges notées.</div>;
  const w = 340, h = 120, pad = 8;
  const vals = series.map((s) => s.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const pts = series.map((s, i) => [pad + (i * (w - 2 * pad)) / (series.length - 1), h - pad - ((s.value - min) / span) * (h - 2 * pad)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[120px]" role="img" aria-label={`Progression de ${fmtKg(vals[0])} à ${fmtKg(vals[vals.length - 1])} kg`}>
      {[0.25, 0.6, 0.95].map((f) => <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="#1E2935" />)}
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#C8F031" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="5" fill="#C8F031" />
    </svg>
  );
}

export function Progress({ state }) {
  const { program, logs, answers } = state;
  const mains = useMemo(() => {
    const seen = new Map();
    for (const d of program.days) for (const b of d.blocks) if (b.role === 'principal' || b.role === 'secondaire') seen.set(b.exerciseId, b.name);
    return [...seen.entries()];
  }, [program]);
  const [sel, setSel] = useState(mains[0]?.[0]);
  const series = progressSeries(logs, sel);
  const records = useMemo(() => {
    const best = new Map();
    for (const l of logs) for (const e of l.entries || []) for (const s of e.sets) {
      if (!s.done || !Number(s.kg)) continue;
      const v = e1rm(s.kg, s.reps);
      if (!best.has(e.exerciseId) || best.get(e.exerciseId).v < v) best.set(e.exerciseId, { v, kg: s.kg, reps: s.reps });
    }
    return mains.filter(([id]) => best.has(id)).map(([id, name]) => ({ name, ...best.get(id) }));
  }, [logs, mains]);
  const t = answers.tests || {};
  const finished = logs.filter((l) => l.finished);

  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
      <h1 className="font-display text-[28px] font-bold">Mes progrès</h1>
      <Card className="flex flex-col gap-2.5">
        <label className="sr-only" htmlFor="prog-ex">Exercice</label>
        <select id="prog-ex" value={sel} onChange={(e) => setSel(e.target.value)} className="h-11 rounded-xl bg-ink border border-edge px-3 text-[15px]">
          {mains.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <div className="flex justify-between items-end">
          <div>
            <div className="text-[12px] text-mute">Max estimé (1 rep)</div>
            <div className="font-display text-[28px] font-bold">{series.length ? `${fmtKg(series[series.length - 1].value)} kg` : '—'}</div>
          </div>
          {series.length > 1 && <span className="text-[13px] font-semibold text-lime">{series[series.length - 1].value - series[0].value >= 0 ? '+' : ''}{fmtKg(series[series.length - 1].value - series[0].value)} kg</span>}
        </div>
        <LineChart series={series} />
      </Card>

      <div className="flex flex-col gap-2">
        <h2 className="text-[15px] font-semibold text-soft">Records</h2>
        {records.length ? records.map((r) => (
          <div key={r.name} className="flex justify-between items-center rounded-2xl bg-card px-3.5 py-3"><span className="text-[14px]">{r.name}</span><span className="font-semibold">{fmtKg(Number(r.kg))} kg × {r.reps}</span></div>
        )) : <p className="text-[13px] text-mute">Tes records s’afficheront ici dès ta première séance.</p>}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-[15px] font-semibold text-soft">Tests de départ</h2>
        <div className="grid grid-cols-3 gap-2">
          {[['Pompes', t.pompes, ''], ['Planche', t.planche, ' s'], ['Chaise', t.chaise, ' s'], ['Équilibre', t.equilibre, ' s'], ['Cardio', t.cardio, ' m']].map(([l, v, u]) => (
            <div key={l} className="rounded-2xl bg-card p-3 flex flex-col gap-1"><span className="text-[11px] text-mute">{l}</span><span className="font-bold">{v ? `${v}${u}` : '—'}</span></div>
          ))}
        </div>
        <p className="text-[12px] text-mute">Tu refais ces tests en semaine 8 pour mesurer tes progrès.</p>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-[15px] font-semibold text-soft">Historique</h2>
        {finished.length ? finished.slice(-10).reverse().map((l, i) => (
          <div key={i} className="flex justify-between rounded-2xl bg-card px-3.5 py-3 text-[14px]"><span>{l.dayName}</span><span className="text-mute">{l.date} · {Math.round((l.duration || 0) / 60)} min</span></div>
        )) : <p className="text-[13px] text-mute">Aucune séance terminée pour l’instant.</p>}
      </div>
    </div>
  );
}

export function BankTab({ bank, answers }) {
  const [ex, setEx] = useState(null);
  return (
    <div className="flex flex-col gap-3 px-5 pt-2 pb-6">
      <div>
        <h1 className="font-display text-[26px] font-bold">Banque d’exercices</h1>
        <p className="text-[13px] text-mute">{bank.length} exercices gratuits (free-exercise-db, wger et le module Coach Sport).</p>
      </div>
      <BankSearch bank={bank} answers={answers} onPick={setEx} showAll />
      {ex && <ExerciseDetail ex={ex} onClose={() => setEx(null)} />}
    </div>
  );
}

// Inviter un ami ou un prospect : crée un code (places bêta partagées avec Coach Nutrition)
// et un lien qui ouvre directement la création de compte dans Coach Sport.
function InviteCard() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const link = invite ? `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(invite.code)}` : '';
  const message = invite ? `Salut ${invite.label} ! Je t’invite sur Coach Sport, mon appli de coaching. Crée ton compte ici, fais ton bilan (12 min) et ton programme se crée tout seul : ${link}` : '';
  return (
    <Card className="flex flex-col gap-3">
      <div className="font-semibold text-[15px]">Inviter un ami ou un prospect</div>
      {!invite ? (
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError('');
          try { setInvite(await createBetaInvite(name.trim() || null)); setName(''); }
          catch (err) { setError(/30 places/.test(err.message || '') ? 'Les 30 places sont prises. Supprime une invitation inutilisée dans Coach Nutrition.' : (err.message || 'Erreur')); }
          finally { setBusy(false); }
        }}>
          <label className="sr-only" htmlFor="invite-name">Prénom de la personne</label>
          <input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Prénom (ex. Marc)" className="flex-1 min-w-0 h-12 rounded-xl border border-edge bg-ink px-3.5" />
          <button type="submit" disabled={busy} className="h-12 px-4 rounded-xl bg-lime text-ink font-bold disabled:opacity-40">{busy ? '…' : 'Créer'}</button>
        </form>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="text-[13px] text-soft">Invitation pour <span className="font-semibold text-[#F2F5F7]">{invite.label}</span>. Code : <span className="font-display font-bold text-lime tracking-wider">{invite.code}</span></div>
          <div className="text-[12px] text-mute break-all">{link}</div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={async () => {
              if (navigator.share) { try { await navigator.share({ title: 'Coach Sport', text: message }); } catch { /* annulé */ } }
              else window.open(`sms:?&body=${encodeURIComponent(message)}`);
            }} className="h-12 rounded-xl bg-lime text-ink font-bold">Envoyer</button>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setCopied(false); } }} className="h-12 rounded-xl bg-line font-semibold">{copied ? 'Copié !' : 'Copier le message'}</button>
          </div>
          <button type="button" onClick={() => { setInvite(null); setCopied(false); }} className="text-[13px] text-mute h-10">Inviter quelqu’un d’autre</button>
        </div>
      )}
      {error && <p className="text-danger text-[13px]">{error}</p>}
      <p className="text-[11px] text-mute">Le lien est valable pour une seule personne. Elle apparaît dans ta liste dès qu’elle a fait son bilan.</p>
    </Card>
  );
}

const STATUS = { actif: ['Actif', 'lime'], a_valider: ['À valider', 'warn'], bloque: ['À appeler', 'danger'] };

export function CoachTab({ bank, byId, session }) {
  const [clients, setClients] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { id, label, state }
  const [saving, setSaving] = useState(false);

  const load = () => coachClients().then(setClients).catch((e) => setError(e.message || 'Erreur'));
  useEffect(() => { load(); }, []);

  if (open) {
    const st = open.state || {};
    const prog = st.program;
    return (
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <TopBar title={open.label} subtitle="Dossier client" onBack={() => { setOpen(null); load(); }} />
        {!prog && <p className="text-[14px] text-mute">Ce client n’a pas encore fini son bilan.</p>}
        {prog && (
          <>
            <TriageBanner triage={prog.triage} status={prog.status} />
            <Card className="flex flex-col gap-1.5 text-[13px] text-soft">
              {prog.reasons.map((r) => <div key={r}>• {r}</div>)}
            </Card>
            <ProgramEditor program={prog} bank={bank} byId={byId} answers={engineAnswers(st.answers || {})}
              onChange={(p) => setOpen({ ...open, state: { ...st, program: p } })} />
            <Primary disabled={saving} onClick={async () => {
              setSaving(true);
              try {
                await coachSaveProgram(open.id, { ...prog, status: prog.status === 'bloque' ? 'bloque' : 'actif', validatedAt: new Date().toISOString() });
                setOpen(null); load();
              } catch (e) { setError(e.message || 'Erreur'); } finally { setSaving(false); }
            }}><Check size={18} /> {prog.status === 'actif' ? 'Enregistrer les modifications' : 'Valider et envoyer le programme'}</Primary>
            {prog.status === 'bloque' && <p className="text-[12px] text-mute">Programme bloqué (signal rouge) : appelle le client. Pour le débloquer, il refait son bilan après avis médical.</p>}
            <Secondary onClick={async () => {
              setSaving(true);
              const answers = engineAnswers(st.answers || {});
              let fresh = generateProgram(bank, answers, { seed: Date.now() });
              try {
                const { data } = await supabase.auth.getSession();
                const res = await requestAiProgram({ bank, answers, program: fresh, accessToken: data.session?.access_token });
                if (res.applied) fresh = res.program;
              } catch (e) { setError(`IA : ${e.message}. Programme calculé par le moteur.`); }
              setOpen({ ...open, state: { ...st, program: { ...fresh, status: prog.status } } });
              setSaving(false);
            }}><span className="flex items-center justify-center gap-2"><RefreshCw size={16} /> {saving ? 'L’IA compose…' : 'Recomposer avec l’IA'}</span></Secondary>
          </>
        )}
        {error && <p className="text-danger text-[13px]">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
      <div className="flex items-center gap-2"><Users size={22} className="text-lime" /><h1 className="font-display text-[26px] font-bold">Mes clients</h1></div>
      <InviteCard />
      {error && <p className="text-danger text-[13px]">Impossible de charger les clients : {error}. As-tu exécuté la migration Supabase de Coach Sport ?</p>}
      {clients === null && !error && <p className="text-mute text-[14px]">Chargement…</p>}
      {clients?.length === 0 && (
        <p className="text-[14px] text-mute leading-relaxed">Aucun client pour l’instant. Invite un ami ou un prospect ci-dessus : dès qu’il a fait son bilan, il apparaît ici avec son prénom et son courriel.</p>
      )}
      {(clients || []).map((c) => {
        const [label, tone] = STATUS[c.status] || ['Bilan en cours', 'mute'];
        return (
          <button key={c.client_id} type="button" onClick={async () => {
            try { setOpen({ id: c.client_id, label: c.label, state: await coachClientState(c.client_id) }); } catch (e) { setError(e.message); }
          }} className="flex items-center gap-3 rounded-2xl bg-card p-3.5 text-left">
            <div className="w-10 h-10 rounded-full bg-[#2A3440] flex items-center justify-center font-bold text-[13px]">{(c.label || '?').slice(0, 2).toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold truncate">{c.label}</div>
              {c.email && <div className="text-[12px] text-soft truncate">{c.email}{c.invite_label && c.invite_label !== c.label ? ` · code « ${c.invite_label} »` : ''}</div>}
              <div className="text-[12px] text-mute">{c.sessions || 0} séance{c.sessions > 1 ? 's' : ''} · mis à jour {c.updated_at ? new Date(c.updated_at).toLocaleDateString('fr-CA') : '—'}</div>
            </div>
            <Badge tone={tone}>{label}</Badge>
            <ChevronRight size={18} className="text-mute" />
          </button>
        );
      })}
    </div>
  );
}

export { blockSummary };
