# Changelog

All notable changes to Pitlane. The app has not had a store release yet; versions start with the
first one.

## Unreleased

### Added
- Custom sensors: maker-specific readings from any ECU (modes 01, 21, 22) with formulas such as
  `(A*256+B)/4`, a live test, plain-words refusals, per car and backed up. The adapter now runs a
  header change and its request without other readings in between. The demo car answers mode 22.
- Remove ads: a one-time Google Play purchase (product `remove_ads`), with restore, pending
  payments, acknowledgement so Play never refunds it by itself, and refunds honoured. Settings →
  Ads, and a link under each banner. Needs a new build and the product in Play Console.
- Banner ads (Google AdMob) on the Codes tab, Garage, the health report and Settings only, never
  on driving screens, after Google's consent screen where the law asks for one, with "Ad privacy
  choices" in Settings. Real AdMob ids in preview and production builds; test ads elsewhere. Needs a new build.
- Home-screen widget (Android): the car's next service, last battery test, last trip and this
  month's distance, coloured when something is due or weak. Updated by the app when its data
  changes, never on a timer. Needs a new build.
- Background recording: trips (and automatic trips) keep recording with the screen off or another
  app open, through a foreground service with a notification. A switch on the Trips tab turns it
  off. Android only; it needs a new build.
- Service notifications: a "Notify me" switch on the Service screen. Due soon and due, by date
  (scheduled with the phone, at 9:00) and by distance (after the trip that crosses the line),
  each once, starting afresh when the job is marked done.
- GPS timing on the Performance screen: runs timed from the phone's GPS speed when its signal is
  good (otherwise the car's), the signal shown, GPS runs marked, and the car's speed reading
  compared with GPS at a steady speed. Location is asked for only when GPS is switched on there,
  never in the background and never stored. The demo car has a pretend GPS.
- Performance runs now start the clock when the car really moved off, worked out from the first
  two moving readings, instead of at the last standstill reading (up to a second early at one
  reading a second).

- Automatic trips: an option to start recording when the car moves off and stop when the engine
  is switched off (or after 15 minutes parked), trimming the wait from the end.
- Drive-cycle guide on the readiness screen: plain-words help per unfinished monitor, live
  conditions, a suggested drive, re-checking every 30 seconds, and a progress history per car
  (included in backups).
- Used car check: distance, warm-ups and engine time since codes were cleared, an earlier warning
  light, permanent codes, self-tests, battery and a VIN comparison, with a verdict and a PDF. New
  sensors: warm-ups since codes cleared, time since codes cleared, time with the warning light on.
  The demo car's counters and self-tests now reset when its codes are cleared.
- Running costs: other expenses per car alongside the fuel log and service bills, with totals by
  period and category, a 12-month chart and the cost per km.
- Driving style: a score out of 100 per trip, from hard starts and stops, idling and high revs,
  with tips, shown on each trip, in the trip list and as the month's average. Older trips are
  scored from their stored readings.
- Battery test: a guided check of the battery at rest, the voltage dip while starting, and
  charging at idle and under load, with a verdict for each and a history per car. The demo car
  can now be switched off and started for it.
- Backup and restore: everything in one file, shared through the share sheet, and restored on a
  new phone after showing what will be replaced.
- Fuel log: fill-ups per car, real consumption from full tank to full tank, cost per distance,
  spending this month, and a check of the trips' fuel estimate against the pump.
- FEATURES.md: everything the app does, in plain words.
- Alerts: limits on any sensor, with five ready-made ones, a buzz and a banner on every screen
  when a reading stays past its limit, and a log of each alert's worst reading and length.
- Data logger: record up to eight sensors about once a second, keep recording while using other
  screens, and export each log as CSV.
- Adapter check: tells STN chips, adapters that behave like a genuine ELM327, and copies apart,
  using only read-only commands.
- Reconnection: one tap to reconnect to the last adapter, and automatic retries (four, over about
  half a minute) when the link drops by itself.
- On-board test results (Mode 06) with limits and pass or fail, engine computer name, calibration
  IDs and verification numbers (Mode 09), and fault code history per car.
- Continuous integration: typecheck, lint and tests on every push and pull request.
- End-to-end tests of the ELM327 session against the demo car, runnable offline.

### Changed
- Expo SDK 58 patch updates (expo 58.1.2, React Native 0.88.2, expo-router, react-native-screens
  and others), as the SDK expects.
- A failed trip export now says so instead of doing nothing.
- Trip and log exports share a file through the share sheet instead of putting the CSV in the
  share message (Android limits how much one share can carry), and are named by local time.
- The trip and data-logger recording clocks tick every second on their own.

### Fixed
- Background trip recording no longer risks a crash on Android 14 and later when Bluetooth
  permission was never granted, and is not used with the demo car (it has no link to keep alive).
- A finished performance run could be saved twice if the screen was rebuilt.
- The demo car ignored a clock given to it, so tests could not move it through its drive.
- Two quick changes to the garage could each read the garage as it was before the other.
- The Android build: `react-native-bluetooth-classic` now generates its BuildConfig (patched).

## First version (2026-12-03)

Connection over Bluetooth Classic and BLE, fault codes with descriptions and freeze frame, clear
codes, emissions readiness, VIN, dashboard, all sensors, graph, HUD mode, trips with fuel and
cost, performance timing, health report as PDF, service reminders, garage, units and the demo
car.
