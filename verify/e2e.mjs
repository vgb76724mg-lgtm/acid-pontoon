// Arcades on Acid — local end-to-end check (JS47). Restored 2 Jan 2027: the release snapshot left verify/ out,
// so "npm test" / "npm run e2e" pointed at a missing file. Starts this repo's own server on a free port,
// opens it in headless Chrome (/usr/bin/google-chrome), and checks the main pages, the contacts card,
// JS47-only public credit, and that no page throws. Writes verify/e2e_results.json and screenshots.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const START = {
  "arcades-on-acid-hub": { cmd: ["server.js"], pages: ["/", "/tv"] },
  "seaside-90-ball-bingo": { cmd: ["server/index.js"], pages: ["/play", "/tv", "/ticket"] },
  "perpoker-face": { cmd: ["server-dist/index.mjs"], pages: ["/", "/tv"] },
  "acid-pontoon": { cmd: ["server-dist/index.mjs"], pages: ["/", "/tv"] },
  "acid-roulette": { cmd: ["server/index.js"], pages: ["/", "/tv"] },
}[pkg.name];
if (!START) { console.error("No e2e config for " + pkg.name); process.exit(2); }

const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond, extra }); console.log((cond ? "PASS " : "FAIL ") + name + (extra ? "  — " + extra : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

const port = await freePort();
const BASE = "http://127.0.0.1:" + port;
const srv = spawn(process.execPath, START.cmd, { cwd: ROOT, env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", AOA_HOUSE_BANK_OFF: "1" }, stdio: ["ignore", "pipe", "pipe"] });
let srvLog = "";
srv.stdout.on("data", (d) => (srvLog += d));
srv.stderr.on("data", (d) => (srvLog += d));
let up = false;
for (let i = 0; i < 100 && !up; i++) { try { const r = await fetch(BASE + "/"); up = r.status < 500; } catch {} if (!up) await sleep(150); }
ok("server starts on a free port", up, up ? BASE : srvLog.slice(-400));

if (up) {
  const vcf = await fetch(BASE + "/arcades-on-acid.vcf");
  const vcfText = await vcf.text();
  ok("contacts card /arcades-on-acid.vcf works", vcf.status === 200 && /text\/vcard/i.test(vcf.headers.get("content-type") || "") && vcfText.includes("BEGIN:VCARD") && vcfText.includes("END:VCARD"), "status " + vcf.status);
  ok("contacts card credits JS47 only", !/gavin\s*turner|gav1n444/i.test(vcfText));

  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  try {
    for (const page of START.pages) {
      for (const [label, vp] of [["TV 1920x1080", { width: 1920, height: 1080 }], ["phone 390x844", { width: 390, height: 844 }]]) {
        const ctx = await browser.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
        await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
        const p = await ctx.newPage();
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
        const resp = await p.goto(BASE + page, { waitUntil: "load", timeout: 30000 }).catch(() => null);
        await p.waitForTimeout(2000);
        const text = await p.locator("body").innerText().catch(() => "");
        const html = await p.content();
        const tag = page + " " + label;
        ok(tag + " loads", resp && resp.status() === 200, "status " + (resp && resp.status()));
        ok(tag + " shows content", text.trim().length > 20, text.trim().slice(0, 60).replace(/\s+/g, " "));
        ok(tag + " no page errors", errors.length === 0, errors.join(" | "));
        ok(tag + " public credit is JS47 only", !/gavin\s*turner|gav1n444/i.test(text + " " + html));
        const shot = path.join(DIR, "e2e_" + (page.replace(/\W+/g, "") || "root") + "_" + vp.width + ".png");
        await p.screenshot({ path: shot });
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
}
srv.kill("SIGTERM");
await sleep(300);
if (srv.exitCode === null) srv.kill("SIGKILL");
const failed = results.filter((r) => !r.pass);
fs.writeFileSync(path.join(DIR, "e2e_results.json"), JSON.stringify({ repo: pkg.name, at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
console.log((failed.length ? "E2E FAILED: " : "E2E OK: ") + (results.length - failed.length) + "/" + results.length + " checks passed");
process.exit(failed.length ? 1 : 0);

