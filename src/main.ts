import "./styles.css";
import { Transmitter } from "./audio";
import {
  placementReminder,
  deviceRadioTabIndex,
  renderPlacementPanel,
  renderRouteChips,
  dialogPanelAttrs,
  renderStatusRegion,
  renderSyncAction,
  renderTestSoundButton,
  watchCityChip,
} from "./chrome";
import { announceStatus, dialogFocusTarget, focusDialog, nextRadioIndex, restoreDialogFocus, trapTabKey } from "./a11y";
import { LiveControl } from "./liveControl";
import { detectDevice, DEVICES } from "./devices";
import { buildInstructions, compactGuide } from "./instructions";
import { unlockIosPlayback } from "./iosAudio";
import { detectTimeZone, flagEmoji, locationForZone, offsetLabel as zoneOffsetLabel, searchLocations, sortLocationsByOffset, zoneOf } from "./locations";
import { FALLBACK_SAMPLE_RATE, formatHz, profileFor, resolveRecommendation, validHarmonics, waveformForHarmonic } from "./recommend";
import { paintSignalMonitor, renderSignalMonitor } from "./signalMonitor";
import { startScope } from "./audioScope";
import { STATIONS } from "./stations";
import { offlineSignalNote, readOnline, renderSetupRow, renderTopHeader, zoneStatusText } from "./status";
import { summerTimeLabel, zonedParts } from "./time";
import type { AppConfig, DeviceId, StationId, Waveform } from "./types";
import { calibrateClock, formatCalibration } from "./calibration";
import { resolveConfig, writePrefs } from "./prefs";
import { baseUrlDefaults, clampOffsetMs, writeUrl } from "./urlState";
import { groupWatchesByBrand, listenCity, searchWatches, watchById, type CityChoice, type WatchModel } from "./watches";
import { defaultTestSoundHost, playTestSound } from "./testSound";
import { fitWorldMap, mapModel, neighborPlace, placeFromMapX, renderWorldMap } from "./worldMap";

const DEFAULT_GAIN = 0.06;

type Sheet = "watch" | "place" | "signal" | null;

const detected: AppConfig = {
  device: detectDevice(),
  loc: "UTC",
  watch: "citizen-at8020-54l",
};

const state = {
  config: sanitizeConfig(resolveConfig(window.location.search, detected)),
  sheet: null as Sheet,
  watchQuery: "",
  locationQuery: "",
  showMs: false,
  online: readOnline(),
  sampleRate: FALLBACK_SAMPLE_RATE,
  clockOffsetMs: 0,
  clockUncertaintyMs: 0,
  clockStatus: "Device clock",
  calibrating: false,
};

let sheetTriggerId: string | null = null;
let restoreToggleFocus = false;

const transmitter = new Transmitter();
const live = new LiveControl(transmitter, (error) => {
  render();
  announceStatus(error instanceof Error ? `Sync stopped: ${error.message}` : "Sync stopped");
});
transmitter.onInterrupt(() => {
  render();
  announceStatus("Audio sync was interrupted. Start sync again to resume.");
});
let app: HTMLDivElement | null = null;
let booted = false;

transmitter.onUpdate((snapshot) => {
  if (snapshot.sampleRate > 0) state.sampleRate = snapshot.sampleRate;
  if (!snapshot.running) return;
  paintLive(snapshot.second, snapshot.symbol, snapshot.symbols, snapshot.elapsedMs, snapshot.reference);
});

export function getTransmitter(): Transmitter {
  return transmitter;
}

export function mountApp(): void {
  if (booted) return;
  app = document.querySelector<HTMLDivElement>("#app");
  if (!app) throw new Error("Missing app root");
  booted = true;
  render();
  registerWorker();
  window.addEventListener("resize", fitMapPanel);
  window.addEventListener("orientationchange", fitMapPanel);
  window.matchMedia("(min-width: 960px)").addEventListener("change", () => render());
  window.matchMedia("(min-width: 960px) and (pointer: fine)").addEventListener("change", () => render());
  window.addEventListener("online", syncOnline);
  window.addEventListener("offline", syncOnline);
  window.addEventListener("keydown", (event) => {
    if (!state.sheet) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeSheet();
      return;
    }
    const panel = document.querySelector<HTMLElement>(".sheet-panel");
    if (panel) trapTabKey(event, panel);
  });
  window.setInterval(() => {
    if (!transmitter.running) paintClock(wallNow());
  }, 50);
}

