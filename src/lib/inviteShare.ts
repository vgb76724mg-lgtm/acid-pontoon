// One-tap "Invite Friend": opens the phone's native share sheet (contacts / Messages / WhatsApp)
// with the table link filled in. Desktop browsers without the Web Share API fall back to copying the link.
export type InviteResult = "shared" | "cancelled" | "copied" | "failed";

export function inviteText(game: string) {
  return {
    title: game + " — Arcades on Acid",
    text: "I'm playing Pontoon — you coming?",
  };
}

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function copyLink(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch { /* fall through to execCommand */ }
  return legacyCopy(url);
}

export async function shareInvite(game: string, url: string): Promise<InviteResult> {
  const data = { ...inviteText(game), url };
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(data);
      return "shared";
    } catch (err) {
      if (err && (err as Error).name === "AbortError") return "cancelled";
      // NotAllowedError etc: fall back to copying
    }
  }
  return (await copyLink(url)) ? "copied" : "failed";
}

export function inviteFeedback(r: InviteResult, url: string): string | null {
  if (r === "shared") return "📲 Invite sent!";
  if (r === "copied") return "✅ Link copied!";
  if (r === "failed") return "Copy this link: " + url;
  return null; // cancelled: no message
}
// Once-per-phone first-time prompt on the "📲 Invite Friend" button:
// "Tap to text a mate your table link" — appears ~600ms after the button is visible, stays ~3.5s,
// fades out, and never repeats on that phone (localStorage aoa_invite_hint_seen_v1).
export const INVITE_HINT_KEY = "aoa_invite_hint_seen_v1";
export const INVITE_HINT_TEXT = "Tap to text a mate your table link";
const HINT_DELAY_MS = 600;
const HINT_SHOW_MS = 3500;
const HINT_FADE_MS = 400;

let sessionSeen = false; // fallback when localStorage is unavailable (private mode)
let activeOwner: object | null = null;

export function inviteHintSeen(): boolean {
  if (sessionSeen) return true;
  try { return localStorage.getItem(INVITE_HINT_KEY) === "1"; } catch { return false; }
}
export function markInviteHintSeen() {
  sessionSeen = true;
  try { localStorage.setItem(INVITE_HINT_KEY, "1"); } catch { /* ignore */ }
}

function isButtonVisible(btn: HTMLElement): boolean {
  if (!btn.isConnected) return false;
  const r = btn.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) return false;
  let el: HTMLElement | null = btn;
  while (el) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    el = el.parentElement;
  }
  return true;
}

/** Position the bubble under the button (or above if no room), clamped inside the viewport. */
function placeHint(btn: HTMLElement, hint: HTMLElement) {
  const r = btn.getBoundingClientRect();
  // Use the visible viewport (clientWidth/Height), which stays correct on TV layouts wider than the screen.
  const de = document.documentElement;
  const vw = de.clientWidth || window.innerWidth, vh = de.clientHeight || window.innerHeight, m = 8;
  const hw = hint.offsetWidth, hh = hint.offsetHeight;
  const below = r.bottom + 10 + hh <= vh - m || r.top - 10 - hh < m;
  let top = below ? r.bottom + 10 : r.top - hh - 10;
  top = Math.max(m, Math.min(top, vh - hh - m));
  let left = r.left + r.width / 2 - hw / 2;
  left = Math.max(m, Math.min(left, vw - hw - m));
  hint.style.left = Math.round(left) + "px";
  hint.style.top = Math.round(top) + "px";
  const arrowX = Math.max(14, Math.min(r.left + r.width / 2 - left, hw - 14));
  hint.style.setProperty("--arrow-x", Math.round(arrowX) + "px");
  hint.dataset.place = below ? "below" : "above";
}

/** Attach the hint to an Invite Friend button. Returns a cleanup function (for React unmount). */
export function attachInviteHint(btn: HTMLElement | null): () => void {
  if (!btn || typeof window === "undefined" || typeof document === "undefined") return () => {};
  if (inviteHintSeen()) return () => {};
  const token = {};
  let done = false;
  let visibleMs = 0;
  let lastTick = 0;
  let poll: ReturnType<typeof setInterval> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;
  let hint: HTMLElement | null = null;

  const stopPoll = () => { if (poll) { clearInterval(poll); poll = null; } };
  const removeHint = (fade: boolean) => {
    const h = hint; hint = null;
    if (!h) return;
    if (fade) { h.classList.remove("show"); setTimeout(() => h.remove(), HINT_FADE_MS); }
    else h.remove();
  };
  const onMove = () => { if (hint) placeHint(btn, hint); };

  /** Dismiss now; mark=true means the phone has learned it, so never show again. */
  const dismiss = (mark: boolean, fade = true) => {
    if (mark) markInviteHintSeen();
    done = true;
    stopPoll();
    if (hideTimer) clearTimeout(hideTimer);
    if (fadeTimer) clearTimeout(fadeTimer);
    removeHint(fade);
    if (activeOwner === token) activeOwner = null;
    btn.removeEventListener("click", onBtnClick);
    window.removeEventListener("resize", onMove);
    window.removeEventListener("scroll", onMove, true);
  };
  function onBtnClick() { dismiss(true); }

  const show = () => {
    if (done || inviteHintSeen() || (activeOwner && activeOwner !== token)) return;
    activeOwner = token;
    markInviteHintSeen(); // shown once: never repeats on this phone
    stopPoll();
    hint = document.createElement("div");
    hint.className = "invite-hint";
    hint.setAttribute("role", "status");
    hint.setAttribute("data-testid", "invite-friend-hint");
    hint.textContent = INVITE_HINT_TEXT;
    document.body.appendChild(hint);
    placeHint(btn, hint);
    const h = hint;
    requestAnimationFrame(() => { if (hint === h) h.classList.add("show"); });
    h.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); dismiss(true); });
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    hideTimer = setTimeout(() => dismiss(true), HINT_SHOW_MS);
  };

  // Count visible time only, so a button hidden in a closed drawer/menu doesn't burn the hint.
  const tick = () => {
    if (done) return;
    if (inviteHintSeen()) { dismiss(false, false); return; }
    const now = Date.now();
    const dt = lastTick ? now - lastTick : 0;
    lastTick = now;
    if (activeOwner && activeOwner !== token) { visibleMs = 0; return; }
    if (!isButtonVisible(btn)) { visibleMs = 0; return; }
    visibleMs += dt;
    if (visibleMs >= HINT_DELAY_MS) show();
  };

  btn.addEventListener("click", onBtnClick);
  poll = setInterval(tick, 150);
  lastTick = Date.now();

  return () => { if (!done) dismiss(false, false); };
}
