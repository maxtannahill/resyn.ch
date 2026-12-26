import { describe, expect, it } from "vitest";
import {
  HOME_CITY_TIP,
  START_SYNC_LABEL,
  STOP_SYNC_LABEL,
  placementReminder,
  renderPlacementPanel,
  renderRouteChips,
  renderSyncAction,
  renderTestSoundButton,
  watchCityChip,
} from "../src/chrome";
import { locationForZone, offsetLabel } from "../src/locations";
import { recommend } from "../src/recommend";
import { STATIONS } from "../src/stations";
import { playTestSound, TEST_SOUND_DURATION_MS, TEST_SOUND_TONES, type TestSoundContext } from "../src/testSound";
import { listenCity, watchById } from "../src/watches";

describe("reference time and sync chrome", () => {
  it("keeps the sync labels free of emoji play and stop glyphs", () => {
    expect(START_SYNC_LABEL).toBe("START AUDIO SYNC");
    expect(STOP_SYNC_LABEL).toBe("STOP SYNC");
    expect(`${START_SYNC_LABEL}${STOP_SYNC_LABEL}`).not.toMatch(/[▶■▶️]/);
  });

  it("renders the amber start action and the red stop action without a completion claim", () => {
    const idle = renderSyncAction(false);
    const live = renderSyncAction(true);
    expect(idle).toContain(START_SYNC_LABEL);
    expect(idle).toContain("<svg");
    expect(idle).toContain('class="sync-icon"');
    expect(idle).toContain('width="12"');
    expect(idle).toContain('height="12"');
    expect(idle).toContain('fill="currentColor"');
    expect(idle).toContain('aria-hidden="true"');
    expect(idle).not.toContain("▶");
    expect(idle).not.toContain("▶️");
    expect(idle).not.toContain("STOP");
    expect(live).toContain(STOP_SYNC_LABEL);
    expect(live).toContain("<svg");
    expect(live).toContain('class="sync-icon"');
    expect(live).not.toContain("■");
    expect(live).not.toContain("▶");
    expect(live).toContain('id="bar"');
    expect(live).toContain('id="elapsed"');
    expect(live.toLowerCase()).not.toContain("transmission complete");
    expect(renderTestSoundButton()).toContain("TEST SOUND");
    expect(renderTestSoundButton()).not.toContain("volume");
  });
});

describe("test sound trigger", () => {
  it("unlocks iOS playback and schedules the 880 Hz then 1175 Hz chirp", async () => {
    const scheduled: Array<{ hz: number; start: number }> = [];
    let unlocked = false;
    let closed = false;
    const result = await playTestSound({
      unlock: () => {
        unlocked = true;
      },
      wait: async () => undefined,
      createContext: () => mockContext(scheduled, () => {
        closed = true;
      }),
    });
    expect(unlocked).toBe(true);
    expect(result.unlocked).toBe(true);
    expect(result.durationMs).toBe(TEST_SOUND_DURATION_MS);
    expect(result.frequencies).toEqual([880, 1175]);
    expect(TEST_SOUND_TONES.map((tone) => tone.hz)).toEqual([880, 1175]);
    expect(scheduled.map((item) => item.hz)).toEqual([880, 1175]);
    expect(scheduled[1]!.start).toBeGreaterThan(scheduled[0]!.start);
    expect(closed).toBe(true);
  });

  it("releases iOS silent playback after Test Sound unless Sync is running", async () => {
    let released = 0;
    await playTestSound({
      unlock: () => undefined,
      release: () => {
        released += 1;
      },
      isSyncRunning: () => false,
      wait: async () => undefined,
      createContext: () => mockContext([], () => undefined),
    });
    expect(released).toBe(1);

    await playTestSound({
      unlock: () => undefined,
      release: () => {
        released += 1;
      },
      isSyncRunning: () => true,
      wait: async () => undefined,
      createContext: () => mockContext([], () => undefined),
    });
    expect(released).toBe(1);
  });
});

