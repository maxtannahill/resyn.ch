# resyn.ch

A guided Progressive Web App that synchronises radio-controlled watches with nothing more than a phone or computer speaker. The app is a client-side TypeScript PWA. It uses the Web Audio API to play a sub-harmonic tone whose harmonic lands on the watch's longwave carrier.

Inspired by the public radio-clock audio sync approach, and redesigned so the user never has to look up a station, a harmonic, or a city code.

## Use

1. The place starts at UTC unless a bookmarked URL sets another city. Pick a place from the offset-sorted list, and choose the phone, laptop, or wired device from the icon row.
2. Pick the watch. By default the app sends the signal that watch already listens for in that city, so the crown can stay put.
3. If the native signal is a hard high-frequency tone for a phone speaker, Boost Signal switches to JJY 40 kHz and the three-line guide adds the temporary city change.
4. Follow the three lines, tap Sync, and leave the watch beside the speaker or the earphone coil.

Station, harmonic, waveform, and the minute frame stay in Signal Details. The setup is stored in the URL, for example `?device=phone&loc=Asia/Singapore&watch=citizen-at8020-54l`. Older `device=ios` and `device=android` links still open as Phone. Add `boost=1` for the stronger JJY profile. Copy the setup link to bookmark or share it. No account is required.

Watch, place, device, Boost, and a manual station override also persist in `localStorage` under `resyn.ch:prefs:v1`. When a URL parameter is omitted, including a Home Screen launch at `/`, the app restores those validated local values and then falls back to defaults. URL parameters always take precedence, so shared links and bookmarks stay deterministic. Private browsing or disabled storage is ignored.

Clock calibration is strictly opt-in. The app never contacts a time server on load or when Sync starts. Open Signal Details and tap Calibrate Clock to take five uncached samples, first from `https://timeapi.io/api/Time/current/zone?timeZone=UTC`, then from `https://time.akamai.com/?iso&ms` if that source fails, then from a same-origin `HEAD` `Date` header with an extra ±500 ms uncertainty. USB GPS calibration is also opt-in: on Desktop Chrome or Edge, choose a baud rate (`4800`, `9600`, `38400`, or `115200`) and tap Calibrate via USB GPS. That path reads NMEA sentences over Web Serial, makes zero network calls, and keeps the offset in the current session only. Browsers without Web Serial show a disabled USB GPS control. The measured offset stays in the current session only, updates the on-screen clock and the transmitted time code, and can be cleared with Reset.

The middle of the screen shows an OLED world map: the selected UTC band, the city pin, and a dashed arc from the active radio station. While Sync is running, the station marker pulses. On iPhone, Sync also unlocks playback so the tone can continue with the silent switch on.

## Stations

| Station | Carrier | Civil time |
| --- | --- | --- |
| JJY | 40 kHz and 60 kHz | Japan Standard Time |
| WWVB | 60 kHz | UTC, with US daylight-saving bits |
| DCF77 | 77.5 kHz | Central European Time |
| MSF | 60 kHz | UK civil time |
| BPC | 68.5 kHz | China Standard Time |

DCF77 and MSF announce the following minute. JJY, WWVB, and BPC encode the minute currently in progress.

## Deploy to GitHub Pages (`resyn.ch`)

