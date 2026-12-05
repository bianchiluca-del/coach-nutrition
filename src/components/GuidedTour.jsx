import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Hand, Volume2, VolumeX, X } from 'lucide-react';
import Mascot from './Mascot.jsx';

// ---------------------------------------------------------------------------
// Visite guidée : Pépin se déplace dans la VRAIE interface, met en lumière
// l'élément dont il parle et explique quoi / pourquoi / comment.
// Voix : synthèse vocale du téléphone (gratuite, aucun token, rien envoyé).
// ---------------------------------------------------------------------------

const VOICE_KEY = 'coach-nutrition:tour-voice';
const MINT = '#5cffc8';
const joinFr = list => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} et ${list.at(-1)}`);

export function buildTourSteps({ firstName, modes = [], weighInLabels = ['lundi', 'mercredi', 'samedi'] } = {}) {
  const weighDays = joinFr(weighInLabels);
  return [
    {
      id: 'hello',
      title: firstName ? `Salut ${firstName}, moi c’est Pépin !` : 'Salut, moi c’est Pépin !',
      what: 'Je suis ton guide. Je vais te montrer où se trouve chaque chose, à quoi elle sert et comment l’utiliser.',
      how: 'Ça prend une minute. Tu peux couper ma voix avec le haut-parleur.',
    },
    {
      id: 'summary', target: '[data-tour="summary"]',
      title: 'Ici : ton compteur du jour',
      what: 'Ce que tu as déjà mangé, et ce qu’il te reste pour la journée.',
      why: 'Tu sais en un coup d’œil où tu en es, sans rien calculer.',
      how: 'Il se remplit tout seul quand tu coches tes aliments, et repart à zéro à minuit.',
    },
    {
      id: 'meal', target: '[data-tour="meal"]',
      title: 'Ici : tes repas',
      what: 'Chaque carte est un repas, avec les aliments et les quantités prévus pour toi.',
      why: 'Ton plan est calculé pour ton objectif : il suffit de le suivre.',
      how: 'Touche le titre d’un repas pour l’ouvrir ou le fermer.',
    },
    {
      id: 'item', target: '[data-tour="meal"] [data-tour="item"]', action: 'tap',
      title: 'À toi ! Touche cet aliment',
      what: 'C’est LE geste de l’app : tu as mangé un aliment, tu le coches.',
      why: 'C’est ce qui remplit ton compteur et fait avancer ta série.',
      how: '1 toucher = mangé. 2 = pas pris. 3 = on annule. Essaie maintenant.',
    },
    {
      id: 'item-done', target: '[data-tour="meal"] [data-tour="item"]',
      title: 'Bravo, c’est aussi simple que ça',
      what: 'L’aliment est compté dans ta journée.',
      how: 'Pas encore mangé ? Touche-le encore 2 fois pour revenir à zéro. Autre quantité ? Corrige le grammage dans la case « Réel ».',
    },
    {
      id: 'validate', target: '[data-tour="meal"] [data-tour="validate"]',
      title: 'Ici : « Tout valider »',
      what: 'Coche d’un coup tous les aliments du repas.',
      why: 'Tu as mangé exactement le plan ? Un seul toucher suffit.',
      how: 'Touche-le juste après ton repas.',
    },
    {
      id: 'swap', target: '[data-tour="meal"] [data-tour="swap"]',
      title: 'Ici : « Changer »',
      what: 'Remplace un aliment par un équivalent : poulet par poisson, riz par pâtes…',
      why: 'Ton plan s’adapte à ton frigo et à tes envies, pas l’inverse.',
      how: 'Touche « Changer », puis choisis l’aliment : les quantités sont recalculées.',
    },
    {
      id: 'add', target: '[data-tour="meal"] [data-tour="add"]',
      title: 'Ici : un aliment hors plan',
      what: 'Un café au lait, un resto, un extra : tu l’ajoutes ici. Il y a aussi un scanner de code-barres.',
      why: 'Ce qui n’est pas noté n’est pas compté. Pas de jugement : on note, c’est tout.',
      how: 'Touche ce bouton, puis cherche l’aliment ou scanne le produit.',
    },
    ...(modes.length > 1 ? [{
      id: 'modes', target: '[data-tour="modes"]',
      title: 'Ici : ton mode du jour',
      what: `Tu as plusieurs plans : ${modes.join(', ')}.`,
      why: 'Un jour d’entraînement demande plus d’énergie qu’un jour de repos.',
      how: 'Chaque matin, choisis le bon mode. Si tu changes en cours de journée, ce que tu as mangé est gardé.',
    }] : []),
    {
      id: 'weigh', target: '[data-tour="weigh"]', fallback: '[data-tour="nav-mesures"]',
      title: 'Les pesées',
      what: `En ce moment, tu te pèses le ${weighDays}. Ces jours-là, une carte « Pesée requise » apparaît dans le Journal.`,
      why: 'Ton plan s’ajuste sur la tendance de plusieurs pesées, jamais sur une seule.',
      how: 'Au réveil, à jeun, après les toilettes. Tu notes le poids dans l’onglet Mesures.',
    },
    {
      id: 'journey', target: '[data-tour="journey"]',
      title: 'Ici : mon parcours',
      what: 'Ta série de jours, tes quêtes du jour et le chemin que je parcours avec toi.',
      why: 'La régularité compte plus que la perfection. Un aliment coché suffit pour garder ta série.',
      how: 'Touche la carte pour voir le chemin et tes badges.',
    },
    {
      id: 'analyze', target: '[data-tour="analyze"]',
      title: 'Ici : le bilan IA',
      what: 'Une analyse de ta journée, avec des conseils pour ajuster.',
      why: 'Utile quand tu veux un avis, mais c’est facultatif.',
      how: 'Touche « Analyser » le soir. Ça utilise des crédits IA.',
    },
    {
      id: 'suivi', target: '[data-tour="nav-suivi"]',
      title: 'En bas : le Suivi',
      what: 'Ton score d’assiduité sur 14 jours.',
      why: 'Il monte quand tu suis ton plan : ni trop, ni trop peu.',
      how: 'Jettes-y un œil une fois par semaine.',
    },
    {
      id: 'help', target: '[data-tour="help"]',
      title: 'Et si tu oublies…',
      what: 'Ce point d’interrogation relance cette visite quand tu veux.',
      how: 'Ta routine : le matin, choisis ton mode. Après chaque repas, coche. Le soir, regarde ce qu’il te reste. À demain !',
    },
  ];
}

// --- Voix (celle du téléphone) ---------------------------------------------
export const voiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
function pickFrenchVoice() {
  const voices = window.speechSynthesis.getVoices() || [];
  const french = voices.filter(voice => /^fr([-_]|$)/i.test(voice.lang));
  const lang = (navigator.language || '').toLowerCase();
  const region = lang.startsWith('fr-ca') ? /fr[-_]ca/i : /fr[-_]fr/i;
  return french.find(voice => /premium|enhanced|amélie|amelie|thomas|google/i.test(voice.name) && region.test(voice.lang))
    || french.find(voice => region.test(voice.lang))
    || french[0]
    || null;
}
function speak(text) {
  if (!voiceSupported()) return;
  window.speechSynthesis.cancel();
  const utterance = new window.SpeechSynthesisUtterance(text);
  const voice = pickFrenchVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || 'fr-FR';
  utterance.rate = 1.04;
  utterance.pitch = 1.15;
  window.speechSynthesis.speak(utterance);
}
const stopVoice = () => { if (voiceSupported()) window.speechSynthesis.cancel(); };
const spokenText = step => [step.title, step.what, step.why && `Pourquoi ? ${step.why}`, step.how && `Comment ? ${step.how}`]
  .filter(Boolean).join(' ').replace(/[«»]/g, '').replace(/1 toucher/g, 'un toucher');

const isVisible = element => {
  if (!element) return false;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
};
function findTarget(step) {
  if (!step?.target) return null;
  const main = document.querySelector(step.target);
  if (isVisible(main)) return main;
  const fallback = step.fallback ? document.querySelector(step.fallback) : null;
  return isVisible(fallback) ? fallback : null;
}

export default function GuidedTour({ open, onClose, firstName, modes, weighInLabels, onBeforeStart, stage = 0 }) {
  const modesKey = (modes || []).join('|');
  const weighKey = (weighInLabels || []).join('|');
  const steps = useMemo(() => buildTourSteps({ firstName, modes, weighInLabels }), [firstName, modesKey, weighKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [voiceOn, setVoiceOn] = useState(() => { try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; } });
  const [started, setStarted] = useState(false);
  const [viewport, setViewport] = useState(() => ({ w: typeof window !== 'undefined' ? window.innerWidth : 390, h: typeof window !== 'undefined' ? window.innerHeight : 800 }));
  const targetRef = useRef(null);
  const bubbleRef = useRef(null);
  const [bubbleH, setBubbleH] = useState(240);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  // Chaque ouverture repart du début, sur le Journal.
  useEffect(() => {
    if (!open) return;
    setIndex(0); setStarted(false); setRect(null);
    onBeforeStart?.();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopVoice(), []);

  // Une étape dont l'élément n'est pas à l'écran (ex. un seul mode) est sautée.
  const go = useCallback(direction => {
    setIndex(current => {
      let candidate = Math.max(0, Math.min(steps.length - 1, current + direction));
      while (candidate > 0 && candidate < steps.length - 1 && steps[candidate].target && !findTarget(steps[candidate])) candidate += direction;
      return Math.max(0, Math.min(steps.length - 1, candidate));
    });
  }, [steps]);

  const measure = useCallback(() => {
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const element = targetRef.current;
    if (!isVisible(element)) { setRect(null); return; }
    const box = element.getBoundingClientRect();
    setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
  }, []);

  // Pépin « marche » jusqu'à l'élément : défilement doux, puis mesure.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const element = findTarget(step);
    targetRef.current = element;
    if (!element) { setRect(null); return undefined; }
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timers = [60, 320, 650, 1000].map(delay => setTimeout(measure, delay));
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { timers.forEach(clearTimeout); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, step.id, measure]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hauteur réelle de la bulle : elle ne doit jamais sortir de l'écran.
  useLayoutEffect(() => {
    if (open && bubbleRef.current) setBubbleH(bubbleRef.current.offsetHeight || 240);
  });

  // La voix démarre après un toucher (obligatoire sur iPhone).
  useEffect(() => {
    if (!open || !started) return;
    if (voiceOn) speak(spokenText(step)); else stopVoice();
  }, [open, started, step.id, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Étape interactive : on avance quand l'utilisateur touche vraiment l'élément.
  useEffect(() => {
    if (!open || step.action !== 'tap' || !targetRef.current) return undefined;
    const element = targetRef.current;
    let timer;
    const onTap = () => { timer = setTimeout(() => go(1), 450); };
    element.addEventListener('click', onTap, { once: true });
    return () => { element.removeEventListener('click', onTap); clearTimeout(timer); };
  }, [open, step.id, Boolean(rect)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const finish = () => { stopVoice(); onClose(); };
  const toggleVoice = () => {
    const value = !voiceOn;
    setVoiceOn(value);
    try { localStorage.setItem(VOICE_KEY, value ? 'on' : 'off'); } catch { /* stockage indisponible */ }
  };
  const begin = () => { setStarted(true); go(1); };

  const { w: viewportW, h: viewportH } = viewport;
  const pad = 8;
  const hole = rect ? {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(viewportW - 8, rect.width + pad * 2),
    height: Math.min(viewportH * 0.55, rect.height + pad * 2),
  } : null;

  // La bulle se place du côté où il y a le plus de place.
  const below = hole ? hole.top + hole.height / 2 < viewportH / 2 : false;
  const bubbleStyle = !hole
    ? { top: '52%', left: '50%', transform: 'translate(-50%, -30%)' }
    : below
      ? { top: Math.max(8, Math.min(hole.top + hole.height + 64, viewportH - bubbleH - 12)), left: '50%', transform: 'translateX(-50%)' }
      : { top: Math.max(8, Math.min(hole.top - 64 - bubbleH, viewportH - bubbleH - 12)), left: '50%', transform: 'translateX(-50%)' };
  const pepinSize = hole ? 58 : 96;
  const pepinLeft = hole ? Math.min(viewportW - pepinSize - 8, Math.max(8, hole.left + hole.width - pepinSize - 12)) : viewportW / 2 - pepinSize / 2;
  const pepinStyle = !hole
    ? { top: Math.max(16, viewportH * 0.52 - 250), left: pepinLeft }
    : below
      ? { top: hole.top + hole.height + 2, left: pepinLeft }
      : { top: Math.max(4, hole.top - pepinSize * 1.1 - 2), left: pepinLeft };

  const allowTap = step.action === 'tap';
  const blockers = hole ? [
    { top: 0, left: 0, right: 0, height: hole.top },
    { top: hole.top + hole.height, left: 0, right: 0, bottom: 0 },
    { top: hole.top, left: 0, width: hole.left, height: hole.height },
    { top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height },
  ] : [{ top: 0, left: 0, right: 0, bottom: 0 }];

  return (
    <div className="pointer-events-none fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      {/* Assombrissement autour de la cible ; il bloque les touchers ailleurs. */}
      {blockers.map((style, key) => <div key={key} className="pointer-events-auto absolute bg-stone-950/75 transition-all duration-300" style={style} />)}
      {/* La cible n'est touchable que pendant l'étape « À toi ». */}
      {hole && !allowTap && <div className="pointer-events-auto absolute" style={hole} />}
      {hole && (
        <div className="pointer-events-none absolute rounded-2xl transition-all duration-300" style={{ ...hole, boxShadow: `0 0 0 3px ${MINT}, 0 0 26px 6px rgba(92,255,200,0.5)` }}>
          {allowTap && <span className="absolute -right-2 -top-3 flex h-8 w-8 animate-bounce items-center justify-center rounded-full bg-white text-stone-900 shadow-lg"><Hand size={16} /></span>}
        </div>
      )}

      {/* Pépin se déplace d'un élément à l'autre */}
      <div className="pointer-events-none absolute transition-all duration-500 ease-out" style={pepinStyle}>
        <Mascot stage={stage} mood="happy" size={pepinSize} bounce />
      </div>

      {/* Bulle d'explication */}
      {/* Le conteneur porte la position ; l'intérieur porte l'animation (sinon les deux « transform » se marchent dessus). */}
      <div ref={bubbleRef} className="pointer-events-auto absolute w-[min(92vw,380px)] transition-all duration-300" style={bubbleStyle}>
      <div key={step.id} className="tour-in rounded-3xl bg-white p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <h2 id="tour-title" className="pt-1 text-[17px] font-bold leading-snug text-stone-900">{step.title}</h2>
          <div className="-mr-2 -mt-1 flex shrink-0">
            {voiceSupported() && <button type="button" onClick={toggleVoice} aria-label={voiceOn ? 'Couper la voix de Pépin' : 'Activer la voix de Pépin'} className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500">{voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>}
            <button type="button" onClick={finish} aria-label="Fermer la visite" className="flex h-10 w-10 items-center justify-center rounded-full text-stone-400"><X size={18} /></button>
          </div>
        </div>
        <div id="tour-text" className="mt-1 space-y-1.5 text-[13.5px] leading-relaxed text-stone-600">
          <p>{step.what}</p>
          {step.why && <p><span className="font-bold text-emerald-600">Pourquoi ? </span>{step.why}</p>}
          {step.how && <p><span className="font-bold text-sky-700">Comment ? </span>{step.how}</p>}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="mr-auto font-mono text-[11px] text-stone-400">{index + 1}/{steps.length}</span>
          {index > 0 && <button type="button" onClick={() => go(-1)} aria-label="Étape précédente" className="flex min-h-11 items-center justify-center rounded-xl border border-stone-200 px-3 text-stone-600"><ArrowLeft size={17} /></button>}
          {index === 0
            ? <button type="button" onClick={begin} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-sm font-bold text-white">Suis-moi <ArrowRight size={16} /></button>
            : allowTap
              ? <button type="button" onClick={() => go(1)} className="min-h-11 rounded-xl px-3 text-xs font-semibold text-stone-500">Passer</button>
              : <button type="button" onClick={() => (last ? finish() : go(1))} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-sm font-bold text-white">{last ? 'C’est parti' : 'Suivant'} {!last && <ArrowRight size={16} />}</button>}
        </div>
      </div>
      </div>
    </div>
  );
}
