// Acid Pontoon — 100% original procedural Web Audio SFX + soft pub saloon piano & lounge loops.
// No samples, no borrowed audio.

/** Background tunes only: whisper by half volume, silent at/below 35%. Voices and SFX stay linear. */
function aoaMusicCurve(v: number) {
  v = Number(v);
  if (!isFinite(v)) return 0;
  v = Math.max(0, Math.min(1, v));
  if (v <= 0.35) return 0;
  const t = (v - 0.35) / 0.65;
  return t * t;
}

export type MusicStyle = "saloon" | "lounge";
type Settings = { sfxOn: boolean; musicOn: boolean; volume: number; musicStyle: MusicStyle };
const KEY = "ap_audio_v1";

function jit(span = 0.06) { return 1 + (Math.random() * 2 - 1) * span; }

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      sfxOn: typeof raw.sfxOn === "boolean" ? raw.sfxOn : true,
      musicOn: typeof raw.musicOn === "boolean" ? raw.musicOn : true,
      volume: typeof raw.volume === "number" && isFinite(raw.volume) ? Math.max(0, Math.min(1, raw.volume)) : 0.7,
      musicStyle: raw.musicStyle === "lounge" ? "lounge" : "saloon",
    };
  } catch {
    return { sfxOn: true, musicOn: true, volume: 0.7, musicStyle: "saloon" };
  }
}

