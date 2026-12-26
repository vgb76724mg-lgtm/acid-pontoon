// Acid Pontoon Pub Table House Bots tests (JS47). Run: npx tsx server/pontoon/test_pub_bots.ts
import { PontoonTable, newPlayer } from "./engine.js";
import {
  PUB_REGULARS, safePubRoster, isReservedBotName, isPubBotKey, decidePubAction, decidePubStake, PUB_PACE_MS, pickPubLine,
} from "./pubBots.js";

let pass = 0, fail = 0;
function check(name: string, cond: boolean, detail = "") { if (cond) pass++; else fail++; console.log((cond ? "PASS " : "FAIL ") + name + (detail ? " :: " + detail : "")); }

check("six pub regulars", PUB_REGULARS.length === 6, PUB_REGULARS.map((p) => p.name).join(", "));
check("roster names are the requested pub regulars", ["Big Kev", "Brenda", "Dodgy Dave", "Posh Nigel", "Auntie Pat", "Sparky Sid"].every((n) => PUB_REGULARS.some((p) => p.name === n)));
check("no pub bot named Gav/Gavin", PUB_REGULARS.every((p) => !isReservedBotName(p.name)) && safePubRoster().length === 6);
check("reserved check is case-insensitive and plain", isReservedBotName("GAV") && isReservedBotName(" gavin ") && !isReservedBotName("Gavin's Mate"));
check("pub keys recognised", PUB_REGULARS.every((p) => isPubBotKey(p.key)) && !isPubBotKey("kim") && !isPubBotKey(undefined));
check("pace presets ordered snappy < pub < chill", PUB_PACE_MS.snappy < PUB_PACE_MS.pub && PUB_PACE_MS.pub < PUB_PACE_MS.chill);
const allText = JSON.stringify(PUB_REGULARS).toLowerCase();
check("no real-money language in bot lines", !/£|cash|money|pound|quid|gambl|cash-out|cashout/.test(allText));
check("Auntie Pat calls everyone duck", JSON.stringify(PUB_REGULARS.find((p) => p.key === "pub_pat")).toLowerCase().includes("duck"));
check("banter lines are short", PUB_REGULARS.every((p) => Object.values(p.lines).flat().every((l) => l.length <= 42)));
check("pickPubLine returns a line", typeof pickPubLine("pub_kev", "stick") === "string" && pickPubLine("pub_kev", "stick").length > 0);

function seatPubTable(keys: string[]) {
  const t = new PontoonTable();
  keys.forEach((k, i) => {
    const p = PUB_REGULARS.find((r) => r.key === k)!;
    t.seatPlayer(newPlayer("bot_" + k + "_" + i, p.name, i, 5000, true, k));
  });
  return t;
}

// Legal decisions + chip accounting across many rounds.
let bad = 0, acts = 0, illegal = 0;
const kinds = new Set<string>();
const keys = PUB_REGULARS.map((p) => p.key);
for (let g = 0; g < 400; g++) {
  const t = seatPubTable(keys);
  const before = t.totalChipsInSystem();
  if (!t.startRound()) { bad++; continue; }
  let guard = 0;
  while (t.phase === "staking" && guard++ < 20) {
    const seat = t.seats.findIndex((p) => p && p.seat !== t.bankerSeat && p.hands.length > 0 && !p.staked);
    if (seat < 0) break;
    const amt = decidePubStake(t, seat);
    const lim = t.stakeLimits(seat)!;
    if (amt < lim.minStake || amt > lim.maxStake) { illegal++; }
    const r = t.placeStake(seat, amt);
    if (!r.ok) { illegal++; t.placeStake(seat, lim.minStake); }
  }
  guard = 0;
  while (t.phase === "player_turns" && guard++ < 80) {
    const seat = t.actingSeat;
    if (seat < 0) break;
    const leg = t.legalActions(seat);
    if (!leg) break;
    const mv = decidePubAction(t, seat);
    if (!mv) { bad++; break; }
    acts++; kinds.add(mv.action);
    const okLegal =
      (mv.action === "twist" && leg.canTwist) ||
      (mv.action === "stick" && leg.canStick) ||
      (mv.action === "buy" && leg.canBuy && (mv.amount ?? 0) >= leg.minBuy && (mv.amount ?? 0) <= leg.maxBuy) ||
      (mv.action === "split" && leg.canSplit);
    if (!okLegal) illegal++;
    const r = t.act(seat, mv.action, mv.amount);
    if (!r.ok) {
      illegal++;
      t.act(seat, leg.canTwist ? "twist" : "stick");
    }
  }
  if (t.phase !== "showdown") bad++;
  if (t.totalChipsInSystem() !== before) { bad++; break; }
}
check("400 pub-bot rounds finish with only legal Twist/Stick/Buy/Split and conserved chips", bad === 0 && illegal === 0, "bad=" + bad + " illegal=" + illegal + " actions=" + acts + " kinds=" + [...kinds].join("/"));
check("pub bots use Twist, Stick and Buy", kinds.has("twist") && kinds.has("stick") && kinds.has("buy"), [...kinds].join("/"));

