import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, Play } from 'lucide-react';

export function Screen({ children, className = '' }) {
  return <div className={`min-h-screen bg-ink text-[#F2F5F7] font-sans flex flex-col ${className}`}>{children}</div>;
}

export function TopBar({ title, subtitle, onBack, right }) {
  return (
    <div className="safe-top px-5 pb-2 flex items-center gap-3">
      {onBack && (
        <button type="button" aria-label="Retour" onClick={onBack} className="w-11 h-11 rounded-full bg-card flex items-center justify-center shrink-0 active:scale-95">
          <ChevronLeft size={20} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        {subtitle && <div className="text-[12px] text-mute">{subtitle}</div>}
        <h1 className="font-display text-[24px] font-bold leading-tight truncate">{title}</h1>
      </div>
      {right}
    </div>
  );
}

export function Primary({ children, onClick, disabled, className = '', type = 'button' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`h-[54px] w-full rounded-2xl bg-lime text-ink font-bold text-[16px] flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-40 ${className}`}>
      {children}
    </button>
  );
}

export function Secondary({ children, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick}
      className={`h-[48px] rounded-2xl border border-edge bg-card font-semibold text-[15px] px-4 active:scale-[0.98] ${className}`}>
      {children}
    </button>
  );
}

export function Chip({ on, children, onClick, className = '' }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-[44px] rounded-[14px] border px-3 py-2 text-left text-[14px] font-semibold active:scale-[0.98] ${on ? 'border-lime bg-limebg text-lime' : 'border-line bg-card text-[#F2F5F7]'} ${className}`}>
      {children}
    </button>
  );
}

export function Card({ children, className = '' }) {
  return <div className={`rounded-[22px] bg-card2 border border-edge p-4 ${className}`}>{children}</div>;
}

export function Sheet({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative max-h-[90vh] overflow-y-auto rounded-t-[26px] bg-card border-t border-edge px-5 pt-3 safe-bottom">
        <div className="mx-auto mb-2 h-1 w-10 rounded bg-[#3A4552]" />
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display text-[20px] font-bold">{title}</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="w-11 h-11 rounded-full bg-line flex items-center justify-center"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Animation de l'exercice : alterne les images de départ et d'arrivée.
export function ExerciseMedia({ ex, className = 'h-[180px]', autoPlayVideo = false }) {
  const [frame, setFrame] = useState(0);
  const [showVideo, setShowVideo] = useState(autoPlayVideo);
  const [broken, setBroken] = useState(false);
  const imgs = broken ? [] : ex?.images || [];
  useEffect(() => {
    if (imgs.length < 2) return undefined;
    const t = setInterval(() => setFrame((f) => (f + 1) % imgs.length), 900);
    return () => clearInterval(t);
  }, [imgs.length]);
  if (!ex) return null;
  if (showVideo && ex.video) {
    return <video src={ex.video} className={`w-full ${className} rounded-[20px] bg-black object-contain`} controls autoPlay muted loop playsInline />;
  }
  return (
    <div className={`relative w-full ${className} rounded-[20px] bg-white overflow-hidden flex items-center justify-center`}>
      {imgs.length ? (
        <img src={imgs[frame % imgs.length]} alt={`Démonstration : ${ex.name}`} className="w-full h-full object-contain" loading="lazy" onError={() => setBroken(true)} />
      ) : ['perinee', 'respiration'].includes(ex.pattern) || ex.tags?.includes('perinee') ? (
        <BreathingGuide ex={ex} />
      ) : (
        <StepsCard ex={ex} />
      )}
      <a href={youtubeUrl(ex)} target="_blank" rel="noreferrer" aria-label={`Voir ${ex.name} sur YouTube`}
        className="absolute bottom-3 left-3 h-10 px-3 rounded-full bg-[#E62117] text-white text-[13px] font-semibold flex items-center gap-1.5 no-underline">
        <Play size={14} fill="#FFFFFF" /> YouTube
      </a>
      {ex.video && (
        <button type="button" onClick={() => setShowVideo(true)} className="absolute bottom-3 right-3 h-10 px-3 rounded-full bg-ink/85 text-lime text-[13px] font-semibold flex items-center gap-1">
          <Play size={14} fill="#C8F031" /> Vidéo
        </button>
      )}
    </div>
  );
}

// Guide animé pour le périnée et la respiration : le cercle grossit à l'inspiration,
// rétrécit à l'expiration (c'est là qu'on serre et remonte le périnée).
const BREATH = {
  'cs-perinee-contraction-rapide': [['Inspire', 3, 'relâche tout'], ['Serre vite', 1, 'serre et remonte, puis relâche']],
  'cs-perinee-toux': [['Inspire', 3, 'relâche'], ['Serre, puis tousse', 3, 'verrouille avant l’effort']],
  'cs-respiration-diaphragme': [['Inspire', 4, 'les côtes s’ouvrent'], ['Expire', 6, 'comme dans une paille']],
};
const DEFAULT_BREATH = [['Inspire', 4, 'relâche le périnée'], ['Expire et serre', 6, 'serre et remonte le périnée']];

function BreathingGuide({ ex }) {
  const phases = BREATH[ex.id] || DEFAULT_BREATH;
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(phases[0][1]);
  useEffect(() => {
    const t = setInterval(() => {
      setLeft((l) => {
        if (l > 1) return l - 1;
        setI((k) => {
          const next = (k + 1) % phases.length;
          setLeft(phases[next][1]);
          return next;
        });
        return l;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phases]);
  const [label, secs, hint] = phases[i];
  const inhale = i === 0;
  return (
    <div className="w-full h-full bg-[#0F1A14] flex items-center justify-center gap-6 px-6" role="img" aria-label={`Guide de respiration : ${label}, ${left} secondes`}>
      <div className="relative w-[120px] h-[120px] flex items-center justify-center shrink-0">
        <div className="absolute rounded-full bg-lime/20 border-2 border-lime"
          style={{ width: inhale ? 120 : 56, height: inhale ? 120 : 56, transition: `all ${secs}s ease-in-out` }} />
        <span className="relative font-display text-[28px] font-bold text-lime">{left}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="font-display text-[22px] font-bold text-[#F2F5F7]">{label}</span>
        <span className="text-[14px] text-soft">{hint}</span>
      </div>
    </div>
  );
}

function StepsCard({ ex }) {
  const steps = (ex.instructions || []).slice(0, 3);
  return (
    <div className="w-full h-full bg-[#141C26] px-5 py-4 flex flex-col justify-center gap-2.5 overflow-hidden">
      {steps.map((t, k) => (
        <div key={k} className="flex gap-3 items-start">
          <span className="w-7 h-7 shrink-0 rounded-full bg-lime text-ink font-display font-bold text-[14px] flex items-center justify-center">{k + 1}</span>
          <span className="text-[14px] leading-snug text-[#F2F5F7]">{t}</span>
        </div>
      ))}
      {!steps.length && <span className="text-[14px] text-soft text-center">Regarde la vidéo juste en dessous.</span>}
    </div>
  );
}

export function youtubeUrl(ex) {
  const q = `${ex.nameEn || ex.name} exercise technique`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

export function Badge({ children, tone = 'mute' }) {
  const tones = {
    mute: 'bg-line text-soft', lime: 'bg-limebg text-lime', cyan: 'bg-cyanbg text-[#9FE3F7]',
    warn: 'bg-warnbg text-warn', danger: 'bg-dangerbg text-danger',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium ${tones[tone]}`}>{children}</span>;
}