The site is published at [https://resyn.ch/](https://resyn.ch/).

1. Create an empty public repository on GitHub, for example `maxtannahill/resyn.ch`, and push the `main` branch.
2. In the repository, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. At the `.ch` registrar, point the domain at GitHub Pages:
   - Apex `A` records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - Apex `AAAA` records: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - Optional `www` `CNAME` to `maxtannahill.github.io`
4. In **Settings → Pages**, confirm the custom domain `resyn.ch` and enable **Enforce HTTPS**.

Pushes to `main` run `.github/workflows/deploy.yml`, which tests, builds, and deploys `dist/`. `public/CNAME` is copied into the build so GitHub Pages keeps the custom domain.

## Develop

Requires Node.js >= 22.12.0.

```sh
npm install
npm test
npm run dev
npm run build
```

## Reference Manuals

These are the official manuals used for the watch catalogue. Citizen, Casio, and Seiko PDF links below returned HTTP 200 when checked. The older Casio `support.casio.com/storage/en/manual/pdf/EN/009/qw*.pdf` paths currently return 404, so the table uses the live Casio operation-guide PDFs.

| Brand | Calibre | Models | Official manual |
| --- | --- | --- | --- |
| Citizen | H800 | AT8020-54L, AT8185-62E | [H800 English PDF](https://www.citizenwatch-global.com/support/pdf/h800/e.pdf) ([Wayback](https://web.archive.org/web/20261225234606/https://www.citizenwatch-global.com/support/pdf/h800/e.pdf)); [H800 quick guide](https://www.citizenwatch-global.com/support/pdf-guide/h800/e.pdf) ([Wayback](https://web.archive.org/web/20261225234557/https://www.citizenwatch-global.com/support/pdf-guide/h800/e.pdf)) |
| Citizen | U680 | JY8078-01L | [U680 English PDF](https://www.citizenwatch-global.com/support/pdf/u680/e.pdf) ([Wayback](https://web.archive.org/web/20261225234634/https://www.citizenwatch-global.com/support/pdf/u680/e.pdf)) |
| Citizen | E660 | CB5887-55H, CB5921-59X | [E660 English PDF](https://www.citizenwatch-global.com/support/pdf/e660/e.pdf) ([Wayback](https://web.archive.org/web/20261225234649/https://www.citizenwatch-global.com/support/pdf/e660/e.pdf)) |
| Citizen | H874 | BY1010-57L | [H874 English PDF](https://www.citizenwatch-global.com/support/pdf/h874/e.pdf) ([Wayback](https://web.archive.org/web/20261225234703/https://www.citizenwatch-global.com/support/pdf/h874/e.pdf)) |
| Citizen | H145 | CB0300-53L | [H145 quick guide](https://www.citizenwatch-global.com/support/pdf-guide/h145/e.pdf) ([Wayback](https://web.archive.org/web/20261225234717/https://www.citizenwatch-global.com/support/pdf-guide/h145/e.pdf)); [H144/H145 full reference](https://www.citizenwatch-global.com/support/pdf/h144/e.pdf) ([Wayback](https://web.archive.org/web/20261225234731/https://www.citizenwatch-global.com/support/pdf/h144/e.pdf)) |
| Casio | 5596 | OCW-T200 | [QW-5596 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/55/5596/qw5596_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234745/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/55/5596/qw5596_EN.pdf)) |
| Casio | 5701 | OCW-S7000 | [QW-5701 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/57/5701/qw5701_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234800/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/57/5701/qw5701_EN.pdf)) |
| Casio | 5624 | OCW-P2000 | [QW-5624 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5624/qw5624_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234814/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5624/qw5624_EN.pdf)) |
| Casio | 3495 | GW-M5610U | [QW-3495 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3495/qw3495_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234828/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3495/qw3495_EN.pdf)) |
| Casio | 3459 | GMW-B5000 | [QW-3459 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3459/qw3459_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234842/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3459/qw3459_EN.pdf)) |
| Casio | 5672 | MTG-B3000 | [QW-5672 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5672/qw5672_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234858/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5672/qw5672_EN.pdf)) |
| Casio | 5623 | GWF-A1000 | [QW-5623 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5623/qw5623_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234912/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5623/qw5623_EN.pdf)) |
| Casio | 5174 | LIW-M700D, WVQ-M410 | [QW-5174 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/51/5174/qw5174_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234926/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/51/5174/qw5174_EN.pdf)) |
| Casio | 5673 | PRW-61 | [QW-5673 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5673/qw5673_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234940/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/56/5673/qw5673_EN.pdf)) |
| Casio | 3490 | PRW-35 | [QW-3490 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3490/qw3490_EN.pdf) ([Wayback](https://web.archive.org/web/20261225234959/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/34/3490/qw3490_EN.pdf)) |
| Casio | 5161 | WVA-M630 | [QW-5161 English PDF](https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/51/5161/qw5161_EN.pdf) ([Wayback](https://web.archive.org/web/20261225235009/https://www.casio.com/content/dam/casio/global/support/manuals/watches/pdf/51/5161/qw5161_EN.pdf)) |
| Seiko | 8B63 | Brightz World Time | [8B63 English PDF](https://www.seikowatches.com/-/media/HtmlUploader/Common/Seiko/Home/instructions/html/SEIKO_8B63_EN/assets/pdf/BSN8B63_EN.pdf) (No usable Wayback snapshot yet) |
| Seiko | 8B92 | Brightz Chronograph | [8B92 English PDF](https://www.seikowatches.com/instructions/html/SEIKO_8B92_EN/assets/pdf/BSJ8B92_EN.pdf) ([Wayback](https://web.archive.org/web/20260305024531/https://www.seikowatches.com/instructions/html/SEIKO_8B92_EN/assets/pdf/BSJ8B92_EN.pdf)) |
| Seiko | 7B26 | Selection / Spirit | [7B26 English PDF](https://www.seikowatches.com/ca-en/-/media/Files/Common/Seiko/instructions/English/7/7B26/7B26.pdf) ([Wayback](https://web.archive.org/web/20251115160217/https://www.seikowatches.com/ca-en/-/media/Files/Common/Seiko/instructions/English/7/7B26/7B26.pdf)) |
| Junghans | J101.65 | Max Bill / Meister MEGA | [Junghans instruction manuals](https://junghans.de/en/instruction-manuals); [Meister MEGA PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/Meister_MEGA.pdf) ([Wayback](https://web.archive.org/web/20261225235427/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/Meister_MEGA.pdf)); [max bill MEGA PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/max_bill_MEGA.pdf) ([Wayback](https://web.archive.org/web/20261225235441/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/max_bill_MEGA.pdf)); [FORM MEGA PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/FORM_MEGA.pdf) ([Wayback](https://web.archive.org/web/20261225235455/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/FORM_MEGA.pdf)) |
| Junghans | J101.85 | Max Bill / Meister MEGA Solar | [Junghans instruction manuals](https://junghans.de/en/instruction-manuals); [max bill MEGA Solar PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/max_bill_MEGA_Solar.pdf) ([Wayback](https://web.archive.org/web/20261225235509/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/max_bill_MEGA_Solar.pdf)); [MEGA Solar J101.85 PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/MEGA_Solar_J101.85.pdf) ([Wayback](https://web.archive.org/web/20261225235523/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/MEGA_Solar_J101.85.pdf)); [Meister MEGA Solar PDF](https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/Meister_MEGA_Solar.pdf) ([Wayback](https://web.archive.org/web/20261225235537/https://rocket-api-production-public.s3.eu-central-1.amazonaws.com/z7DXgpenxkSRX3Cwhy2cRbg7QC4WFgyc663k/Meister_MEGA_Solar.pdf)) |

Junghans `J101.65` and `J101.85` PDFs are hosted from the official Junghans instruction-manuals portal. The older `https://www.junghans.de/en/service/operating-instructions/` URL currently returns HTTP 404, so the table uses the live portal at `https://junghans.de/en/instruction-manuals` and the PDF files linked from that page.

## Notes

Phone speakers cannot emit 40–77.5 kHz directly. The app plays `carrier / harmonic` and relies on speaker or cable nonlinearity to produce the harmonic the watch expects. In Singapore, a Citizen set to BJS/HKG stays on BPC by default. Boost Signal switches that setup to JJY 40 kHz at the third harmonic, a 13.333 kHz tone. Wired earphones use a near-silent 20 kHz magnetic-loop tone when the station allows it.

This produces a desk-distance field for setting a watch. It is not a radio transmitter. Local rules still apply.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to report real-world hardware test results, including successful locks and failures, and for the safety guidance that applies to those tests.

## License

MIT
