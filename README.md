# Acid Pontoon — UK 21 (Arcades on Acid)

Free play-money **UK Pontoon (British 21)** card game for living-room TV + phone hands and solo play vs the High Rollers.

- **FREE PLAY · NO REAL MONEY:** Uses free **Acid Chips** (default 5,000; 1,000 / 5,000 / 10,000 host presets; free rebuy). No cash, no cash-out.
- **Traditional UK Pontoon rules** with Host House-Rule toggles:
  - Blind 1st card face down -> place Stake -> 2nd card face down.
  - **Pontoon** (Ace + 10-value in 2 cards) pays **2:1** and beats everything.
  - **Five Card Trick** (5 cards <= 21) pays **2:1** and beats everything except Pontoon.
  - **Twist** (face up, free), **Buy** (face down, raise stake up to original stake; no Buy after Twist; 5th card Buy toggle), **Stick** (15+ default, configurable 14+/15+/16+), **Split** (pairs toggle), **Bust** (over 21 loses immediately).
  - **Banker wins ties** & Banker's Pontoon beats all; optional **Rotate Banker on Pontoon** toggle (default fixed cast Banker Old Bo).
- **TV + Phone Hand:** `/tv` (big offline SVG QR + room code + host dials), `/hand` (bottom-left corner-peek cards, 🔓 Lock Open, live Soft totals, TWIST/STICK/BUY/SPLIT thumb buttons, 😊 chat-style emoji pill, selfie/character/emoji profile pics), `/play` (solo vs High Rollers bots).

## Commands
```bash
npm run build   # TypeScript check + Vite client + esbuild server
npm test        # 10 unit + 3,000-round fuzz engine tests
npm run e2e     # 25 Playwright E2E browser + privacy + QR tests
npm start       # Serves on http://localhost:3003 (override with PORT=...)
```
