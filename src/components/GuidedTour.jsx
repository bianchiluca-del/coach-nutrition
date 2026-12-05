import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Hand, Volume2, VolumeX, X } from 'lucide-react';
import Mascot from './Mascot.jsx';
import { speak, stopVoice } from '../lib/voice.js';
import { buildTourSteps, spokenText } from '../lib/tourSteps.js';

// ---------------------------------------------------------------------------
// Visite guidée : Pépine se déplace dans la VRAIE interface, met en lumière
// l'élément dont elle parle et explique quoi / pourquoi / comment.
// Voix : enregistrements de Pépine (public/audio/pepine), gratuits, aucun token.
// ---------------------------------------------------------------------------

const VOICE_KEY = 'coach-nutrition:tour-voice';
const MINT = '#5cffc8';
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

  // Pépine « marche » jusqu'à l'élément : défilement doux, puis mesure.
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

  // Voix de Pépine : enregistrements audio (identiques pour tous) ;
  // la voix du téléphone ne sert que de secours si un fichier manque.
  const audioRef = useRef(null);
  const stopAll = useCallback(() => { audioRef.current?.pause(); stopVoice(); }, []);
  const playStep = useCallback(target => {
    stopAll();
    if (!target.audio) { speak(spokenText(target)); return; }
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    let fellBack = false;
    const fallback = () => { if (!fellBack) { fellBack = true; speak(spokenText(target)); } };
    audio.onerror = fallback;
    audio.src = `./audio/pepine/${target.audio}.mp3`;
    audio.play().catch(fallback);
  }, [stopAll]);
  // Le son démarre après un toucher (obligatoire sur iPhone), puis suit chaque étape.
  useEffect(() => {
    if (!open || !started) return;
    if (voiceOn) playStep(step); else stopAll();
  }, [open, started, step.id, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => audioRef.current?.pause(), []);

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

  const finish = () => { stopAll(); onClose(); };
  const toggleVoice = () => {
    const value = !voiceOn;
    setVoiceOn(value);
    try { localStorage.setItem(VOICE_KEY, value ? 'on' : 'off'); } catch { /* stockage indisponible */ }
  };
  const begin = () => {
    // Débloque le lecteur audio pendant le toucher (iPhone), avant le changement d'étape.
    if (voiceOn) { if (!audioRef.current) audioRef.current = new Audio(); audioRef.current.muted = false; audioRef.current.play().catch(() => {}); }
    setStarted(true); go(1);
  };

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

      {/* Pépine se déplace d'un élément à l'autre */}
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
            <button type="button" onClick={toggleVoice} aria-label={voiceOn ? 'Couper la voix de Pépine' : 'Activer la voix de Pépine'} className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500">{voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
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
            ? <>
                {voiceOn && !started && <button type="button" onClick={() => setStarted(true)} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-bold text-stone-700"><Volume2 size={16} /> Écoute-moi</button>}
                <button type="button" onClick={begin} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-sm font-bold text-white">Suis-moi <ArrowRight size={16} /></button>
              </>
            : allowTap
              ? <button type="button" onClick={() => go(1)} className="min-h-11 rounded-xl px-3 text-xs font-semibold text-stone-500">Passer</button>
              : <button type="button" onClick={() => (last ? finish() : go(1))} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-sm font-bold text-white">{last ? 'C’est parti' : 'Suivant'} {!last && <ArrowRight size={16} />}</button>}
        </div>
      </div>
      </div>
    </div>
  );
}
