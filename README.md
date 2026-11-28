# nodots-guitarix-ui

A browser UI for a headless [Guitarix](https://github.com/brummer10/guitarix) engine, built for an iPad and a TV. It talks to the engine's JSON-RPC interface over a WebSocket.

Deployed on the office-media Raspberry Pi from [nodots-home-ai](https://github.com/nodots/nodots-home-ai), behind Caddy's HTTPS login.

Licensed under the GNU General Public License v3.0; see `LICENSE`.

## How it talks to the engine

The engine runs as `guitarix -N -p 7000`. Its JSON-RPC port has no authentication, so on the Pi it lives in a private network namespace, and the browser reaches it as `wss://<host>/json` through websockify and Caddy's login. The UI uses:

- `parameterlist`, `pluginlist`, `banks`, `presets`, `get`, `get_rack_unit_order` to load state;
- `set`, `setpreset`, `setstate`, `switch_tuner`, `save_current`, `save_preset`, `insert_rack_unit`, `remove_rack_unit` for changes;
- `get_updates ["maxlevel.left", "maxlevel.right"]` every 100 ms for the output meter (float ids only: Guitarix 0.46.0 crashes on a non-float id there);
- `listen` for `set`, `preset_changed`, `state_changed` and `tuner_changed` notifications.

Engine quirks handled in `src/rpc/GxClient.ts` (observed on 0.46.0):

- Reply ids come back as strings.
- Errors come back with `id: null`, for calls and notifications alike, so they cannot be matched to a call. The UI shows them in a banner; a call with no reply fails after 10 s.
- `FUNCTION` methods must be calls and `PROCEDURE` methods notifications (`src/rpc/methods.ts`, from the 0.46.0 source). Calling a procedure with an id returns invalid JSON (`"result": }`); a function sent as a notification does nothing. The client refuses both.
- A request must not end with a newline over the WebSocket.

Effects: each rack unit with settings opens to show them as sliders, selects or switches, built from the engine's parameter list. Left out: `on_off` (the row's switch), `position`, `pp`, `s_h`, unnamed parameters and meters (`do_not_save`). Parameters with `d_flags` 1 (filter frequencies, Q) get a log-scale slider; their `step` is a ratio. The engine gives no units, so values show as plain numbers.

Effect placement: each mono effect's panel has **Before amp** / **After amp** (`<unit>.pp`, options `post`/`pre`). Checked on the Pi: `pre` moves the unit ahead of the amp module in the processing chain; the rack order shown does not change. The row shows the placement next to On/Off.

Rack editing (**Edit rack**): add an effect from a searchable list grouped by category, move it up or down, remove it. Both racks are editable: the mono rack (the guitar chain; the amp stays first and can't be moved or removed) and the stereo rack. Engine behaviour this relies on, probed on 0.46.0: `insert_rack_unit [unit, before, stereo]` inserts before `before`, or at the end for `""`, and moves a unit already in the rack; an added unit starts switched off; `remove_rack_unit [unit, stereo]` removes it. The engine sends `rack_units_changed` (`[[stereo, unit, ...]]`) to `logger` listeners, not `units_changed` ones. Addable effects come from `get ["sys.visible_mono_plugins", "sys.visible_stereo_plugins"]`. Rack changes are part of the preset: use Save to keep them.

Saving: **Save** overwrites the current preset (`save_current`), and is off for factory banks, which the engine refuses. **Save as** writes the current settings to a preset in a writable bank, or creates the bank (`save_preset`); the saved preset becomes the current one.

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
