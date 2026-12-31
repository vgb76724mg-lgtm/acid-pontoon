// Acid Pontoon server: static app + /ws/pontoon. FREE PLAY-MONEY ACID CHIPS ONLY — no real money, deposits or cash-outs.
import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { speedStatic, keepMediaCache } from "./speedStatic.js";
import { attach, roomCount, aoaTrafficSnapshot } from "./rooms.js";
import { mountTraffic } from "./aoaTrafficRelay.js"; // anonymous Players & Traffic relay (JS47)

const here = path.dirname(fileURLToPath(import.meta.url));
const dist =
  [path.resolve(here, "../dist"), path.resolve(process.cwd(), "dist")].find((d) =>
    fs.existsSync(path.join(d, "index.html")),
  ) || path.resolve(process.cwd(), "dist");

const app = express();
app.disable("x-powered-by");
mountTraffic(app, "pontoon", aoaTrafficSnapshot); // anonymous Players & Traffic (JS47)
app.get("/healthz", (_req, res) => {
  res.json({ ok: true, game: "acid-pontoon", rooms: roomCount(), realMoney: false });
});
// OLL-354: emoji feedback votes (in-memory, capped 200) + best-effort JSONL log on disk (Bingo OLL-349 pattern).
const feedbackVotes: Record<string, string>[] = [];
const FEEDBACK_MOODS = ["love", "happy", "meh", "unsure", "grumpy"];
app.post("/api/feedback", express.json({ limit: "4kb" }), (req, res) => {
  const b = req.body && typeof req.body === "object" ? req.body : {};
  const mood = String(b.mood || "");
  if (!FEEDBACK_MOODS.includes(mood) && !(mood === "note" && String(b.note == null ? "" : b.note).trim())) return res.status(400).json({ ok: false, error: "bad mood" });
  const str = (v: unknown, n: number) => String(v == null ? "" : v).trim().slice(0, n);
  const entry = { ts: new Date().toISOString(), mood, note: str(b.note, 180), page: str(b.page, 60), player: str(b.player, 24), room: str(b.room, 8) };
  feedbackVotes.push(entry);
  if (feedbackVotes.length > 200) feedbackVotes.splice(0, feedbackVotes.length - 200);
  try { fs.appendFileSync(process.env.FEEDBACK_LOG || "/tmp/acid_pontoon_feedback.jsonl", JSON.stringify(entry) + "\n"); } catch { /* best effort */ }
  res.json({ ok: true });
});
app.get("/api/feedback", (_q, res) => {
  const summary: Record<string, number> = { love: 0, happy: 0, meh: 0, unsure: 0, grumpy: 0 };
  for (const v of feedbackVotes) summary[v.mood] = (summary[v.mood] || 0) + 1;
  res.set("Cache-Control", "no-store").json({ count: feedbackVotes.length, summary, recent: feedbackVotes.slice(-50).reverse() });
});
// 1-tap "Save to Contacts" card (vCard 3.0, CRLF line endings for iOS Contacts). Public Hub link only (JS47).
const AOA_VCARD = [
  "BEGIN:VCARD",
  "VERSION:3.0",
  "N:;Arcades on Acid — Acid Pontoon;;;",
  "FN:Arcades on Acid — Acid Pontoon",
  "ORG:Arcades on Acid",
  "URL:https://arcades-on-acid-hub.onrender.com/?game=pontoon",
  "NOTE:Acid Pontoon & free pub arcade games — tap the link to pick your game! (JS47)",
  "END:VCARD",
  ""
].join("\r\n");
app.get("/arcades-on-acid.vcf", (_req, res) => {
  res.setHeader("Content-Type", "text/vcard; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="arcades-on-acid.vcf"');
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(AOA_VCARD);
});
app.use(speedStatic([dist, path.resolve(process.cwd(), "public")])); // lighter WebP avatars + 1-day image/audio cache (JS47)
app.use(express.static(dist, { index: false, maxAge: "1h", setHeaders: keepMediaCache }));
app.get(["/", "/play", "/tv", "/hand"], (_req, res) => {
  res.sendFile(path.join(dist, "index.html"));
});
app.use((_req, res) => {
  res.status(404).send("Not found");
});

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 96 * 1024 });
const alive = new WeakMap<object, boolean>();
server.on("upgrade", (req, socket, head) => {
  if ((req.url || "").split("?")[0] !== "/ws/pontoon") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => { alive.set(ws, true); ws.on("pong", () => alive.set(ws, true)); attach(ws); });
});

// Keepalive: protocol ping every 10s. Tunnels / mobile browsers can drop a socket without a close
// event; a socket that misses a pong is terminated so the client notices and reconnects + resyncs.
wss.on("connection", (ws) => {
  alive.set(ws, true);
  ws.on("pong", () => alive.set(ws, true));
});
const keepalive = setInterval(() => {
  for (const ws of wss.clients) {
    if (alive.get(ws) === false) { ws.terminate(); continue; }
    alive.set(ws, false);
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 10000);
keepalive.unref?.();
wss.on("close", () => clearInterval(keepalive));


const port = Number(process.env.PORT || 3003);
server.listen(port, "0.0.0.0", () =>
  console.log("Acid Pontoon (free play-money) listening on :" + port),
);
