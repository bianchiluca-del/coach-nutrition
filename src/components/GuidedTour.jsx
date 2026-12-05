import { useState } from 'react';
import { ArrowLeft, ArrowRight, BarChart3, Camera, Check, Flame, NotebookPen, Plus, Repeat, Ruler, Scale, Sparkles, X } from 'lucide-react';
import Mascot from './Mascot.jsx';

// Mini démonstration : le client essaie lui-même le geste principal de l'app.
function TapDemo() {
  const [state, setState] = useState(null);
  const next = () => setState(current => (current === null ? 'done' : current === 'done' ? 'skip' : null));
  const label = state === 'done' ? 'Mangé ✓ — compté dans ta journée' : state === 'skip' ? 'Pas pris ✗ — non compté' : 'Pas encore coché';
  return (
    <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-stone-500">Essaie : touche la ligne</p>
      <div
        role="button"
        tabIndex={0}
        onClick={next}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); next(); } }}
        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition-all ${state === 'done' ? 'border-emerald-200 bg-emerald-50' : state === 'skip' ? 'border-stone-200 bg-stone-50 opacity-60' : 'border-stone-100 bg-white'}`}
      >
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${state === 'done' ? 'bg-emerald-500 text-white' : state === 'skip' ? 'bg-slate-400 text-white' : 'border-2 border-slate-300'}`}>
          {state === 'done' && <Check size={14} />}{state === 'skip' && <X size={14} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${state === 'skip' ? 'line-through text-slate-500' : 'text-slate-800'}`}>Flocons d’avoine <span className="font-normal text-slate-500">· 60 g</span></p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">229 kcal · P8 · G38 · L4</p>
        </div>
      </div>
      <p className="mt-2 text-xs font-semibold text-stone-600">{label}</p>
    </div>
  );
}

function Row({ icon: Icon, title, children }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600"><Icon size={18} /></span>
      <div><p className="text-sm font-bold text-stone-900">{title}</p><p className="mt-0.5 text-[13px] leading-relaxed text-stone-600">{children}</p></div>
    </div>
  );
}

const joinFr = list => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} et ${list.at(-1)}`);

