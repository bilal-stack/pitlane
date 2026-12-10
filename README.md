# Pitlane

An Android app for cheap ELM327 OBD-II adapters. Plug the adapter into your car, connect over
Bluetooth, and read what the car says about itself: fault codes, live sensors, trips and fuel,
performance times, a health report and service reminders.

It is built because the good OBD apps charge for the basics. Pitlane does them for free.

> **Status: early.** Everything below works against the built-in demo car. It has not yet been
> tested on a real car with a real adapter, and the first Android test build is in progress.

<p>
  <img src="design/screens/05-home.svg" width="200" alt="Home screen">
  <img src="design/screens/06-dashboard.svg" width="200" alt="Dashboard">
  <img src="design/screens/09-code-detail.svg" width="200" alt="Fault code detail">
  <img src="design/screens/19-health-report.svg" width="200" alt="Health report">
</p>

## Features

The full list in plain words, for testers and the store listing, is in [FEATURES.md](FEATURES.md).

**Connection**
- Bluetooth Classic (most ELM327 "Bluetooth" dongles) and Bluetooth Low Energy adapters.
- Automatic protocol detection, CAN 11/29-bit and the older protocols.
- Remembers your adapter: one tap to reconnect, and if the link drops while you drive it
  reconnects by itself (four tries over about half a minute).
- Adapter check: asks the adapter a few read-only questions and says whether it is an STN chip
  (OBDLink and similar), a genuine-behaving ELM327, or a copy, and what it does not support.
- A demo car, so every screen can be tried without an adapter.

**Diagnostics**
- Fault codes: stored, pending and permanent, with plain-language descriptions, severity and
  likely causes. Manufacturer-specific codes are recognised as such.
- Freeze frame: the sensor values at the moment a code was set.
- Clear codes, with a warning about what it resets.
- Code history per car: when each code first appeared, when it went, and whether it keeps
  coming back after being cleared.
- Emissions readiness: which self-tests have finished, for petrol and diesel.
- On-board tests (Mode 06): the car's own self-test results for O2 sensors, catalyst, EGR,
  EVAP and misfires, each with its limits and a pass or fail. CAN cars (2008 on in most markets).
- Vehicle info: VIN, model year and make, engine computer name, calibration IDs and
  verification numbers, protocol and adapter.

**Live data**
- Dashboard with an RPM gauge, speed and six gauges you choose and order.
- Every sensor the car reports, with a sparkline each.
- Graph: up to four sensors at once over 30 s, 60 s or 5 min, with min, average and max.
- HUD mode: speed, revs and coolant, mirrored for reading off the windscreen at night.
- Data logger: record up to eight sensors about once a second, for up to two hours, while you
  use the rest of the app; export each log as CSV for a spreadsheet.
- Alerts: set a limit on any sensor (engine running hot, battery voltage low, high revs…).
  While the app is open and connected, the phone buzzes and a banner shows on every screen when
  a reading stays past it for three seconds; a log keeps the worst reading and how long it lasted.

**Driving**
- Trips: distance, time, average and top speed, fuel used, economy and cost (from MAF or the
  fuel-rate sensor), with CSV export, and a driving style score from hard starts and stops,
  idling and high revs.
