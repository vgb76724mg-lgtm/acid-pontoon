// Acid Pontoon server: static app + /ws/pontoon. FREE PLAY-MONEY ACID CHIPS ONLY — no real money, deposits or cash-outs.
import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { attach, roomCount } from "./rooms.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist =
  [path.resolve(here, "../dist"), path.resolve(process.cwd(), "dist")].find((d) =>
    fs.existsSync(path.join(d, "index.html")),
  ) || path.resolve(process.cwd(), "dist");

const app = express();
app.disable("x-powered-by");
app.get("/healthz", (_req, res) => {
  res.json({ ok: true, game: "acid-pontoon", rooms: roomCount(), realMoney: false });
});
app.use(express.static(dist, { index: false, maxAge: "1h" }));
app.get(["/", "/play", "/tv", "/hand"], (_req, res) => {
  res.sendFile(path.join(dist, "index.html"));
});
app.use((_req, res) => {
  res.status(404).send("Not found");
});

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 96 * 1024 });
server.on("upgrade", (req, socket, head) => {
  if ((req.url || "").split("?")[0] !== "/ws/pontoon") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => attach(ws));
});

const port = Number(process.env.PORT || 3003);
server.listen(port, "0.0.0.0", () =>
  console.log("Acid Pontoon (free play-money) listening on :" + port),
);