export function getClockOffsetMs(): number {
  return state.clockOffsetMs;
}

function wallOffsetMs(): number {
  return (state.config.offset ?? 0) + state.clockOffsetMs;
}

function wallNow(): Date {
  return new Date(Date.now() + wallOffsetMs());
}

if (typeof document !== "undefined" && document.querySelector("#app")) mountApp();

function activeStation(): StationId {
  return state.config.station ?? currentRecommendation().station;
}

function activeProfile() {
  return profileFor(state.config.device, activeStation(), state.config.harmonic, state.sampleRate, state.config.wave);
}

function activeWave(): Waveform {
  return state.config.wave ?? activeProfile().wave ?? waveformForHarmonic(activeProfile().harmonic);
}

function sanitizeConfig(config: AppConfig): AppConfig {
  const watch = watchById(config.watch);
  if (config.station && !watch.stations.includes(config.station)) {
    return { ...config, station: undefined };
  }
  return config;
}

function currentRecommendation() {
  const place = locationForZone(state.config.loc);
  state.config = sanitizeConfig(state.config);
  return resolveRecommendation(
    state.config.device,
    zoneOf(state.config.loc),
    state.config.watch,
    place.name,
    Boolean(state.config.boost),
    state.config.harmonic,
    state.config.station,
    state.sampleRate,
    wallNow(),
    state.config.wave,
  );
}

function transmitterOptions(sampleRate = state.sampleRate) {
  if (sampleRate > 0) state.sampleRate = sampleRate;
  const station = activeStation();
  const wave = state.config.wave;
  if (validHarmonics(station, state.sampleRate, wave).length === 0) {
    throw new Error("This audio device cannot play a usable harmonic for the selected station.");
  }
  const profile = profileFor(state.config.device, station, state.config.harmonic, state.sampleRate, wave);
  return {
    station: profile.station,
    baseHz: profile.baseHz,
    wave: profile.wave,
    gain: state.config.gain ?? DEFAULT_GAIN,
    offsetMs: wallOffsetMs(),
  };
}

function restartLiveAudio(): void {
  if (!transmitter.running) return;
  void live.requestRestart((sampleRate) => transmitterOptions(sampleRate)).then(() => {
    if (transmitter.sampleRate > 0) state.sampleRate = transmitter.sampleRate;
  });
}

function defaults() {
  return baseUrlDefaults(state.config, state.sampleRate, wallNow());
}

function persist(): void {
  writeUrl(state.config, defaults(), detected, state.sampleRate, wallNow());
  writePrefs(state.config);
}

function guideContext() {
  const place = locationForZone(state.config.loc);
  const watch = watchById(state.config.watch);
  const rec = currentRecommendation();
  const profile = activeProfile();
  const listen = rec.listen;
  const temporaryCity = rec.temporaryCity;
  return { place, watch, rec, profile, listen, temporaryCity };
}

