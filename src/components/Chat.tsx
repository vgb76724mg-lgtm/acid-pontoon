import { useEffect, useRef, useState } from "react";
import type { ChatMsg } from "../lib/types";
export const EMOTES = ["😎", "😂", "🔥", "💀", "🕶️", "🎩", "🇬🇧", "🇺🇸", "Nice hand!", "Bluffing!", "All in baby!", "Trust the flop."];
export function EmoteBar({ send }: { send: (m: Record<string, unknown>) => void }) {
  return <div className="emotes">{EMOTES.map((e) => <button key={e} className="emote" onClick={() => send({ t: "chat", text: e, emote: true })}>{e}</button>)}</div>;
}
export function ChatPanel({ chat, send, compact = false }: { chat: ChatMsg[]; send?: (m: Record<string, unknown>) => void; compact?: boolean }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 1e9); }, [chat.length]);
  return (
    <div className={"chat" + (compact ? " compact" : "")} data-testid="chat">
      <div className="chat-log" ref={ref}>{chat.slice(-30).map((m, i) => <div key={i} className={"chat-msg" + (m.from === "Dealer" ? " dealer" : "") + (m.emote ? " emote" : "")}><b>{m.from}:</b> {m.text}</div>)}</div>
      {send && <EmoteBar send={send} />}
      {send && <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ t: "chat", text }); setText(""); }}><input value={text} maxLength={120} placeholder="Table chat…" onChange={(e) => setText(e.target.value)} /><button>Send</button></form>}
    </div>
  );
}
