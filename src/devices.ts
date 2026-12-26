import type { DeviceId } from "./types";

export interface DeviceInfo {
  id: DeviceId;
  name: string;
  shortName: string;
  detail: string;
}

export const DEVICES: DeviceInfo[] = [
  { id: "phone", name: "Phone", shortName: "Phone Speaker", detail: "Built-in speaker" },
  { id: "desktop", name: "Computer", shortName: "Computer Speaker", detail: "Mac or PC speaker" },
  { id: "wired", name: "Wired", shortName: "Wired Earphones", detail: "Silent magnetic-loop mode" },
];

export function detectDevice(userAgent = "", platform = "", touchPoints = 0): DeviceId {
  const ua = userAgent || (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const plat = platform || (typeof navigator !== "undefined" ? navigator.platform : "");
  const touches = touchPoints || (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0);
  if (/iPhone|iPad|iPod|Android/i.test(ua) || (plat === "MacIntel" && touches > 1)) return "phone";
  return "desktop";
}

export function deviceById(id: DeviceId): DeviceInfo {
  return DEVICES.find((device) => device.id === id) ?? DEVICES[0]!;
}
