import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, ClipboardList, TrendingUp, Dumbbell, Users, LogOut } from 'lucide-react';
import { generateProgram } from './lib/engine.js';
import { requestAiProgram } from './lib/ai.js';
import { Sparkles } from 'lucide-react';
import { engineAnswers } from './lib/questions.js';
import { loadLocal, saveLocal, loadCloud, saveCloud, newest, accessContext, supabase } from './lib/storage.js';
import Bilan from './components/Bilan.jsx';
import Session from './components/Session.jsx';
import { Ready, Today, ProgramTab, Progress, BankTab, CoachTab } from './components/Screens.jsx';
import { Screen, Primary } from './components/ui.jsx';
import { checkBetaInvite, rememberPendingInvite, forgetPendingInvite, pendingInvite, redeemBetaInvite } from '../../src/lib/betaAccess.js';
import { passwordValidationMessage } from '../../src/lib/passwordPolicy.js';

const inviteFromUrl = () => (new URLSearchParams(window.location.search).get('code') || '').trim().toUpperCase();

function useBank() {
  const [bank, setBank] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('./data/exercises.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => setBank(d.exercises))
      .catch((e) => setError(e.message));
  }, []);
  return { bank, error };
}

function Login({ onLocal }) {
  const urlCode = inviteFromUrl();
  const [mode, setMode] = useState(urlCode ? 'signup' : 'login');
  const [code, setCode] = useState(urlCode);
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  return (
    <Screen>
      <form className="safe-top px-6 py-6 flex-1 flex flex-col justify-center gap-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(''); setInfo('');
        try {
          if (signup) {
            const policy = passwordValidationMessage(password);
            if (policy) throw new Error(policy);
            if (!firstName.trim()) throw new Error('Écris ton prénom pour que ton coach te reconnaisse.');
            if (!(await checkBetaInvite(code))) throw new Error('Ce code d’invitation est invalide, expiré ou déjà utilisé.');
            rememberPendingInvite(code);
            const { data, error: err } = await supabase.auth.signUp({
              email: email.trim(), password,
              options: { emailRedirectTo: window.location.origin + window.location.pathname, data: { first_name: firstName.trim() } },
            });
            if (err) { forgetPendingInvite(); throw err; }
            if (data?.user?.identities?.length === 0) throw new Error('Cette adresse a déjà un compte : connecte-toi avec ton mot de passe.');
            setInfo(data?.session ? 'Compte créé. Connexion…' : 'Compte créé ! Confirme ton adresse dans le courriel reçu, puis reviens te connecter ici.');
          } else {
            const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
            if (err) throw new Error('Courriel ou mot de passe incorrect.');
          }
        } catch (err) {
          setError(err.message || 'Une erreur est survenue.');
        } finally {
          setBusy(false);
        }
      }}>
        <div>
          <div className="text-[12px] font-semibold tracking-wider uppercase text-lime">Coach Sport</div>
          <h1 className="font-display text-[30px] font-bold leading-tight mt-1">{signup ? 'Ton coach t’invite' : 'Ton coach sportif, dans ta poche'}</h1>
          <p className="text-[14px] text-mute mt-2">{signup ? 'Crée ton compte en 30 secondes, puis fais ton bilan : ton programme se crée tout seul.' : 'Connecte-toi avec ton compte Coach Nutrition : c’est le même.'}</p>
        </div>
        {signup && (
          <>
            <label className="block"><span className="text-[13px] text-soft">Code d’invitation</span>
              <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="mt-1.5 h-12 w-full rounded-xl border border-edge bg-card px-3.5 font-semibold tracking-wider" /></label>
            <label className="block"><span className="text-[13px] text-soft">Prénom</span>
              <input autoComplete="given-name" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-edge bg-card px-3.5" /></label>
          </>
        )}
        <label className="block"><span className="text-[13px] text-soft">Courriel</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-edge bg-card px-3.5" /></label>
        <label className="block"><span className="text-[13px] text-soft">Mot de passe{signup ? ' (12 caractères, majuscule, chiffre et symbole)' : ''}</span>
          <input type="password" autoComplete={signup ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-edge bg-card px-3.5" /></label>
        {error && <p className="text-danger text-[13px]">{error}</p>}
        {info && <p className="text-lime text-[13px]">{info}</p>}
        <Primary type="submit" disabled={busy}>{busy ? 'Un instant…' : signup ? 'Créer mon compte' : 'Me connecter'}</Primary>
        <button type="button" onClick={() => { setMode(signup ? 'login' : 'signup'); setError(''); setInfo(''); }} className="text-center text-[14px] text-lime font-semibold h-11">
          {signup ? 'J’ai déjà un compte : me connecter' : 'J’ai un code d’invitation : créer mon compte'}
        </button>
        <button type="button" onClick={onLocal} className="text-center text-[13px] text-mute h-11">Essayer sans compte (données sur ce téléphone seulement)</button>
      </form>
    </Screen>
  );
}

