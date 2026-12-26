import { junghansNeedsLocalAdjust } from "./instructions";
import type { LocationInfo } from "./locations";
import type { StationId } from "./types";
import type { CityChoice, WatchModel } from "./watches";

export const START_SYNC_LABEL = "START AUDIO SYNC";
export const STOP_SYNC_LABEL = "STOP SYNC";
export const HOME_CITY_TIP = "Watch stays on its home city — no reset needed after lock.";
export const PLACEMENT_COPY = "Position the watch beside the speaker. Keep both still while syncing.";

export interface WatchCityChip {
  label: string;
  code: string;
  highlight: boolean;
}

export interface PlacementReminder {
  needed: boolean;
  text: string;
}

export function renderTestSoundButton(disabled = false): string {
  return `<button class="test-sound" id="test-sound" type="button" ${disabled ? "disabled" : ""} aria-label="Test sound">TEST SOUND</button>`;
}

export function renderStatusRegion(): string {
  return `<p id="status-live" class="sr-only" role="status" aria-live="polite"></p>`;
}

export function deviceRadioTabIndex(selected: boolean): number {
  return selected ? 0 : -1;
}

export function dialogPanelAttrs(label: string): string {
  return `role="dialog" aria-modal="true" aria-label="${label}"`;
}

export function playIconSvg(): string {
  return `<svg class="sync-icon" width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3.1 1.7v8.6L10.3 6z"/></svg>`;
}

export function stopIconSvg(): string {
  return `<svg class="sync-icon" width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2.4" y="2.4" width="7.2" height="7.2" rx="0.7"/></svg>`;
}

export function renderSyncAction(running: boolean, pending = false): string {
  if (running) {
    return `
      <div class="progress" aria-hidden="true"><i id="bar"></i></div>
      <p class="elapsed" id="elapsed">00:00</p>
      <button class="sync stop" id="toggle" type="button" ${pending ? "disabled" : ""}>
        <span class="sync-label">${stopIconSvg()}${STOP_SYNC_LABEL}</span>
      </button>
    `;
  }
  return `
    <button class="sync" id="toggle" type="button" ${pending ? "disabled" : ""}>
      <span class="sync-label">${playIconSvg()}${START_SYNC_LABEL}</span>
    </button>
  `;
}

export function watchCityChip(watch: WatchModel, listen: CityChoice, temporaryCity: boolean): WatchCityChip {
  if (watch.family === "junghans-mega") {
    return { label: "Autoscan", code: "", highlight: temporaryCity };
  }
  return { label: listen.label, code: listen.code, highlight: temporaryCity };
}

export function placementReminder(options: {
  watch: WatchModel;
  home: CityChoice;
  listen: CityChoice;
  temporaryCity: boolean;
  timeZone: string;
  station: StationId;
  date?: Date;
}): PlacementReminder {
  const junghansAdjust = options.watch.family === "junghans-mega"
    && junghansNeedsLocalAdjust(options.timeZone, options.station, options.date);
  if (junghansAdjust) {
    return { needed: true, text: "After reception: set the hour hand back to your local time zone." };
  }
  if (options.temporaryCity || !options.home.receives) {
    const back = options.watch.family === "generic" ? "your home city" : options.home.code;
    return { needed: true, text: `After reception: set the watch city back to ${back}.` };
  }
  return { needed: false, text: HOME_CITY_TIP };
}

export function renderRouteChips(place: LocationInfo, offset: string, city: WatchCityChip): string {
  const watchValue = city.code ? `${escapeHtml(city.label)} · ${escapeHtml(city.code)}` : escapeHtml(city.label);
  return `
    <div class="route-chips" aria-hidden="true">
      <div class="route-chip">
        <p class="micro">YOUR LOCATION</p>
        <strong>${escapeHtml(place.name)}</strong>
        <span>${escapeHtml(place.iso3)} · ${escapeHtml(offset)}</span>
      </div>
      <div class="route-chip watch-city ${city.highlight ? "hot" : ""}">
        <p class="micro">WATCH CITY</p>
        <strong>${watchValue}</strong>
      </div>
    </div>
  `;
}

export function placementDiagram(): string {
  return `<svg class="placement-diagram" viewBox="0 0 168 72" aria-hidden="true">
    <rect x="8" y="10" width="52" height="52" rx="6" fill="none" stroke="#c8d0d8" stroke-width="1.6"/>
    <circle cx="34" cy="36" r="14" fill="none" stroke="#ff9e1b" stroke-width="1.5"/>
    <circle cx="34" cy="36" r="5" fill="#ff9e1b"/>
    <path d="M68 28c8 4 8 12 0 16" fill="none" stroke="#ffb340" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M74 22c14 7 14 21 0 28" fill="none" stroke="#8e96a0" stroke-width="1.3" stroke-linecap="round"/>
    <circle cx="124" cy="36" r="22" fill="none" stroke="#c8d0d8" stroke-width="1.6"/>
    <circle cx="124" cy="36" r="16" fill="none" stroke="#2a2f36" stroke-width="1.2"/>
    <path d="M124 24v12l8 5" fill="none" stroke="#ff9e1b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="118" y="10" width="12" height="6" rx="1.5" fill="none" stroke="#8e96a0" stroke-width="1.2"/>
    <rect x="118" y="56" width="12" height="6" rx="1.5" fill="none" stroke="#8e96a0" stroke-width="1.2"/>
  </svg>`;
}

export function renderPlacementPanel(reminder: PlacementReminder): string {
  return `
    <section class="placement" aria-label="Placement and sync">
      <div class="placement-copy">
        ${placementDiagram()}
        <div>
          <p class="micro">PLACEMENT &amp; SYNC</p>
          <p>${escapeHtml(PLACEMENT_COPY)}</p>
        </div>
      </div>
      <aside class="placement-callout ${reminder.needed ? "needed" : ""}">
        <p>${escapeHtml(reminder.text)}</p>
      </aside>
    </section>
  `;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
