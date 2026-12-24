// Perpoker additions (24 Dec 2026, JS47) — proper chip stacks for every seat's Acid Chips.
// Banked 19 Dec 2026: a visual stack that grows taller (higher-denomination colours) when winning and shrinks when losing.
// Denominations (play-money Acid Chips): 5 red, 25 green, 100 blue, 500 black, 1000 purple.
import { useEffect, useRef, useState } from "react";

const DENOMS: { v: number; c: string; edge: string }[] = [
  { v: 1000, c: "#6a1b9a", edge: "#e1bee7" },
  { v: 500, c: "#1c1c1c", edge: "#fafafa" },
  { v: 100, c: "#1565c0", edge: "#e3f2fd" },
  { v: 25, c: "#2e7d32", edge: "#e8f5e9" },
  { v: 5, c: "#c62828", edge: "#ffebee" },
];

/** Break an amount into up to maxCols columns of chips, each at most maxPer tall. */
export function breakStack(amount: number, maxCols = 3, maxPer = 7): { c: string; edge: string; n: number }[] {
  let left = Math.max(0, Math.floor(amount));
  const cols: { c: string; edge: string; n: number }[] = [];
  for (const d of DENOMS) {
    let n = Math.floor(left / d.v);
    left -= n * d.v;
    while (n > 0 && cols.length < maxCols) { const take = Math.min(n, maxPer); cols.push({ c: d.c, edge: d.edge, n: take }); n -= take; }
    if (cols.length >= maxCols) break;
  }
  if (!cols.length && amount > 0) cols.push({ c: DENOMS[4].c, edge: DENOMS[4].edge, n: 1 });
  return cols;
}

export function SeatChipStack({ amount, size = "sm", hero = false }: { amount: number; size?: "sm" | "md" | "lg"; hero?: boolean }) {
  const prev = useRef(amount);
  const [dir, setDir] = useState<"" | "up" | "down">("");
  useEffect(() => {
    if (amount !== prev.current) {
      setDir(amount > prev.current ? "up" : "down");
      prev.current = amount;
      const t = window.setTimeout(() => setDir(""), 900);
      return () => window.clearTimeout(t);
    }
  }, [amount]);
  const cols = breakStack(amount, size === "sm" ? 2 : 3, size === "lg" ? 8 : 6);
  return (
    <span className={"seat-chips sz-" + size + (hero ? " hero" : "") + (dir ? " ch-" + dir : "") + (amount <= 0 ? " empty" : "")} data-testid="seat-chips" data-amount={amount} aria-label={amount.toLocaleString() + " Acid Chips"}>
      {cols.map((col, i) => (
        <span key={i} className="seat-chip-col">
          {Array.from({ length: col.n }).map((_, k) => <span key={k} className="seat-chip" style={{ background: col.c, borderColor: col.edge, bottom: k * (size === "lg" ? 3.2 : size === "md" ? 2.6 : 2) }} />)}
        </span>
      ))}
    </span>
  );
}
