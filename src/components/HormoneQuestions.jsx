import { ShieldCheck } from 'lucide-react';
import { ENERGY_SIGNS, KNOWN_CONDITIONS, LIFE_STAGES, PERIOD_PATTERNS } from '../lib/hormoneProfile.js';

// Questions « Hormones et énergie », utilisées dans le questionnaire de départ
// et dans la mise à jour du plan des membres existants.

function Choice({ label, hint, options, value, values, onPick, columns = 1 }) {
  const multi = Array.isArray(values);
  return (
    <fieldset>
      {label && <legend className="text-sm font-bold text-slate-800">{label}</legend>}
      {hint && <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p>}
      <div className={`mt-2.5 grid gap-2 ${columns === 2 ? 'grid-cols-2' : columns === 3 ? 'grid-cols-3' : 'grid-cols-1'}`}>
        {options.map(([optionValue, text, detail]) => {
          const active = multi ? values.includes(optionValue) : String(value) === String(optionValue);
          return (
            <button key={optionValue} type="button" aria-pressed={active} onClick={() => onPick(optionValue)}
              className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${active ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-700 active:bg-slate-50'}`}>
              {multi && active ? '✓ ' : ''}{text}
              {detail && <span className={`block text-[11px] font-medium ${active ? 'text-violet-100' : 'text-slate-500'}`}>{detail}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

// « Aucun » / « Rien de tout ça » est exclusif des autres choix.
const toggleExclusive = (current = [], value, noneValue = 'none') => {
  if (value === noneValue) return current.includes(noneValue) ? [] : [noneValue];
  const withoutNone = current.filter(item => item !== noneValue);
  return withoutNone.includes(value) ? withoutNone.filter(item => item !== value) : [...withoutNone, value];
};

export function HormoneQuestions({ answers, setAnswers }) {
  const set = (key, value) => setAnswers(previous => ({ ...previous, [key]: value }));
  const female = answers.sex === 'female';
  const stage = answers.lifeStage;
  return (
    <div className="space-y-5">
      {female && <>
        <Choice label="Où en es-tu ?" options={LIFE_STAGES} value={stage}
          onPick={value => setAnswers(previous => ({ ...previous, lifeStage: value, pregnancyTrimester: value === 'pregnant' ? previous.pregnancyTrimester : '', periodPattern: value === 'cycles' ? previous.periodPattern : '' }))} />
        {stage === 'pregnant' && <Choice label="Trimestre" columns={3} options={[['1', '1er'], ['2', '2e'], ['3', '3e']]} value={answers.pregnancyTrimester} onPick={value => set('pregnancyTrimester', value)} />}
        {stage === 'cycles' && <Choice label="Tes règles, ces 3 derniers mois" options={PERIOD_PATTERNS} value={answers.periodPattern} onPick={value => set('periodPattern', value)} />}
        {['cycles', 'contraception', 'perimenopause'].includes(stage) && (
          <Choice label="Des règles abondantes ?" hint="Par exemple : changer de protection toutes les 1 à 2 h, ou des caillots." columns={2}
            options={[['no', 'Non'], ['yes', 'Oui']]} value={answers.heavyPeriods || 'no'} onPick={value => set('heavyPeriods', value)} />
        )}
        <Choice label="Un diagnostic connu ? (facultatif)" columns={2} options={KNOWN_CONDITIONS} values={answers.knownConditions || []}
          onPick={value => set('knownConditions', toggleExclusive(answers.knownConditions, value))} />
      </>}
      <Choice label="Ces 3 derniers mois, tu as remarqué…" hint="Plusieurs choix possibles. Ensemble, ce sont des signes que ton corps manque peut-être d’énergie. On adapte ton plan, sans jugement."
        columns={2} options={ENERGY_SIGNS} values={answers.energySigns || []}
        onPick={value => set('energySigns', toggleExclusive(answers.energySigns, value))} />
      <div className="flex gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3">
        <ShieldCheck className="mt-0.5 shrink-0 text-violet-600" size={18} />
        <p className="text-xs leading-relaxed text-violet-950">Chaque réponse change concrètement ton assiette, et tu verras pourquoi dans l’onglet Plan. Ces informations restent privées et ne remplacent pas l’avis d’un médecin.</p>
      </div>
    </div>
  );
}
