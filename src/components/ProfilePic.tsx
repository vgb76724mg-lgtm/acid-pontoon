import { useRef, useState } from "react";
import { PORTRAITS } from "./Avatar";

export type Profile = { kind: "photo"; data: string } | { kind: "char"; key: string } | { kind: "emoji"; emoji: string } | { kind: "initials" };
const KEY = "ap_profile_v1";
export const PROFILE_CHARS: [string, string][] = [["oldbo", "Old Bo"], ["kim", "Kim"], ["macron", "Macron"], ["prichard", "Prichard"], ["karen", "Karen"], ["tinfoil", "Tinfoil Guy"], ["alice", "Alice"], ["tiggy_kid", "Tiggy Kid"]];
export const PROFILE_EMOJIS = ["😎", "🤠", "🥳", "🐶", "🍀", "⭐", "🎯", "🦊"];

export function loadProfile(): Profile { try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); if (p && p.kind) return p; } catch { /* */ } return { kind: "initials" }; }
export function saveProfile(p: Profile) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* */ } }
/** Wire form sent to the server (seat avatar string). */
export function profileToAvatar(p: Profile): string {
  if (p.kind === "photo") return p.data;
  if (p.kind === "char") return "char:" + p.key;
  if (p.kind === "emoji") return "emoji:" + p.emoji;
  return "";
}

/** Center-crop + resize to 160x160 JPEG, stepping quality down to stay ~25KB. */
export async function fileToAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("bad image")); i.src = url; });
    const c = document.createElement("canvas"); c.width = 160; c.height = 160;
    const g = c.getContext("2d")!;
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 160, 160);
    let out = "";
    for (const q of [0.82, 0.7, 0.6, 0.5, 0.4]) { out = c.toDataURL("image/jpeg", q); if (out.length <= 34000) break; }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

export function ProfileEditor({ value, onChange, onClose, name }: { value: Profile; onChange: (p: Profile) => void; onClose: () => void; name: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const pick = (p: Profile) => { onChange(p); onClose(); };
  return (
    <div className="profile-backdrop" data-testid="profile-editor" onClick={onClose}>
      <div className="profile-sheet" onClick={(e) => e.stopPropagation()}>
        <h3>📸 Your profile pic</h3>
        <div className="profile-preview"><ProfileBadge profile={value} name={name} size={72} /></div>
        <input ref={fileRef} type="file" accept="image/*" capture="user" hidden data-testid="profile-file" onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          if (!f.type.startsWith("image/")) { setErr("That file isn't a picture."); return; }
          try { const data = await fileToAvatar(f); pick({ kind: "photo", data }); } catch { setErr("Couldn't read that picture — try another."); }
          e.target.value = "";
        }} />
        <button className="big-btn" data-testid="profile-photo" onClick={() => fileRef.current?.click()}>📷 Take a selfie / choose a photo</button>
        <div className="profile-label">Or pick a character:</div>
        <div className="profile-grid">
          {PROFILE_CHARS.map(([k, label]) => <button key={k} className={"profile-opt" + (value.kind === "char" && value.key === k ? " on" : "")} data-testid={"profile-char-" + k} onClick={() => pick({ kind: "char", key: k })}><img src={PORTRAITS[k]} alt={label} /><span>{label}</span></button>)}
        </div>
        <div className="profile-label">Or a quick emoji / initials:</div>
        <div className="profile-emojis">
          {PROFILE_EMOJIS.map((e) => <button key={e} className={"profile-emo" + (value.kind === "emoji" && value.emoji === e ? " on" : "")} data-testid="profile-emoji" onClick={() => pick({ kind: "emoji", emoji: e })}>{e}</button>)}
          <button className={"profile-emo" + (value.kind === "initials" ? " on" : "")} data-testid="profile-initials" onClick={() => pick({ kind: "initials" })}>{(name || "P").slice(0, 1).toUpperCase()}</button>
        </div>
        {err && <div className="err">{err}</div>}
        <button className="big-btn ghost" data-testid="profile-close" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

/** Small round badge showing the local player's chosen profile (tap to edit). */
export function ProfileBadge({ profile, name, size = 40 }: { profile: Profile; name: string; size?: number }) {
  const st = { width: size, height: size, fontSize: size * 0.45 };
  return (
    <span className="avatar portrait profile-badge" style={st} data-testid="profile-badge">
      {profile.kind === "photo" ? <img src={profile.data} alt="Your profile pic" />
        : profile.kind === "char" ? <img src={PORTRAITS[profile.key]} alt={profile.key} />
        : <span>{profile.kind === "emoji" ? profile.emoji : (name || "P").slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}
