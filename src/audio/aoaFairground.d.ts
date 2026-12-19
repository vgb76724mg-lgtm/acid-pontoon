// Types for the shared Arcades on Acid token / coin / fairground & pub game-feel kit (aoaFairground.js v2).
export interface AoaAudio {
  version: string;
  stats: { tokenDrop: number; coinClink: number; coinCascade: number; cashDrawer: number; coinTrough: number; roundSweep: number; glassCollector: number; arcadeSiren: number; jackpot: number; distantTill: number; bedStarts: number };
  log: { kind: string; at: number }[];
  subscribe(listener: () => void): () => void;
  readonly fairOn: boolean;
  readonly fairVol: number;
  readonly bedRunning: boolean;
  unlock(): void;
  playTokenDrop(): void;
  playCoinClink(n?: number): void;
  playCoinCascade(big?: boolean): void;
  playCashDrawer(distant?: boolean): void;
  playArcadeSiren(distant?: boolean): void;
  playJackpot(): void;
  setDistantSiren(on: boolean): void;
  setDistantTill(on: boolean): void;
  playCoinTrough(count?: number): void;
  playRoundSweep(): void;
  playGlassCollector(): void;
  setGlassCollector(on: boolean): void;
  setFairground(patch: { fairOn?: boolean; fairVol?: number }): void;
  toggleFairground(): boolean;
  attach(): () => void;
  fairTargetDb(): number;
}
export function createAoaAudio(opts?: { storageKey?: string; fairDefault?: boolean; fairVolDefault?: number; glassCollector?: boolean; distantSiren?: boolean; distantTill?: boolean; getContext?: () => AudioContext | null; isMuted?: () => boolean; getVolume?: () => number }): AoaAudio;
export function mountFairgroundButton(aoa: AoaAudio, host: HTMLElement | null, opts?: { slider?: boolean; className?: string }): HTMLElement | null;
export function mountVolumePill(host: HTMLElement | null, opts?: Record<string, unknown>): { btn: HTMLButtonElement; pop: HTMLDivElement; paint: () => void; close: () => void } | null;
