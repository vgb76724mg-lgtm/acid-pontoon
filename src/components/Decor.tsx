// Original tasteful felt & rail details: subtle Q, PATRIOTS & HIGH ROLLERS felt, Union Jack & US rail pins, faint crowned bear + 123 · 321.

export function FeltWatermark() {
  return (
    <svg className="felt-wm" viewBox="0 0 900 500" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <path id="ap-arc-top" d="M 140 255 A 310 175 0 0 1 760 255" />
        <path id="ap-arc-bottom" d="M 160 250 A 290 165 0 0 0 740 250" />
        <linearGradient id="ap-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe58a" />
          <stop offset="50%" stopColor="#d4af37" />
          <stop offset="100%" stopColor="#f5cf6b" />
        </linearGradient>
      </defs>
      <ellipse cx="450" cy="250" rx="340" ry="188" fill="none" stroke="url(#ap-gold)" strokeWidth="2.2" opacity="0.22" />
      <ellipse cx="450" cy="250" rx="330" ry="178" fill="none" stroke="url(#ap-gold)" strokeWidth="1" strokeDasharray="6 6" opacity="0.18" />
      <g opacity="0.13" fill="url(#ap-gold)" stroke="url(#ap-gold)">
        <text x="450" y="318" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="220" strokeWidth="1.5">Q</text>
      </g>
      <text className="felt-arc" fill="#ffe9a8" opacity="0.30" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="25" letterSpacing="8">
        <textPath href="#ap-arc-top" startOffset="50%" textAnchor="middle">★  PATRIOTS &amp; HIGH ROLLERS  ★</textPath>
      </text>
      <text className="felt-arc" fill="#ffe9a8" opacity="0.26" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="20" letterSpacing="6">
        <textPath href="#ap-arc-bottom" startOffset="50%" textAnchor="middle">ACID PONTOON · UK 21 · FREE PLAY-MONEY</textPath>
      </text>
    </svg>
  );
}

export function PinUK({ size = 26 }: { size?: number }) {
  return (
    <svg className="flag-pin" width={size} height={size * 0.72} viewBox="0 0 60 42" aria-label="Union Jack enamel pin" role="img">
      <defs><clipPath id="pin-uk-clip"><rect x="3" y="3" width="54" height="36" rx="5" /></clipPath></defs>
      <rect x="1" y="1" width="58" height="40" rx="7" fill="#d4af37" stroke="#6b4e0f" strokeWidth="1.5" />
      <g clipPath="url(#pin-uk-clip)">
        <rect x="3" y="3" width="54" height="36" fill="#1f3a8a" />
        <path d="M3 3 L57 39 M57 3 L3 39" stroke="#fff" strokeWidth="8" />
        <path d="M3 3 L57 39 M57 3 L3 39" stroke="#c8102e" strokeWidth="3" />
        <path d="M30 3 V39 M3 21 H57" stroke="#fff" strokeWidth="12" />
        <path d="M30 3 V39 M3 21 H57" stroke="#c8102e" strokeWidth="7" />
      </g>
      <rect x="3" y="3" width="54" height="36" rx="5" fill="none" stroke="#fff6" strokeWidth="1" />
      <ellipse cx="14" cy="9" rx="7" ry="2.5" fill="#fff" opacity="0.35" transform="rotate(-18 14 9)" />
    </svg>
  );
}

const STAR = "M0,-2.2 L0.65,-0.7 L2.2,-0.7 L0.95,0.25 L1.4,1.8 L0,0.85 L-1.4,1.8 L-0.95,0.25 L-2.2,-0.7 L-0.65,-0.7Z";
export function PinUS({ size = 26 }: { size?: number }) {
  const stars = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) stars.push(<path key={r + "-" + c} d={STAR} transform={"translate(" + (7 + c * 4.4 + (r % 2) * 1.2) + " " + (6.5 + r * 4.2) + ") scale(0.62)"} fill="#fff" />);
  return (
    <svg className="flag-pin" width={size} height={size * 0.72} viewBox="0 0 60 42" aria-label="US flag enamel pin" role="img">
      <defs><clipPath id="pin-us-clip"><rect x="3" y="3" width="54" height="36" rx="5" /></clipPath></defs>
      <rect x="1" y="1" width="58" height="40" rx="7" fill="#d4af37" stroke="#6b4e0f" strokeWidth="1.5" />
      <g clipPath="url(#pin-us-clip)">
        <rect x="3" y="3" width="54" height="36" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} x="3" y={3 + i * (36 / 13)} width="54" height={36 / 13} fill="#b22234" />)}
        <rect x="3" y="3" width="26" height={7 * (36 / 13)} fill="#3c3b6e" />
        {stars}
      </g>
      <rect x="3" y="3" width="54" height="36" rx="5" fill="none" stroke="#fff6" strokeWidth="1" />
      <ellipse cx="14" cy="9" rx="7" ry="2.5" fill="#fff" opacity="0.35" transform="rotate(-18 14 9)" />
    </svg>
  );
}

export function CrownBear() {
  return (
    <svg className="bg-easter" viewBox="0 0 260 220" aria-hidden="true">
      <g fill="none" stroke="#ffe599" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 88 54 L 96 30 L 114 44 L 130 24 L 146 44 L 164 30 L 172 54 Z" fill="#ffe599" fillOpacity="0.18" />
        <circle cx="96" cy="27" r="3" fill="#ffe599" /><circle cx="130" cy="20" r="3.5" fill="#ffe599" /><circle cx="164" cy="27" r="3" fill="#ffe599" />
        <circle cx="88" cy="76" r="14" /><circle cx="172" cy="76" r="14" />
        <ellipse cx="130" cy="112" rx="48" ry="44" fill="#ffe599" fillOpacity="0.08" />
        <ellipse cx="130" cy="126" rx="18" ry="13" />
        <polygon points="124,119 136,119 130,126" fill="#ffe599" />
        <circle cx="111" cy="100" r="3.5" fill="#ffe599" /><circle cx="149" cy="100" r="3.5" fill="#ffe599" />
        <path d="M 122 132 Q 130 139 138 132" />
      </g>
      <text x="130" y="185" textAnchor="middle" fill="#ffe599" fontFamily="Georgia, serif" fontSize="15" letterSpacing="5" fontWeight="700">123 · 321</text>
      <text x="130" y="206" textAnchor="middle" fill="#ffe599" fontFamily="Georgia, serif" fontSize="12" letterSpacing="6" opacity="0.75">589</text>
    </svg>
  );
}