function buildSteps({ firstName, modes = [], weighInLabels = ['lundi', 'mercredi', 'samedi'] }) {
  const weighDays = joinFr(weighInLabels);
  const steps = [
    {
      id: 'welcome',
      kicker: 'Bienvenue',
      title: firstName ? `${firstName}, ton plan est prêt` : 'Ton plan est prêt',
      body: <>
        <p className="text-sm leading-relaxed text-stone-600">En une minute, tu sais exactement quoi faire chaque jour. Le principe tient en une phrase :</p>
        <p className="mt-3 rounded-2xl bg-stone-50 p-4 text-base font-semibold leading-snug text-stone-900">Tu manges, tu coches. L’app calcule le reste.</p>
        <div className="mt-4 flex justify-center"><Mascot stage={0} mood="happy" size={84} bounce /></div>
        <p className="mt-2 text-center text-xs text-stone-500">Voici Pépin. Il grandit avec ta régularité.</p>
      </>,
    },
    {
      id: 'journal',
      kicker: 'Étape 1 · Le Journal',
      title: 'Ta journée, repas par repas',
      body: <>
        <p className="text-sm leading-relaxed text-stone-600">L’onglet <strong>Journal</strong> <NotebookPen size={14} className="inline -mt-0.5" /> affiche ton plan du jour. Chaque carte est un repas avec les aliments et les quantités prévus pour toi.</p>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">Le compteur en haut montre ce que tu as déjà mangé et ce qu’il te reste pour la journée. Il repart à zéro chaque nuit à minuit.</p>
      </>,
    },
    {
      id: 'tap',
      kicker: 'Étape 2 · Le geste clé',
      title: 'Coche ce que tu manges',
      body: <>
        <p className="text-sm leading-relaxed text-stone-600">1 toucher = <strong>mangé</strong>. 2 touchers = <strong>pas pris</strong>. 3 touchers = annulé. Le bouton <strong>Tout valider</strong> coche un repas entier d’un coup.</p>
        <TapDemo />
        <p className="mt-3 text-[13px] leading-relaxed text-stone-600">Tu as mangé une autre quantité ? Une fois coché, corrige le grammage dans la case <strong>Réel</strong>.</p>
      </>,
    },
    {
      id: 'change',
      kicker: 'Étape 3 · Ta vraie vie',
      title: 'Tu as mangé autre chose ? Pas de souci',
      body: <div className="space-y-2">
        <Row icon={Repeat} title="Changer">Remplace un aliment par un équivalent (poulet → poisson, riz → pâtes…). Les macros sont recalculées.</Row>
        <Row icon={Plus} title="Ajouter un aliment hors plan">Un extra, un resto, un café au lait : ajoute-le pour qu’il soit compté.</Row>
        <Row icon={Camera} title="Scanner">Scanne le code-barres d’un produit emballé.</Row>
      </div>,
    },
  ];
  if (modes.length > 1) {
    steps.push({
      id: 'modes',
      kicker: 'Étape 4 · Ton mode du jour',
      title: 'Choisis le bon plan chaque matin',
      body: <>
        <p className="text-sm leading-relaxed text-stone-600">En haut du Journal, tu as plusieurs modes : <strong>{modes.join(' · ')}</strong>.</p>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">Les jours d’entraînement, choisis le mode prévu pour l’entraînement ; les autres jours, le mode standard. Si tu changes en cours de journée, ce que tu as déjà mangé est conservé.</p>
      </>,
    });
  }
  steps.push(
    {
      id: 'weigh',
      kicker: `Étape ${modes.length > 1 ? 5 : 4} · Les pesées`,
      title: `Tes pesées : ${weighDays}`,
      body: <>
        <p className="text-sm leading-relaxed text-stone-600">En ce moment, c’est le <strong>{weighDays}</strong>{weighInLabels.length > 1 ? ' (le rythme s’allège ensuite)' : ''}. Ces matins-là, une carte <strong>Pesée requise</strong> apparaît. Pèse-toi au réveil, à jeun, après les toilettes, puis note le poids dans <strong>Mesures</strong> <Ruler size={14} className="inline -mt-0.5" />.</p>
        <div className="mt-3"><Row icon={Scale} title="Pourquoi c’est important">Ton plan s’ajuste sur la tendance de plusieurs pesées, jamais sur une seule valeur. Sans pesée, impossible d’ajuster.</Row></div>
      </>,
    },
    {
      id: 'ai',
      kicker: 'En option',
      title: 'Le bilan IA et le Suivi',
      body: <div className="space-y-2">
        <Row icon={Sparkles} title="Bilan IA (facultatif)">En bas du Journal, « Analyser » donne un avis sur ta journée et propose des ajustements. Il utilise des crédits IA.</Row>
        <Row icon={BarChart3} title="Suivi">Ton score d’assiduité sur 14 jours : il monte quand tu suis ton plan, ni trop, ni trop peu.</Row>
      </div>,
    },
    {
      id: 'routine',
      kicker: 'Ta routine',
      title: '3 gestes par jour, c’est tout',
      body: <>
        <ol className="space-y-2 text-sm text-stone-700">
          <li className="flex gap-3 rounded-2xl bg-stone-50 p-3"><span className="font-bold text-emerald-600">1</span><span><strong>Le matin</strong> : ouvre l’app, choisis ton mode, pèse-toi si c’est un jour de pesée.</span></li>
          <li className="flex gap-3 rounded-2xl bg-stone-50 p-3"><span className="font-bold text-emerald-600">2</span><span><strong>Après chaque repas</strong> : coche ce que tu as mangé (10 secondes).</span></li>
          <li className="flex gap-3 rounded-2xl bg-stone-50 p-3"><span className="font-bold text-emerald-600">3</span><span><strong>Le soir</strong> : regarde ce qu’il te reste et complète tes quêtes.</span></li>
        </ol>
        <p className="mt-3 flex items-center gap-2 text-[13px] leading-relaxed text-stone-600"><Flame size={16} className="shrink-0 text-orange-500" /> Chaque jour où tu coches au moins un aliment fait avancer ta série et Pépin.</p>
        <p className="mt-2 text-xs text-stone-500">Tu peux revoir ce tutoriel à tout moment dans Réglages.</p>
      </>,
    },
  );
  return steps;
}

export default function GuidedTour({ open, onClose, firstName, modes, weighInLabels }) {
  const [index, setIndex] = useState(0);
  if (!open) return null;
  const steps = buildSteps({ firstName, modes, weighInLabels });
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const finish = () => { setIndex(0); onClose(); };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-stone-950/70 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="flex max-h-[94vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <div className="flex gap-1.5" aria-hidden="true">
            {steps.map((item, dot) => <span key={item.id} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-emerald-500' : dot < index ? 'w-1.5 bg-emerald-300' : 'w-1.5 bg-stone-200'}`} />)}
          </div>
          {!last && <button type="button" onClick={finish} className="min-h-11 px-2 text-xs font-semibold text-stone-500">Passer</button>}
        </div>
        <div key={step.id} className="tour-in flex-1 overflow-y-auto px-5 pb-2 pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-600">{step.kicker}</p>
          <h2 id="tour-title" className="mt-1 text-[22px] font-bold leading-tight text-stone-900">{step.title}</h2>
          <div className="mt-3">{step.body}</div>
        </div>
        <div className="flex gap-3 px-5 pt-3" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} aria-label="Étape précédente" className="flex min-h-12 items-center justify-center rounded-2xl border border-stone-200 px-4 text-stone-600"><ArrowLeft size={18} /></button>}
          <button type="button" onClick={() => (last ? finish() : setIndex(index + 1))} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-stone-900 text-base font-bold text-white active:bg-stone-800">
            {last ? 'C’est parti' : index === 0 ? 'Montre-moi' : 'Suivant'} {!last && <ArrowRight size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
}
