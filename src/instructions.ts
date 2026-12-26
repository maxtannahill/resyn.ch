import type { DeviceId, StationId } from "./types";
import { STATIONS } from "./stations";
import { zoneOffsetMin } from "./time";
import type { CityChoice, WatchModel } from "./watches";

export interface InstructionStep {
  title: string;
  detail: string;
}

const PACIFIC_WWVB_ZONES = new Set([
  "America/Los_Angeles",
  "America/Vancouver",
  "America/Tijuana",
  "America/Dawson",
  "America/Whitehorse",
]);

/** Three short lines for the single-screen guide. City codes appear only when the watch must change city. */
export function junghansNeedsLocalAdjust(timeZone: string, station: StationId, date = new Date()): boolean {
  if (station === "wwvb") return !PACIFIC_WWVB_ZONES.has(timeZone);
  return zoneOffsetMin(date, timeZone) !== zoneOffsetMin(date, STATIONS[station].timeZone);
}

export function junghansResidualMinutes(timeZone: string, date = new Date()): number {
  const year = date.getUTCFullYear();
  const january = zoneOffsetMin(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), timeZone);
  const july = zoneOffsetMin(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), timeZone);
  const standard = Math.min(january, july);
  return ((standard % 60) + 60) % 60;
}

export function compactGuide(options: {
  device: DeviceId;
  watch: WatchModel;
  home: CityChoice;
  listen: CityChoice;
  temporaryCity: boolean;
  timeZone?: string;
  station?: StationId;
  unsupportedHomeOffset?: CityChoice["unsupportedHomeOffset"];
  date?: Date;
}): [string, string, string] {
  const mismatch = options.watch.family === "junghans-mega"
    ? undefined
    : options.unsupportedHomeOffset ?? options.home.unsupportedHomeOffset;
  if (options.watch.family === "junghans-mega") {
    const needsAdjust = options.timeZone && options.station
      ? junghansNeedsLocalAdjust(options.timeZone, options.station, options.date)
      : options.temporaryCity || !options.home.receives;
    const residual = options.timeZone ? junghansResidualMinutes(options.timeZone, options.date) : 0;
    if (residual > 0) {
      return [
        audioShort(options.device),
        `Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock. ${placeShort(options.device, options.watch)}`,
        needsAdjust
          ? `After it locks, set the hour hand back in whole hours, then adjust ${residual} min. Crown position B moves whole hours only.`
          : `After it locks, adjust ${residual} min. Crown position B moves whole hours only.`,
      ];
    }
    if (needsAdjust) {
      return [
        audioShort(options.device),
        `Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock. ${placeShort(options.device, options.watch)}`,
        "After it locks, set the hour hand back to your local time zone.",
      ];
    }
    return [
      audioShort(options.device),
      "Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock.",
      placeShort(options.device, options.watch),
    ];
  }
  const cityChange = options.temporaryCity || !options.home.receives || Boolean(mismatch);
  if (cityChange) {
    const generic = options.watch.family === "generic";
    const back = generic ? "your home city" : options.home.code;
    return [
      audioShort(options.device),
      `${generic ? `Set the watch city to ${options.listen.label} (${options.listen.code}).` : cityChangeShort(options.watch, options.listen)} ${receiveShort(options.watch)} ${placeShort(options.device, options.watch)}`,
      mismatch
        ? `After it locks, set ${options.home.code} (${options.home.hint}), then adjust ${formatDelta(mismatch.deltaMinutes)}. No ${formatOffset(mismatch.targetOffsetMinutes)} city.`
        : `After it locks, set the city back to ${back}.`,
    ];
  }
  return [audioShort(options.device), receiveShort(options.watch), placeShort(options.device, options.watch)];
}

function cityChangeShort(watch: WatchModel, listen: CityChoice): string {
  if (watch.citySelection === "utc-offset") return `Set the UTC offset to ${listen.code}.`;
  return `Set the city to ${listen.code}.`;
}