describe("desktop route chips and placement reminders", () => {
  it("shows Singapore location chips and the home watch city until Boost switches to Tokyo", () => {
    const place = locationForZone("Asia/Singapore");
    const watch = watchById("citizen-at8020-54l");
    const off = recommend("phone", "Asia/Singapore", watch.id, place.name, false);
    const on = recommend("phone", "Asia/Singapore", watch.id, place.name, true);
    const listenOff = listenCity(watch, STATIONS[off.station].group, "Asia/Singapore", place.name);
    const listenOn = listenCity(watch, STATIONS[on.station].group, "Asia/Singapore", place.name);
    const chipsOff = renderRouteChips(place, offsetLabel("Asia/Singapore", new Date("2026-01-15T04:00:00Z")), watchCityChip(watch, listenOff, off.temporaryCity));
    const chipsOn = renderRouteChips(place, offsetLabel("Asia/Singapore", new Date("2026-01-15T04:00:00Z")), watchCityChip(watch, listenOn, on.temporaryCity));

    expect(chipsOff).toContain("YOUR LOCATION");
    expect(chipsOff).toContain("Singapore");
    expect(chipsOff).toContain("SGP · UTC+8");
    expect(chipsOff).toContain("WATCH CITY");
    expect(chipsOff).toContain("BJS/HKG");
    expect(chipsOff).not.toContain("hot");
    expect(chipsOn).toContain("Tokyo · TYO");
    expect(chipsOn).toContain("hot");

    const reminderOff = placementReminder({
      watch,
      home: off.home,
      listen: off.listen,
      temporaryCity: off.temporaryCity,
      timeZone: "Asia/Singapore",
      station: off.station,
    });
    const reminderOn = placementReminder({
      watch,
      home: on.home,
      listen: on.listen,
      temporaryCity: on.temporaryCity,
      timeZone: "Asia/Singapore",
      station: on.station,
    });
    expect(reminderOff).toEqual({ needed: false, text: HOME_CITY_TIP });
    expect(reminderOn.needed).toBe(true);
    expect(reminderOn.text).toBe("After reception: set the watch city back to BJS/HKG.");
    expect(renderPlacementPanel(reminderOn)).toContain(reminderOn.text);
    expect(renderPlacementPanel(reminderOff)).toContain(HOME_CITY_TIP);
  });

  it("labels Junghans as Autoscan and asks for an hour-hand reset in Singapore", () => {
    const watch = watchById("junghans-mega-j101");
    const rec = recommend("phone", "Asia/Singapore", watch.id, "Singapore", false);
    const chip = watchCityChip(watch, rec.listen, rec.temporaryCity || true);
    const reminder = placementReminder({
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      timeZone: "Asia/Singapore",
      station: rec.station,
    });
    expect(chip.label).toBe("Autoscan");
    expect(renderRouteChips(locationForZone("Asia/Singapore"), "UTC+8", chip)).toContain("Autoscan");
    expect(reminder.needed).toBe(true);
    expect(reminder.text).toContain("hour hand");
  });
});

function mockContext(
  scheduled: Array<{ hz: number; start: number }>,
  onClose: () => void,
): TestSoundContext {
  const destination = {} as AudioNode;
  return {
    currentTime: 1,
    state: "running",
    destination,
    resume: async () => undefined,
    close: async () => {
      onClose();
    },
    createOscillator: () => {
      const oscillator = {
        type: "sine",
        frequency: { value: 0 },
        connect: () => oscillator,
        start: (when: number) => {
          scheduled.push({ hz: oscillator.frequency.value, start: when });
        },
        stop: () => undefined,
      };
      return oscillator as unknown as OscillatorNode;
    },
    createGain: () => {
      const gain = {
        gain: {
          setValueAtTime: () => undefined,
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: () => gain,
      };
      return gain as unknown as GainNode;
    },
  };
}
