// Acid Pontoon additions (24 Dec 2026, JS47) — settings switches for the modular additions (studio ragtime, parody voice lines).
import { useEffect, useState } from "react";
import { studioRagtime } from "./studioRagtime";
import { parodyVoices } from "./parodyVoices";

export function AdditionsToggles() {
  const [, f] = useState(0);
  useEffect(() => { const a = studioRagtime.subscribe(() => f((x) => x + 1)); const b = parodyVoices.subscribe(() => f((x) => x + 1)); return () => { a(); b(); }; }, []);
  return (
    <div className="additions-toggles" data-testid="additions-toggles">
      {/* Studio ragtime toggle removed (Gavin, 27 Dec 2026): ragtime dropped from this game */}
      <label className="row"><input type="checkbox" data-testid="toggle-parody-voices" checked={parodyVoices.on} onChange={(e) => parodyVoices.set(e.target.checked)} /> 🗣️ "Seventeen!" / "Tired of Winning!" lines</label>
    </div>
  );
}
