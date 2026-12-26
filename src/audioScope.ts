let analyser: AnalyserNode | null = null;
let frame = 0;
let samples = new Uint8Array(0);

export function attachAnalyser(context: AudioContext, source: AudioNode): AnalyserNode {
  const node = context.createAnalyser();
  node.fftSize = 2048;
  node.smoothingTimeConstant = 0.35;
  source.connect(node);
  node.connect(context.destination);
  analyser = node;
  samples = new Uint8Array(node.fftSize);
  startScope();
  return node;
}

export function scopeAttached(): boolean {
  return analyser !== null;
}

export function detachAnalyser(): void {
  analyser = null;
  stopScope();
  drawScope();
}

export function startScope(): void {
  if (frame) return;
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return;
  if (!analyser || !scopeCanvas()) return;
  const tick = () => {
    if (!analyser || !scopeCanvas()) {
      stopScope();
      drawScope();
      return;
    }
    drawScope();
    frame = window.requestAnimationFrame(tick);
  };
  frame = window.requestAnimationFrame(tick);
}

export function stopScope(): void {
  if (!frame) return;
  if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
    window.cancelAnimationFrame(frame);
  }
  frame = 0;
}

function scopeCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLCanvasElement>("#audio-scope");
}

function drawScope(): void {
  if (typeof document === "undefined") return;
  const canvas = document.querySelector<HTMLCanvasElement>("#audio-scope");
  if (!canvas) return;
  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = analyser ? "rgba(255, 179, 64, 0.92)" : "rgba(142, 150, 160, 0.35)";
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (!analyser) {
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
    return;
  }
  analyser.getByteTimeDomainData(samples);
  let peak = 1;
  for (const value of samples) peak = Math.max(peak, Math.abs(value - 128));
  const scale = Math.min(10, (height * 0.42) / peak);
  const step = Math.max(1, Math.floor(samples.length / width));
  for (let x = 0; x < width; x++) {
    const value = samples[Math.min(samples.length - 1, x * step)] ?? 128;
    const y = height / 2 - (value - 128) * scale;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
