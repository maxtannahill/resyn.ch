import { frameAt, STATIONS } from "./stations";
import type { Frame, StationId } from "./types";

export function transmissionFrame(station: StationId, date: Date, offsetMs = 0): Frame {
  return frameAt(station, date, offsetMs).frame;
}

export function adjustedReference(date: Date, offsetMs = 0): Date {
  return new Date(date.getTime() + offsetMs);
}

export function monitorSecond(date: Date, offsetMs = 0): number {
  return adjustedReference(date, offsetMs).getSeconds();
}

export interface FrameBar {
  second: number;
  symbol: string;
  height: number;
  marker: boolean;
}

export function reducedPulseMs(frame: Frame, second: number): number {
  const segments = frame.segments[second] ?? [];
  return segments.filter((segment) => segment.level < 0.95).reduce((sum, segment) => sum + segment.ms, 0);
}

export function frameBars(station: StationId, date: Date, offsetMs = 0): FrameBar[] {
  const frame = transmissionFrame(station, date, offsetMs);
  return frame.symbols.map((symbol, second) => {
    const marker = symbol === "M" || (station === "dcf77" && second === 59) || (station === "bpc" && second % 20 === 0);
    const pulse = reducedPulseMs(frame, second);
    return {
      second,
      symbol,
      marker,
      height: barHeight(station, symbol, marker, pulse),
    };
  });
}

export function renderSignalMonitor(
  station: StationId,
  date: Date,
  running: boolean,
  offsetMs = 0,
  toneLabel = "",
): string {
  const reference = adjustedReference(date, offsetMs);
  const second = reference.getSeconds();
  const bars = frameBars(station, reference, 0);
  const shortName = STATIONS[station].shortName;
  const meta = toneLabel ? `${shortName} · ${toneLabel} · ${second}/60s` : `${shortName} · ${second}/60s`;
  return `
    <section class="signal-monitor ${running ? "live" : ""}" id="signal-monitor" aria-label="Signal monitor">
      <header class="monitor-head">
        <p class="micro">MINUTE FRAME</p>
        <p class="micro monitor-kicker">AUDIO HARMONIC · 60-SECOND FRAME</p>
        <p class="monitor-meta" id="monitor-meta">${escapeHtml(meta)}</p>
      </header>
      <canvas class="audio-scope" id="audio-scope" width="640" height="56" aria-hidden="true"></canvas>
      <div class="minute-frame" id="minute-frame" aria-hidden="true">
        ${bars.map((bar) => `
          <i class="frame-bar ${bar.marker ? "marker" : ""} ${bar.second === second ? "now" : ""}" data-second="${bar.second}" style="height:${Math.round(bar.height * 100)}%" title="${escapeHtml(bar.symbol)}"></i>
        `).join("")}
      </div>
    </section>
  `;
}

let paintedStation: StationId | null = null;
let paintedMinute = -1;

export function paintSignalMonitor(station: StationId, date: Date, running: boolean, offsetMs = 0, toneLabel = ""): void {
  const root = document.querySelector<HTMLElement>("#signal-monitor");
  if (!root) return;
  root.classList.toggle("live", running);
  const reference = adjustedReference(date, offsetMs);
  const second = reference.getSeconds();
  const minute = Math.floor(reference.getTime() / 60000);
  const meta = document.querySelector("#monitor-meta");
  if (meta) {
    meta.textContent = toneLabel
      ? `${STATIONS[station].shortName} · ${toneLabel} · ${second}/60s`
      : `${STATIONS[station].shortName} · ${second}/60s`;
  }
  const nodes = root.querySelectorAll<HTMLElement>(".frame-bar");
  if (paintedStation !== station || paintedMinute !== minute) {
    const bars = frameBars(station, reference, 0);
    bars.forEach((bar, index) => {
      const node = nodes[index];
      if (!node) return;
      node.style.height = `${Math.round(bar.height * 100)}%`;
      node.classList.toggle("marker", bar.marker);
      node.title = bar.symbol;
    });
    paintedStation = station;
    paintedMinute = minute;
  }
  nodes.forEach((node) => {
    node.classList.toggle("now", Number(node.dataset.second) === second);
  });
}

function barHeight(station: StationId, symbol: string, marker: boolean, pulseMs: number): number {
  if (marker) return 1;
  if (station === "bpc") {
    const value = Number(symbol);
    if (value >= 0 && value <= 3) return 0.28 + value * 0.16;
  }
  if (pulseMs >= 450) return 0.68;
  if (pulseMs >= 180) return 0.5;
  return 0.28;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
