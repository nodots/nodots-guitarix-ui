# nodots-guitarix-ui

A browser UI for a headless [Guitarix](https://github.com/brummer10/guitarix) engine, built for an iPad and a TV. It talks to the engine's JSON-RPC interface over a WebSocket.

Deployed on the office-media Raspberry Pi from [nodots-home-ai](https://github.com/nodots/nodots-home-ai), behind Caddy's HTTPS login.

Licensed under the GNU General Public License v3.0; see `LICENSE`.

## How it talks to the engine

The engine runs as `guitarix -N -p 7000`. Its JSON-RPC port has no authentication, so on the Pi it lives in a private network namespace, and the browser reaches it as `wss://<host>/json` through websockify and Caddy's login. The UI uses:

- `parameterlist`, `pluginlist`, `banks`, `presets`, `get`, `get_rack_unit_order` to load state;
- `set`, `setpreset`, `setstate`, `switch_tuner` for changes;
- `get_updates ["maxlevel.left", "maxlevel.right"]` every 100 ms for the output meter (float ids only: Guitarix 0.46.0 crashes on a non-float id there);
- `listen` for `set`, `preset_changed`, `state_changed` and `tuner_changed` notifications.

Engine quirks handled in `src/rpc/GxClient.ts`: reply ids come back as strings, errors come back with `id: null` (they belong to the oldest pending call), and a request must not end with a newline.

The master slider stops at −6 dB (`MASTER_MAX_DB` in `src/model/controls.ts`).

## Development

```bash
npm ci
npm run fake-engine   # replays test/fixtures/engine-0.46.0.json on ws://127.0.0.1:7700/json
npm run dev           # http://127.0.0.1:5173, /json proxied to the fake engine
```

To use a real engine instead, set `GX_ENGINE_WS` (for example `ws://127.0.0.1:8000`, an SSH-tunnelled websockify) before `npm run dev`.

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run e2e && npm run build
```

- `npm test`: Vitest unit and integration tests (RPC client, parameter parsing, engine store against the fake engine, lint rules).
- `npm run e2e`: Playwright in desktop Chromium and an iPad (WebKit) profile against the fake engine.
- Lint fails on Tailwind imports and on `as` casts without an explaining comment (`eslint-rules/no-uncommented-as.js`).

The fixture was recorded from Guitarix 0.46.0 on the office-media Pi on 2026-11-28.