class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicGain: GainNode | null = null;
  musicFilter: BiquadFilterNode | null = null;
  s: Settings = load();
  listeners = new Set<() => void>();
  musicTimer: number | undefined;
  step = 0;
  unlocked = false;

  constructor() {
    if (typeof window !== "undefined") {
      const onFirst = () => { this.unlock(); };
      window.addEventListener("pointerdown", onFirst, { passive: true });
      window.addEventListener("touchend", onFirst, { passive: true });
      window.addEventListener("keydown", onFirst);
      window.addEventListener("aoa-music-interval", () => { try { this.syncIntervalMusic(); } catch { /* */ } });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.stopMusic();
        else if (this.unlocked && this.s.musicOn && this.s.sfxOn) this.startMusic();
      });
    }
  }

  private ac(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx!.createGain();
      this.master.connect(this.ctx!.destination);
      this.musicFilter = this.ctx!.createBiquadFilter();
      this.musicFilter.type = "lowpass";
      this.musicFilter.frequency.value = 2100;
      this.musicGain = this.ctx!.createGain();
      this.musicFilter.connect(this.musicGain).connect(this.master);
      this.apply();
    }
    if (this.ctx!.state === "suspended" && this.unlocked) this.ctx!.resume().catch(() => {});
    return this.ctx;
  }

  getContext() { return this.ac(); }

  unlock() {
    this.unlocked = true;
    const c = this.ac();
    if (c && c.state === "suspended") c.resume().catch(() => {});
    if (this.s.musicOn && this.s.sfxOn) this.startMusic();
  }

  apply() {
    if (this.master) this.master.gain.value = this.s.sfxOn ? this.s.volume : 0;
    // Soft background level (~0.13) so music sits gently behind cards, chips & voices
    if (this.musicGain) {
      const v = this.s.volume;
      const comp = v > 0 ? aoaMusicCurve(v) / v : 0;
      this.musicGain.gain.value = this.s.musicOn && this.s.sfxOn ? 0.13 * comp : 0;
    }
  }

  set(p: Partial<Settings>) {
    const prevStyle = this.s.musicStyle;
    this.s = { ...this.s, ...p };
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* */ }
    this.apply();
    if (this.s.musicOn && this.s.sfxOn && this.unlocked) {
      if (prevStyle !== this.s.musicStyle) { this.stopMusic(); this.step = 0; }
      this.startMusic();
    } else {
      this.stopMusic();
    }
    this.listeners.forEach((l) => l());
  }

  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number, dest?: AudioNode) {
    const c = this.ac(); if (!c || !this.master) return;
    const t = c.currentTime + when; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.master); o.start(t); o.stop(t + dur + 0.03);
  }

  private noise(dur: number, gain: number, when = 0, hp = 1800, bp?: number) {
    const c = this.ac(); if (!c || !this.master) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = bp ? "bandpass" : "highpass"; f.frequency.value = bp || hp;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master); src.start(c.currentTime + when);
  }

  /** Upright honky-tonk saloon piano note (slightly detuned twin strings + warm hammer attack). */
  private saloonNote(freq: number, dur: number, gain: number, when = 0, dest?: AudioNode) {
    const d = dest || this.musicFilter || this.master;
    if (!d) return;
    this.tone(freq * 0.9968, dur, "triangle", gain * 0.62, when, undefined, d);
    this.tone(freq * 1.0034, dur, "triangle", gain * 0.62, when, undefined, d);
    this.tone(freq * 2, Math.min(dur * 0.38, 0.12), "sine", gain * 0.18, when, undefined, d);
  }

  private ok() { return this.s.sfxOn && this.s.volume > 0.001; }

  /** Staggered card deal: crisp paper snap + soft felt land, ±6% pitch-varied per card. */
  deal(n = 1) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) {
      const j = jit(0.06);
      const w = i * 0.095;
      this.noise(0.055, 0.42, w, 2400 * j);
      this.tone(860 * j, 0.032, "triangle", 0.055, w, 540 * j);
      this.tone(185 * j, 0.045, "sine", 0.07, w + 0.03, 120 * j);
    }
  }

  /** Single crisp card flick / twist / banker flip, ±6% pitch-varied. */
  flick() {
    if (!this.ok()) return;
    const j = jit(0.06);
    this.noise(0.065, 0.48, 0, 2200 * j);
    this.noise(0.045, 0.32, 0.04, 3100 * j);
    this.tone(1120 * j, 0.038, "triangle", 0.06, 0.015, 760 * j);
  }

  /** Pitch-varied chip clinks (±6%). */
  chips(n = 3) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) {
      const j = jit(0.06);
      const w = i * 0.055 + Math.random() * 0.02;
      this.tone((2600 + Math.random() * 750) * j, 0.07, "sine", 0.12, w);
      this.tone((4100 + Math.random() * 500) * j, 0.05, "sine", 0.06, w);
      this.noise(0.03, 0.18, w, 5000 * j);
    }
  }

  knock() { if (!this.ok()) return; for (const w of [0, 0.13]) { this.tone(150 * jit(0.05), 0.09, "sine", 0.45, w, 70); this.noise(0.04, 0.3, w, 0, 900); } }
  fold() { if (!this.ok()) return; this.noise(0.16, 0.22, 0, 0, 1150 * jit(0.06)); }
  setDown() { if (!this.ok()) return; this.noise(0.09, 0.26, 0, 0, 1400 * jit(0.06)); this.tone(180 * jit(0.05), 0.06, "sine", 0.12, 0, 90); }
  yourTurn() { if (!this.ok()) return; this.tone(587.3, 0.12, "sine", 0.11, 0); this.tone(880, 0.18, "sine", 0.12, 0.1); }
  win() { if (!this.ok()) return; [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(f, 0.36, "triangle", 0.14, i * 0.09)); }
  fanfare() {
    if (!this.ok()) return;
    [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.48, "triangle", 0.16, i * 0.08));
    this.chips(4);
  }
  /** Soft velvet felt thump + gentle slide-away swoosh (never a harsh buzzer). */
  bust() {
    if (!this.ok()) return;
    const j = jit(0.05);
    this.tone(118 * j, 0.18, "sine", 0.26, 0, 56 * j);
    this.tone(185 * j, 0.14, "triangle", 0.09, 0.03, 98 * j);
    this.noise(0.18, 0.14, 0.05, 0, 620 * j);
  }
  pop() { if (!this.ok()) return; this.tone(420 * jit(0.06), 0.08, "sine", 0.1, 0, 820); }

  /** Background music: relaxed pub-cozy Saloon Piano (default) or Late-Night Lounge. */
  startMusic() {
    return; // dropped (Gavin, 27 Dec 2026): no saloon/lounge background loop in this game
    if (typeof window !== "undefined" && (window as any).__aoaMusicInterval === false) return; // interval-only music (27 Dec 2026)
    if (this.musicTimer || !this.unlocked || !this.ac() || !this.musicFilter!) return;
    if (this.s.musicStyle === "lounge") {
      const chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2], [164.8, 207.7, 246.9, 329.6]];
      const bass = [110, 130.8, 146.8, 164.8, 87.3, 98, 110, 130.8, 98, 123.5, 146.8, 123.5, 82.4, 103.8, 123.5, 103.8];
      const tick = () => {
        if (!this.s.musicOn || !this.s.sfxOn || !this.musicFilter!) return;
        const ch = chords[Math.floor(this.step / 4) % 4];
        if (this.step % 4 === 0) ch.forEach((f) => this.tone(f, 2.1, "sine", 0.06, 0, undefined, this.musicFilter!));
        this.tone(bass[this.step % 16], 0.42, "triangle", 0.16, 0, undefined, this.musicFilter!);
        if (this.step % 2 === 1) this.tone(ch[1 + (this.step % 3)] * 2, 0.2, "sine", 0.03, 0.05, undefined, this.musicFilter!);
        this.step++;
      };
      tick();
      this.musicTimer = window.setInterval(tick, 580);
      return;
    }

    // Pub-cozy Saloon Piano loop (100% original, relaxed ~86 BPM stride in F -> Bb -> G7 -> C7)
    const bars: { bass: [number, number]; chord: number[]; mel: (number | null)[] }[] = [
      { bass: [87.31, 130.81], chord: [261.63, 349.23, 440.0], mel: [523.25, null, 587.33, 523.25] },   // F
      { bass: [87.31, 110.0],  chord: [261.63, 349.23, 440.0], mel: [440.0, 466.16, 523.25, null] },   // F
      { bass: [116.54, 174.61],chord: [293.66, 349.23, 466.16],mel: [587.33, null, 523.25, 466.16] },  // Bb
      { bass: [116.54, 146.83],chord: [293.66, 349.23, 466.16],mel: [440.0, null, 392.0, null] },      // Bb
      { bass: [98.0, 146.83],  chord: [246.94, 293.66, 392.0], mel: [493.88, 523.25, 587.33, null] },  // G7
      { bass: [130.81, 196.0], chord: [261.63, 329.63, 466.16],mel: [523.25, null, 466.16, 392.0] },   // C7
      { bass: [87.31, 130.81], chord: [261.63, 349.23, 440.0], mel: [440.0, null, 349.23, null] },     // F
      { bass: [130.81, 98.0],  chord: [261.63, 329.63, 392.0], mel: [392.0, 440.0, 466.16, null] },    // C7 turnaround
    ];
    const tick = () => {
      if (!this.s.musicOn || !this.s.sfxOn || !this.musicFilter!) return;
      const bar = bars[Math.floor(this.step / 4) % bars.length];
      const beat = this.step % 4;
      // Classic gentle saloon stride: low bass on beats 0 & 2, warm chord on beats 1 & 3
      if (beat === 0) this.saloonNote(bar.bass[0], 0.42, 0.24, 0, this.musicFilter!);
      else if (beat === 2) this.saloonNote(bar.bass[1], 0.38, 0.20, 0, this.musicFilter!);
      else bar.chord.forEach((f, idx) => this.saloonNote(f, 0.30, 0.085, idx * 0.012, this.musicFilter!));
      // Sparse relaxed saloon right-hand twinkle (leaves plenty of space for gameplay)
      const m = bar.mel[beat];
      if (m) this.saloonNote(m, 0.38, 0.10, 0.02, this.musicFilter!);
      this.step++;
    };
    tick();
    this.musicTimer = window.setInterval(tick, 350); // ~86 BPM relaxed pub stride
  }

  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = undefined; } }

  /** Interval-only music (27 Dec 2026): fade the saloon/lounge loop out cleanly when a hand starts, bring it back between hands. */
  syncIntervalMusic() {
    const interval = typeof window === "undefined" || (window as any).__aoaMusicInterval !== false;
    if (!interval) {
      if (this.musicGain && this.ctx) { try { this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); } catch { /* */ } }
      const t = this.musicTimer;
      window.setTimeout(() => { if ((window as any).__aoaMusicInterval === false && this.musicTimer === t) this.stopMusic(); }, 600);
      return;
    }
    this.apply(); // restore the music level
    if (this.unlocked && this.s.musicOn && this.s.sfxOn && !document.hidden) this.startMusic();
  }
}

export const sfx = new Sfx();
if (typeof window !== "undefined") (window as any).__apSfx = sfx;
