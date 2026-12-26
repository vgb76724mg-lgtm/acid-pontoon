// Perpoker Face — original British-satire pub-regular caricatures for the Pub Table House Bots (bespoke SVG, JS47).
import type { ReactElement, ReactNode } from "react";

type P = { id: string };
const Face = ({ skin = "#f1c27d", children }: { skin?: string; children?: ReactNode }) => (
  <>
    <ellipse cx="30" cy="62" rx="7" ry="9" fill={skin} stroke="#3b2416" strokeWidth="2" />
    <ellipse cx="90" cy="62" rx="7" ry="9" fill={skin} stroke="#3b2416" strokeWidth="2" />
    <path d="M32 52 Q32 22 60 22 Q88 22 88 52 Q88 86 60 92 Q32 86 32 52 Z" fill={skin} stroke="#3b2416" strokeWidth="2.5" />
    {children}
  </>
);
const Eyes = ({ y = 56, dx = 0, look = 0 }: { y?: number; dx?: number; look?: number }) => (
  <>
    <ellipse cx={48 + dx} cy={y} rx="6" ry="6.5" fill="#fff" stroke="#3b2416" strokeWidth="1.5" />
    <ellipse cx={72 - dx} cy={y} rx="6" ry="6.5" fill="#fff" stroke="#3b2416" strokeWidth="1.5" />
    <circle cx={48 + dx + look} cy={y + 0.5} r="3" fill="#2b1a10" />
    <circle cx={72 - dx + look} cy={y + 0.5} r="3" fill="#2b1a10" />
  </>
);

function BigKev({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Big Kev">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#66bb6a" /><stop offset="1" stopColor="#1b5e20" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M8 120 Q14 96 40 92 L60 100 L80 92 Q106 96 112 120 Z" fill="#37474f" stroke="#1b1b1b" strokeWidth="2" />
      <Face skin="#e8a878">
        <ellipse cx="60" cy="78" rx="22" ry="12" fill="#c98a62" opacity="0.55" />
        <Eyes />
        <path d="M40 47 Q48 43 56 47" stroke="#3b2416" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M64 47 Q72 43 80 47" stroke="#3b2416" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M60 58 Q56 70 62 71" stroke="#a8653f" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M46 78 Q60 86 74 78" stroke="#5a2d1a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </Face>
      {/* flat cap */}
      <path d="M30 44 Q30 16 60 15 Q90 16 90 44 Q75 36 60 37 Q45 36 30 44 Z" fill="#5d4037" stroke="#2b1a10" strokeWidth="2.5" />
      <path d="M28 44 Q60 34 94 45 Q92 52 80 50 Q55 44 30 51 Z" fill="#4e342e" stroke="#2b1a10" strokeWidth="2" />
      <circle cx="60" cy="17" r="3" fill="#3e2723" />
    </svg>
  );
}

function Brenda({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Brenda">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#f48fb1" /><stop offset="1" stopColor="#ad1457" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M10 120 Q16 98 42 94 L60 102 L78 94 Q104 98 110 120 Z" fill="#f06292" stroke="#4a0d2a" strokeWidth="2" />
      {/* big hair behind */}
      <path d="M22 70 Q14 30 40 16 Q60 6 82 16 Q106 30 98 72 Q96 92 86 96 L84 50 L36 50 L34 96 Q24 92 22 70 Z" fill="#f6d365" stroke="#8a6a12" strokeWidth="2.5" />
      <Face skin="#f6c9a0">
        <Eyes />
        <path d="M41 48 Q48 44 55 48" stroke="#8a6a12" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M65 46 Q72 42 79 47" stroke="#8a6a12" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <circle cx="42" cy="68" r="5" fill="#f28b82" opacity="0.7" /><circle cx="78" cy="68" r="5" fill="#f28b82" opacity="0.7" />
        <path d="M48 76 Q60 86 73 75 Q60 80 48 76 Z" fill="#c2185b" stroke="#7a0f3a" strokeWidth="1.5" />
      </Face>
      {/* fringe */}
      <path d="M32 46 Q36 20 60 20 Q86 20 88 46 Q76 34 66 40 Q60 30 52 40 Q42 34 32 46 Z" fill="#f6d365" stroke="#8a6a12" strokeWidth="2" />
      <circle cx="30" cy="74" r="4" fill="none" stroke="#ffd54f" strokeWidth="2.5" />
      <circle cx="90" cy="74" r="4" fill="none" stroke="#ffd54f" strokeWidth="2.5" />
    </svg>
  );
}

