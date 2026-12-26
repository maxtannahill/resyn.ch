/** iOS Safari silent-mode helpers. Sample rate of Web Audio stays untouched. */

type AudioSessionNavigator = Navigator & {
  audioSession?: { type: string };
};

let silentAudio: HTMLAudioElement | null = null;

export function unlockIosPlayback(): void {
  setPlaybackSession();
  const audio = ensureSilentAudio();
  if (!audio) return;
  try {
    audio.currentTime = 0;
  } catch {
    // Some browsers reject currentTime before metadata is ready.
  }
  const play = audio.play();
  if (play) void play.catch(() => undefined);
}

export function releaseIosPlayback(): void {
  if (!silentAudio) return;
  silentAudio.pause();
  try {
    silentAudio.currentTime = 0;
  } catch {
    // Ignore reset failures.
  }
}

export function silentWavBytes(durationSec = 0.25, sampleRate = 8000): Uint8Array {
  const samples = Math.max(1, Math.round(durationSec * sampleRate));
  const dataSize = samples;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);
  const bytes = new Uint8Array(buffer);
  bytes.fill(128, 44);
  return bytes;
}

export function silentWavDataUri(): string {
  const bytes = silentWavBytes();
  let binary = "";
  for (const value of bytes) binary += String.fromCharCode(value);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function setPlaybackSession(): void {
  if (typeof navigator === "undefined") return;
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (!session) return;
  try {
    session.type = "playback";
  } catch {
    // Older WebKit builds expose the object without a writable type.
  }
}

function ensureSilentAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined" || typeof document === "undefined") return null;
  if (silentAudio) return silentAudio;
  const audio = new Audio(silentWavDataUri());
  audio.loop = true;
  audio.preload = "auto";
  audio.setAttribute("playsinline", "");
  audio.setAttribute("webkit-playsinline", "");
  audio.setAttribute("aria-hidden", "true");
  audio.volume = 1;
  audio.style.display = "none";
  document.body.appendChild(audio);
  silentAudio = audio;
  return audio;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}
