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
  const imgs = ex?.images || [];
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
        <img src={imgs[frame]} alt={`Démonstration : ${ex.name}`} className="w-full h-full object-contain" loading="lazy" />
      ) : (
        <div className="text-center text-[13px] text-[#5C6875] px-6">Pas d’image pour cet exercice. Regarde la vidéo YouTube juste en dessous.</div>
      )}
      {ex.video && (
        <button type="button" onClick={() => setShowVideo(true)} className="absolute bottom-3 right-3 h-10 px-3 rounded-full bg-ink/85 text-lime text-[13px] font-semibold flex items-center gap-1">
          <Play size={14} fill="#C8F031" /> Vidéo
        </button>
      )}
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
