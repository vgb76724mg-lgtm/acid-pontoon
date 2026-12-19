// Acid Pontoon — comprehensive unit + fuzz test suite (3,000+ random rounds).
import assert from "node:assert/strict";
import { PontoonTable, newPlayer, evalHand, HOUSE_BANKER_START } from "./engine.js";
import { decideBotStake, decideBotAction } from "./bots.js";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log("PASS", name);
}

// 1. Hand evaluation & soft aces
test("evalHand: soft aces, Pontoon, 5-Card Trick, Bust", () => {
  const s17 = evalHand(["As", "6h"]);
  assert.equal(s17.total, 17);
  assert.equal(s17.soft, true);
  assert.equal(s17.label, "Soft 17");
  assert.equal(s17.isPontoon, false);

  const aa = evalHand(["As", "Ah"]);
  assert.equal(aa.total, 12);
  assert.equal(aa.soft, true);

  const h16 = evalHand(["As", "Kd", "5c"]);
  assert.equal(h16.total, 16);
  assert.equal(h16.soft, false);

  const pont = evalHand(["As", "Kc"]);
  assert.equal(pont.total, 21);
  assert.equal(pont.isPontoon, true);
  assert.equal(pont.rank, 300);

  const twentyOne3 = evalHand(["7s", "7h", "7d"]);
  assert.equal(twentyOne3.total, 21);
  assert.equal(twentyOne3.isPontoon, false);
  assert.equal(twentyOne3.rank, 121);

  const fct = evalHand(["2s", "3h", "4d", "5c", "4s"]);
  assert.equal(fct.total, 18);
  assert.equal(fct.isFiveCardTrick, true);
  assert.equal(fct.rank, 200);

  const fctAces = evalHand(["As", "Ah", "Ad", "Ac", "7s"]);
  assert.equal(fctAces.total, 21);
  assert.equal(fctAces.isFiveCardTrick, true);
  assert.equal(fctAces.rank, 200);

  const bust = evalHand(["Ks", "Qh", "2d"]);
  assert.equal(bust.total, 22);
  assert.equal(bust.isBust, true);
  assert.equal(bust.rank, 0);

  // Strict UK Pontoon hierarchy: Pontoon > Five Card Trick > 21 (3+ cards) > 20 > Bust
  assert.ok(pont.rank > fct.rank);
  assert.ok(fct.rank > twentyOne3.rank);
  assert.ok(twentyOne3.rank > evalHand(["Ks", "Qh"]).rank);
  assert.ok(evalHand(["Ks", "Qh"]).rank > bust.rank);
});

// 2. Staking phase & privacy before reveal
test("Staking phase + privacy (TV and other seats never see face-down cards)", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Alice", 0, 5000));
  t.seatPlayer(newPlayer("p1", "Bob", 1, 5000));
  t.setFixedDeck(["As", "8h", "9d", "Tc", "7s", "8d"]); // c1: p0=As, p1=8h, B=9d; c2: p0=Tc, p1=7s, B=8d
  assert.equal(t.startRound(), true);
  assert.equal(t.phase, "staking");

  // Privacy check during staking
  const tvStaking = t.viewFor(-1);
  assert.equal(tvStaking.seats[0]!.hands[0].cards[0].card, null);
  assert.equal(tvStaking.seats[1]!.hands[0].cards[0].card, null);
  assert.equal(tvStaking.banker.cards[0].card, null);

  const p0Staking = t.viewFor(0);
  assert.equal(p0Staking.seats[0]!.hands[0].cards[0].card, "As"); // owner sees own card
  assert.equal(p0Staking.seats[1]!.hands[0].cards[0].card, null); // cannot see Bob's card

  // Invalid stake rejected
  assert.equal(t.placeStake(0, 5).ok, false);
  assert.equal(t.placeStake(0, 9999).ok, false);
  // Valid stakes
  assert.equal(t.placeStake(0, 100).ok, true);
  assert.equal(t.placeStake(1, 100).ok, true);

  // Now in player_turns: p0 got As+Tc = PONTOON! (auto-flipped), so actingSeat is p1
  assert.equal(t.phase, "player_turns");
  assert.equal(t.actingSeat, 1);
  const tvTurn = t.viewFor(-1);
  assert.equal(tvTurn.seats[0]!.hands[0].status, "pontoon");
  assert.equal(tvTurn.seats[1]!.hands[0].cards[0].card, null);
  assert.equal(tvTurn.seats[1]!.hands[0].cards[1].card, null);
  assert.equal(tvTurn.banker.cards[0].card, null);
  assert.equal(t.totalChipsInSystem(), t.totalMinted);
});

