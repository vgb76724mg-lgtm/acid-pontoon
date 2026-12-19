// Types for the shared Arcades on Acid token / coin / fairground kit (aoaFairground.js).
export interface AoaAudio {
  version: string;
  stats: { tokenDrop: number; coinClink: number; coinCascade: number; bedStarts: number };
  readonly fairOn: boolean;
  readonly fairVol: number;
  readonly bedRunning: boolean;
  subscribe(l: () => void): () => void;
  unlock(): void;
  playTokenDrop(): void;
  playCoinClink(n?: number): void;
  playCoinCascade(big?: boolean): void;
  setFairground(p: { fairOn?: boolean; fairVol?: number }): void;
  toggleFairground(): boolean;
  attach(): () => void;
}
export function createAoaAudio(opts?: { storageKey?: string; fairDefault?: boolean; getContext?: () => AudioContext | null; isMuted?: () => boolean; getVolume?: () => number }): AoaAudio;
export function mountFairgroundButton(aoa: AoaAudio, host: HTMLElement | null, opts?: { slider?: boolean; className?: string }): HTMLElement | null;