function render(): void {
  const sheetAlreadyOpen = Boolean(state.sheet && document.querySelector(".sheet-panel"));
  const activeId = document.activeElement instanceof HTMLElement ? document.activeElement.id || null : null;
  if (activeId === "toggle") restoreToggleFocus = true;
  const rec = currentRecommendation();
  if (state.config.boost && !rec.boostAvailable) state.config.boost = undefined;
  const { place, watch, profile, listen, temporaryCity } = guideContext();
  const steps = compactGuide({
    device: state.config.device,
    watch,
    home: rec.home,
    listen,
    temporaryCity,
    timeZone: zoneOf(state.config.loc),
    station: profile.station,
    unsupportedHomeOffset: rec.unsupportedHomeOffset,
    date: wallNow(),
  });
  const running = transmitter.running;
  const syncPending = live.transitioning;
  const flag = flagEmoji(place);
  const dst = summerTimeLabel(wallNow(), zoneOf(state.config.loc));

  app!.innerHTML = `
    <main class="screen">
      ${renderStatusRegion()}
      ${renderTopHeader(state.online, `
          <button class="icon-btn" id="advanced" type="button" aria-label="Signal details" title="Signal details">${slidersIcon()}</button>
        `)}

      <section class="readout">
        <button class="clock" id="clock-toggle" type="button" aria-label="Toggle milliseconds">
          <span class="date" id="date">---- -- --</span>
          <span class="time-row">
            <span class="time" id="time">--:--:--</span>
            <span class="ms ${state.showMs ? "" : "hidden"}" id="ms">.000</span>
          </span>
        </button>
        <p class="zone-row">
          <span class="zone ${state.online ? "" : "offline"}" id="zone">${escapeHtml(zoneStatusText(place.name, offsetLabel(zoneOf(state.config.loc)), state.online))}</span>
          ${state.clockOffsetMs !== 0 ? `<span class="cal-badge" id="cal-badge" title="${escapeAttr(formatCalibration(state.clockOffsetMs, state.clockUncertaintyMs))}">CAL</span>` : ""}
          <span class="dst desktop-dst ${dst === "SUMMER" ? "on" : ""}">${dst === "SUMMER" ? "SUMMER" : ""}</span>
        </p>
      </section>

      <section class="setup">
        ${renderSetupRow(
          `${escapeHtml(watch.brand)} ${escapeHtml(watch.model)}`,
          flag,
          escapeHtml(place.iso3),
          Boolean(rec.boost),
          !rec.boostAvailable,
        )}
        <div class="device-row" role="radiogroup" aria-label="Device">
          ${DEVICES.map((item) => `
            <button class="device-btn ${state.config.device === item.id ? "on" : ""}" type="button" role="radio" data-device="${item.id}" aria-checked="${state.config.device === item.id}" tabindex="${deviceRadioTabIndex(state.config.device === item.id)}" aria-label="${escapeAttr(item.name)}" title="${escapeAttr(item.name)}">
              ${deviceIcon(item.id)}
              <span>${escapeHtml(deviceShort(item.id))}</span>
            </button>
          `).join("")}
        </div>
        ${renderTestSoundButton(running)}
      </section>

      <section class="stage">
        <ol class="guide" id="guide">
          ${steps.map((step, index) => `<li><span>${index + 1}</span><p>${escapeHtml(step)}</p></li>`).join("")}
        </ol>
        <div class="map-panel" id="map" tabindex="${desktopMapEnabled() ? "0" : "-1"}" aria-label="World map">
          ${renderWorldMap(mapModel(state.config.loc, profile.station, running))}
          ${renderRouteChips(place, offsetLabel(zoneOf(state.config.loc)), watchCityChip(watch, listen, temporaryCity))}
          <p class="map-hint">DRAG MAP TO CHANGE TIME ZONE</p>
        </div>
        ${renderPlacementPanel(placementReminder({
          watch,
          home: rec.home,
          listen,
          temporaryCity,
          timeZone: zoneOf(state.config.loc),
          station: profile.station,
          date: wallNow(),
        }))}
      </section>

      ${desktopMonitorEnabled() ? renderSignalMonitor(profile.station, monitorReference(), running, 0) : ""}

      <section class="action">
        ${renderSyncAction(running, syncPending)}
      </section>
    </main>
    <div id="sheet-root"></div>
  `;

  bindScreen();
  document.querySelector("#sheet-root")?.addEventListener("click", onSheetRootClick);
  persist();
  fitMapPanel();
  paintClock(wallNow());
  if (desktopMonitorEnabled()) startScope();
  if (state.sheet) openSheet(state.sheet, sheetAlreadyOpen, activeId);
  else if (restoreToggleFocus) {
    const toggle = document.querySelector<HTMLButtonElement>("#toggle");
    if (toggle && !toggle.disabled) {
      toggle.focus();
      restoreToggleFocus = false;
    }
  }
}

function syncOnline(): void {
  const next = readOnline();
  if (state.online === next) return;
  state.online = next;
  render();
  announceStatus(next ? "Online" : "Offline");
}

function bindScreen(): void {
  document.querySelector("#pick-watch")?.addEventListener("click", (event) => {
    sheetTriggerId = "pick-watch";
    state.watchQuery = "";
    openSheet("watch");
  });
  document.querySelector("#pick-place")?.addEventListener("click", (event) => {
    sheetTriggerId = "pick-place";
    state.locationQuery = "";
    openSheet("place");
  });
  document.querySelector(".device-row")?.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-device]");
    if (!button?.dataset.device || button.dataset.device === state.config.device) return;
    state.config.device = button.dataset.device as DeviceId;
    clearOverrides();
    render();
    restartLiveAudio();
  });
  document.querySelector(".device-row")?.addEventListener("keydown", (event) => onDeviceKeydown(event as KeyboardEvent));
  document.querySelector("#advanced")?.addEventListener("click", (event) => {
    sheetTriggerId = "advanced";
    openSheet("signal");
  });
  document.querySelector("#boost")?.addEventListener("click", () => {
    if (!currentRecommendation().boostAvailable && !state.config.boost) return;
    state.config.boost = state.config.boost ? undefined : true;
    clearOverrides();
    render();
    restartLiveAudio();
  });
  document.querySelector("#clock-toggle")?.addEventListener("click", () => {
    state.showMs = !state.showMs;
    document.querySelector("#ms")?.classList.toggle("hidden", !state.showMs);
  });
  document.querySelector(".home-link")?.addEventListener("click", (event) => {
    event.preventDefault();
    void resetHome();
  });
  document.querySelector("#toggle")?.addEventListener("click", () => void toggleSync());
  document.querySelector("#test-sound")?.addEventListener("click", () => void onTestSound());
  bindDesktopMap();
}

