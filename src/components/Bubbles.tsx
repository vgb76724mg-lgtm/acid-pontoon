import type { Banter } from "../lib/types";
/** Floating speech bubbles for voice-slot lines & human events (bot banter also appears next to their seat). */
export function Bubbles({ items }: { items: Banter[] }) {
  return <div className="bubbles">{items.map((b) => <div key={b.id} className="float-bubble" data-testid="float-bubble">{b.avatar ? <span className="fb-av">{b.avatar}</span> : null}<b>{b.name}</b> {b.text}</div>)}</div>;
}
