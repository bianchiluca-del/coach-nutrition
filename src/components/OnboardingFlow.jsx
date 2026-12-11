import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock, Loader2, LogOut, Ruler, Save, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { generateNutritionProfile, PERSONALIZATION_OPTIONS, proteinOptionsForDietaryStyle } from '../lib/onboardingPlan';
import { HormoneQuestions } from './HormoneQuestions.jsx';
import { hormoneAnswersValid } from '../lib/hormoneProfile.js';
import { saveNutritionProfile } from '../lib/cloudSync';
import { setCoachDataConsent } from '../lib/coachAccess';
import { clearOnboardingDraft, loadOnboardingDraft, saveOnboardingDraft } from '../lib/onboardingDraft';

const initial = {
  firstName: '', birthDate: '', sex: 'male', height: '', weight: '', goal: '',
  activity: 'light', trainingDays: '3', steps: '', jobActivity: 'mixed', sleep: '7',
  trainingIntensity: 'moderate', trainingTime: 'evening', trainingDayPlan: '',
  breakfastHabit: '', foodHabits: '', breakfastType: 'mixed', mealCount: '4',
  dietaryStyle: 'omnivore', preferredProteins: [], preferredCarbs: [], preferredSnacks: [],
  dislikedFoods: '', wakeTime: '07:00', sleepTime: '23:00',
  cookingTime: 'moderate', budgetLevel: 'standard', batchCooking: 'sometimes',
  workMealAccess: 'microwave', shoppingFrequency: 'weekly',
  allergies: 'aucune', exclusions: '', medical: 'aucun', digestion: 'aucun', constraints: '',
  lifeStage: '', pregnancyTrimester: '', periodPattern: '', cycleLength: '', lastPeriodStart: '', heavyPeriods: 'no', knownConditions: [], energySigns: [],
  waist: '', hips: '', chest: '', arm: '', thigh: '',
  processAcknowledged: false, processAcknowledgedAt: '',
  aiHealthContextConsent: false, aiHealthContextConsentAt: '',
  healthDataConsent: false, coachDataConsent: false,
};

// Un écran = un thème, 1 à 4 questions. Les écrans « optional » se passent d'un toucher.
const SECTIONS = ['Toi', 'Ton alimentation', 'Finalisation'];
const steps = [
  { id: 'you', section: 0, title: 'Faisons connaissance', subtitle: 'La base de tous les calculs.' },
  { id: 'goal', section: 0, title: 'Ton objectif principal', subtitle: 'Tu pourras le faire évoluer plus tard avec ton coach.' },
  { id: 'daily', section: 0, title: 'Ton quotidien', subtitle: 'Ce que tu bouges en dehors du sport compte beaucoup.' },
  { id: 'sport', section: 0, title: 'Ton sport', subtitle: 'Pour savoir si un plan spécial entraînement est utile.' },
  { id: 'eating', section: 1, title: 'Ta façon de manger', subtitle: 'Trois choix rapides.' },
  { id: 'foods', section: 1, title: 'Tes aliments préférés', subtitle: 'Ton plan sera construit avec eux.' },
  { id: 'snacks', section: 1, title: 'Collations et dégoûts', subtitle: 'Pour ne jamais te proposer ce que tu n’aimes pas.' },
  { id: 'health', section: 1, title: 'Allergies et santé', subtitle: 'Un toucher si tout va bien.' },
  { id: 'hormones', section: 1, title: 'Hormones, cycle et énergie', subtitle: 'Ce que tu manges agit sur tes hormones. 1 minute pour adapter ton assiette à ton corps.' },
  { id: 'organisation', section: 2, optional: true, title: 'Ton organisation', subtitle: 'Facultatif : affine les propositions de repas.' },
  { id: 'measures', section: 2, optional: true, title: 'Tes mensurations', subtitle: 'Facultatif : tu pourras les ajouter plus tard dans Mesures.' },
  { id: 'finish', section: 2, title: 'Dernière étape', subtitle: 'Ton plan est créé dès que tu valides.' },
];