async function onTestSound(): Promise<void> {
  if (transmitter.running) return;
  const button = document.querySelector<HTMLButtonElement>("#test-sound");
  if (button) button.disabled = true;
  try {
    await playTestSound(defaultTestSoundHost(() => transmitter.running || live.transitioning));
  } catch {
    announceStatus("Test Sound could not start");
  } finally {
    if (button && !transmitter.running) button.disabled = false;
  }
}

function desktopMapEnabled(): boolean {
  return window.matchMedia("(min-width: 960px) and (pointer: fine)").matches;
}

function desktopMonitorEnabled(): boolean {
  return window.matchMedia("(min-width: 960px)").matches;
}

function bindDesktopMap(): void {
  const panel = document.querySelector<HTMLElement>("#map");
  if (!panel || !desktopMapEnabled()) return;
  panel.addEventListener("pointerdown", onMapPointerDown);
  panel.addEventListener("keydown", onMapKeydown);
}

function onMapPointerDown(event: PointerEvent): void {
  if (!desktopMapEnabled() || event.button !== 0) return;
  event.preventDefault();
  document.querySelector("#map")?.classList.add("dragging");
  applyMapPointer(event);
  const move = (next: PointerEvent) => applyMapPointer(next);
  const stop = () => {
    document.querySelector("#map")?.classList.remove("dragging");
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}

function applyMapPointer(event: PointerEvent): void {
  const svg = document.querySelector<SVGSVGElement>(".world-map");
  if (!svg) return;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return;
  const local = point.matrixTransform(ctm.inverse());
  selectPlace(placeFromMapX(local.x).id);
}

function onMapKeydown(event: KeyboardEvent): void {
  if (!desktopMapEnabled()) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const next = neighborPlace(state.config.loc, event.key === "ArrowRight" ? 1 : -1);
  selectPlace(next.id);
  document.querySelector<HTMLElement>("#map")?.focus();
}

function selectPlace(timeZone: string): void {
  if (state.config.loc === timeZone) return;
  state.config.loc = timeZone;
  clearOverrides();
  render();
  restartLiveAudio();
}

function onDeviceKeydown(event: KeyboardEvent): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".device-row [data-device]")];
  const current = buttons.findIndex((button) => button.dataset.device === state.config.device);
  const next = nextRadioIndex(current < 0 ? 0 : current, event.key, buttons.length);
  if (next === null) return;
  event.preventDefault();
  const device = buttons[next]?.dataset.device as DeviceId | undefined;
  if (!device) return;
  if (device !== state.config.device) {
    state.config.device = device;
    clearOverrides();
    render();
    restartLiveAudio();
  }
  document.querySelector<HTMLButtonElement>(`.device-row [data-device="${device}"]`)?.focus();
}

async function resetHome(): Promise<void> {
  live.cancel();
  if (transmitter.running) await live.stop();
  state.config = { ...detected };
  state.sheet = null;
  state.watchQuery = "";
  state.locationQuery = "";
  state.showMs = false;
  render();
}

function openSheet(kind: Exclude<Sheet, null>, alreadyOpen = false, activeId: string | null = null): void {
  state.sheet = kind;
  const root = document.querySelector("#sheet-root");
  if (!root) return;
  root.innerHTML = sheetMarkup(kind);
  bindSheet(kind);
  const panel = root.querySelector<HTMLElement>(".sheet-panel");
  if (!panel) return;
  const target = dialogFocusTarget(alreadyOpen, activeId);
  if (target.kind === "initial") focusDialog(panel);
  if (target.kind === "restore") restoreDialogFocus(panel, target.id);
}

