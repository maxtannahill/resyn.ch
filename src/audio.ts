import { attachAnalyser, detachAnalyser } from "./audioScope";
import { releaseIosPlayback, unlockIosPlayback } from "./iosAudio";
import { frameAt } from "./stations";
import type { Frame, StationId, Waveform } from "./types";

export interface TransmitterOptions {
  station: StationId;
  baseHz: number;
  wave: Waveform;
  gain: number;
  offsetMs: number;
}

export interface TransmitterSnapshot {
  running: boolean;
  second: number;
  symbol: string;
  symbols: string[];
  elapsedMs: number;
  reference: Date;
  sampleRate: number;
}

type Listener = (snapshot: TransmitterSnapshot) => void;

export type AudioContextFactory = () => AudioContext;
export type TransmitterOptionsSource = TransmitterOptions | ((sampleRate: number) => TransmitterOptions);

export class UnsupportedAudioError extends Error {
  constructor(message = "This audio device cannot play a usable harmonic for the selected station.") {
    super(message);
    this.name = "UnsupportedAudioError";
  }
}

export class Transmitter {
  private context: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private timer: number | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private startedAt = 0;
  private options: TransmitterOptions | null = null;
  private frame: Frame | null = null;
  private listener: Listener | null = null;
  private scheduledThrough = 0;
  private initialGain = 0;
  private generation = 0;
  private contexts = new Set<AudioContext>();
  private oscillators = new Set<OscillatorNode>();
  private interruptListener: (() => void) | null = null;
  private stateListener: (() => void) | null = null;
  private visibilityListener: (() => void) | null = null;
  private handlingInterrupt = false;

  constructor(private readonly createContext: AudioContextFactory = () => new AudioContext()) {}

  onUpdate(listener: Listener): void {
    this.listener = listener;
  }

  onInterrupt(listener: () => void): void {
    this.interruptListener = listener;
  }

  get running(): boolean {
    return this.context !== null && this.context.state === "running";
  }

  get active(): TransmitterOptions | null {
    return this.options ? { ...this.options } : null;
  }

  get startGain(): number {
    return this.initialGain;
  }

  get sampleRate(): number {
    return this.context?.sampleRate ?? 0;
  }

  get openContextCount(): number {
    return this.contexts.size;
  }

  get runningOscillatorCount(): number {
    return this.oscillators.size;
  }

  setGain(gain: number): void {
    if (!this.options || !this.gainNode || !this.context) return;
    this.options.gain = gain;
    const wallNow = Date.now() + this.options.offsetMs;
    const next = startingGain(this.options, new Date(wallNow));
    this.gainNode.gain.cancelScheduledValues(this.context.currentTime);
    this.gainNode.gain.setValueAtTime(next, this.context.currentTime);
    this.scheduledThrough = 0;
    this.schedule();
  }

  async start(source: TransmitterOptionsSource): Promise<void> {
    const gen = ++this.generation;
    unlockIosPlayback();
    const resumeElapsed = this.context !== null;
    await this.halt(false);
    if (gen !== this.generation) {
      return;
    }
    const context = this.createContext();
    this.contexts.add(context);
    let oscillator: OscillatorNode | null = null;
    let gainNode: GainNode | null = null;
    try {
      await context.resume();
      if (gen !== this.generation) {
        await this.closeContext(context);
        return;
      }
      const options = typeof source === "function" ? source(context.sampleRate) : { ...source };
      this.options = { ...options };
      oscillator = context.createOscillator();
      oscillator.type = options.wave;
      oscillator.frequency.value = options.baseHz;
      gainNode = context.createGain();
      const wallNow = Date.now() + options.offsetMs;
      this.initialGain = startingGain(options, new Date(wallNow));
      gainNode.gain.setValueAtTime(this.initialGain, context.currentTime);
      oscillator.connect(gainNode);
      attachAnalyser(context, gainNode);
      oscillator.start();
      this.oscillators.add(oscillator);
    } catch (error) {
      if (oscillator) {
        this.stopOscillator(oscillator);
        oscillator.disconnect();
      }
      gainNode?.disconnect();
      await this.closeContext(context);
      throw error;
    }

    this.context = context;
    this.oscillator = oscillator;
    this.gainNode = gainNode;
    if (!resumeElapsed) this.startedAt = performance.now();
    this.scheduledThrough = 0;
    await this.holdScreen();
    if (gen !== this.generation) {
      if (oscillator && gainNode) await this.abandonStaleStart(context, oscillator, gainNode);
      else await this.closeContext(context);
      return;
    }
    this.reestablishGain();
    this.schedule();
    this.timer = scheduleInterval(() => this.schedule(), 200);
    this.bindRuntimeListeners(context);
  }

