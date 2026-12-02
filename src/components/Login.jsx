import { useState } from 'react';
import { LogIn, UserPlus, Mail, Lock, RotateCcw, ShieldCheck, AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { checkBetaInvite, forgetPendingInvite, rememberPendingInvite } from '../lib/betaAccess';
import { passwordValidationMessage } from '../lib/passwordPolicy';
import { resolveAuthRedirectUrl } from '../lib/authRedirect';
import { frenchAuthError } from '../lib/authErrors';

export default function Login() {
  const authRedirectUrl = resolveAuthRedirectUrl({
    href: window.location.href,
    baseUrl: import.meta.env.BASE_URL,
  });
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const clearFeedback = () => setFeedback({ type: '', text: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearFeedback();
    setLoading(true);

    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authRedirectUrl,
        });

        if (error) throw error;

        setFeedback({
          type: 'success',
          text: 'Consulte ta boîte mail pour réinitialiser ton mot de passe.',
        });
        setPassword('');
        return;
      }

      if (mode === 'signup') {
        const policyError = passwordValidationMessage(password);
        if (policyError) throw new Error(policyError);
        const inviteIsValid = await checkBetaInvite(inviteCode);
        if (!inviteIsValid) throw new Error('Ce code bêta est invalide, expiré ou déjà utilisé.');

        // Code mémorisé AVANT la création : si le compte est actif tout de suite,
        // la connexion automatique l'active sans rien redemander.
        rememberPendingInvite(inviteCode);
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: authRedirectUrl },
        });

        if (error) { forgetPendingInvite(); throw error; }

        if (data?.user?.identities?.length === 0) {
          setFeedback({
            type: 'error',
            text: 'Cette adresse est déjà utilisée. Connecte-toi avec ton mot de passe.',
          });
          return;
        }

        setFeedback({
          type: 'success',
          text: data?.session
            ? 'Compte créé. Connexion en cours…'
            : 'Compte créé. Confirme ton adresse e-mail : ton code bêta sera activé à la première connexion.',
        });
        setPassword('');
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      setFeedback({
        type: 'success',
        text: 'Connexion réussie.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: frenchAuthError(error),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 px-4 pt-6 pb-8 safe-bottom">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-md flex-col justify-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-600">
              <ShieldCheck size={22} />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-violet-500">Coach Nutrition</p>
              <h1 className="text-xl font-bold text-slate-900">Accès sécurisé</h1>
            </div>
          </div>

          <p className="mb-4 text-sm text-slate-600">
            Connecte-toi ou crée ton compte pour garder tes données synchronisées.
          </p>

          <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1">
            {[
              { key: 'login', label: 'Connexion', icon: LogIn },
              { key: 'signup', label: 'Créer', icon: UserPlus },
              { key: 'reset', label: 'Mot de passe', icon: RotateCcw },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => { setMode(key); clearFeedback(); }}
                className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition active:scale-[0.98] ${
                  mode === key ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500'
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block text-sm text-slate-700">
              <span className="mb-1.5 flex items-center gap-1.5 font-medium">
                <Mail size={14} className="text-violet-500" /> Email
              </span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-[16px] text-slate-900 outline-none ring-0 transition focus:border-violet-300 focus:bg-white focus:ring-2 focus:ring-violet-100 touch-manipulation"
                placeholder="toi@exemple.com"
              />
            </label>

            {mode !== 'reset' && (
              <label className="block text-sm text-slate-700">
                <span className="mb-1.5 flex items-center gap-1.5 font-medium">
                  <Lock size={14} className="text-violet-500" /> Mot de passe
                </span>
                <input
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === 'signup' ? 12 : undefined}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-[16px] text-slate-900 outline-none transition focus:border-violet-300 focus:bg-white focus:ring-2 focus:ring-violet-100 touch-manipulation"
                  placeholder={mode === 'signup' ? '12 caractères, majuscule, chiffre et symbole' : 'Ton mot de passe'}
                />
              </label>
            )}

            {mode === 'signup' && (
              <label className="block text-sm text-slate-700">
                <span className="mb-1.5 flex items-center gap-1.5 font-medium">
                  <KeyRound size={14} className="text-violet-500" /> Code d’invitation bêta
                </span>
                <input
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  required
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-[16px] font-bold uppercase tracking-wider text-slate-900 outline-none transition focus:border-violet-300 focus:bg-white focus:ring-2 focus:ring-violet-100 touch-manipulation"
                  placeholder="CN-XXXX-XXXX-XXXXXX"
                />
              </label>
            )}

            {feedback.text && (
              <div className={`rounded-2xl border px-3 py-3 text-sm ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}>
                <div className="flex items-start gap-2">
                  {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{feedback.text}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-violet-300"
            >
              {loading ? 'Patientez…' : mode === 'login' ? 'Se connecter' : mode === 'signup' ? 'Créer un compte' : 'Envoyer le lien'}
            </button>
          </form>

          <div className="mt-4 space-y-2 text-sm text-slate-500">
            {mode !== 'reset' && (
              <button
                type="button"
                onClick={() => { setMode('reset'); clearFeedback(); }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left font-medium text-slate-600 transition active:bg-slate-50"
              >
                Mot de passe oublié ?
              </button>
            )}
            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => { setMode('login'); clearFeedback(); }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left font-medium text-slate-600 transition active:bg-slate-50"
              >
                Retour à la connexion
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