function closeSheet(): void {
  state.sheet = null;
  const root = document.querySelector("#sheet-root");
  if (root) root.innerHTML = "";
  const triggerId = sheetTriggerId;
  sheetTriggerId = null;
  if (triggerId) document.getElementById(triggerId)?.focus();
}

function sheetMarkup(kind: Exclude<Sheet, null>): string {
  if (kind === "watch") {
    return `
      <div class="sheet" data-close="1">
        <section class="sheet-panel" ${dialogPanelAttrs("Choose watch")}>
          <header class="sheet-head">
            <p class="micro">WATCH</p>
            <button class="icon-btn" data-close="1" type="button" aria-label="Close">${closeIcon()}</button>
          </header>
          <input class="search" id="watch-search" placeholder="Search model or brand" value="${escapeAttr(state.watchQuery)}" />
          <div class="sheet-list" id="watch-list">${watchRows()}</div>
        </section>
      </div>
    `;
  }
  if (kind === "place") {
    return `
      <div class="sheet" data-close="1">
        <section class="sheet-panel" ${dialogPanelAttrs("Choose place")}>
          <header class="sheet-head">
            <p class="micro">PLACE</p>
            <button class="icon-btn" data-close="1" type="button" aria-label="Close">${closeIcon()}</button>
          </header>
          <input class="search" id="location-search" placeholder="Search city" value="${escapeAttr(state.locationQuery)}" />
          <div class="sheet-list" id="location-list">${locationRows()}</div>
        </section>
      </div>
    `;
  }
  return signalSheet();
}

function signalSheet(): string {
  const { place, watch, rec, profile, listen, temporaryCity } = guideContext();
  const station = STATIONS[profile.station];
  const steps = buildInstructions({
    device: state.config.device,
    watch,
    station: profile.station,
    home: rec.home,
    listen,
    temporaryCity,
    locationName: place.name,
    timeZone: zoneOf(state.config.loc),
    unsupportedHomeOffset: rec.unsupportedHomeOffset,
    date: wallNow(),
  });
  return `
    <div class="sheet" data-close="1">
      <section class="sheet-panel signal-panel" ${dialogPanelAttrs("Signal details")}>
        <header class="sheet-head">
          <p class="micro">SIGNAL DETAILS</p>
          <button class="icon-btn" data-close="1" type="button" aria-label="Close">${closeIcon()}</button>
        </header>
        <p class="signal-copy">${escapeHtml(rec.reason)}</p>
        ${rec.unsupportedHomeOffset ? `<p class="signal-copy">${escapeHtml(`No selectable city for this offset. After sync, set ${rec.home.code} (${rec.home.hint}) and manually adjust by ${rec.unsupportedHomeOffset.deltaMinutes > 0 ? "+" : "−"}${Math.abs(rec.unsupportedHomeOffset.deltaMinutes)} minutes.`)}</p>` : ""}
        ${offlineSignalNote(state.online) ? `<p class="signal-copy offline-copy">${escapeHtml(offlineSignalNote(state.online) ?? "")}</p>` : ""}
        ${rec.boost ? `<p class="signal-copy boost-copy">${escapeHtml(boostPathCopy(watch, listen, rec.home))}</p>` : ""}
        <dl class="spec">
          <div><dt>STATION</dt><dd>${escapeHtml(station.name)}</dd></div>
          <div><dt>CARRIER</dt><dd>${escapeHtml(station.carrierLabel)}</dd></div>
          <div><dt>TONE</dt><dd>${escapeHtml(formatHz(profile.baseHz))} · harmonic ${profile.harmonic}</dd></div>
          <div><dt>TIME</dt><dd>${escapeHtml(station.timeLabel)}</dd></div>
          <div><dt>CITY</dt><dd>${escapeHtml(watch.family === "junghans-mega" ? "Autoscan · no city code" : `${listen.code} · ${listen.hint}`)}</dd></div>
          <div><dt>SEASON</dt><dd>${summerTimeLabel(wallNow(), zoneOf(state.config.loc))}</dd></div>
          <div><dt>CLOCK</dt><dd id="calibrate-status">${escapeHtml(state.clockStatus)}</dd></div>
        </dl>
        <div class="calibrate-row">
          <button class="sync" id="calibrate" type="button" ${state.calibrating ? "disabled" : ""}>${state.calibrating ? "CALIBRATING…" : "CALIBRATE CLOCK"}</button>
          <button class="test-sound" id="calibrate-reset" type="button" ${state.clockOffsetMs === 0 && state.clockUncertaintyMs === 0 ? "disabled" : ""}>RESET</button>
        </div>
        <div class="advanced-grid">
          <label>Station<select id="station"></select></label>
          <label>Harmonic<select id="harmonic"></select></label>
          <label>Waveform
            <select id="wave">
              <option value="square">Square</option>
              <option value="sawtooth">Sawtooth</option>
            </select>
          </label>
          <label>Gain<input id="gain" type="range" min="0.01" max="0.4" step="0.01" /></label>
          <label>Offset ms<input id="offset" type="number" min="-5000" max="5000" step="1" /></label>
        </div>
        <p class="micro bits-label">MINUTE FRAME</p>
        <p class="micro" id="bits-summary">Minute frame starts with sync</p>
        <div class="bits" id="bits" aria-hidden="true"></div>
        <p class="micro">FULL STEPS</p>
        <ol class="full-steps">
          ${steps.map((step) => `<li><strong>${escapeHtml(step.title)}</strong><span>${escapeHtml(step.detail)}</span></li>`).join("")}
        </ol>
      </section>
    </div>
  `;
}

