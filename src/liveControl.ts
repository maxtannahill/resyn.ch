import type { Transmitter, TransmitterOptions, TransmitterOptionsSource } from "./audio";

export class LiveControl {
  private generation = 0;
  private pending: TransmitterOptionsSource | null = null;
  private flushing = false;
  private chain: Promise<void> = Promise.resolve();
  private pendingStop = false;
  lastError: unknown = null;

  get transitioning(): boolean {
    return this.flushing || this.pendingStop;
  }

  constructor(
    private readonly transmitter: Transmitter,
    private readonly onError?: (error: unknown) => void,
  ) {}

  get token(): number {
    return this.generation;
  }

  cancel(): void {
    this.generation += 1;
    this.pending = null;
  }

  setGain(gain: number): void {
    this.transmitter.setGain(gain);
  }

  start(options: TransmitterOptionsSource): Promise<void> {
    return this.requestRestart(options, true);
  }

  requestRestart(options: TransmitterOptionsSource, allowIdleStart = false): Promise<void> {
    this.pending = typeof options === "function" ? options : { ...options };
    if (this.flushing) return this.chain;
    this.flushing = true;
    const gen = this.generation;
    this.chain = this.chain.then(() => this.flush(gen, allowIdleStart)).catch(async (error) => {
      this.lastError = error;
      try {
        await this.transmitter.stop();
      } catch {
        // Keep the original restart failure.
      }
      this.onError?.(error);
    }).finally(() => {
      this.flushing = false;
      if (this.pending && this.generation === gen && this.transmitter.running) {
        void this.requestRestart(this.pending);
      }
    });
    return this.chain;
  }

  async stop(): Promise<void> {
    this.pendingStop = true;
    this.cancel();
    try {
      await this.chain.catch(() => undefined);
      await this.transmitter.stop();
    } finally {
      this.pendingStop = false;
    }
  }

  private async flush(gen: number, allowIdleStart: boolean): Promise<void> {
    if (gen !== this.generation) return;
    const options = this.pending;
    this.pending = null;
    if (!options) return;
    if (!allowIdleStart && !this.transmitter.running) return;
    await this.transmitter.start(options);
    if (gen !== this.generation) {
      await this.transmitter.stop();
    }
  }
}
