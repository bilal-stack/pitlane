# Pitlane: what it does

Everything the app does today, in plain words, for telling people about it: testers, a store
listing, a friend asking "what does it do?". Keep this file up to date with each new feature.

**In one line:** a free Android app that turns a cheap ELM327 OBD-II adapter into a car scanner,
live dashboard, trip computer and service book.

**What you need:** an Android phone, and an ELM327-compatible adapter (Bluetooth or Bluetooth Low
Energy) plugged into the car's OBD-II port, which every petrol car sold in the EU since 2001
(diesel since 2004) and in the US since 1996 has.

**Price:** free, with no account and no cloud. Everything stays on the phone.

> **Honest status:** every feature works against the built-in demo car and has automated tests.
> It has not yet been tried on a real car with a real adapter.

---

## Connecting

- Works with Bluetooth Classic adapters (most cheap "ELM327 Bluetooth" dongles) and Bluetooth Low
  Energy adapters.
- Finds the car's protocol by itself: CAN (11 and 29-bit) and the older protocols.
- Remembers your adapter: **one tap to reconnect** next time.
- **Reconnects by itself** if the link drops while you drive (four tries over about half a minute).
- **Adapter check:** asks the adapter a few harmless questions and tells you whether it is an STN
  chip (OBDLink and similar), an adapter that behaves like a genuine ELM327, or a copy, and what
  it does not support.
- **Demo car:** try every screen without an adapter or a car.

## Fault codes and diagnostics

- **Read fault codes:** stored, pending and permanent.
- **Plain-language descriptions** of each code, how serious it is, and its common causes, plus a
  button to search for fixes online. Manufacturer-specific codes are recognised as such.
- **Freeze frame:** what the engine was doing (revs, speed, temperature…) at the moment a code
  was set.
- **Clear codes** and turn off the check engine light, with a warning that it does not fix the
  fault and a reminder to do it with the engine off.
- **Code history per car:** when each code first appeared, when it went away, and whether it keeps
  coming back after being cleared.
- **Emissions readiness:** which of the car's self-tests have finished, for petrol and diesel, so
  you know if it will pass an inspection.
- **Drive-cycle guide:** after codes are cleared or the battery is changed, the self-tests start
  over. For each unfinished one the app says in plain words what driving it needs, shows live
  whether its conditions are met (engine warm, fuel between ¼ and ¾, mild weather, steady speed,
  a cold start), and suggests one drive that covers them all. It reads the tests again every 30
  seconds while open, says which ones have finished, and keeps a progress history per car.
- **On-board tests (Mode 06):** the car's own test results for oxygen sensors, catalyst, EGR, EVAP
  and misfires, each with its limits and a pass or fail. Cars with CAN (most from 2008 on).
- **Used car check:** plug in before you buy. It finds out whether fault codes were **cleared
  shortly before your visit** (a common way to hide a fault: the car counts the distance,
  warm-ups and engine time since codes were last cleared), whether the warning light was on
  earlier and went out, leftover permanent codes, unfinished self-tests, fault codes and the
  battery. It also checks that the VIN matches the one on the papers. You get a plain verdict
  ("No red flags", "A few things to ask about", "Ask questions before buying") with what to ask,
  and a PDF to keep. It says plainly what it cannot see: rust, accident damage, wear, or a
  wound-back odometer.
- **Vehicle info:** VIN, model year and make, engine computer name, software calibration IDs and
  verification numbers, protocol and adapter.

## Live data

- **Dashboard:** a large rev gauge, speed, and six small gauges you choose and put in order.
- **All sensors:** every sensor the car reports, each with a small live graph, grouped (engine,
  fuel, air, oxygen sensors, power).
- **Graph:** up to four sensors at once over 30 seconds, 60 seconds or 5 minutes, with minimum,
  average and maximum, and a pause button.
- **HUD mode:** speed, revs and coolant temperature, mirrored to read as a reflection in the
  windscreen at night.
- **Data logger:** record up to eight sensors about once a second, for up to two hours, while you
  use the rest of the app. Each log can be exported as a CSV file for a spreadsheet.
