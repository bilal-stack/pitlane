# Contributing to Pitlane

Thanks for helping. Bug reports from real cars and real adapters are the most useful thing you
can send: say the car (make, model, year, petrol or diesel), the adapter (name and the version it
reports, or run **Settings → Check this adapter**) and what happened.

## Setting up

Node.js 20 or newer.

```bash
cd app
npm ci              # installs, and applies the patch in app/patches
npm run web         # the app in a browser, with the demo car
```

Add packages with `npx expo install <package>`, not `npm install`: it picks the version that
matches the Expo SDK.

## Before you send a change

The same checks CI runs on every push and pull request:

```bash
npm run typecheck
npm run lint        # errors fail; the warnings listed in eslint.config.js are known
npm test            # runs offline: no adapter, phone or car needed
```

## How the code is organised

- **Logic lives in plain TypeScript modules, with tests beside them** (`__tests__/`): parsing
  adapter answers, unit conversion, trip and fuel maths, the health score, service reminders.
  These modules import no React and no storage, so they test fast and without a device.
- **Screens and providers** (`src/app`, `src/state`) call that logic and handle storage and the
  connection.
- **The demo car** (`src/transport/simulator.ts`) is a pretend ELM327 on a pretend car. The
  session tests in `src/obd/__tests__/session.test.ts` drive the real protocol code through it.
  When you teach the app a new command, teach the simulator the answer and add a session test.
- **Bluetooth** (`src/transport/bluetooth.native.ts`) needs a real Android phone. Build an APK
  with `npx eas-cli build -p android --profile preview`.

## Commits

One change per commit, with its tests in the same commit. Write the message as what the change
does ("Add a data logger…", "Fix…"), and say in the body why, when it is not obvious.

## Line endings

The repository stores LF (`.gitattributes`). On Windows, editors that write CRLF are corrected
when you commit; scripts that write files should write `\n`.

## Features list

When you add or change something a user can see, update [FEATURES.md](FEATURES.md) in the
same commit.