// Personality checks with fixed hands.
function forceTurn(cardsBySeat: string[][], banker: string[], key: string) {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("bot", PUB_REGULARS.find((r) => r.key === key)!.name, 0, 5000, true, key));
  // deck top-first: each player gets 1st card, then stakes, then 2nd cards + banker
  // Simpler: start round then overwrite cards.
  t.startRound();
  const lim = t.stakeLimits(0)!;
  t.placeStake(0, lim.minStake);
  const p = t.seats[0]!;
  p.hands[0].cards = cardsBySeat[0].map((c, i) => ({ card: c, faceUp: i > 0 }));
  p.hands[0].hasTwisted = false;
  p.hands[0].status = "playing";
  t.bankerCards = banker.map((c) => ({ card: c, faceUp: false }));
  t.phase = "player_turns";
  t.actingSeat = 0;
  t.actingHandIndex = 0;
  return t;
}

function actionRate(key: string, cards: string[], action: string, n = 80) {
  let hits = 0, seen = 0;
  for (let i = 0; i < n; i++) {
    const t = forceTurn([cards], ["9h", "7c"], key);
    if (t.actingSeat !== 0 || t.phase !== "player_turns") continue;
    const mv = decidePubAction(t, 0);
    seen++;
    if (mv?.action === action) hits++;
  }
  return seen ? hits / seen : -1;
}

const kev17 = actionRate("pub_kev", ["Ts", "7d"], "stick");
check("Big Kev sticks on 17", kev17 > 0.95, "stickRate=" + kev17.toFixed(2));
const kev12 = actionRate("pub_kev", ["7s", "5d"], "twist");
check("Big Kev twists on 12", kev12 > 0.95, "twistRate=" + kev12.toFixed(2));
const kevBuy11 = actionRate("pub_kev", ["6s", "5d"], "buy");
check("Big Kev buys on a strong 11", kevBuy11 > 0.5, "buyRate=" + kevBuy11.toFixed(2));
const kevBuy8 = actionRate("pub_kev", ["5s", "3d"], "buy");
check("Big Kev does not buy on a weak 8", kevBuy8 < 0.05, "buyRate=" + kevBuy8.toFixed(2));

const brenda16 = actionRate("pub_brenda", ["Ts", "6d"], "twist");
check("Brenda cheekily twists on 16 most of the time", brenda16 > 0.45, "twistRate=" + brenda16.toFixed(2));

const nigel15 = actionRate("pub_nigel", ["Ts", "5d"], "stick");
const nigel16 = actionRate("pub_nigel", ["Ts", "6d"], "stick");
check("Posh Nigel sticks early on 15", nigel15 > 0.95, "stickRate=" + nigel15.toFixed(2));
check("Posh Nigel sticks on 16", nigel16 > 0.95, "stickRate=" + nigel16.toFixed(2));

const daveBuy = actionRate("pub_dave", ["6s", "5d"], "buy");
check("Dodgy Dave buys aggressively on 11", daveBuy > 0.45, "buyRate=" + daveBuy.toFixed(2));
const dave4 = actionRate("pub_dave", ["2s", "3d", "4c", "5h"], "twist");
check("Dodgy Dave twists a 4-card 14 chasing a 5-Card Trick", dave4 > 0.9, "twistRate=" + dave4.toFixed(2));

// Stake personality: Nigel modest, Pat bold.
function avgStake(key: string) {
  let sum = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    const t = new PontoonTable();
    t.seatPlayer(newPlayer("b", "Bot", 0, 5000, true, key));
    t.startRound();
    const a = decidePubStake(t, 0);
    const lim = t.stakeLimits(0)!;
    if (a < lim.minStake || a > lim.maxStake) return -1;
    sum += a; n++;
  }
  return sum / n;
}
const nigelStake = avgStake("pub_nigel");
const patStake = avgStake("pub_pat");
check("Posh Nigel stakes modestly", nigelStake > 0 && nigelStake <= 40, "avg=" + nigelStake.toFixed(1));
check("Auntie Pat stakes boldly, above Nigel", patStake > nigelStake + 50, "pat=" + patStake.toFixed(1) + " nigel=" + nigelStake.toFixed(1));

console.log("\n==== " + pass + " passed, " + fail + " failed ====");
if (fail) process.exit(1);
