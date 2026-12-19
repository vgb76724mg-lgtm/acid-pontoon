// Arcades on Acid token / coin / subtle fairground kit, blended with this game's audio settings.
import { sfx } from "./sfx";
import { createAoaAudio } from "./aoaFairground.js";

export const aoa = createAoaAudio({
  storageKey: "ap_fairground_v1",
  fairDefault: false,
  getContext: () => sfx.getContext(),
  isMuted: () => !sfx.s.sfxOn,
  getVolume: () => sfx.s.volume,
});