const TABS = [
  { id: 'today', label: 'Aujourd’hui', Icon: Home },
  { id: 'program', label: 'Programme', Icon: ClipboardList },
  { id: 'progress', label: 'Progrès', Icon: TrendingUp },
  { id: 'bank', label: 'Exercices', Icon: Dumbbell },
];

export default function App() {
  const { bank, error: bankError } = useBank();
  const byId = useMemo(() => new Map((bank || []).map((x) => [x.id, x])), [bank]);
  const [session, setSession] = useState(undefined);
  const [localMode, setLocalMode] = useState(() => localStorage.getItem('coach-sport:local-mode') === '1');
  const [state, setState] = useState(null);
  const [isCoach, setIsCoach] = useState(false);
  const [tab, setTab] = useState('today');
  const [view, setView] = useState(null); // 'ready' | { session: day }
  const [syncError, setSyncError] = useState('');
  const userId = session?.user?.id || null;
  const saveTimer = useRef(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Chargement de l'état : local, puis le plus récent entre local et cloud.
  useEffect(() => {
    if (session === undefined) return;
    if (!session && !localMode) { setState(null); return; }
    const local = loadLocal(userId);
    setState(local);
    if (session) {
      const code = pendingInvite();
      if (code) redeemBetaInvite(code).catch(() => forgetPendingInvite());
      loadCloud().then((cloud) => setState((cur) => newest(cur || local, cloud))).catch(() => setSyncError('Synchro en attente (base Supabase pas encore prête).'));
      accessContext().then((ctx) => setIsCoach(Boolean(ctx.is_coach)));
    }
  }, [session, localMode, userId]);

  const update = useCallback((patch) => {
    setState((cur) => {
      const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch), updatedAt: new Date().toISOString() };
      saveLocal(userId, next);
      if (userId) {
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => saveCloud(next).then(() => setSyncError('')).catch(() => setSyncError('Synchro en attente (base Supabase pas encore prête).')), 800);
      }
      return next;
    });
  }, [userId]);

  if (session === undefined || (!bank && !bankError)) return <Screen><div className="m-auto text-mute">Chargement…</div></Screen>;
  if (bankError) return <Screen><div className="m-auto px-6 text-center text-danger">La banque d’exercices n’a pas pu être chargée ({bankError}). Vérifie ta connexion.</div></Screen>;
  if (!session && !localMode) return <Login onLocal={() => { localStorage.setItem('coach-sport:local-mode', '1'); setLocalMode(true); }} />;
  if (!state) return <Screen><div className="m-auto text-mute">Chargement…</div></Screen>;

  // Programme : moteur de règles (sûr, instantané) puis composition par l'IA si connecté.
  const buildProgram = async () => {
    const answers = engineAnswers(state.answers);
    let program = generateProgram(bank, answers, { seed: Date.now() });
    if (!session) return { ...program, aiError: 'connecte-toi pour que l\u2019IA compose ton programme' };
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('session expirée');
      const { program: aiProgram, applied } = await requestAiProgram({ bank, answers, program, accessToken: token });
      return applied ? aiProgram : { ...program, aiError: 'réponse de l\u2019IA inutilisable' };
    } catch (e) {
      return { ...program, aiError: e.message || 'IA indisponible' };
    }
  };

  const createProgram = async () => {
    setView('generating');
    window.scrollTo(0, 0);
    const program = await buildProgram();
    update({ program, startedAt: new Date().toISOString() });
    setView('ready');
  };

  if (view === 'generating') {
    return (
      <Screen>
        <div className="m-auto px-8 text-center flex flex-col items-center gap-4">
          <Sparkles size={40} className="text-lime animate-pulse" />
          <h1 className="font-display text-[24px] font-bold">L’IA compose ton programme…</h1>
          <p className="text-[14px] text-mute">Elle lit ton bilan et choisit tes exercices parmi ceux qui sont sûrs pour toi. Ça prend 20 à 60 secondes.</p>
        </div>
      </Screen>
    );
  }

  if (!state.program || view === 'bilan') {
    return (
      <Bilan answers={state.answers} blocIndex={state.blocIndex || 0}
        onChange={(answers) => update({ answers })}
        onIndex={(blocIndex) => { update({ blocIndex }); window.scrollTo(0, 0); }}
        onFinish={createProgram} />
    );
  }
  if (view === 'ready') return <Ready program={state.program} onStart={() => setView(null)} onRedo={() => { update({ blocIndex: 0 }); setView('bilan'); }} />;
  if (view?.session) {
    return (
      <Session day={view.session} week={Math.min(8, Math.max(1, Math.floor((Date.now() - Date.parse(state.startedAt || Date.now())) / 604800000) + 1))}
        byId={byId} logs={state.logs}
        onExit={() => setView(null)}
        onFinish={(log) => { update((cur) => ({ logs: [...(cur.logs || []), log] })); setView(null); setTab('today'); }} />
    );
  }

  const tabs = isCoach ? [...TABS, { id: 'coach', label: 'Clients', Icon: Users }] : TABS;
  const name = session?.user?.user_metadata?.first_name || session?.user?.user_metadata?.name || '';

  return (
    <Screen>
      <div className="safe-top" />
      {syncError && <div className="mx-5 mb-2 rounded-xl bg-card px-3 py-2 text-[12px] text-mute">{syncError}</div>}
      <main className="flex-1 pb-24">
        {tab === 'today' && <Today state={state} byId={byId} userLabel={name} isCoach={isCoach}
          onSelfValidate={() => update((cur) => ({ program: { ...cur.program, status: 'actif', validatedAt: new Date().toISOString() } }))}
          onStartSession={(day) => setView({ session: day })} onOpenProgress={() => setTab('progress')} />}
        {tab === 'program' && <ProgramTab state={state} bank={bank} byId={byId} onProgram={(program) => update({ program })}
          onRegenerate={async () => { setView('generating'); const program = await buildProgram(); update({ program }); setView(null); setTab('program'); }} />}
        {tab === 'progress' && <Progress state={state} />}
        {tab === 'bank' && <BankTab bank={bank} answers={engineAnswers(state.answers)} />}
        {tab === 'coach' && isCoach && <CoachTab bank={bank} byId={byId} session={session} />}
        <div className="px-5 pb-4 flex flex-col gap-2">
          <button type="button" onClick={() => { update({ blocIndex: 0 }); setView('bilan'); }} className="h-11 text-[13px] text-mute underline underline-offset-2">Refaire mon bilan</button>
          {session
            ? <button type="button" onClick={() => supabase.auth.signOut()} className="h-11 text-[13px] text-mute flex items-center justify-center gap-1.5"><LogOut size={14} /> Me déconnecter</button>
            : <button type="button" onClick={() => { localStorage.removeItem('coach-sport:local-mode'); setLocalMode(false); }} className="h-11 text-[13px] text-mute">Me connecter pour sauvegarder en ligne</button>}
        </div>
      </main>
      <nav className="fixed bottom-0 inset-x-0 z-30 grid bg-bar border-t border-[#1C2630] pt-2 safe-bottom" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} type="button" onClick={() => { setTab(id); window.scrollTo(0, 0); }} aria-current={tab === id ? 'page' : undefined}
            className={`flex flex-col items-center gap-1 min-h-[44px] text-[11px] ${tab === id ? 'text-lime font-semibold' : 'text-[#8A96A3]'}`}>
            <Icon size={22} /> {label}
          </button>
        ))}
      </nav>
    </Screen>
  );
}
