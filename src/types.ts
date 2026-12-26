export type DeviceId = "phone" | "desktop" | "wired";

export type StationId = "jjy40" | "jjy60" | "wwvb" | "dcf77" | "msf" | "bpc";

export type Waveform = "square" | "sawtooth";

export type StationGroup = "jjy" | "wwvb" | "europe" | "bpc";

export interface Segment {
  ms: number;
  level: number;
}

export interface Frame {
  /** One visual symbol per second: 0, 1, M, or a BPC quaternary digit. */
  symbols: string[];
  segments: Segment[][];
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday … 6 = Saturday */
  dow: number;
  doy: number;
  isDST: boolean;
  offsetMin: number;
}

export interface AppConfig {
  device: DeviceId;
  loc: string;
  watch: string;
  boost?: boolean;
  station?: StationId;
  harmonic?: number;
  wave?: Waveform;
  gain?: number;
  offset?: number;
}

export interface AudioProfile {
  station: StationId;
  harmonic: number;
  baseHz: number;
  carrierHz: number;
  audible: boolean;
  toneLabel: string;
  wave: Waveform;
}