  async stop(): Promise<void> {
    this.generation += 1;
    await this.halt(true);
    await this.closeOrphans();
  }

  private bindRuntimeListeners(context: AudioContext): void {
    this.unbindRuntimeListeners();
    this.stateListener = () => {
      void this.onContextStateChange();
    };
    context.addEventListener("statechange", this.stateListener);
    if (typeof document !== "undefined") {
      this.visibilityListener = () => {
        void this.onVisibilityChange();
      };
      document.addEventListener("visibilitychange", this.visibilityListener);
    }
  }

  private unbindRuntimeListeners(): void {
    if (this.context && this.stateListener) {
      this.context.removeEventListener("statechange", this.stateListener);
    }
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
    }
    this.stateListener = null;
    this.visibilityListener = null;
  }

  private async onContextStateChange(): Promise<void> {
    const context = this.context;
    if (!context || this.handlingInterrupt) return;
    if (context.state === "running") return;
    if (context.state === "closed") {
      await this.interrupt(this.generation, context);
      return;
    }
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    await this.resumeOrInterrupt();
  }

  private async onVisibilityChange(): Promise<void> {
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    const gen = this.generation;
    const context = this.context;
    if (!context || this.handlingInterrupt) return;
    await this.holdScreen();
    if (this.generation !== gen || this.context !== context) return;
    if (context.state !== "running") await this.resumeOrInterrupt();
  }

  private async resumeOrInterrupt(): Promise<void> {
    const gen = this.generation;
    const context = this.context;
    if (!context) return;
    try {
      await context.resume();
    } catch {
      if (this.generation !== gen || this.context !== context) return;
      await this.interrupt(gen, context);
      return;
    }
    if (this.generation !== gen || this.context !== context) return;
    if (context.state !== "running") await this.interrupt(gen, context);
  }

  private async interrupt(gen: number, context: AudioContext | null): Promise<void> {
    if (this.generation !== gen || this.context !== context) return;
    if (this.handlingInterrupt) return;
    this.handlingInterrupt = true;
    try {
      this.generation += 1;
      await this.halt(true);
      await this.closeOrphans();
      this.interruptListener?.();
    } finally {
      this.handlingInterrupt = false;
    }
  }

  private async halt(releasePlayback: boolean): Promise<void> {
    this.unbindRuntimeListeners();
    if (this.timer !== null) clearSchedule(this.timer);
    this.timer = null;
    this.stopOscillator(this.oscillator);
    this.oscillator?.disconnect();
    this.gainNode?.disconnect();
    detachAnalyser();
    if (this.context) await this.closeContext(this.context);
    this.context = null;
    this.oscillator = null;
    this.gainNode = null;
    this.frame = null;
    this.lastWallMs = 0;
    if (releasePlayback) {
      this.options = null;
      this.initialGain = 0;
      releaseIosPlayback();
    }
    await this.releaseScreen();
    this.emit();
  }

  private stopOscillator(oscillator: OscillatorNode | null): void {
    if (!oscillator) return;
    try {
      oscillator.stop();
    } catch {
      // Already stopped.
    }
    this.oscillators.delete(oscillator);
  }

  private async closeContext(context: AudioContext): Promise<void> {
    try {
      await context.close();
    } catch {
      // Already closed.
    }
    this.contexts.delete(context);
  }

  private async closeOrphans(): Promise<void> {
    for (const oscillator of [...this.oscillators]) this.stopOscillator(oscillator);
    for (const context of [...this.contexts]) await this.closeContext(context);
  }

  private reestablishGain(): void {
    if (!this.context || !this.gainNode || !this.options) return;
    const wallNow = Date.now() + this.options.offsetMs;
    const next = startingGain(this.options, new Date(wallNow));
    this.gainNode.gain.cancelScheduledValues(this.context.currentTime);
    this.gainNode.gain.setValueAtTime(next, this.context.currentTime);
    this.initialGain = next;
  }

  private lastWallMs = 0;

  private schedule(): void {
    if (!this.context || !this.gainNode || !this.options) return;
    const wallNow = Date.now() + this.options.offsetMs;
    const audioNow = this.context.currentTime;
    const horizon = wallNow + 1600;
    const steppedBack = this.lastWallMs > 0 && wallNow < this.lastWallMs;
    const horizonBehind = this.scheduledThrough > horizon;
    if (steppedBack || horizonBehind) {
      this.gainNode.gain.cancelScheduledValues(this.context.currentTime);
      this.scheduledThrough = wallNow;
      this.reestablishGain();
    }
    this.lastWallMs = wallNow;
    if (horizon <= this.scheduledThrough) {
      this.emit(new Date(wallNow));
      return;
    }

    const gain = this.gainNode.gain;
    if (this.scheduledThrough > 0 && wallNow > this.scheduledThrough) {
      this.reestablishGain();
      this.scheduledThrough = 0;
    }
    const from = Math.max(wallNow, this.scheduledThrough || wallNow);
    let cursor = from - (from % 1000);

    while (cursor < horizon) {
      const date = new Date(cursor);
      const built = frameAt(this.options.station, date, 0);
      this.frame = built.frame;
      const second = date.getSeconds();
      const segments = built.frame.segments[second] ?? [{ ms: 1000, level: 1 }];
      let offset = 0;
      for (const segment of segments) {
        const edge = cursor + offset;
        if (edge >= from - 5) {
          const when = audioNow + (edge - wallNow) / 1000;
          gain.setValueAtTime(segment.level * this.options.gain, Math.max(when, audioNow));
        }
        offset += segment.ms;
      }
      cursor += 1000;
    }

    this.scheduledThrough = horizon;
    this.emit(new Date(wallNow));
  }

  private emit(reference = new Date(Date.now() + (this.options?.offsetMs ?? 0))): void {
    if (!this.listener) return;
    const second = reference.getSeconds();
    const frame = this.options ? frameAt(this.options.station, reference, 0).frame : this.frame;
    this.listener({
      running: this.running,
      second,
      symbol: frame?.symbols[second] ?? "·",
      symbols: frame?.symbols ?? [],
      elapsedMs: this.context ? performance.now() - this.startedAt : 0,
      reference,
      sampleRate: this.context?.sampleRate ?? 0,
    });
  }

  private async abandonStaleStart(context: AudioContext, oscillator: OscillatorNode, gainNode: GainNode): Promise<void> {
    this.stopOscillator(oscillator);
    oscillator.disconnect();
    gainNode.disconnect();
    await this.closeContext(context);
  }

  private async holdScreen(): Promise<void> {
    const gen = this.generation;
    const ctx = this.context;
    try {
      if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
        const sentinel = await navigator.wakeLock.request("screen");
        if (this.generation !== gen || this.context !== ctx) {
          await sentinel.release().catch(() => undefined);
          return;
        }
        this.wakeLock = sentinel;
      }
    } catch {
      if (this.generation !== gen || this.context !== ctx) return;
      this.wakeLock = null;
    }
  }

  private async releaseScreen(): Promise<void> {
    try {
      await this.wakeLock?.release();
    } catch {
      // Ignore release failures.
    }
    this.wakeLock = null;
  }
}

export function startingGain(options: TransmitterOptions, date: Date): number {
  const built = frameAt(options.station, date, 0);
  return levelAt(built.frame, date.getSeconds(), date.getMilliseconds()) * options.gain;
}

export function levelAt(frame: Frame, second: number, ms: number): number {
  const segments = frame.segments[second] ?? [{ ms: 1000, level: 1 }];
  let cursor = 0;
  for (const segment of segments) {
    cursor += segment.ms;
    if (ms < cursor) return segment.level;
  }
  return segments[segments.length - 1]?.level ?? 1;
}

function scheduleInterval(handler: () => void, ms: number): number {
  if (typeof window !== "undefined" && typeof window.setInterval === "function") {
    return window.setInterval(handler, ms);
  }
  return setInterval(handler, ms) as unknown as number;
}

function clearSchedule(timer: number): void {
  if (typeof window !== "undefined" && typeof window.clearInterval === "function") {
    window.clearInterval(timer);
    return;
  }
  clearInterval(timer);
}
