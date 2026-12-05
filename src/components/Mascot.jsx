// Pépine : petite graine qui grandit avec la régularité du client.
// stage 0 = graine, 1 = première feuille, 2 = deux feuilles, 3 = bandeau d'athlète, 4 = médaille.
// mood : 'happy' (journée validée), 'idle' (en attente), 'sleepy' (rien encore aujourd'hui).
export default function Mascot({ stage = 0, mood = 'happy', size = 64, className = '', bounce = false }) {
  const eyesClosed = mood === 'sleepy';
  return (
    <svg
      viewBox="0 0 100 110"
      width={size}
      height={size * 1.1}
      className={`${bounce ? 'pepin-bounce' : ''} ${className}`}
      role="img"
      aria-label={`Pépine, ta mascotte, stade ${stage + 1}`}
    >
      <defs>
        <linearGradient id="pepin-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8dffd9" />
          <stop offset="100%" stopColor="#2fd39b" />
        </linearGradient>
        <linearGradient id="pepin-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c6ff7a" />
          <stop offset="100%" stopColor="#5fd05a" />
        </linearGradient>
      </defs>
      {/* ombre */}
      <ellipse cx="50" cy="104" rx="24" ry="4" fill="rgba(0,0,0,0.25)" />
      {/* feuilles selon le stade */}
      {stage >= 1 && (
        <path d="M50 26 C 48 14, 38 6, 26 8 C 30 20, 40 26, 50 26 Z" fill="url(#pepin-leaf)" stroke="#2f8f3a" strokeWidth="1.5" />
      )}
      {stage >= 2 && (
        <path d="M50 26 C 52 12, 64 4, 77 7 C 72 20, 61 26, 50 26 Z" fill="url(#pepin-leaf)" stroke="#2f8f3a" strokeWidth="1.5" />
      )}
      {stage >= 1 && <path d="M50 30 L50 22" stroke="#2f8f3a" strokeWidth="3" strokeLinecap="round" />}
      {/* pieds */}
      <ellipse cx="38" cy="99" rx="9" ry="5" fill="#1d6f55" />
      <ellipse cx="62" cy="99" rx="9" ry="5" fill="#1d6f55" />
      {/* corps */}
      <path d="M50 28 C 76 28, 84 52, 82 70 C 80 90, 66 98, 50 98 C 34 98, 20 90, 18 70 C 16 52, 24 28, 50 28 Z" fill="url(#pepin-body)" stroke="#1d8f6a" strokeWidth="2" />
      {/* reflet */}
      <ellipse cx="36" cy="46" rx="7" ry="10" fill="rgba(255,255,255,0.35)" transform="rotate(-20 36 46)" />
      {/* bandeau */}
      {stage >= 3 && (
        <g>
          <path d="M22 50 C 38 44, 62 44, 79 50 L 80 57 C 62 51, 38 51, 21 57 Z" fill="#ff5c8a" />
          <path d="M79 52 L 90 47 L 88 57 Z" fill="#ff5c8a" />
        </g>
      )}
      {/* yeux */}
      {eyesClosed ? (
        <g stroke="#0b2b22" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M34 64 Q 39 68 44 64" />
          <path d="M56 64 Q 61 68 66 64" />
        </g>
      ) : (
        <g>
          <ellipse cx="39" cy="63" rx="5" ry="6.5" fill="#0b2b22" />
          <ellipse cx="61" cy="63" rx="5" ry="6.5" fill="#0b2b22" />
          <circle cx="40.8" cy="60.6" r="1.8" fill="#fff" />
          <circle cx="62.8" cy="60.6" r="1.8" fill="#fff" />
        </g>
      )}
      {/* joues */}
      <ellipse cx="30" cy="73" rx="5" ry="3" fill="rgba(255,120,150,0.45)" />
      <ellipse cx="70" cy="73" rx="5" ry="3" fill="rgba(255,120,150,0.45)" />
      {/* bouche */}
      {mood === 'happy'
        ? <path d="M43 75 Q 50 83 57 75" stroke="#0b2b22" strokeWidth="3" fill="none" strokeLinecap="round" />
        : <path d="M45 77 Q 50 79 55 77" stroke="#0b2b22" strokeWidth="3" fill="none" strokeLinecap="round" />}
      {/* médaille */}
      {stage >= 4 && (
        <g>
          <path d="M44 84 L 50 92 L 56 84" stroke="#38d9ff" strokeWidth="3" fill="none" />
          <circle cx="50" cy="94" r="6" fill="#ffc561" stroke="#c98a1a" strokeWidth="1.5" />
          <path d="M50 90.5 L51.2 93 L54 93.3 L51.9 95.1 L52.5 97.8 L50 96.4 L47.5 97.8 L48.1 95.1 L46 93.3 L48.8 93 Z" fill="#fff6d6" />
        </g>
      )}
    </svg>
  );
}
