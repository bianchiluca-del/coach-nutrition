import { useEffect, useState } from 'react';
import { Bell, BellOff, Loader2, PlusSquare, Send, Share } from 'lucide-react';
import Mascot from './Mascot.jsx';
import { DEFAULT_REMINDERS, disableReminders, enableReminders, loadReminderSettings, pushAvailability, saveReminderSettings, sendTestReminder } from '../lib/pushReminders';

const PROMPT_KEY = 'coach-nutrition:reminders-prompt-dismissed';

function IosInstallSteps() {
  return (
    <ol className="mt-3 space-y-2 text-[13px] text-slate-700">
      <li className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5"><span className="font-black text-violet-600">1</span> Dans Safari, touche <Share size={16} className="shrink-0 text-sky-600" aria-label="Partager" /> en bas de l’écran.</li>
      <li className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5"><span className="font-black text-violet-600">2</span> Choisis <PlusSquare size={16} className="shrink-0" aria-hidden="true" /> <strong>Sur l’écran d’accueil</strong>, puis Ajouter.</li>
      <li className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5"><span className="font-black text-violet-600">3</span> Ouvre Coach Nutrition depuis l’icône Pépine et reviens ici.</li>
    </ol>
  );
}

// variant « settings » : réglages complets. variant « prompt » : invitation compacte dans le Journal.
export default function RemindersCard({ userId, weighDays, variant = 'settings', onDone }) {
  const [availability] = useState(() => pushAvailability());
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(DEFAULT_REMINDERS);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (availability !== 'ready' || !userId) { setLoaded(true); return undefined; }
    loadReminderSettings(userId)
      .then(data => { if (!cancelled) { setSettings(data); if (data) setForm(data); } })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [availability, userId]);

  const run = async (name, action, success) => {
    setBusy(name); setNotice(null);
    try {
      await action();
      if (success) setNotice({ type: 'success', text: success });
    } catch (error) {
      setNotice({ type: 'error', text: error?.message || 'Une erreur est survenue.' });
    } finally {
      setBusy('');
    }
  };
  const enable = () => run('enable', async () => {
    const row = await enableReminders(userId, form, { weighDays });
    setSettings(row);
    onDone?.('enabled');
  }, 'Rappels activés. Pépine te fera signe au bon moment.');

  if (variant === 'prompt') {
    if (!loaded || settings || availability === 'unsupported' || availability === 'denied') return null;
    return (
      <section className="mb-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm" aria-label="Activer les rappels">
        <div className="flex items-start gap-3">
          <Mascot stage={0} mood="happy" size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-stone-900">Je te fais signe le soir ?</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-stone-600">Un petit rappel si tu n’as rien coché de la journée, et un autre les matins de pesée. Jamais plus.</p>
          </div>
        </div>
        {availability === 'ios-install' ? <IosInstallSteps /> : (
          <button type="button" onClick={enable} disabled={Boolean(busy)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-sm font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} />} Activer les rappels
          </button>
        )}
        {notice && <p className={`mt-2 text-xs font-semibold ${notice.type === 'error' ? 'text-red-600' : 'text-emerald-700'}`}>{notice.text}</p>}
        <button type="button" onClick={() => { try { localStorage.setItem(PROMPT_KEY, '1'); } catch { /* */ } onDone?.('dismissed'); }} className="mt-1 min-h-10 w-full text-xs font-semibold text-stone-500">Plus tard</button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500 text-white"><Bell size={20} /></div>
        <div className="min-w-0 flex-1"><h3 className="font-black text-slate-900">Rappels</h3><p className="mt-1 text-xs leading-relaxed text-slate-600">Le soir si tu n’as rien coché de la journée, et le matin des jours de pesée. Aucun autre message.</p></div>
      </div>

      {availability === 'ios-install' && <><p className="mt-3 text-xs font-semibold text-slate-700">Sur iPhone, les rappels marchent quand l’app est sur ton écran d’accueil :</p><IosInstallSteps /></>}
      {availability === 'unsupported' && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">Ce navigateur ne gère pas les notifications. Sur iPhone, utilise Safari et ajoute l’app à l’écran d’accueil.</p>}
      {availability === 'denied' && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Les notifications sont bloquées pour cette app. Autorise-les dans Réglages du téléphone → Notifications → Coach Nutrition.</p>}

      {availability === 'ready' && loaded && (
        <div className="mt-4 space-y-3">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-800">
            <span><strong>Rappel du soir</strong><span className="block text-xs text-slate-500">seulement si rien n’est coché</span></span>
            <span className="flex items-center gap-2"><input type="time" value={form.evening_time} onChange={event => setForm(previous => ({ ...previous, evening_time: event.target.value }))} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-base" /><input type="checkbox" checked={form.evening_enabled} onChange={event => setForm(previous => ({ ...previous, evening_enabled: event.target.checked }))} className="h-5 w-5 accent-violet-600" aria-label="Activer le rappel du soir" /></span>
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-800">
            <span><strong>Pesée du matin</strong><span className="block text-xs text-slate-500">jours de pesée seulement</span></span>
            <span className="flex items-center gap-2"><input type="time" value={form.morning_time} onChange={event => setForm(previous => ({ ...previous, morning_time: event.target.value }))} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-base" /><input type="checkbox" checked={form.morning_enabled} onChange={event => setForm(previous => ({ ...previous, morning_enabled: event.target.checked }))} className="h-5 w-5 accent-violet-600" aria-label="Activer le rappel de pesée" /></span>
          </label>
          {!settings ? (
            <button type="button" onClick={enable} disabled={Boolean(busy)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 font-black text-white disabled:opacity-50">{busy === 'enable' ? <Loader2 size={17} className="animate-spin" /> : <Bell size={17} />} Activer les rappels</button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={Boolean(busy)} onClick={() => run('save', async () => { setSettings(await saveReminderSettings(userId, form)); }, 'Horaires enregistrés.')} className="col-span-2 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-violet-600 font-black text-white disabled:opacity-50">{busy === 'save' ? <Loader2 size={17} className="animate-spin" /> : null} Enregistrer</button>
              <button type="button" disabled={Boolean(busy)} onClick={() => run('test', sendTestReminder, 'Test envoyé : regarde ton écran verrouillé.')} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 disabled:opacity-50">{busy === 'test' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Tester</button>
              <button type="button" disabled={Boolean(busy)} onClick={() => run('off', async () => { await disableReminders(); setSettings(null); }, 'Rappels désactivés sur ce téléphone.')} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-500 disabled:opacity-50"><BellOff size={15} /> Désactiver</button>
            </div>
          )}
        </div>
      )}
      {notice && <p className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${notice.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{notice.text}</p>}
    </section>
  );
}

export const remindersPromptDismissed = () => { try { return localStorage.getItem(PROMPT_KEY) === '1'; } catch { return false; } };
