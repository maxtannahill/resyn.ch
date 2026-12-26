import { attachAnalyser, detachAnalyser } from "./audioScope";
import { releaseIosPlayback, unlockIosPlayback } from "./iosAudio";

export const TEST_SOUND_DURATION_MS = 350;
export const TEST_SOUND_TONES = [
  { hz: 880, startMs: 0, durationMs: 140 },
  { hz: 1175, startMs: 180, durationMs: 160 },
] as const;

export interface TestSoundContext {
  currentTime: number;
  state?: string;
  destination: AudioNode;
  resume(): Promise<void>;
  close(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createAnalyser?(): AnalyserNode;
}

export interface TestSoundHost {
  unlock(): void;
  release?(): void;
  isSyncRunning?(): boolean;
  createContext(): TestSoundContext;
  wait?(ms: number): Promise<void>;
}

export function defaultTestSoundHost(isSyncRunning: () => boolean = () => false): TestSoundHost {
  return {
    unlock: unlockIosPlayback,
    release: releaseIosPlayback,
    isSyncRunning,
    createContext: () => new AudioContext(),
    wait: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
  };
}

/** Brief audible chirp so the user can confirm speakers are unmuted before sync. */
export async function playTestSound(host: TestSoundHost = defaultTestSoundHost()): Promise<{
  durationMs: number;
  frequencies: number[];
  unlocked: boolean;
}> {
  host.unlock();
  const context = host.createContext();
  let tapped = false;
  try {
    if (context.state === "suspended") await context.resume();
    const origin = context.currentTime;
    let output: AudioNode = context.destination;
    if (typeof context.createAnalyser === "function") {
      const bus = context.createGain();
      bus.gain.value = 1;
      attachAnalyser(context as AudioContext, bus);
      output = bus;
      tapped = true;
    }
    for (const tone of TEST_SOUND_TONES) {
      scheduleTone(context, tone.hz, origin + tone.startMs / 1000, tone.durationMs / 1000, output);
    }
    await (host.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))))(TEST_SOUND_DURATION_MS);
    return {
      durationMs: TEST_SOUND_DURATION_MS,
      frequencies: TEST_SOUND_TONES.map((tone) => tone.hz),
      unlocked: true,
    };
  } finally {
    if (tapped) detachAnalyser();
    await context.close().catch(() => undefined);
    if (!host.isSyncRunning?.()) host.release?.();
  }
}

function scheduleTone(context: TestSoundContext, hz: number, start: number, duration: number, output: AudioNode): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = hz;
  const attack = start + 0.012;
  const end = start + duration;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.18, attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}