- **Alerts:** set a limit on any sensor, above or below, in your own units. Ready-made ones:
  engine running hot, oil running hot, battery voltage low, fuel low, high revs. While the app is
  open and connected, the phone buzzes and a banner shows on every screen when a reading stays
  past its limit for three seconds. A log keeps each alert's worst reading and how long it lasted.

## Driving

- **Trips:** start and stop recording; each trip shows distance, time, average and top speed,
  fuel used, fuel economy and cost (set your fuel price once). Fuel comes from the engine's air
  flow or fuel-rate sensor, so it is an estimate within about 10%.
- **Automatic trips:** switch it on once and a trip starts by itself when the car moves off
  (over 10 km/h for a few seconds) and stops half a minute after the engine is switched off, or
  after a quarter of an hour parked with it running. The wait at the end is left out of the trip.
  Stopping a trip by hand pauses it until the engine has been off, so it does not start again
  straight away.
- **Recording in the background:** trips keep recording with the screen off or another app open,
  such as a map, and automatic trips can start that way too. A notification shows while it runs;
  tap it to open the app. On by default; switch it off on the Trips tab.
- **Driving style score:** each trip gets a score out of 100 from its hard starts, hard stops,
  time spent idling and time above 3000 rpm, with the counts and tips on what cost the most
  points. Trips recorded before this feature get a score too. Trips under 1 km or 2 minutes are
  not scored.
- **This month's totals:** number of trips, distance, time, average fuel economy, cost and
  driving style, and a CSV export of any trip.
- **Performance timing:** 0-100 km/h (0-60 mph), 100-0 braking and the quarter mile, worked out
  between readings for accuracy (including the moment the car really moved off), with your best
  times kept. For tracks and closed roads only.
- **GPS timing:** switch on the phone's GPS in Performance and runs are timed from GPS speed
  whenever its signal is good, which tyre size and wheelspin do not throw off; otherwise from the
  car's own speed. The screen shows the signal (accuracy and fixes a second), marks GPS runs, and
  says how far the car's own speed reading is from GPS, measured at a steady speed.

## Owning the car

- **Fuel log:** note each fill-up (date, odometer, litres, what you paid; full tank or not).
  The app works out the car's **real consumption** from one full tank to the next, adding in
  partial fills, and shows the average, the last tank, the best and worst, the cost per km (or
  mile) and what you spent this month. A stretch with a fill-up you forgot to log is left out
  instead of giving a wrong figure.
- **Trip estimates checked against the pump:** once there is enough recorded driving inside
  measured tanks, the fuel log says how far the trips' fuel estimate is off ("reads 8% high").
- **Running costs:** what each car really costs to keep. Fill-ups from the fuel log and bills
  from the service log are counted automatically; add anything else yourself (insurance, road tax,
  repairs, tyres, parking, tolls, washing). See the total for this month, this year, the last 12
  months or all time, split by category with each one's share, a chart of the last 12 months,
  and the **cost per km** (or mile) from the odometer readings you have logged.
- **Battery test:** a guided check in four steps, read from the voltage at the plug.
  1. Engine off: how charged the battery is (as a percentage).
  2. Starting: how far the voltage drops while the starter turns, which shows a battery getting
     weak before it leaves you stranded.
  3. Idling: whether the alternator is charging.
  4. Idling with the lights, fan and rear demister on: whether it keeps up.
  Each step gets a verdict in plain words (it knows that many newer cars charge at a lower
  voltage on purpose), and each car keeps a history of its tests. Any step can be skipped.
- **Health report:** a score out of 100 with every finding behind it: warning light, fault codes,
  self-tests, battery and charging (alternator) voltage, engine temperature. Shared as a PDF.
- **Service reminders:** by distance, by months, or both, whichever comes first, with ready-made
  ones: oil and filter, air filter, cabin filter, brake fluid, spark plugs, tyre rotation,
  coolant, timing belt.
- **Service notifications:** switch on "Notify me" on the Service screen and the phone tells you
  when a job is due soon (30 days or 1000 km ahead) and when it is due. Date reminders arrive at
  9 in the morning even with the app closed; distance reminders come after the trip that crosses
  the line. Each comes once, and marking the job done starts it afresh. Tap one to open Service.