function onSheetRootClick(event: Event): void {
  const target = event.target as HTMLElement;
  if (target.classList.contains("sheet") || target.closest("button[data-close]")) closeSheet();
}

function bindSheet(kind: Exclude<Sheet, null>): void {
  if (kind === "watch") {
    document.querySelector("#watch-search")?.addEventListener("input", (event) => {
      state.watchQuery = (event.target as HTMLInputElement).value;
      const list = document.querySelector("#watch-list");
      if (list) list.innerHTML = watchRows();
    });
    document.querySelector("#watch-list")?.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-watch]");
      if (!button?.dataset.watch) return;
      state.config.watch = button.dataset.watch;
      clearOverrides();
      state.sheet = null;
      render();
      document.querySelector<HTMLElement>("#pick-watch")?.focus();
      restartLiveAudio();
    });
  }
  if (kind === "place") {
    document.querySelector("#location-search")?.addEventListener("input", (event) => {
      state.locationQuery = (event.target as HTMLInputElement).value;
      const list = document.querySelector("#location-list");
      if (list) list.innerHTML = locationRows();
    });
    document.querySelector("#location-list")?.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-loc]");
      if (!button?.dataset.loc) return;
      state.config.loc = button.dataset.loc;
      clearOverrides();
      state.sheet = null;
      render();
      document.querySelector<HTMLElement>("#pick-place")?.focus();
      restartLiveAudio();
    });
  }
  if (kind === "signal") {
    fillAdvanced();
    document.querySelector("#station")?.addEventListener("change", (event) => {
      state.config.station = (event.target as HTMLSelectElement).value as StationId;
      state.config.harmonic = undefined;
      render();
      restartLiveAudio();
    });
    document.querySelector("#harmonic")?.addEventListener("change", (event) => {
      state.config.harmonic = Number((event.target as HTMLSelectElement).value);
      render();
      restartLiveAudio();
    });
    document.querySelector("#wave")?.addEventListener("change", (event) => {
      const next = (event.target as HTMLSelectElement).value as Waveform;
      state.config.wave = next;
      if (next === "square" && state.config.harmonic && state.config.harmonic % 2 === 0) {
        state.config.harmonic = undefined;
      }
      render();
      restartLiveAudio();
    });
    document.querySelector("#gain")?.addEventListener("input", (event) => {
      state.config.gain = Number((event.target as HTMLInputElement).value);
      persist();
      if (transmitter.running) live.setGain(state.config.gain ?? DEFAULT_GAIN);
    });
    const applyManualOffset = (event: Event) => {
      const input = event.target as HTMLInputElement;
      const next = clampOffsetMs(input.value);
      if (next === null) {
        input.value = String(state.config.offset ?? 0);
        return;
      }
      const previous = state.config.offset ?? 0;
      state.config.offset = next;
      input.value = String(next);
      persist();
      paintClock(wallNow());
      if (next !== previous) restartLiveAudio();
    };
    document.querySelector("#offset")?.addEventListener("change", applyManualOffset);
    document.querySelector("#offset")?.addEventListener("blur", applyManualOffset);
    document.querySelector("#calibrate")?.addEventListener("click", () => void runCalibration());
    document.querySelector("#calibrate-reset")?.addEventListener("click", () => resetCalibration());
  }
}

