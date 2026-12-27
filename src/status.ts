export const OFFLINE_ZONE = "Offline · using device clock (may have drifted)";
export const OFFLINE_SIGNAL = "Time is coming from the local device clock without internet verification.";

export function readOnline(nav: { onLine?: boolean } | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  return nav?.onLine !== false;
}

export function zoneStatusText(placeName: string, offset: string, online: boolean): string {
  if (!online) return OFFLINE_ZONE;
  return `${placeName} · ${offset}`;
}

export function offlineSignalNote(online: boolean): string | null {
  return online ? null : OFFLINE_SIGNAL;
}

export function homeHref(): string {
  return "./";
}

export function atomicLogoSvg(): string {
  return `<svg class="home-logo" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="3.1" fill="#ff9e1b"/>
    <circle cx="16" cy="16" r="1.35" fill="#000"/>
    <ellipse cx="16" cy="16" rx="12.2" ry="5.1" fill="none" stroke="#c8d0d8" stroke-width="1.35" transform="rotate(-28 16 16)"/>
    <ellipse cx="16" cy="16" rx="12.2" ry="5.1" fill="none" stroke="#8e96a0" stroke-width="1.2" transform="rotate(32 16 16)"/>
    <ellipse cx="16" cy="16" rx="12.2" ry="5.1" fill="none" stroke="#ffb340" stroke-width="1.15" transform="rotate(90 16 16)"/>
    <circle cx="26.4" cy="11.2" r="1.15" fill="#ffb340"/>
  </svg>`;
}

export function githubIconSvg(): string {
  return `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>`;
}

export function renderTopHeader(online: boolean, toolsHtml: string): string {
  const offline = online ? "" : `<span class="offline-pill" role="status"><i></i>OFFLINE</span>`;
  return `<header class="top${online ? "" : " offline"}">
        <div class="top-brand">
          <a class="home-link" href="${homeHref()}" aria-label="resyn.ch home">${atomicLogoSvg()}<span class="home-name">resyn.ch</span></a>
          ${offline}
        </div>
        <div class="tools"><a class="github-link" href="https://github.com/maxtannahill/resyn.ch" target="_blank" rel="noopener noreferrer" aria-label="View resyn.ch on GitHub">${githubIconSvg()}</a>${toolsHtml}</div>
      </header>`;
}

export function renderSetupRow(
  watchLabel: string,
  placeFlag: string,
  placeIso3: string,
  boostOn: boolean,
  boostDisabled: boolean,
  placeDetail = placeIso3,
): string {
  return `<div class="setup-row">
          <button class="pill watch-pill" id="pick-watch" type="button">
            <span class="micro">WATCH</span>
            <strong>${watchLabel}</strong>
          </button>
          <button class="pill place-pill" id="pick-place" type="button">
            <span class="micro">PLACE</span>
            <strong><span class="flag" aria-hidden="true">${placeFlag}</span><span class="place-iso">${placeIso3}</span><span class="place-full">${placeDetail}</span></strong>
          </button>
          <button class="pill boost ${boostOn ? "on" : ""}" id="boost" type="button" aria-pressed="${boostOn}" aria-label="Boost Signal" title="Boost Signal" ${boostDisabled ? "disabled" : ""}>
            <span class="micro">BOOST</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-14h-7l0-6z"/></svg>
          </button>
        </div>`;
}
