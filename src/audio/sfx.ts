// 100% original procedural Web Audio SFX + a tiny generative lounge loop. No samples, no borrowed audio.
type Settings = { sfxOn: boolean; musicOn: boolean; volume: number };
const KEY = "pf_audio_v1";
function load(): Settings { try { return { sfxOn: true, musicOn: false, volume: 0.7, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { sfxOn: true, musicOn: false, volume: 0.7 }; } }

class Sfx {
  ctx: AudioContext | null = null; master: GainNode | null = null; musicGain: GainNode | null = null;
  s: Settings = load(); listeners = new Set<() => void>(); musicTimer: number | undefined; step = 0;
  private ac(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
      this.ctx = new AC(); this.master = this.ctx!.createGain(); this.master.connect(this.ctx!.destination);
      this.musicGain = this.ctx!.createGain(); this.musicGain.connect(this.master); this.apply();
    }
    if (this.ctx!.state === "suspended") this.ctx!.resume().catch(() => {});
    return this.ctx;
  }
  /** Shared kit hook: the game's AudioContext (created on demand after a user gesture). */
  getContext() { return this.ac(); }
  unlock() { this.ac(); if (this.s.musicOn) this.startMusic(); }
  apply() { if (this.master) this.master.gain.value = this.s.volume; if (this.musicGain) this.musicGain.gain.value = this.s.musicOn ? 0.22 : 0; }
  set(p: Partial<Settings>) { this.s = { ...this.s, ...p }; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* */ } this.apply(); if (this.s.musicOn) this.startMusic(); else this.stopMusic(); this.listeners.forEach((l) => l()); }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number, dest?: AudioNode) {
    const c = this.ac(); if (!c || !this.master) return;
    const t = c.currentTime + when; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, gain: number, when = 0, hp = 1800, bp?: number) {
    const c = this.ac(); if (!c || !this.master) return;
    const len = Math.floor(c.sampleRate * dur); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource(); src.buffer = buf; const f = c.createBiquadFilter(); f.type = bp ? "bandpass" : "highpass"; f.frequency.value = bp || hp;
    const g = c.createGain(); g.gain.value = gain; src.connect(f).connect(g).connect(this.master); src.start(c.currentTime + when);
  }
  private ok() { return this.s.sfxOn; }
  deal(n = 1) { if (!this.ok()) return; for (let i = 0; i < n; i++) { this.noise(0.06, 0.5, i * 0.09, 2500); this.tone(900, 0.03, "triangle", 0.05, i * 0.09); } }
  chips(n = 3) { if (!this.ok()) return; for (let i = 0; i < n; i++) { const w = i * 0.055 + Math.random() * 0.02; this.tone(2600 + Math.random() * 900, 0.07, "sine", 0.12, w); this.tone(4100 + Math.random() * 600, 0.05, "sine", 0.06, w); this.noise(0.03, 0.2, w, 5000); } }
  knock() { if (!this.ok()) return; for (const w of [0, 0.13]) { this.tone(150, 0.09, "sine", 0.5, w, 70); this.noise(0.04, 0.35, w, 0, 900); } }
  fold() { if (!this.ok()) return; this.noise(0.16, 0.25, 0, 0, 1200); }
  flick() { if (!this.ok()) return; this.noise(0.07, 0.55, 0, 2200); this.noise(0.05, 0.35, 0.05, 3200); this.tone(1200, 0.04, "triangle", 0.06, 0.02); }
  setDown() { if (!this.ok()) return; this.noise(0.09, 0.28, 0, 0, 1400); this.tone(180, 0.06, "sine", 0.12, 0, 90); }
  pop() { if (!this.ok()) return; this.tone(600, 0.08, "sine", 0.2, 0, 1200); }
  yourTurn() { if (!this.ok()) return; this.tone(880, 0.12, "triangle", 0.18); this.tone(1320, 0.16, "triangle", 0.15, 0.1); }
  allIn() { if (!this.ok()) return; for (let i = 0; i < 6; i++) this.tone(90, 0.12, "sine", 0.7, i * 0.07, 50); this.noise(0.5, 0.25, 0.42, 3000); [196, 247, 294, 392].forEach((f, i) => this.tone(f, 0.6, "sawtooth", 0.07, 0.45 + i * 0.02)); }
  win() { if (!this.ok()) return; [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.16, i * 0.08)); this.chips(5); }
  fanfare() { if (!this.ok()) return; [392, 523, 659, 784, 659, 1047].forEach((f, i) => this.tone(f, 0.3, "square", 0.06, i * 0.11)); }
  bust() { if (!this.ok()) return; [392, 370, 349, 330].forEach((f, i) => this.tone(f, 0.35, "sawtooth", 0.06, i * 0.22, f * 0.97)); }

  // Generative "late-night lounge" loop: soft chord pad + walking bass. Original, procedural.
  startMusic() {
    if (this.musicTimer || !this.ac()) return;
    const chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2], [164.8, 207.7, 246.9, 329.6]];
    const bass = [110, 130.8, 146.8, 164.8, 87.3, 98, 110, 130.8, 98, 123.5, 146.8, 123.5, 82.4, 103.8, 123.5, 103.8];
    const tick = () => {
      if (!this.s.musicOn) return;
      const ch = chords[Math.floor(this.step / 4) % 4];
      if (this.step % 4 === 0) ch.forEach((f) => this.tone(f, 2.1, "sine", 0.05, 0, undefined, this.musicGain!));
      this.tone(bass[this.step % 16] / 2 * 2, 0.4, "triangle", 0.16, 0, undefined, this.musicGain!);
      if (this.step % 2 === 1) this.tone(ch[1 + (this.step % 3)] * 2, 0.18, "sine", 0.025, 0.05, undefined, this.musicGain!);
      this.step++;
    };
    tick(); this.musicTimer = window.setInterval(tick, 560);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = undefined; } }
}
export const sfx = new Sfx();
