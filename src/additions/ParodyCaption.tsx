// Acid Pontoon additions (24 Dec 2026, JS47) — small caption pill so the parody line is also visible (and testable).
import { useEffect, useState } from "react";
import { parodyVoices } from "./parodyVoices";

export function ParodyCaption() {
  const [, f] = useState(0);
  useEffect(() => parodyVoices.subscribe(() => f((x) => x + 1)), []);
  const c = parodyVoices.caption;
  if (!c) return null;
  return <div className="parody-caption" data-testid="parody-caption" role="status">{c.text}</div>;
}