function DodgyDave({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Dodgy Dave">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#a1887f" /><stop offset="1" stopColor="#3e2723" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M10 120 Q16 98 42 94 L60 102 L78 94 Q104 98 110 120 Z" fill="#263238" stroke="#111" strokeWidth="2" />
      <path d="M52 94 L60 104 L68 94 L64 120 L56 120 Z" fill="#ffb300" />
      <Face skin="#e0b089">
        <Eyes look={3} />
        <path d="M40 49 L56 46" stroke="#2b1a10" strokeWidth="3" strokeLinecap="round" />
        <path d="M64 45 L80 49" stroke="#2b1a10" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 58 Q57 69 62 70" stroke="#a8704a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M50 73 Q60 71 70 73 Q60 76 50 73 Z" fill="#3e2723" />
        <path d="M50 80 Q58 84 72 77" stroke="#4e2a1a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </Face>
      {/* beanie */}
      <path d="M31 46 Q30 14 60 13 Q90 14 89 46 Z" fill="#37474f" stroke="#1b1b1b" strokeWidth="2.5" />
      <rect x="28" y="40" width="64" height="11" rx="5" fill="#455a64" stroke="#1b1b1b" strokeWidth="2.5" />
      <circle cx="60" cy="12" r="4" fill="#546e7a" stroke="#1b1b1b" strokeWidth="2" />
    </svg>
  );
}

