import { useEffect, useState } from "react";

const SUIT: Record<string, { glyph: string; two: string; four: string; name: string }> = {
  s: { glyph: "♠", two: "#111", four: "#111", name: "spades" },
  h: { glyph: "♥", two: "#d50000", four: "#d50000", name: "hearts" },
  d: { glyph: "♦", two: "#d50000", four: "#1565c0", name: "diamonds" },
  c: { glyph: "♣", two: "#111", four: "#2e7d32", name: "clubs" },
};
const RANK_LABEL: Record<string, string> = { T: "10" };
let fourColour = (() => { try { return localStorage.getItem("ap_four_colour") === "1"; } catch { return false; } })();
const subs = new Set<() => void>();
export function setFourColour(on: boolean) { fourColour = on; try { localStorage.setItem("ap_four_colour", on ? "1" : "0"); } catch { /* */ } subs.forEach((s) => s()); }
export function useFourColour(): boolean { const [v, setV] = useState(fourColour); useEffect(() => { const s = () => setV(fourColour); subs.add(s); return () => { subs.delete(s); }; }, []); return v; }

export function PlayingCard({
  card, w = 60, faceDown = false, dim = false, highlight = false, className = "", bigIndex = false,
}: {
  card?: string | null; w?: number; faceDown?: boolean; dim?: boolean; highlight?: boolean; className?: string; bigIndex?: boolean;
}) {
  const four = useFourColour();
  const h = Math.round(w * 1.4);
  if (faceDown || !card) {
    return (
      <svg className={"pcard back " + className} width={w} height={h} viewBox="0 0 100 140" data-card="back" aria-label="face-down card">
        <defs>
          <pattern id="apback" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="12" height="12" fill="#b71c1c" /><rect width="6" height="12" fill="#8e1414" />
          </pattern>
        </defs>
        <rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#222" strokeWidth="1.5" />
        <rect x="7" y="7" width="86" height="126" rx="6" fill="url(#apback)" stroke="#fff3" />
        <circle cx="50" cy="70" r="19" fill="#fff" stroke="#ffd54f" strokeWidth="3" />
        <text x="50" y="77" textAnchor="middle" fontSize="18" fontWeight="900" fill="#b71c1c" fontFamily="Arial Black, Arial, sans-serif">21</text>
        <text x="50" y="112" textAnchor="middle" fontSize="20" fontStyle="italic" fontWeight="700" fill="#ffd76a" opacity="0.55" fontFamily="Georgia, 'Times New Roman', serif">Q</text>
        <text x="50" y="30" textAnchor="middle" fontSize="13" fill="#ffd76a" opacity="0.4" fontFamily="Georgia, serif">✦</text>
      </svg>
    );
  }
  const r = card[0], s = card[1];
  const su = SUIT[s];
  const col = four ? su.four : su.two;
  const label = RANK_LABEL[r] || r;
  return (
    <svg className={"pcard face " + (dim ? "dim " : "") + (highlight ? "hl " : "") + className} width={w} height={h} viewBox="0 0 100 140" data-card={card} aria-label={label + " of " + su.name}>
      <rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke={highlight ? "#ffd600" : "#222"} strokeWidth={highlight ? 5 : 1.5} />
      {bigIndex ? (
        <>
          <text x="8" y="44" fontSize={label.length > 1 ? 40 : 48} fontWeight="900" fill={col} stroke={col} strokeWidth="1.5" fontFamily="Arial Black, Arial, sans-serif" letterSpacing="-3">{label}</text>
          <text x="11" y="84" fontSize="38" fill={col}>{su.glyph}</text>
        </>
      ) : (
        <>
          <text x="9" y="36" fontSize={label.length > 1 ? 30 : 36} fontWeight="900" fill={col} fontFamily="Arial Black, Arial, sans-serif" letterSpacing="-2">{label}</text>
          <text x="10" y="64" fontSize="28" fill={col}>{su.glyph}</text>
        </>
      )}
      <text x="64" y="118" fontSize="58" fill={col} textAnchor="middle">{su.glyph}</text>
      <g transform="rotate(180 50 70)"><text x="9" y="30" fontSize="22" fontWeight="900" fill={col} fontFamily="Arial Black, Arial, sans-serif">{label}</text></g>
    </svg>
  );
}
