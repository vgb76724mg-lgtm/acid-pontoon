// Acid Pontoon additions (24 Dec 2026, JS47) — settings switches for the modular additions (studio ragtime, parody voice lines).
import { useEffect, useState } from "react";
import { studioRagtime } from "./studioRagtime";
import { parodyVoices } from "./parodyVoices";

export function AdditionsToggles() {
  const [, f] = useState(0);
  useEffect(() => { const a = studioRagtime.subscribe(() => f((x) => x + 1)); const b = parodyVoices.subscribe(() => f((x) => x + 1)); return () => { a(); b(); }; }, []);
  return (
    <div className="additions-toggles" data-testid="additions-toggles">
      <label className="row"><input type="checkbox" data-testid="toggle-studio-ragtime" checked={studioRagtime.on} onChange={(e) => studioRagtime.set(e.target.checked)} /> 🎹 Studio ragtime (Brass Rail Rag, original)</label>
      <label className="row"><input type="checkbox" data-testid="toggle-parody-voices" checked={parodyVoices.on} onChange={(e) => parodyVoices.set(e.target.checked)} /> 🗣️ "Seventeen!" / "Tired of Winning!" lines</label>
    </div>
  );
}
