// Arcades on Acid — Acid Pontoon audio bridge (shared token/coin/pub kit).
import { sfx } from "./sfx";
import { createAoaAudio } from "./aoaFairground.js";

export const aoa = createAoaAudio({
  storageKey: "ap_fairground_v1",
  fairDefault: false,
  glassCollector: true,
  getContext: () => sfx.getContext(),
  isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001,
  getVolume: () => sfx.s.volume,
});