const fieldClass = 'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100';
const Field = ({ label, hint, ...props }) => <label className="block"><span className="mb-1.5 block text-sm font-bold text-slate-800">{label}</span>{hint && <span className="mb-2 block text-xs text-slate-500">{hint}</span>}<input {...props} className={fieldClass} /></label>;
const TextArea = ({ label, hint, ...props }) => <label className="block"><span className="mb-1.5 block text-sm font-bold text-slate-800">{label}</span>{hint && <span className="mb-2 block text-xs leading-relaxed text-slate-500">{hint}</span>}<textarea {...props} className={`min-h-20 resize-y ${fieldClass}`} /></label>;

// Choix unique en boutons : visible d'un coup d'œil, un seul toucher.
function Chips({ label, hint, options, value, onChange, columns = 0 }) {
  return <fieldset>
    {label && <legend className="text-sm font-bold text-slate-800">{label}</legend>}
    {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    <div className={`mt-2.5 ${columns ? `grid gap-2 ${columns === 2 ? 'grid-cols-2' : columns === 3 ? 'grid-cols-3' : 'grid-cols-1'}` : 'flex flex-wrap gap-2'}`}>
      {options.map(([optionValue, text, detail]) => {
        const active = String(value) === String(optionValue);
        return <button key={optionValue} type="button" aria-pressed={active} onClick={() => onChange(optionValue)} className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${active ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-700 active:bg-slate-50'}`}>
          {text}{detail && <span className={`block text-[11px] font-medium ${active ? 'text-violet-100' : 'text-slate-500'}`}>{detail}</span>}
        </button>;
      })}
    </div>
  </fieldset>;
}

function MultiChoice({ label, hint, options, values, onToggle, minimum = 1 }) {
  return <fieldset><legend className="text-sm font-bold text-slate-800">{label}</legend>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}<div className="mt-2.5 flex flex-wrap gap-2">{options.map(([value, text]) => {
    const active = values.includes(value);
    return <button key={value} type="button" aria-pressed={active} onClick={() => onToggle(value)} className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-bold transition ${active ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{text}</button>;
  })}</div><p className="mt-2 text-[11px] text-slate-400">{values.length < minimum ? `Choisis au moins ${minimum} option${minimum > 1 ? 's' : ''}.` : `${values.length} choisi${values.length > 1 ? 's' : ''}`}</p></fieldset>;
}

// « Rien à signaler » par défaut ; une zone de texte n'apparaît que si besoin.
const NO_ISSUE = /^(aucun|aucune|rien|neant|ras|non)?$/i;
function IssueToggle({ label, value, onChange, placeholder, noneValue = 'aucun' }) {
  const hasIssue = !NO_ISSUE.test(String(value || '').trim());
  const [open, setOpen] = useState(hasIssue);
  return <div>
    <Chips label={label} options={[['no', 'Rien à signaler'], ['yes', 'Oui, je précise']]} value={open ? 'yes' : 'no'} columns={2} onChange={choice => {
      setOpen(choice === 'yes');
      onChange(choice === 'yes' ? (hasIssue ? value : '') : noneValue);
    }} />
    {open && <textarea autoFocus value={hasIssue ? value : ''} onChange={event => onChange(event.target.value)} placeholder={placeholder} className={`mt-2 min-h-20 resize-y ${fieldClass}`} />}
  </div>;
}

const STEP_CHOICES = [['3000', '< 5 000'], ['6500', '5 à 8 000'], ['9500', '8 à 11 000'], ['12500', '11 à 14 000'], ['15000', '14 000 +'], ['', 'Je ne sais pas']];

export default function OnboardingFlow({ session, onComplete, isBetaClient = false }) {
  const userId = session?.user?.id;
  const draft = useMemo(() => loadOnboardingDraft(userId), [userId]);
  const [step, setStep] = useState(() => Math.min(draft?.step || 0, steps.length - 1));
  const [answers, setAnswers] = useState(() => ({ ...initial, ...(draft?.answers || {}) }));
  const [showProcess, setShowProcess] = useState(() => !draft?.answers?.processAcknowledged);
  const [showDetails, setShowDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Sauvegarde automatique : on peut fermer l'app et reprendre plus tard.
  useEffect(() => { if (!saving) saveOnboardingDraft(userId, { step, answers }); }, [userId, step, answers, saving]);

  const setValue = key => value => setAnswers(previous => ({ ...previous, [key]: value }));
  const set = key => event => setValue(key)(event.target.value);
  const setChecked = key => event => setValue(key)(event.target.checked);
  const toggle = key => value => setAnswers(previous => {
    const current = previous[key] || [];
    if (key === 'preferredSnacks' && value === 'none') return { ...previous, [key]: current.includes('none') ? [] : ['none'] };
    const withoutNone = key === 'preferredSnacks' ? current.filter(item => item !== 'none') : current;
    return { ...previous, [key]: withoutNone.includes(value) ? withoutNone.filter(item => item !== value) : [...withoutNone, value] };
  });
  const setDietaryStyle = dietaryStyle => {
    const allowed = new Set(proteinOptionsForDietaryStyle(dietaryStyle).map(([value]) => value));
    setAnswers(previous => ({ ...previous, dietaryStyle, preferredProteins: previous.preferredProteins.filter(value => allowed.has(value)) }));
  };

  const current = steps[step];
  const trains = Number(answers.trainingDays) > 0;
  const snackValid = answers.preferredSnacks.length >= 1 && (Number(answers.mealCount) === 3 || answers.preferredSnacks.some(value => value !== 'none'));
  const valid = {
    you: answers.firstName.trim() && Number(answers.height) >= 120 && Number(answers.weight) >= 35 && answers.birthDate,
    goal: Boolean(answers.goal),
    sport: !trains || Boolean(answers.trainingDayPlan),
    foods: answers.preferredProteins.length >= 2 && answers.preferredCarbs.length >= 2,
    snacks: snackValid,
    hormones: hormoneAnswersValid(answers),
    finish: answers.healthDataConsent,
  };
  const blocked = valid[current.id] === false || !(valid[current.id] ?? true) || saving;
  const isLast = step === steps.length - 1;

  const finish = async () => {
    setSaving(true); setError('');
    try {
      const finalAnswers = {
        ...answers,
        aiHealthContextConsentAt: answers.aiHealthContextConsent ? new Date().toISOString() : '',
        deficitProtocolNoticeVersion: 1,
        deficitProtocolNoticeAcknowledgedAt: answers.processAcknowledgedAt || new Date().toISOString(),
      };
      const profile = generateNutritionProfile(finalAnswers, session.user.id);
      const saved = await saveNutritionProfile(profile);
      if (isBetaClient) await setCoachDataConsent(answers.coachDataConsent);
      clearOnboardingDraft(userId);
      onComplete(saved);
    } catch (reason) {
      setError(reason?.message || 'Impossible de créer le plan. Réessaie dans un instant.');
      setSaving(false);
    }
  };
  const next = () => (isLast ? finish() : setStep(step + 1));

  if (showProcess) return <div className="min-h-screen bg-gradient-to-b from-violet-50 via-white to-slate-50 px-4 py-6 text-slate-800 safe-bottom">
    <div className="mx-auto max-w-xl rounded-[2rem] border border-violet-200 bg-white p-5 shadow-2xl shadow-violet-100 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="process-title">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Sparkles /></div>
      <p className="mt-5 text-xs font-black uppercase tracking-[.2em] text-violet-600">Avant de commencer</p>
      <h1 id="process-title" className="mt-1 text-2xl font-black text-slate-950">Un plan construit autour de ta vraie vie</h1>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-xs font-bold text-slate-700"><Clock size={16} className="shrink-0 text-violet-600"/> Environ 4 minutes</div>
        <div className="flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-xs font-bold text-slate-700"><Save size={16} className="shrink-0 text-violet-600"/> Sauvegarde automatique</div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">Surtout des boutons à toucher. Tu peux t’arrêter à tout moment et reprendre plus tard là où tu en étais.</p>
      <div className="mt-4 space-y-2">
        {[
          ['1', 'Plan personnel', 'Tes aliments, tes horaires et ton sport orientent le contenu.'],
          ['2', 'Calibration · 3 semaines', 'Pesées le lundi, mercredi et samedi. Aucune décision sur une valeur isolée.'],
          ['3', 'Ajustement progressif', 'Les quantités évoluent par petits paliers si la tendance réelle le justifie.'],
        ].map(([number, title, description]) => <div key={number} className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-black text-white">{number}</span><div><h2 className="text-sm font-black text-slate-900">{title}</h2><p className="mt-0.5 text-xs leading-relaxed text-slate-600">{description}</p></div></div>)}
      </div>
      <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"><strong>À propos du déficit :</strong> ce n’est pas un mode permanent. Après 30 jours, un protocole spécifique de 7 jours pourra éventuellement être proposé selon ton objectif.</div>
      <label className="mt-4 flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950"><input type="checkbox" checked={answers.processAcknowledged} onChange={event => setAnswers(previous => ({ ...previous, processAcknowledged: event.target.checked }))} className="mt-0.5 h-5 w-5 shrink-0 accent-violet-600"/><span><strong>J’ai compris le processus</strong> et je m’engage à répondre honnêtement.</span></label>
      <button type="button" disabled={!answers.processAcknowledged} onClick={() => { setAnswers(previous => ({ ...previous, processAcknowledgedAt: previous.processAcknowledgedAt || new Date().toISOString() })); setShowProcess(false); }} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 font-black text-white disabled:opacity-40">C’est parti <ArrowRight size={19}/></button>
    </div>
  </div>;

  const sectionSteps = steps.filter(item => item.section === current.section);
  const indexInSection = sectionSteps.indexOf(current);

  return <div className="min-h-screen bg-gradient-to-b from-violet-50 via-white to-slate-50 px-4 py-5 text-slate-800 safe-bottom">
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-black uppercase tracking-[.22em] text-violet-600">Coach Nutrition</p><p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><Save size={12}/> Tes réponses sont sauvegardées</p></div><button onClick={() => supabase.auth.signOut()} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600"><LogOut size={15}/> Quitter</button></div>

      {/* Progression en 3 parties : plus lisible qu'un « étape 7 sur 11 ». */}
      <div className="mb-5 grid grid-cols-3 gap-2">
        {SECTIONS.map((name, index) => {
          const ofSection = steps.filter(item => item.section === index);
          const done = index < current.section ? ofSection.length : index === current.section ? indexInSection : 0;
          return <div key={name}>
            <div className="h-2 overflow-hidden rounded-full bg-violet-100"><div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-all" style={{ width: `${(done / ofSection.length) * 100}%` }}/></div>
            <p className={`mt-1 text-[11px] font-bold ${index === current.section ? 'text-violet-700' : 'text-slate-400'}`}>{name}</p>
          </div>;
        })}
      </div>

      <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-xl shadow-violet-100/50 sm:p-8">
        <div className="mb-5">
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">{current.id === 'measures' ? <Ruler/> : current.id === 'finish' ? <Scale/> : current.id === 'health' || current.id === 'hormones' ? <ShieldCheck/> : <Sparkles/>}</div>
          {current.optional && <span className="ml-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 align-top text-[11px] font-bold text-slate-500">Facultatif</span>}
          <h1 className="mt-1 text-2xl font-black text-slate-950">{current.title}</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{current.subtitle}</p>
        </div>

        <div className="space-y-5">
          {current.id === 'you' && <>
            <Field label="Prénom" value={answers.firstName} onChange={set('firstName')} autoComplete="given-name"/>
            <Field label="Date de naissance" type="date" value={answers.birthDate} onChange={set('birthDate')}/>
            <Chips label="Sexe biologique" hint="Il sert uniquement au calcul de tes besoins." columns={2} options={[['male', 'Homme'], ['female', 'Femme']]} value={answers.sex} onChange={setValue('sex')}/>
            <div className="grid grid-cols-2 gap-3"><Field label="Taille (cm)" type="number" inputMode="decimal" value={answers.height} onChange={set('height')}/><Field label="Poids actuel (kg)" type="number" inputMode="decimal" step="0.1" value={answers.weight} onChange={set('weight')}/></div>
          </>}

          {current.id === 'goal' && <Chips columns={1} value={answers.goal} onChange={setValue('goal')} options={[
            ['maintenance', 'Maintien / forme', 'Manger mieux, avoir de l’énergie, rester stable'],
            ['loss', 'Perte de graisse', 'Progressive, sans affamer ton corps'],
            ['gain', 'Prise de muscle', 'Plus de force et de masse musculaire'],
          ]}/>}

          {current.id === 'daily' && <>
            <Chips label="Ton travail" value={answers.jobActivity} onChange={setValue('jobActivity')} options={[['desk', 'Bureau'], ['mixed', 'Mixte'], ['standing', 'Debout'], ['physical', 'Physique'], ['night', 'Horaires de nuit']]}/>
            <Chips label="En dehors du sport, tu es plutôt…" value={answers.activity} onChange={setValue('activity')} options={[['sedentary', 'Assis'], ['light', 'Un peu actif'], ['active', 'Souvent debout'], ['veryActive', 'Très actif']]}/>
            <Chips label="Pas par jour (environ)" hint="Regarde ton téléphone ou ta montre si tu veux." value={answers.steps} onChange={setValue('steps')} options={STEP_CHOICES}/>
          </>}

          {current.id === 'sport' && <>
            <Chips label="Entraînements par semaine" value={answers.trainingDays} onChange={value => setAnswers(previous => ({ ...previous, trainingDays: value, trainingDayPlan: Number(value) > 0 ? previous.trainingDayPlan : 'no' }))} options={['0', '1', '2', '3', '4', '5', '6', '7'].map(value => [value, value === '7' ? '7+' : value])}/>
            {trains && <>
              <Chips label="Intensité habituelle" columns={3} value={answers.trainingIntensity} onChange={setValue('trainingIntensity')} options={[['light', 'Légère'], ['moderate', 'Modérée'], ['intense', 'Intense']]}/>
              <Chips label="Tu t’entraînes plutôt…" value={answers.trainingTime} onChange={setValue('trainingTime')} options={[['morning', 'Le matin'], ['midday', 'Le midi'], ['evening', 'Le soir'], ['variable', 'Ça varie']]}/>
              <Chips label="Un plan différent les jours d’entraînement ?" hint="Si oui, tu auras un mode « Hard » en plus du mode Standard." columns={1} value={answers.trainingDayPlan} onChange={setValue('trainingDayPlan')} options={[['yes', 'Oui, j’ai plus faim ou plus besoin ces jours-là'], ['no', 'Non, un seul plan me suffit']]}/>
            </>}
          </>}

          {current.id === 'eating' && <>
            <Chips label="Style alimentaire" value={answers.dietaryStyle} onChange={setDietaryStyle} options={[['omnivore', 'Omnivore'], ['pescetarian', 'Poisson, pas de viande'], ['vegetarian', 'Végétarien'], ['vegan', 'Végétalien']]}/>
            <Chips label="Combien de fois tu manges par jour ?" columns={3} value={answers.mealCount} onChange={setValue('mealCount')} options={[['3', '3 repas'], ['4', '3 + 1 collation'], ['5', '3 + 2 collations']]}/>
            <Chips label="Le matin, tu préfères…" value={answers.breakfastType} onChange={setValue('breakfastType')} options={[['sweet', 'Sucré'], ['savory', 'Salé'], ['mixed', 'Les deux'], ['none', 'Je ne déjeune pas']]}/>
          </>}

          {current.id === 'foods' && <>
            <MultiChoice label="Protéines que tu aimes vraiment" hint="L’ordre de tes choix compte : commence par tes préférées." options={proteinOptionsForDietaryStyle(answers.dietaryStyle)} values={answers.preferredProteins} onToggle={toggle('preferredProteins')} minimum={2}/>
            <MultiChoice label="Féculents préférés" options={PERSONALIZATION_OPTIONS.carbs} values={answers.preferredCarbs} onToggle={toggle('preferredCarbs')} minimum={2}/>
          </>}

          {current.id === 'snacks' && <>
            <MultiChoice label="Collations que tu acceptes" hint={Number(answers.mealCount) > 3 ? 'Tu as choisi au moins une collation : prends-en une ou plus.' : undefined} options={PERSONALIZATION_OPTIONS.snacks} values={answers.preferredSnacks} onToggle={toggle('preferredSnacks')}/>
            {!snackValid && answers.preferredSnacks.includes('none') && Number(answers.mealCount) > 3 && <p className="rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-800">Sans collation, reviens à l’écran précédent et choisis « 3 repas ».</p>}
            <Field label="Aliments que tu détestes (facultatif)" hint="Ils seront exclus, même sans allergie." value={answers.dislikedFoods} onChange={set('dislikedFoods')} placeholder="Ex. brocoli, thon…"/>
          </>}

          {current.id === 'health' && <>
            <IssueToggle label="Allergies ou intolérances" value={answers.allergies} onChange={setValue('allergies')} noneValue="aucune" placeholder="Ex. lactose, arachides…"/>
            <IssueToggle label="Santé ou traitement à connaître" value={answers.medical} onChange={setValue('medical')} placeholder="Ex. hypothyroïdie, diabète, médicament…"/>
            <IssueToggle label="Digestion" value={answers.digestion} onChange={setValue('digestion')} placeholder="Ex. ballonnements le soir…"/>
            <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3"><ShieldCheck className="mt-0.5 shrink-0 text-amber-600" size={18}/><p className="text-xs leading-relaxed text-amber-900">Ces réponses ne bloquent pas ton plan. L’application ne pose aucun diagnostic et ne remplace pas un médecin.</p></div>
          </>}

          {current.id === 'hormones' && <HormoneQuestions answers={answers} setAnswers={setAnswers} />}

          {current.id === 'organisation' && <>
            <Chips label="Temps pour cuisiner" columns={3} value={answers.cookingTime} onChange={setValue('cookingTime')} options={[['quick', '< 15 min'], ['moderate', '15-30 min'], ['flexible', '30 min +']]}/>
            <Chips label="Budget" columns={3} value={answers.budgetLevel} onChange={setValue('budgetLevel')} options={[['low', 'Économique'], ['standard', 'Standard'], ['flexible', 'Flexible']]}/>
            <Chips label="Repas au travail" value={answers.workMealAccess} onChange={setValue('workMealAccess')} options={[['microwave', 'Micro-ondes'], ['cold', 'Froid seulement'], ['home', 'Je mange chez moi'], ['variable', 'Ça varie']]}/>
            <Chips label="Préparer à l’avance (batch cooking)" columns={3} value={answers.batchCooking} onChange={setValue('batchCooking')} options={[['never', 'Jamais'], ['sometimes', 'Parfois'], ['often', 'Souvent']]}/>
            <div className="grid grid-cols-2 gap-3"><Field label="Réveil" type="time" value={answers.wakeTime} onChange={set('wakeTime')}/><Field label="Coucher" type="time" value={answers.sleepTime} onChange={set('sleepTime')}/></div>
            <Chips label="Sommeil par nuit" value={answers.sleep} onChange={setValue('sleep')} options={[['5', '5 h ou moins'], ['6', '6 h'], ['7', '7 h'], ['8', '8 h'], ['9', '9 h et +']]}/>
            <button type="button" onClick={() => setShowDetails(value => !value)} className="min-h-11 text-sm font-bold text-violet-700">{showDetails ? 'Masquer les détails' : '+ Ajouter des détails sur ce que tu manges aujourd’hui'}</button>
            {showDetails && <div className="space-y-4">
              <TextArea label="Ton petit déjeuner actuel" value={answers.breakfastHabit} onChange={set('breakfastHabit')} placeholder="Ce que tu manges vraiment…"/>
              <TextArea label="Le reste de ta journée" value={answers.foodHabits} onChange={set('foodHabits')} placeholder="Midi, goûter, soir, boissons…"/>
              <TextArea label="Tes sports et leur durée" value={answers.constraints} onChange={set('constraints')} placeholder="Ex. musculation mardi/jeudi 1 h…"/>
              <TextArea label="Autres aliments exclus (religion, éthique…)" value={answers.exclusions} onChange={set('exclusions')}/>
            </div>}
          </>}

          {current.id === 'measures' && <>
            <div className="rounded-2xl bg-slate-900 p-4 text-white"><h2 className="text-sm font-black">Même protocole à chaque fois</h2><p className="mt-1.5 text-xs leading-relaxed text-slate-300">Le matin avant de manger · mètre souple horizontal, sans serrer · même côté, muscles relâchés.</p></div>
            <div className="grid grid-cols-2 gap-3"><Field label="Tour de taille (cm)" type="number" inputMode="decimal" step="0.1" value={answers.waist} onChange={set('waist')}/><Field label="Hanches (cm)" type="number" inputMode="decimal" step="0.1" value={answers.hips} onChange={set('hips')}/><Field label="Poitrine (cm)" type="number" inputMode="decimal" step="0.1" value={answers.chest} onChange={set('chest')}/><Field label="Bras relâché (cm)" type="number" inputMode="decimal" step="0.1" value={answers.arm} onChange={set('arm')}/><Field label="Cuisse (cm)" type="number" inputMode="decimal" step="0.1" value={answers.thigh} onChange={set('thigh')}/></div>
          </>}

          {current.id === 'finish' && <>
            <div className="rounded-3xl border-2 border-violet-200 bg-violet-50 p-4"><div className="flex items-center gap-2"><Scale size={18} className="text-violet-700"/><h2 className="text-sm font-black text-violet-950">3 premières semaines : calibration</h2></div><div className="mt-3 grid grid-cols-3 gap-2 text-center">{['Lundi', 'Mercredi', 'Samedi'].map(day => <div key={day} className="rounded-xl bg-white px-2 py-2.5 text-sm font-black text-violet-700 shadow-sm">{day}</div>)}</div><p className="mt-3 text-xs leading-relaxed text-violet-950">Pesée le matin à jeun, après les toilettes, avec la même balance.</p></div>
            <label className="flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950"><input type="checkbox" checked={answers.healthDataConsent} onChange={setChecked('healthDataConsent')} className="mt-0.5 h-5 w-5 shrink-0 accent-violet-600"/><span><strong>J’accepte le traitement de mes données nutritionnelles et de santé</strong> pour créer et suivre mon plan. <span className="text-violet-700">(obligatoire)</span></span></label>
            <label className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"><input type="checkbox" checked={answers.aiHealthContextConsent} onChange={setChecked('aiHealthContextConsent')} className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600"/><span><strong>J’autorise l’IA à tenir compte de mon contexte santé</strong> quand je lance une analyse. Facultatif.</span></label>
            {isBetaClient && <label className="flex items-start gap-3 rounded-2xl border border-fuchsia-200 bg-fuchsia-50 p-4 text-sm text-fuchsia-950"><input type="checkbox" checked={answers.coachDataConsent} onChange={setChecked('coachDataConsent')} className="mt-0.5 h-5 w-5 shrink-0 accent-fuchsia-600"/><span><strong>J’autorise mon coach à consulter mes données</strong> pour l’accompagnement bêta.</span></label>}
          </>}
        </div>

        {error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <div className="mt-7 flex gap-3">
          {step > 0 && <button type="button" onClick={() => setStep(step - 1)} aria-label="Retour" className="flex min-h-12 items-center gap-2 rounded-2xl border border-slate-200 px-4 font-bold text-slate-600"><ArrowLeft size={18}/></button>}
          <button type="button" disabled={blocked} onClick={next} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 font-black text-white disabled:opacity-40">{saving ? <><Loader2 className="animate-spin" size={19}/> Création…</> : isLast ? <><Check size={19}/> Créer mon plan</> : <>Continuer <ArrowRight size={19}/></>}</button>
        </div>
        {current.optional && <button type="button" onClick={() => setStep(step + 1)} className="mt-3 min-h-11 w-full text-sm font-bold text-slate-500">Passer cette étape</button>}
      </div>
    </div>
  </div>;
}