- Automatic trips: start when the car moves off and stop when the engine is switched off.
- Background recording: trips keep recording with the screen off, through an Android foreground
  service (`modules/trip-service`, the app's own small native module) with a notification.
- Performance: 0-100 km/h (0-60 mph), 100-0 braking and the quarter mile, interpolated between
  readings, with your best times; optionally timed from the phone's GPS, which also shows how far
  the car's speed reading is off.

**Ownership**
- Fuel log: fill-ups, real consumption from full tank to full tank, cost per km and spending,
  and how far the trips' fuel estimate is off compared with the pump.
- Running costs: fuel, services and every other expense (insurance, tax, repairs, parking…) by
  category and month, with the cost per km.
- Battery test: guided checks of the resting battery (state of charge), the dip while starting,
  and the alternator at idle and under load, with a history per car.
- Drive-cycle guide: what driving each unfinished readiness monitor needs, its conditions checked
  live, one suggested drive for all of them, and progress per car.
- Used car check: before buying, catches codes cleared just before the viewing, an earlier
  warning light, unfinished self-tests and a VIN that differs from the papers, with a PDF.
- Health report: a score out of 100 with every finding behind it, shared as a PDF.
- Service: reminders by distance and by months, whichever comes first, a log of work done with
  costs, and an odometer estimate from your last reading plus recorded trips. Optional
  notifications when a job is due soon and when it is due.
- Home-screen widget: next service, battery, last trip and the month's distance.
- Custom sensors: maker-specific readings (mode 21/22, any ECU address) with Torque-style
  formulas, tested live before saving.
- Garage: several cars, recognised by VIN when you connect, each with its own trips and service
  book.
- Units: km or miles, °C or °F, kPa, bar or psi, L/100 km or UK mpg.

**Your data:** back up everything to one file and restore it on a new phone (Settings →
Backup).

**Privacy:** no account, no cloud. Everything stays on the phone. Banner ads on the parked
screens come from Google AdMob, which uses the advertising ID, with Google's consent screen where
the law asks for one; no car data goes to it. The app reads your location
only on the Performance screen, and only if you switch GPS on there, for its speed; positions are
never stored. Android 11 and older also ask for location to search for Bluetooth devices.

**Ads:** one banner on the Codes tab, Garage, the health report and Settings; never on a screen
used while driving. The AdMob app id is in `app.json` (the `react-native-google-mobile-ads`
plugin's `androidAppId`); the banner's ad unit is the EAS environment variable
`EXPO_PUBLIC_ADMOB_BANNER_ID`, set in the preview and production environments. A build without it
(`npx expo start`, the development profile) shows Google's test ads. Register your own phone as a
test device in AdMob before running a preview or production build on it.

A one-time Google Play purchase removes them (Settings → Ads). It needs an in-app product with
the id `remove_ads` in Play Console; until it exists, the app offers nothing to buy. See
[SPEC.md](SPEC.md).

## Adapters

Any ELM327-compatible adapter should work. Many cheap clones claim version 1.5 or 2.1 and leave
out commands; the app shows the version the adapter reports. Wi-Fi adapters are not supported.

## Running it

Requires Node.js 20 or newer.

```bash
cd app
npm install          # also applies the patch in app/patches (see below)
npm run web          # the app in a browser, with the demo car
npm test             # unit tests, and the adapter protocol against the demo car; offline
npm run typecheck
npm run lint
```

Bluetooth needs a real Android device. The app uses native modules, so Expo Go cannot run it;
build an APK with [EAS Build](https://docs.expo.dev/build/introduction/):

```bash
npx eas-cli build -p android --profile preview
```

`react-native-bluetooth-classic` is patched with
[patch-package](https://github.com/ds300/patch-package) so it builds with current Android Gradle
tooling (it needs `buildConfig` switched on).

## Project layout

```
SPEC.md                 product spec
design/                 the 26 screen designs as SVG (open design/index.html)
design/tools/           the script that draws them
app/src/app/            screens (Expo Router)
app/src/obd/            ELM327 protocol, response parsing, PIDs, fault codes, units
app/src/transport/      Bluetooth Classic, BLE and the demo car
app/src/state/          connection, trips, garage, service and settings
app/src/trips/          trip maths and storage
app/src/logs/           the data logger
app/src/perf/           performance timing
app/src/report/         health score and the PDF report
app/src/service/        service reminders and their notifications
app/src/notify/         phone notifications (nothing on the web)
app/src/ads/            AdMob consent, start-up and the banner (nothing on the web)
app/src/purchase/       the one-time 'remove ads' purchase (Google Play Billing)
app/src/custom/         custom sensors: the formula reader and reading their answers
app/src/ui/             theme and shared components
app/modules/trip-service/  Android foreground service for background trips (Kotlin)
app/modules/pitlane-widget/  the home-screen widget (Kotlin; its lines come from app/src/widget)
```

Built with Expo (React Native) and TypeScript. CI runs the typecheck, lint and tests on every
push. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).

## Licence

[MIT](LICENSE)