async function runCalibration(): Promise<void> {
  if (state.calibrating) return;
  state.calibrating = true;
  state.clockStatus = "Calibrating…";
  render();
  try {
    const result = await calibrateClock();
    state.clockOffsetMs = result.offsetMs;
    state.clockUncertaintyMs = result.uncertaintyMs;
    state.clockStatus = `${formatCalibration(result.offsetMs, result.uncertaintyMs)} · ${result.source} · ${result.sampleCount} samples`;
    announceStatus(state.clockStatus);
    restartLiveAudio();
  } catch (error) {
    state.clockStatus = error instanceof Error ? error.message : "Clock calibration failed. The device clock was left unchanged.";
    announceStatus(state.clockStatus);
  } finally {
    state.calibrating = false;
    render();
    paintClock(wallNow());
  }
}

function resetCalibration(): void {
  state.clockOffsetMs = 0;
  state.clockUncertaintyMs = 0;
  state.clockStatus = "Device clock";
  announceStatus("Device clock");
  restartLiveAudio();
  render();
  paintClock(wallNow());
}

function watchRows(): string {
  const groups = groupWatchesByBrand(searchWatches(state.watchQuery));
  return groups.map((group) => `
    <p class="brand-head">${escapeHtml(group.brand)}</p>
    ${group.watches.map((watch) => `
      <button type="button" data-watch="${watch.id}" aria-selected="${state.config.watch === watch.id}">
        <strong>${escapeHtml(watch.brand)} ${escapeHtml(watch.model)}</strong>
        <small>${escapeHtml(watch.name)} · ${escapeHtml(watch.calibre)}</small>
      </button>
    `).join("")}
  `).join("") || `<p class="empty">No watch matches that search.</p>`;
}

function locationRows(): string {
  const detectedZone = detectTimeZone();
  const results = searchLocations(state.locationQuery);
  const searching = state.locationQuery.trim().length > 0;
  const extra = searching || results.some((item) => item.id === state.config.loc || item.timeZone === state.config.loc) ? [] : [locationForZone(state.config.loc)];
  const now = new Date();
  const selected = locationForZone(state.config.loc);
  return sortLocationsByOffset([...extra, ...results], now).map((location) => `
    <button type="button" data-loc="${escapeAttr(location.id)}" aria-selected="${selected.id === location.id}">
      <strong><span class="flag" aria-hidden="true">${flagEmoji(location)}</span> ${escapeHtml(location.name)}</strong>
      <small>${escapeHtml(zoneOffsetLabel(location.timeZone, now))} · ${summerTimeLabel(now, location.timeZone)}${location.timeZone === detectedZone ? " · detected" : ""}</small>
    </button>
  `).join("") || `<p class="empty">No city matches that search.</p>`;
}

function fillAdvanced(): void {
  const profile = activeProfile();
  const station = document.querySelector<HTMLSelectElement>("#station");
  const harmonic = document.querySelector<HTMLSelectElement>("#harmonic");
  const wave = document.querySelector<HTMLSelectElement>("#wave");
  const gain = document.querySelector<HTMLInputElement>("#gain");
  const offset = document.querySelector<HTMLInputElement>("#offset");
  const watch = watchById(state.config.watch);
  if (station) {
    station.innerHTML = watch.stations.map((id) => `<option value="${id}">${STATIONS[id].name}</option>`).join("");
    station.value = profile.station;
  }
  if (harmonic) {
    const choices = validHarmonics(profile.station, state.sampleRate, state.config.wave);
    harmonic.innerHTML = choices.map((value) => `<option value="${value}">${value}</option>`).join("");
    harmonic.value = String(profile.harmonic);
  }
  if (wave) wave.value = activeWave();
  if (gain) gain.value = String(state.config.gain ?? DEFAULT_GAIN);
  if (offset) offset.value = String(state.config.offset ?? 0);
  const bits = document.querySelector("#bits");
  if (bits && !transmitter.running) bits.innerHTML = `<span class="idle-bits">Starts with sync</span>`;
}

async function toggleSync(): Promise<void> {
  if (live.transitioning) return;
  if (transmitter.running) {
    const stopping = live.stop();
    render();
    await stopping;
    render();
    announceStatus("Sync stopped");
    return;
  }
  unlockIosPlayback();
  const starting = live.start((sampleRate) => transmitterOptions(sampleRate));
  render();
  await starting;
  if (transmitter.sampleRate > 0) state.sampleRate = transmitter.sampleRate;
  render();
  announceStatus(transmitter.running ? "Sync started" : live.lastError instanceof Error ? live.lastError.message : "Sync stopped");
}