function manualName(watch: WatchModel): string {
  return watch.calibre === "—" ? `${watch.brand} ${watch.model} manual` : `${watch.calibre} manual`;
}

function formatDelta(deltaMinutes: number): string {
  return deltaMinutes >= 0 ? `+${deltaMinutes} min` : `−${Math.abs(deltaMinutes)} min`;
}

function formatOffset(minutes: number): string {
  const sign = minutes >= 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

function audioShort(device: DeviceId): string {
  if (device === "phone") return "Turn volume to maximum.";
  if (device === "wired") return "Plug in earphones. Volume high.";
  return "Speaker volume to maximum.";
}

function receiveShort(watch: WatchModel): string {
  switch (watch.family) {
    case "citizen-h800":
      return "Crown in. Hold A until the 1/20-second hand points to RX.";
    case "citizen-h145":
    case "citizen-h874":
      return "Crown in. Hold A until RX.";
    case "citizen-e660":
      return "Mode TME, crown in. Hold A until RX.";
    case "citizen-u680":
      return "Mode TME, CAL, or RX-S, crown in. Hold A until RX.";
    case "casio-square":
    case "casio-gmw":
      return "Hold D until RCVD.";
    case "casio-frogman":
    case "casio-mtg":
    case "casio-oceanus-t200":
      return "Unpair the phone. Hold until the hand points to RC.";
    case "casio-oceanus-s7000":
      return "Unpair the phone. Hold B until the hand points to R.";
    case "casio-oceanus-p2000":
      return "Unpair the phone. Hold B until the hand points to RC.";
    case "casio-lineage":
    case "casio-wvq-m410":
      return "Hold A until the hand shows READY.";
    case "casio-prw-61":
      return "Enter R/C mode and hold bottom-right A until [RC !].";
    case "casio-prw-35":
      return "Enter R/C mode and hold bottom-right A until RC Hold.";
    case "casio-wva-m630":
      return "Hold lower-right C until READY (R).";
    case "junghans-mega":
      return "Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock.";
    case "seiko":
      return watch.calibre === "8B92"
        ? "Hold B until the small seconds hand reaches 0."
        : "Hold A until the seconds hand reaches 0.";
    default:
      return "Start the watch receive mode.";
  }
}

function placeShort(device: DeviceId, watch: WatchModel): string {
  if (device === "wired") {
    return watch.family === "generic"
      ? "Rest the antenna side on the earphone and wait."
      : `Rest the ${watch.antenna} side on the earphone and wait.`;
  }
  return "Lay the watch by the speaker and wait.";
}

export function buildInstructions(options: {
  device: DeviceId;
  watch: WatchModel;
  station: StationId;
  home: CityChoice;
  listen: CityChoice;
  temporaryCity: boolean;
  locationName: string;
  timeZone?: string;
  unsupportedHomeOffset?: CityChoice["unsupportedHomeOffset"];
  date?: Date;
}): InstructionStep[] {
  const steps: InstructionStep[] = [];
  steps.push(audioStep(options.device));
  steps.push(...citySteps(options));
  const dstStep = summerTimeStep(options.watch);
  if (dstStep) steps.push(dstStep);
  steps.push(receiveStep(options.watch));
  steps.push(placeStep(options.device, options.watch));
  steps.push({
    title: "Leave it still until reception finishes",
    detail: `Keep the room quiet and do not move the watch until it shows a successful result. This model usually needs ${options.watch.receptionDuration}.`,
  });
  const junghansAdjust = options.watch.family === "junghans-mega" && options.timeZone
    ? junghansNeedsLocalAdjust(options.timeZone, options.station, options.date)
    : false;
  const junghansResidual = options.watch.family === "junghans-mega" && options.timeZone
    ? junghansResidualMinutes(options.timeZone, options.date)
    : 0;
  if (options.watch.family === "junghans-mega") {
    if (junghansAdjust || junghansResidual > 0) steps.push(restoreStep(options));
  } else if (options.temporaryCity || !options.home.receives || options.unsupportedHomeOffset || options.home.unsupportedHomeOffset) {
    steps.push(restoreStep(options));
  }
  return steps;
}

function audioStep(device: DeviceId): InstructionStep {
  if (device === "phone") {
    return {
      title: "Prepare the phone",
      detail: "Turn media volume all the way up and keep this screen awake until the watch finishes.",
    };
  }
  if (device === "wired") {
    return {
      title: "Use the wired cable as the antenna",
      detail: "Plug in wired earphones or a bare 3.5 mm cable. Set the volume high. The tone is meant to be nearly silent; the cable carries the magnetic field the watch reads.",
    };
  }
  return {
    title: "Prepare the computer",
    detail: "Set the speaker volume to maximum and unmute the system. Place the watch within a few centimetres of the speaker.",
  };
}

function citySteps(options: {
  watch: WatchModel;
  home: CityChoice;
  listen: CityChoice;
  temporaryCity: boolean;
  locationName: string;
  station: StationId;
  timeZone?: string;
  unsupportedHomeOffset?: CityChoice["unsupportedHomeOffset"];
  date?: Date;
}): InstructionStep[] {
  const station = STATIONS[options.station];
  const mismatch = options.watch.family === "junghans-mega"
    ? undefined
    : options.unsupportedHomeOffset ?? options.home.unsupportedHomeOffset;
  if (mismatch) {
    return [{
      title: `No selectable city for ${formatOffset(mismatch.targetOffsetMinutes)}`,
      detail: `${options.locationName} is ${formatOffset(mismatch.targetOffsetMinutes)}, and this watch has no selectable city for that offset. Borrow ${options.listen.code} so radio sync can lock accurate seconds. After it locks, set ${options.home.code} (${options.home.label}, ${options.home.hint}) and manually adjust the time by ${formatDelta(mismatch.deltaMinutes)}. Setting ${options.home.code} alone does not show ${options.locationName} time. Check the ${manualName(options.watch)} for manual time setting.`,
    }];
  }
  if (options.watch.family === "junghans-mega") {
    const needsAdjust = options.timeZone
      ? junghansNeedsLocalAdjust(options.timeZone, options.station, options.date)
      : options.temporaryCity || !options.home.receives;
    const residual = options.timeZone ? junghansResidualMinutes(options.timeZone, options.date) : 0;
    const fractional = residual > 0
      ? ` Crown position B adjusts the hour hand in whole-hour steps only, so a fractional-hour zone needs a ${residual}-minute manual time adjustment.`
      : "";
    return [{
      title: "Let Autoscan choose the transmitter",
      detail: needsAdjust
        ? `Junghans J101 scans DCF77, MSF, WWVB, JJY 40 kHz, and JJY 60 kHz. There is no Home City code to set. This transmitter is sending ${station.name}. After it locks, the hands show that transmitter's local time, so set the hour hand back to your local time zone.${fractional}`
        : `Junghans J101 scans DCF77, MSF, WWVB, JJY 40 kHz, and JJY 60 kHz. There is no Home City code to set. This transmitter is sending ${station.name}, which matches ${options.locationName}.${fractional}`,
    }];
  }
  if (options.watch.family === "generic") {
    if (options.temporaryCity || !options.home.receives) {
      return [{
        title: `Temporarily set the watch city to ${options.listen.label} (${options.listen.code})`,
        detail: `This transmitter is sending ${station.name}. Set the watch city to ${options.listen.label} (${options.listen.code}) so it listens for that signal, then change the city back to your home city after it locks.`,
      }];
    }
    return [{
      title: "Set the watch to receive",
      detail: `This transmitter is sending ${station.name}. If your watch chooses a station from its city, set a city that listens for ${station.region}.`,
    }];
  }

  if (!options.temporaryCity && options.home.receives) {
    return [{
      title: options.watch.citySelection === "utc-offset"
        ? `Confirm the UTC offset is ${options.home.code}`
        : `Confirm the city is ${options.home.code}`,
      detail: cityHow(options.watch, options.home, `Leave the watch on ${options.home.label} so it listens for ${station.name}.`),
    }];
  }

  const why = options.home.receives
    ? `${options.locationName} normally uses ${options.home.code}, which listens for a different station.`
    : `${options.home.code} cannot receive a time signal, so the watch has to borrow a city that can.`;

  return [{
    title: options.watch.citySelection === "utc-offset"
      ? `Temporarily set the UTC offset to ${options.listen.code}`
      : `Temporarily set the city to ${options.listen.code}`,
    detail: `${why} ${cityHow(options.watch, options.listen, `Set ${options.listen.code} (${options.listen.label}, ${options.listen.hint}) so the watch listens for ${station.name}.`)}`,
  }];
}

function cityHow(watch: WatchModel, city: CityChoice, lead: string): string {
  if (watch.family === "citizen-h800" || watch.family === "citizen-h145") {
    return `${lead} Pull the crown out to position 1, turn it until the second hand points to the ${city.hint} for ${city.code}, then push the crown back in.`;
  }
  if (watch.family === "citizen-e660") {
    return `${lead} Pull the crown to position 1, turn it to TME, pull to position 2, turn until the second hand shows ${city.code} at the ${city.hint}, then push the crown in.`;
  }
  if (watch.family === "citizen-u680") {
    return `${lead} Pull the crown to position 1, set the mode hand to TME, press A or B until ${city.code} appears in digital display 1, press A and B together to swap it into digital display 2 as the Home City, then push the crown in.`;
  }
  if (watch.family === "citizen-h874") {
    return `${lead} Pull the crown to position 1 and turn it until the second hand sits at ${city.hint} for UTC offset ${city.code}. Push the crown in.`;
  }
  if (watch.family === "casio-square" || watch.family === "casio-gmw") {
    return `${lead} In Timekeeping Mode, hold A for two seconds until the city code appears, use the side buttons to choose ${city.code}, then confirm.`;
  }
  if (watch.family === "casio-oceanus-t200") {
    return `${lead} Pull the crown to the first click and turn it until the UTC offset is ${city.code} (${city.hint}). Push the crown in.`;
  }
  if (watch.family === "casio-mtg" || watch.family === "casio-frogman") {
    return `${lead} Pull the crown to the second click and turn it until the UTC offset is ${city.code} (${city.hint}). Push the crown in.`;
  }
  if (watch.family === "casio-oceanus-s7000") {
    return `${lead} Pull the crown to the second click until the second hand points to the city code, turn it to ${city.code}, then push the crown in.`;
  }
  if (watch.family === "casio-oceanus-p2000") {
    return `${lead} Loosen the crown and pull it to the second click until the second hand points to the city code, turn it to ${city.code}, then push the crown in.`;
  }
  if (watch.family === "casio-prw-61") {
    return `${lead} Pull out the crown until the second hand points to the city code, turn it to ${city.code}, then push the crown in.`;
  }
  if (watch.family === "casio-prw-35") {
    return `${lead} In Timekeeping Mode, hold upper-left E for at least 2 seconds until SET Hold then CITY appears, choose ${city.code}, then confirm.`;
  }
  if (watch.family === "casio-lineage" || watch.family === "casio-wva-m630" || watch.family === "casio-wvq-m410") {
    return `${lead} Set the Home City code to ${city.code}. The city code or second hand shows the selection.`;
  }
  if (watch.family === "seiko") {
    return `${lead} Set the time zone so the watch selects ${city.label}. Seiko chooses the station from that time zone.`;
  }
  return lead;
}

function summerTimeStep(watch: WatchModel): InstructionStep | null {
  if (watch.family === "citizen-h874") {
    return {
      title: "Set summer time to automatic",
      detail: "If summer time is not already automatic, set SMT AU or STD AU so reception can apply daylight saving. A manual summer-time setting overrides the received time.",
    };
  }
  if (watch.family === "casio-oceanus-t200" || watch.family === "casio-mtg") {
    return {
      title: "Set summer time to automatic",
      detail: "Set summer time to AT (automatic) so the watch applies daylight saving from the received signal. A manual ON or OFF setting overrides reception.",
    };
  }
  return null;
}

function receiveStep(watch: WatchModel): InstructionStep {
  const pairing = watch.pairingRestriction ? `${watch.pairingRestriction} ` : "";
  switch (watch.family) {
    case "citizen-h800":
      return {
        title: "Start manual reception",
        detail: "With the crown pushed in at position 0, hold the lower-right button A for 2 seconds or more, until the chronograph 1/20-second hand points to RX.",
      };
    case "citizen-h145":
    case "citizen-h874":
      return {
        title: "Start manual reception",
        detail: "With the crown pushed in at position 0, hold the lower-right button A for 2 seconds or more, until the hand points to RX.",
      };
    case "citizen-e660":
      return {
        title: "Start manual reception",
        detail: "Set the mode to TME and push the crown in. Hold the lower-right button A for 2 seconds or more, until the second hand points to RX.",
      };
    case "citizen-u680":
      return {
        title: "Start manual reception",
        detail: "Set the mode to TME, CAL, or RX-S and push the crown in. Hold the lower-right button A for more than 2 seconds, until the second hand stops at RX.",
      };
    case "casio-square":
      return {
        title: "Start manual reception",
        detail: "Enter Timekeeping Mode. Hold the lower-right button D for at least 2 seconds, until RCVD flashes.",
      };
    case "casio-gmw":
      return {
        title: "Start manual reception",
        detail: `${pairing}Enter Timekeeping Mode. Hold button D for about 2 seconds, until digital RCVD flashes. This digital square has no analogue second hand.`,
      };
    case "casio-frogman":
      return {
        title: "Start manual reception",
        detail: `${pairing}Enter Calendar Mode, then hold button D for at least 0.5 seconds until the second hand points to RC.`,
      };
    case "casio-mtg":
      return {
        title: "Start manual reception",
        detail: `${pairing}Enter Timekeeping Mode, then hold button D for at least 0.5 seconds until the second hand points to RC.`,
      };
    case "casio-oceanus-t200":
      return {
        title: "Start manual reception",
        detail: `${pairing}Hold button A for at least 0.5 seconds until the second hand moves to RC.`,
      };
    case "casio-oceanus-s7000":
      return {
        title: "Start manual reception",
        detail: `${pairing}Enter Stopwatch Mode reset to all zeros, or World Time Mode. Hold button B for at least 0.5 seconds until the second hand points to R.`,
      };
    case "casio-oceanus-p2000":
      return {
        title: "Start manual reception",
        detail: `${pairing}Enter Calendar Mode, then hold button B for at least 0.5 seconds until the second hand points to RC.`,
      };
    case "casio-lineage":
    case "casio-wvq-m410":
      return {
        title: "Start manual reception",
        detail: "In Timekeeping Mode, hold the upper-left button A for about 2 seconds. The watch shows the last result (YES/NO), then READY (R), then WORK (W).",
      };
    case "casio-prw-61":
      return {
        title: "Start manual reception",
        detail: "Press B to cycle to Receive Mode (R/C), then hold the bottom-right button A for at least 2 seconds until [RC !] appears.",
      };
    case "casio-prw-35":
      return {
        title: "Start manual reception",
        detail: "Press D to cycle to Receive Mode (R/C), then hold the bottom-right button A until RC Hold appears and disappears.",
      };
    case "casio-wva-m630":
      return {
        title: "Start manual reception",
        detail: "In Timekeeping Mode or Battery/Receive Mode, hold the lower-right button C for about 2 seconds until READY (R), then WORK (W).",
      };
    case "junghans-mega":
      return {
        title: "Start manual reception",
        detail: watch.calibre === "J101.85"
          ? "With the crown pushed in (position A), hold the recessed corrector for 4 seconds. The second hand moves to 10 o'clock for up to 2 minutes while checking signals, then to 8 o'clock during reception. Holding 6 seconds checks power reserve. Sleep Mode triggers automatically after 72 hours without light."
          : "With the crown pushed in (position A), hold the recessed corrector for 4 seconds. The second hand moves to 10 o'clock for up to 2 minutes while checking signals, then to 8 o'clock during reception. Do not hold it longer than 9 seconds, which enters manual Sleep Mode.",
      };
    case "seiko":
      return {
        title: "Start manual reception",
        detail: watch.calibre === "8B92"
          ? "Lay the watch down and hold button B for about 3 seconds, until the small seconds hand moves to the 0-second position."
          : "Lay the watch down and hold button A for about 3 seconds, until the seconds hand moves to the 0-second position.",
      };
    default:
      return {
        title: "Start manual reception",
        detail: "Put the watch into its manual receive mode. The button names vary; the watch should show RX, RC, or a receive indicator.",
      };
  }
}

function placeStep(device: DeviceId, watch: WatchModel): InstructionStep {
  const antenna = watch.family === "generic"
    ? "the antenna side named in the watch manual"
    : `the ${watch.antenna} side, where the antenna sits`;
  if (device === "wired") {
    return {
      title: "Lay the watch on the earphone coil",
      detail: `Rest ${antenna} on the earbud housing or along the cable, within a centimetre or two. This is the quiet magnetic-loop method.`,
    };
  }
  return {
    title: "Place the watch beside the speaker",
    detail: `Set ${antenna} next to the speaker grille, a few centimetres away. If it does not lock, rotate the watch slowly; the sweet spot is small.`,
  };
}

function restoreStep(options: { watch: WatchModel; home: CityChoice; listen: CityChoice; locationName: string; timeZone?: string; unsupportedHomeOffset?: CityChoice["unsupportedHomeOffset"]; date?: Date }): InstructionStep {
  const mismatch = options.watch.family === "junghans-mega"
    ? undefined
    : options.unsupportedHomeOffset ?? options.home.unsupportedHomeOffset;
  if (mismatch) {
    return {
      title: "Set the nearest city, then correct the minutes",
      detail: `This watch has no selectable city for ${formatOffset(mismatch.targetOffsetMinutes)} (${options.locationName}). Radio sync still locks accurate seconds through ${options.listen.code}. After it locks, set ${options.home.code} (${options.home.label}, ${options.home.hint}) and manually adjust the time by ${formatDelta(mismatch.deltaMinutes)}. Restoring ${options.home.code} alone leaves the watch ${Math.abs(mismatch.deltaMinutes)} minutes off. Check the ${manualName(options.watch)} for manual time setting.`,
    };
  }
  if (options.watch.family === "generic") {
    return {
      title: "Set the city back after OK",
      detail: "Change the city back to your home city. The hands should then show the correct local time.",
    };
  }
  if (options.watch.family === "junghans-mega") {
    const residual = options.timeZone ? junghansResidualMinutes(options.timeZone, options.date) : 0;
    return {
      title: residual > 0 ? "Set the hour hand back, then correct the minutes" : "Set the hour hand back after OK",
      detail: residual > 0
        ? `After it locks, set the hour hand back to your local time zone. Crown position B adjusts the hour hand in whole-hour steps only, so also make a ${residual}-minute manual time adjustment. Junghans shows the transmitter's local time, and there is no city code to restore.`
        : "After it locks, set the hour hand back to your local time zone. Junghans shows the transmitter's local time, and there is no city code to restore.",
    };
  }
  const back = options.home.receives ? options.home : options.home;
  const target = options.home.code === "SIN" || !options.home.receives
    ? `${options.home.code} so the watch shows ${options.locationName} time`
    : `${options.home.code} (${options.home.label}, ${options.home.hint})`;
  return {
    title: options.watch.citySelection === "utc-offset" ? "Set the UTC offset back after OK" : "Set the city back after OK",
    detail: `When reception succeeds, the watch is showing ${options.listen.label} time. ${cityHow(options.watch, back, `Change the setting back to ${target}.`)} The hands should then show the correct local time.`,
  };
}
