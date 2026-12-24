import { useEffect, useState } from "react";

// OLL-354: spaced-out emoji happiness/feedback pop-up — same pattern as Seaside 90-Ball Bingo (OLL-349).
// Only appears after the player has actually finished at least 2 hands (then 6, 10, 14...), never on first load.
const MOODS: [string, string, string][] = [["love", "😍", "Loved it"], ["happy", "😄", "Fun"], ["meh", "😐", "Okay"], ["unsure", "😕", "Meh"], ["grumpy", "😡", "Buggy"]];
const K_GAMES = "ap_fb_hands", K_DISMISS = "ap_fb_dismiss_at", K_DONE = "ap_fb_done_at";
const H = 3600e3;
const ls = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* */ } },
};
const EVT = "aoa-feedback-check";
let openTimer: ReturnType<typeof setTimeout> | null = null;
let isOpen = false; // OLL-357: guard against double-opening
function cooledDown() {
  const now = Date.now();
  if (now - (+(ls.get(K_DISMISS) || 0)) < 24 * H) return false;
  if (now - (+(ls.get(K_DONE) || 0)) < 72 * H) return false;
  return true;
}

export function noteHandFinished() {
  const n = (parseInt(ls.get(K_GAMES) || "0", 10) || 0) + 1;
  ls.set(K_GAMES, String(n));
  if (!(n === 2 || (n > 2 && (n - 2) % 4 === 0))) return; // hand 2, then 6, 10, 14...
  const now = Date.now();
  if (now - (+(ls.get(K_DISMISS) || 0)) < 24 * H) return;
  if (now - (+(ls.get(K_DONE) || 0)) < 72 * H) return;
  if (openTimer) clearTimeout(openTimer);
  openTimer = setTimeout(() => window.dispatchEvent(new Event(EVT)), 2500); // let the showdown moment play first
}

export function FeedbackPop() {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const on = () => {
      if (isOpen || !cooledDown()) return; // OLL-357: never re-open while showing or during the 24h/72h cooldown
      isOpen = true;
      ls.set(K_DISMISS, String(Date.now())); // OLL-357: 24h cooldown starts the moment it shows
      setSel(null); setNote(""); setThanks(false); setTyping(false); setOpen(true);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  // Additions 24 Dec 2026: the pop-up used to stay over the table for every later round until closed by hand.
  useEffect(() => {
    if (!open || thanks || typing || sel) return;
    const t = setTimeout(() => { isOpen = false; setOpen(false); }, 12000);
    return () => clearTimeout(t);
  }, [open, thanks, typing, sel]);
  useEffect(() => {
    if (!thanks) return;
    const t = setTimeout(() => { isOpen = false; setOpen(false); }, 1200);
    return () => clearTimeout(t);
  }, [thanks]);
  if (!open) return null;
  const close = () => { ls.set(K_DISMISS, String(Date.now())); isOpen = false; setOpen(false); };
  const submit = () => {
    const txt = note.trim().slice(0, 180);
    if (!sel && !txt) return;
    ls.set(K_DONE, String(Date.now()));
    const room = (new URLSearchParams(location.search).get("room") || "").toUpperCase().slice(0, 8);
    let player = "";
    try { player = localStorage.getItem("ap_name_v1") || ""; } catch { /* */ }
    fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mood: sel || "note", note: txt, page: location.pathname, player: player.slice(0, 24), room }) }).catch(() => {});
    setThanks(true);
  };
  return (
    <div className={"fb-pop" + (typing ? " typing" : "")} role="dialog" aria-label="Quick feedback" data-testid="feedback-pop">
      {thanks ? (
        <div className="fb-thanks">Thanks! Feedback sent 🙌</div>
      ) : (
        <>
          <div className="fb-head">
            <div className="fb-title">How's Acid Pontoon feeling?</div>
            <button type="button" className="fb-x" aria-label="Close feedback" onClick={close}>×</button>
          </div>
          <div className="fb-nudge">Tap a face — takes 2 secs &amp; helps us polish it!</div>
          <div className="fb-row">
            {MOODS.map(([m, e, l]) => (
              <button key={m} type="button" className={"fb-mood" + (sel === m ? " sel" : "")} data-mood={m} aria-pressed={sel === m} onClick={() => setSel(m)}>
                <span className="e">{e}</span><span>{l}</span>
              </button>
            ))}
          </div>
          <div className="fb-note-row">
            <input className="fb-note" type="text" maxLength={180} enterKeyHint="send" placeholder="Quick note? (optional)" aria-label="Quick note (optional)" value={note} onChange={(e) => setNote(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (sel || note.trim()) submit(); } }} />
            <button type="button" className="fb-send" disabled={!sel && !note.trim()} onClick={submit}>Send</button>
          </div>
        </>
      )}
    </div>
  );
}