// 3. Pontoon pays 2:1 vs normal Banker; Banker's Pontoon beats everything
test("Pontoon pays 2:1; Banker Pontoon beats Player Pontoon", () => {
  // Player Pontoon wins 2:1
  const t1 = new PontoonTable();
  t1.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t1.setFixedDeck(["As", "9h", "Kd", "8c"]); // p0=As+Kd (Pontoon), B=9h+8c (17)
  t1.startRound();
  t1.placeStake(0, 100);
  assert.equal(t1.phase, "showdown");
  assert.equal(t1.seats[0]!.stack, 5200); // +200 profit (2:1)
  assert.equal(t1.houseBanker.stack, HOUSE_BANKER_START - 200);
  assert.equal(t1.summary!.banner, "PONTOON!");
  assert.equal(t1.totalChipsInSystem(), t1.totalMinted);

  // Banker Pontoon beats Player Pontoon
  const t2 = new PontoonTable();
  t2.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t2.setFixedDeck(["As", "Ah", "Kd", "Qc"]); // p0=As+Kd (Pontoon), B=Ah+Qc (Banker Pontoon)
  t2.startRound();
  t2.placeStake(0, 100);
  assert.equal(t2.phase, "showdown");
  assert.equal(t2.seats[0]!.stack, 4900); // lost stake
  assert.equal(t2.houseBanker.stack, HOUSE_BANKER_START + 100);
  assert.equal(t2.summary!.banner, "BANKER PONTOON!");
  assert.equal(t2.totalChipsInSystem(), t2.totalMinted);
});

// 4. Five Card Trick beats Banker 21 (3 cards) and pays 2:1
test("Five Card Trick beats Banker 21 (3 cards) and pays 2:1", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  // c1: p0=2s, B=7h; c2: p0=3d, B=7c; twists for p0: 4s, 5h, 4d (total 18, 5 cards!); Banker draws 7s (= 21 in 3 cards)
  t.setFixedDeck(["2s", "7h", "3d", "7c", "4s", "5h", "4d", "7s"]);
  t.startRound();
  t.placeStake(0, 100);
  assert.equal(t.act(0, "twist").ok, true);
  assert.equal(t.act(0, "twist").ok, true);
  const res = t.act(0, "twist");
  assert.equal(res.ok, true);
  assert.equal(res.event, "five_card");
  assert.equal(t.phase, "showdown");
  assert.equal(t.seats[0]!.stack, 5200); // 2:1 payout even though Banker made 21 in 3 cards!
  assert.equal(t.summary!.banner, "FIVE CARD TRICK!");
  assert.equal(t.totalChipsInSystem(), t.totalMinted);
});

// 5. Banker wins ties (19 vs 19)
test("Banker wins ties (19 vs 19)", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t.setFixedDeck(["Ks", "Qh", "9d", "9c"]); // p0=19, B=19
  t.startRound();
  t.placeStake(0, 100);
  assert.equal(t.act(0, "stick").ok, true);
  assert.equal(t.phase, "showdown");
  assert.equal(t.seats[0]!.stack, 4900);
  assert.equal(t.summary!.outcomes[0].outcome, "tie_loss");
  assert.equal(t.totalChipsInSystem(), t.totalMinted);
});

