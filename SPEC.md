# OBD2 app — product spec (draft, 2026-12-01)

Android app for an ELM327 **Bluetooth** dongle, published on Google Play, free with ads.
Working name until one is chosen: **Pitlane** (alternatives: Revline, Torqbox, Gaugeline — check
Play Store and trademark availability before deciding).

## Connection

- Bluetooth Classic (SPP) is what most ELM327 "Bluetooth" dongles use; BLE dongles (Vgate iCar
  Pro BLE, OBDLink CX) exist too. Support both: scan, pick the adapter, remember it, reconnect
  automatically.
- Android 12+ needs BLUETOOTH_SCAN / BLUETOOTH_CONNECT permissions (no location if
  `neverForLocation` is declared).
- Init: ATZ, ATE0, ATL0, ATS0, ATH0/1, ATSP0 (auto protocol), then 0100 to read supported PIDs.
- Clone detection: many cheap dongles claim v1.5/v2.1 but lack commands. Show the adapter's real
  version and what it supports.

## Features

**Free core (what paid apps charge for):**
1. **Dashboard** — gauges in a grid the user rearranges: RPM, speed, coolant temp, intake temp,
   engine load, throttle, MAF, fuel trims, O2 sensors, boost/MAP, battery voltage, fuel level.
2. **All sensors** — list of every PID the car reports, live values, tap to graph.
3. **Graphs** — 1-4 PIDs on one live chart, pause, zoom.
4. **Fault codes** — read stored (03), pending (07), permanent (0A); built-in description
   database; severity; clear codes (04) with a warning; code history per vehicle.
5. **Freeze frame** (02) — sensor values at the moment a code was set.
6. **Readiness / emissions check** — monitor status (01 01), "ready for inspection?" answer.
7. **Mode 06** — on-board test results with pass/fail.
8. **Vehicle info** — VIN (09 02) decoded to make/model/year, ECU name, calibration IDs.
9. **Trips & logging** — record sessions, fuel economy (from MAF), distance, cost; CSV export.
10. **Performance** — 0-100 km/h, 100-0 braking, quarter mile, using GPS + speed PID.
11. **Health report** — one-tap scan of codes + readiness + key sensors, share as PDF.
12. **Maintenance** — reminders by km/date (oil, filters, tyres), service log.
13. **Multiple vehicles** — garage with per-car history.
14. **HUD mode** — mirrored big speed/RPM for windscreen reflection.

**Later (manufacturer-specific, needs better adapters):** ABS/airbag/transmission codes,
service resets, extended PIDs per make.

## Ads (AdMob)

- Banner on non-driving screens only: Garage, Codes list, Reports, Settings.
- **No ads on Dashboard, Graphs, HUD or Performance** — they are used while driving; ads there
  are a safety risk and poor UX.
- Optional rewarded ad: e.g. unlock PDF export without ads for 24 h.
- Later: one-time "Remove ads" purchase through Play Billing.
- Needs: privacy policy URL, Play Data safety form (advertising ID), UMP consent dialog in the
  EU/UK.

## Design system

Black-first, built for glanceability in a car, at night.

| Token | Value | Use |
|---|---|---|
| bg | #000000 | screen background (OLED) |
| surface | #111214 | cards |
| surface-2 | #1C1D21 | raised / inputs |
| border | #2A2B30 | dividers |
| text | #F5F5F7 | primary text |
| text-muted | #8E9099 | labels |
| accent | #FFB020 | amber — gauges, primary buttons |
| ok | #2ED573 | connected, passed, ready |
| warn | #FFB020 | pending codes |
| danger | #FF4757 | stored codes, redline |
| info | #3FA9F5 | links, graphs series 2 |

- Fonts: **Inter** for UI, **JetBrains Mono** (tabular) for live numbers so digits don't jump.
- Sizes: live gauge value 40-64, title 22, body 15, label 12 uppercase.
- Touch targets ≥ 48 dp; dashboard values readable at arm's length.
- 8 dp spacing grid, 16 dp radius cards.

## Screens (Penpot, 360×800 Android frame)

1. Onboarding (3 steps: plug in dongle, turn ignition on, pair)
2. Bluetooth permission
3. Adapter scan / pick
4. Connecting (protocol detection progress, adapter version)
5. Garage (vehicles, add vehicle)
6. Home / vehicle overview (status, quick scan, last codes, readiness summary)
7. Dashboard (gauge grid) + edit mode
8. All sensors list
9. Live graph
10. Fault codes list
11. Fault code detail (description, freeze frame, clear)
12. Clear codes confirmation
13. Readiness monitors
14. Mode 06 tests
15. Vehicle info (VIN)
16. Trips list + trip detail
17. Performance timer
18. Health report preview
19. Maintenance reminders
20. Settings (units, adapter, theme, ads consent)
21. HUD mode
22. Error / disconnected states

Bottom navigation: **Home · Dashboard · Codes · Trips · More**.

## Tech (proposed)

Expo / React Native (same stack as Anfa) with a native Bluetooth module
(`react-native-bluetooth-classic` for SPP, `react-native-ble-plx` for BLE), so it needs a
development build, not Expo Go. AdMob via `react-native-google-mobile-ads`.