function PoshNigel({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Posh Nigel">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#7986cb" /><stop offset="1" stopColor="#1a237e" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M10 120 Q16 96 42 92 L60 100 L78 92 Q104 96 110 120 Z" fill="#283593" stroke="#0d1240" strokeWidth="2" />
      <path d="M50 94 L60 104 L70 94 L66 101 L60 120 L54 101 Z" fill="#fafafa" />
      <path d="M54 100 L66 100 L63 107 L57 107 Z" fill="#c62828" stroke="#7f0000" strokeWidth="1" />
      <Face skin="#f3cfae">
        <Eyes y={57} />
        <circle cx="72" cy="57" r="9" fill="none" stroke="#d4af37" strokeWidth="2.5" />
        <path d="M81 60 Q88 72 86 86" stroke="#d4af37" strokeWidth="1.5" fill="none" />
        <path d="M41 49 L55 51" stroke="#4e342e" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M65 51 L79 47" stroke="#4e342e" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M60 59 L57 70 L63 70" stroke="#c49a78" strokeWidth="2" fill="none" />
        <path d="M50 80 Q60 76 70 80" stroke="#6d3b2a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </Face>
      {/* slick side-parted hair */}
      <path d="M31 46 Q30 18 60 17 Q90 18 89 44 Q80 30 62 32 Q50 26 40 36 Q34 40 31 46 Z" fill="#3e2723" stroke="#1b0f0a" strokeWidth="2.5" />
      <path d="M60 18 Q58 26 52 30" stroke="#8d6e63" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function AuntiePat({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Auntie Pat">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#ce93d8" /><stop offset="1" stopColor="#6a1b9a" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M10 120 Q16 98 42 94 L60 102 L78 94 Q104 98 110 120 Z" fill="#7b1fa2" stroke="#38006b" strokeWidth="2" />
      <circle cx="60" cy="104" r="4" fill="#ffd54f" stroke="#8a6a12" strokeWidth="1.5" />
      {/* grey curls */}
      {[[30, 40], [38, 26], [52, 18], [68, 18], [82, 26], [90, 40], [26, 56], [94, 56], [28, 70], [92, 70]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="11" fill="#d7d7dc" stroke="#8a8a96" strokeWidth="2" />
      ))}
      <Face skin="#f2c9a8">
        <Eyes />
        <circle cx="48" cy="56" r="9.5" fill="none" stroke="#b71c1c" strokeWidth="2.5" />
        <circle cx="72" cy="56" r="9.5" fill="none" stroke="#b71c1c" strokeWidth="2.5" />
        <path d="M57.5 56 L62.5 56" stroke="#b71c1c" strokeWidth="2.5" />
        <path d="M60 60 Q57 70 62 71" stroke="#c48a66" strokeWidth="2" fill="none" />
        <circle cx="42" cy="68" r="5" fill="#ef9a9a" opacity="0.8" /><circle cx="78" cy="68" r="5" fill="#ef9a9a" opacity="0.8" />
        <path d="M47 77 Q60 88 73 77" stroke="#8e2f4a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </Face>
      <path d="M34 42 Q44 26 60 26 Q78 26 86 42 Q72 34 60 36 Q46 34 34 42 Z" fill="#d7d7dc" stroke="#8a8a96" strokeWidth="2" />
    </svg>
  );
}

function SparkySid({ id }: P) {
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="Sparky Sid">
      <defs><radialGradient id={id} cx="0.4" cy="0.3" r="0.8"><stop offset="0" stopColor="#ffe082" /><stop offset="1" stopColor="#f57f17" /></radialGradient></defs>
      <circle cx="60" cy="60" r="60" fill={"url(#" + id + ")"} />
      <path d="M10 120 Q16 98 42 94 L60 102 L78 94 Q104 98 110 120 Z" fill="#fdd835" stroke="#5d4037" strokeWidth="2" />
      <path d="M46 96 L60 104 L74 96" stroke="#90a4ae" strokeWidth="4" fill="none" />
      {/* ginger spikes */}
      <path d="M30 48 L34 26 L42 38 L46 18 L54 34 L60 14 L66 34 L74 18 L78 38 L86 26 L90 48 Z" fill="#e65100" stroke="#7a2a00" strokeWidth="2" />
      <Face skin="#f8d2b0">
        {[[44, 66], [48, 70], [72, 66], [76, 70], [46, 72], [74, 72]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.3" fill="#c97b4a" />)}
        <ellipse cx="48" cy="57" rx="6" ry="6.5" fill="#fff" stroke="#3b2416" strokeWidth="1.5" />
        <circle cx="48" cy="57.5" r="3" fill="#2b1a10" />
        {/* wink */}
        <path d="M66 58 Q72 53 78 58" stroke="#3b2416" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M41 48 L55 46" stroke="#bf360c" strokeWidth="3" strokeLinecap="round" />
        <path d="M65 45 L79 48" stroke="#bf360c" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 59 Q57 69 62 70" stroke="#c48a66" strokeWidth="2" fill="none" />
        <path d="M46 76 Q60 88 75 75" stroke="#6d3b2a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </Face>
      {/* safety goggles pushed up */}
      <rect x="34" y="36" width="52" height="10" rx="5" fill="#4fc3f7" opacity="0.85" stroke="#01579b" strokeWidth="2" />
      <path d="M34 41 L28 44 M86 41 L92 44" stroke="#01579b" strokeWidth="3" />
    </svg>
  );
}

export const PUB_AVATARS: Record<string, (p: P) => ReactElement> = {
  pub_kev: BigKev, pub_brenda: Brenda, pub_dave: DodgyDave, pub_nigel: PoshNigel, pub_pat: AuntiePat, pub_sid: SparkySid,
};
export const PUB_BOT_INFO: Record<string, { name: string; tagline: string }> = {
  pub_kev: { name: "Big Kev", tagline: "Steady as the bar stool" },
  pub_brenda: { name: "Brenda", tagline: "Cheeky, chatty, dangerous" },
  pub_dave: { name: "Dodgy Dave", tagline: "Loose bluffer, shifty eyes" },
  pub_nigel: { name: "Posh Nigel", tagline: "Tight, grumpy, particular" },
  pub_pat: { name: "Auntie Pat", tagline: "Fearless, never backs down" },
  pub_sid: { name: "Sparky Sid", tagline: "Sparky, jumpy, unpredictable" },
};
export function PubAvatar({ botKey, size, active, name }: { botKey: string; size: number; active?: boolean; name: string }) {
  const C = PUB_AVATARS[botKey] || BigKev;
  const info = PUB_BOT_INFO[botKey];
  return (
    <div className={"avatar portrait pub-avatar" + (active ? " active" : "")} data-portrait={botKey} data-pub-bot={botKey} style={{ width: size, height: size, overflow: "hidden" }} title={info ? name + " — " + info.tagline : name}>
      <C id={"pbg-" + botKey + "-" + size} />
    </div>
  );
}