// 6. Stick minimum (15 default, 16 when toggled)
test("Stick minimum enforced (15 default, 16 when toggled)", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t.setFixedDeck(["8s", "Kh", "6d", "8c", "2s"]); // p0=14, B=18; twist 2s -> 16
  t.startRound();
  t.placeStake(0, 50);
  assert.equal(t.legalActions(0)!.canStick, false);
  assert.equal(t.act(0, "stick").ok, false);
  assert.equal(t.act(0, "twist").ok, true); // now 16
  assert.equal(t.legalActions(0)!.canStick, true);
  assert.equal(t.act(0, "stick").ok, true);

  // Toggle minStick to 16
  t.rules.minStick = 16;
  t.setFixedDeck(["9s", "Kh", "6d", "8c", "3s"]); // p0=15
  t.startRound();
  t.placeStake(0, 50);
  assert.equal(t.legalActions(0)!.canStick, false); // cannot stick on 15 when minStick=16
  assert.equal(t.act(0, "stick").ok, false);
});

// 7. Buy rules: no buy after twist, no 5th card buy by default, allowed when toggled
test("Buy rules: face-down, stake cap, no buy after twist, 5th card toggle", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  // p0=2s+3d (5), B=Kh+8c (18), buy3=2h (7), buy4=2c (9), twist5=3s (12)
  t.setFixedDeck(["2s", "Kh", "3d", "8c", "2h", "2c", "3s"]);
  t.startRound();
  t.placeStake(0, 100);
  // Over-max buy rejected
  assert.equal(t.act(0, "buy", 150).ok, false);
  // Valid buy #3 (face-down)
  assert.equal(t.act(0, "buy", 100).ok, true);
  assert.equal(t.seats[0]!.hands[0].cards[2].faceUp, false);
  assert.equal(t.seats[0]!.hands[0].stake, 200);
  // Valid buy #4 (face-down)
  assert.equal(t.act(0, "buy", 50).ok, true);
  assert.equal(t.seats[0]!.hands[0].cards.length, 4);
  // 5th card buy disallowed by default
  assert.equal(t.legalActions(0)!.canBuy, false);
  assert.equal(t.act(0, "buy", 50).ok, false);
  // Twist works for 5th card -> Five Card Trick!
  assert.equal(t.act(0, "twist").event, "five_card");
  assert.equal(t.totalChipsInSystem(), t.totalMinted);

  // Cannot buy after twisting
  const t2 = new PontoonTable();
  t2.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t2.setFixedDeck(["4s", "Kh", "5d", "8c", "2h", "5s"]);
  t2.startRound();
  t2.placeStake(0, 100);
  assert.equal(t2.act(0, "twist").ok, true);
  assert.equal(t2.seats[0]!.hands[0].cards[2].faceUp, true); // twisted card IS face-up
  assert.equal(t2.legalActions(0)!.canBuy, false);
  assert.equal(t2.act(0, "buy", 50).ok, false);

  // 5th card buy allowed when toggled
  const t3 = new PontoonTable();
  t3.rules.allowBuyFifthCard = true;
  t3.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  t3.setFixedDeck(["2s", "Kh", "3d", "8c", "2h", "2c", "3s"]);
  t3.startRound();
  t3.placeStake(0, 100);
  assert.equal(t3.act(0, "buy", 50).ok, true);
  assert.equal(t3.act(0, "buy", 50).ok, true);
  assert.equal(t3.legalActions(0)!.canBuy, true);
  assert.equal(t3.act(0, "buy", 50).event, "five_card");
  assert.equal(t3.totalChipsInSystem(), t3.totalMinted);
});

// 8. Split pair + Bust immediate settlement
test("Split pair creates 2 hands and settles independently", () => {
  const t = new PontoonTable();
  t.seatPlayer(newPlayer("p0", "Gav", 0, 5000));
  // p0=8s+8d, B=9h+8c (17); split draws: h1 gets Kd (18), h2 gets 5c (13) then twists Th -> 23 BUST
  t.setFixedDeck(["8s", "9h", "8d", "8c", "Kd", "5c", "Th"]);
  t.startRound();
  t.placeStake(0, 100);
  assert.equal(t.legalActions(0)!.canSplit, true);
  assert.equal(t.act(0, "split").ok, true);
  assert.equal(t.seats[0]!.hands.length, 2);
  assert.equal(t.seats[0]!.stack, 4800); // 2 x 100 staked
  // Hand 0 = 18 -> stick
  assert.equal(t.act(0, "stick").ok, true);
  assert.equal(t.actingHandIndex, 1);
  // Hand 1 = 13 -> twist -> 23 BUST!
  assert.equal(t.act(0, "twist").event, "bust");
  assert.equal(t.phase, "showdown");
  // Hand 0 won +100, Hand 1 busted -100 -> net 0 -> back to 5000
  assert.equal(t.seats[0]!.stack, 5000);
  assert.equal(t.totalChipsInSystem(), t.totalMinted);
});