- **Service log:** work done, with date, odometer, cost and a note.
- **Odometer estimate:** your last dashboard reading plus the trips recorded since.
- **Garage:** several cars, each with its own trips, service book and code history. The app
  recognises a car by its VIN when you plug in, and adds it the first time.

## Custom sensors

- **Readings beyond the standard list:** gearbox temperature, soot in the diesel filter, oil level
  and whatever else your car's computers report under their maker's own codes. Add one in **More →
  Custom sensors** with its code, the computer to ask (an ECU address such as 7E1) and a formula,
  the way owners' forums share them, e.g. `(A*256+B)/4` or `signed(A)`.
- **Test it now** reads it once and shows the raw bytes and the result, before you save.
- The list shows every custom sensor live, once a second. When the car says no, it says why in
  words: the code does not exist, the reading is locked to dealers, or the engine has to be running.
- Read-only by design: only reading modes (01, 21 and 22) can be used, so a wrong code cannot
  change anything in the car. Formulas are read by the app itself, never run as code.
- Kept per car and included in backups. The demo car answers a gearbox temperature (22 1940 at
  7E1) to try it with.

## Home screen

- **Widget:** add Pitlane to the home screen (long-press the home screen, then Widgets) to see
  the car's name, its next service ("Oil and filter in 700 km or by 14 Mar"), the last battery
  test, the last trip and this month's distance. Due and weak lines turn red, soon ones amber.
  It updates whenever the app has something new, never on a timer, so it costs no battery; dates
  are written out, so every line stays true until then. Tap it to open the app.

## Your data

- **Backup:** save everything (cars, trips, fill-ups, service book, expenses, code history, battery tests,
  data logs, alerts and settings) to one file, and keep it in Google Drive, an email or on a computer.
- **Restore** on a new phone or after a reset: the app shows what the backup holds and what will
  be replaced, and asks first. A damaged file, or one that is not a Pitlane backup, is refused
  whole, never half-restored. The paired adapter is not in the backup: pair it again.

## Settings

- **Units:** km or miles, °C or °F, kPa, bar or psi, L/100 km or UK mpg. Changing units never
  changes saved data.
- **Keep the screen on** while connected (the dashboard, graph, HUD and performance screens always
  do).
- Choose and order the dashboard gauges.

## Privacy

- No account, no sign-in, no cloud. Your car data, trips and logs go somewhere else only when you
  save a backup and choose where to put it.
- Ads come from Google AdMob, which uses the phone's advertising ID. In the EU, the UK and other
  places where the law asks, Google's consent screen appears on first launch, and **Settings → Ad
  privacy choices** changes the answer later. No car data, trip, location or code is ever sent
  to the ad network.
- Your location is read only on the Performance screen, and only if you switch GPS on there. The
  app uses its speed for timing; positions are never stored or sent anywhere, and location is
  never read in the background. (Background trip recording reads the car, not your location.)
  Android 11 and older also ask for the location permission because Android requires it to
  search for Bluetooth devices.

## Limits worth saying up front

- Android only. iPhones cannot talk to Bluetooth Classic adapters, and Wi-Fi adapters are not
  supported.
- Cheap copies of the ELM327 often leave out commands; the adapter check tells you if yours does.
- Trip recording carries on in the background (see above). Alerts and the data logger still need
  the app open, and nothing runs once the app is swiped away or the adapter disconnects.
- Notifications need permission (Android 13 and later ask once).
- Readings come from the car's own sensors a few times a second, so performance times are a
  guide, not a timing slip.

## Ads

- **Where:** one banner at the bottom of the screens used parked: the Codes tab, Garage, the
  health report and Settings. **Never** on the dashboard, live data, graph, HUD, performance or
  trip screens, which are watched while driving. A test checks this.
- A banner shows only once Google's consent step is done, and an ad that fails to load leaves no
  empty box. Nothing in the web version.
- **Remove ads:** one payment through Google Play, for good, on every phone signed in to the same
  Google account. In **Settings → Ads**, or the "Remove ads" link under any banner. Once bought,
  the ad network is not even started. **Restore purchase** brings it back after a reinstall or on
  a new phone; it also works offline once the phone has seen the purchase. A payment that is
  still pending (some payment methods take a while) removes the ads once Google Play confirms it.
  A refunded purchase brings the ads back.