function clearOverrides(): void {
  state.config.station = undefined;
  state.config.harmonic = undefined;
}

function paintClock(date: Date): void {
  const parts = zonedParts(date, zoneOf(state.config.loc));
  const dateEl = document.querySelector("#date");
  const timeEl = document.querySelector("#time");
  const msEl = document.querySelector("#ms");
  const zone = document.querySelector("#zone");
  if (dateEl) dateEl.textContent = `${parts.year} ${pad(parts.month)} ${pad(parts.day)}`;
  if (timeEl) timeEl.textContent = `${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
  if (msEl) msEl.textContent = `.${String(date.getMilliseconds()).padStart(3, "0")}`;
  if (zone) {
    zone.textContent = zoneStatusText(locationForZone(state.config.loc).name, offsetLabel(zoneOf(state.config.loc)), state.online);
    zone.classList.toggle("offline", !state.online);
  }
  const dst = document.querySelector(".desktop-dst");
  if (dst) {
    const summer = summerTimeLabel(date, zoneOf(state.config.loc)) === "SUMMER";
    dst.textContent = summer ? "SUMMER" : "";
    dst.classList.toggle("on", summer);
  }
  if (desktopMonitorEnabled()) {
    paintSignalMonitor(activeProfile().station, monitorReference(), transmitter.running, 0);
  }
}

function monitorReference(): Date {
  return wallNow();
}

function paintLive(second: number, symbol: string, symbols: string[], elapsedMs: number, reference: Date): void {
  paintClock(reference);
  const bar = document.querySelector<HTMLElement>("#bar");
  const elapsed = document.querySelector("#elapsed");
  if (bar) bar.style.width = `${((second + reference.getMilliseconds() / 1000) / 60) * 100}%`;
  if (elapsed) {
    const total = Math.floor(elapsedMs / 1000);
    elapsed.textContent = `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
  }
  const summary = document.querySelector("#bits-summary");
  if (summary) summary.textContent = `${activeProfile().station.toUpperCase()} minute frame · ${second}/60s · ${symbol}`;
  const bits = document.querySelector("#bits");
  if (bits) {
    bits.innerHTML = symbols.map((item, index) => {
      const klass = [index === second ? "now" : "", item === "M" ? "m" : "", item === "1" ? "one" : ""].join(" ");
      return `<span class="${klass}">${escapeHtml(item)}</span>`;
    }).join("");
  }
  if (desktopMonitorEnabled()) {
    paintSignalMonitor(activeProfile().station, reference, true, 0);
  }
  void symbol;
}

function boostPathCopy(watch: WatchModel, listen: CityChoice, home: CityChoice): string {
  if (watch.family === "generic") {
    return `Boost path: set ${listen.label} (${listen.code}), start receive, then set the city back to your home city.`;
  }
  if (watch.family === "junghans-mega") {
    return "Boost path: start receive, then set the hour hand back to your local time zone.";
  }
  return `Boost path: set ${listen.code}, start receive, then set the city back to ${home.code}.`;
}

function offsetLabel(timeZone: string): string {
  return zoneOffsetLabel(timeZone);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function fitMapPanel(): void {
  const apply = () => {
    const panel = document.querySelector<HTMLElement>(".map-panel");
    const svg = document.querySelector<SVGSVGElement>(".world-map");
    if (!panel || !svg) return;
    fitWorldMap(svg, panel.clientWidth, panel.clientHeight);
  };
  apply();
  requestAnimationFrame(apply);
}

function registerWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { type: "module", updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => undefined);
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}

function slidersIcon(): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>`;
}
function closeIcon(): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
}
function deviceShort(id: DeviceId): string {
  if (id === "phone") return "Phone";
  if (id === "wired") return "Wired";
  return "Computer";
}
function deviceIcon(id: DeviceId): string {
  if (id === "phone") return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="8" height="18" rx="2"/><path d="M11 18h2"/></svg>`;
  if (id === "wired") return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13a8 8 0 0 1 16 0"/><rect x="3" y="12" width="4" height="7" rx="1.5"/><rect x="17" y="12" width="4" height="7" rx="1.5"/></svg>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8 19h8"/></svg>`;
}