// 9. Banker rotation toggle
test("Banker role rotates to Pontoon winner when rotateBanker is enabled", () => {
  const t = new PontoonTable();
  t.rules.rotateBanker = true;
  t.seatPlayer(newPlayer("p0", "Alice", 0, 5000));
  t.seatPlayer(newPlayer("p1", "Bob", 1, 5000));
  // Round 1: Alice gets Pontoon (As+Kd), Bob gets 18, House Banker gets 17
  t.setFixedDeck(["As", "9s", "9h", "Kd", "9d", "8c"]);
  t.startRound();
  t.placeStake(0, 100);
  t.placeStake(1, 100);
  t.act(1, "stick");
  assert.equal(t.phase, "showdown");
  assert.equal(t.summary!.nextBankerName, "Alice");

  // Round 2: Alice is now Banker!
  t.startRound();
  assert.equal(t.bankerSeat, 0);
  assert.equal(t.seats[0]!.lastAction, "BANKER");
  assert.equal(t.stakeLimits(0), null);
  assert.ok(t.stakeLimits(1) !== null);
  assert.equal(t.totalChipsInSystem(), t.totalMinted);
});

// 10. Fuzz test: 3,000 random rounds with exact chip conservation
test("Fuzz: 3,000 random rounds across rule combos — exact chip conservation & zero crashes", () => {
  let seed = 133742;
  const rng = (n: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };

  for (let cfg = 0; cfg < 6; cfg++) {
    const t = new PontoonTable(rng);
    t.rules.allowSplit = cfg % 2 === 0;
    t.rules.allowBuyFifthCard = cfg % 3 === 0;
    t.rules.rotateBanker = cfg >= 3;
    t.rules.minStick = cfg === 2 ? 16 : 15;

    const numPlayers = 2 + (cfg % 5); // 2 to 6 seats
    for (let s = 0; s < numPlayers; s++) {
      t.seatPlayer(newPlayer("b" + s, "Bot" + s, s, 5000, true));
    }

    for (let r = 0; r < 500; r++) {
      // Auto-rebuy busted bots
      for (let s = 0; s < numPlayers; s++) {
        if (t.seats[s]!.stack <= 0) t.rebuy(s);
      }
      assert.equal(t.startRound(), true, "round should start");
      assert.equal(t.totalChipsInSystem(), t.totalMinted, "chips conserved after deal");

      // Staking
      for (let s = 0; s < numPlayers; s++) {
        const lim = t.stakeLimits(s);
        if (lim) {
          const amt = decideBotStake(t, s);
          const res = t.placeStake(s, amt);
          assert.equal(res.ok, true, "stake ok: " + res.error);
        }
      }
      assert.equal(t.totalChipsInSystem(), t.totalMinted, "chips conserved after staking");

      // Turns
      let guard = 0;
      while (t.phase === "player_turns") {
        assert.ok(++guard < 200, "no infinite turn loop");
        const s = t.actingSeat;
        const move = decideBotAction(t, s);
        assert.ok(move !== null, "bot must find legal action");
        const res = t.act(s, move.action, move.amount);
        assert.equal(res.ok, true, "bot action ok: " + res.error);
        assert.equal(t.totalChipsInSystem(), t.totalMinted, "chips conserved mid-turn");
      }

      assert.equal(t.phase, "showdown");
      assert.equal(t.totalChipsInSystem(), t.totalMinted, "chips conserved at showdown");
      assert.ok(t.houseBanker.stack >= 0, "house banker stack non-negative");
      for (let s = 0; s < numPlayers; s++) {
        assert.ok(t.seats[s]!.stack >= 0, "seat stack non-negative");
      }
    }
  }
});

console.log("\nALL " + passed + " ENGINE & FUZZ TESTS PASSED!");
