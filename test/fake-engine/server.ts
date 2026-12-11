/**
 * A stand-in for `websockify -> guitarix -N -p 7000`, for development and browser tests.
 *
 * Replies come from test/fixtures/engine-0.46.0.json, recorded from the office-media
 * Pi's engine on 2026-11-28. It mimics the engine quirks the UI must handle: string
 * reply ids, errors with id null, `set` not echoed to its sender, and a closed
 * connection (the real engine segfaults) when get_updates names a non-float parameter.
 *
 * HTTP on the same port: GET /calls lists received calls; POST /reset restores the recorded
 * state, clears the call log and drops connected clients (they reconnect); POST /switch_tuner
 * ({"on": 0|1}) switches the tuner as another client would.
 *
 * It also stands in for the play-along coach: GET /coach/events is a Server-Sent Events
 * stream of the coach snapshot, which POST /coach/snapshot (a JSON body) replaces.
 */
import { readFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { JsonStream } from "../../src/rpc/jsonStream";
import { parseParameterList } from "../../src/model/params";

type Fixture = Record<string, { result?: unknown } | unknown[]>;

export interface FakeEngine {
  port: number;
  calls: { method: string; params: unknown[] }[];
  close(): Promise<void>;
}

interface Conn {
  ws: WebSocket;
  listens: Set<string>;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function startFakeEngine(port: number, fixturePath = join(process.cwd(), "test/fixtures/engine-0.46.0.json")): Promise<FakeEngine> {
  const fixture: Fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  const result = (key: string): unknown => {
    const entry = fixture[key];
    if (!isRecord(entry)) throw new Error(`fixture has no ${key}`);
    return entry.result;
  };
  const params = parseParameterList(result("parameterlist"));
  const calls: FakeEngine["calls"] = [];
  const values = new Map<string, unknown>([...params].map(([id, p]) => [id, p.value]));
  const current = result('get:["system.current_bank", "system.current_preset"]');
  if (!isRecord(current)) throw new Error("fixture: bad current preset");
  const initial = {
    bank: String(current["system.current_bank"]),
    preset: String(current["system.current_preset"]),
    engine: String(result("getstate")),
  };
  const state = { ...initial };
  interface Bank {
    name: string;
    mutable: number;
    type: string;
    presets: string[];
  }
  const recordedBanks = (): Bank[] => {
    const raw = result("banks");
    if (!Array.isArray(raw)) throw new Error("fixture: banks is not a list");
    return raw.flatMap((b) =>
      isRecord(b) && typeof b.name === "string" && Array.isArray(b.presets)
        ? [{ name: b.name, mutable: Number(b.mutable), type: String(b.type), presets: b.presets.map(String) }]
        : [],
    );
  };
  let banks = recordedBanks();
  const recordedRack = (stereo: number): string[] => {
    const raw = result(`get_rack_unit_order:[${stereo}]`);
    return Array.isArray(raw) ? raw.map(String) : [];
  };
  const racks = { mono: recordedRack(0), stereo: recordedRack(1) };
  const rackKey = (stereo: number): "mono" | "stereo" => (stereo ? "stereo" : "mono");
  const reset = () => {
    Object.assign(state, initial);
    banks = recordedBanks();
    racks.mono = recordedRack(0);
    racks.stereo = recordedRack(1);
    if (tuner) clearInterval(tuner);
    tuner = null;
    values.clear();
    for (const [id, p] of params) values.set(id, p.value);
    calls.length = 0;
  };
  const conns = new Set<Conn>();
  /** As the 0.46.0 engine answers `get`: enum values as their option id, not the index. */
  const getValue = (id: string): unknown => {
    const v = values.get(id);
    const options = params.get(id)?.options;
    if (options && typeof v === "number") return options[v]?.id ?? v;
    return v ?? null;
  };
  let tuner: ReturnType<typeof setInterval> | null = null;

  const send = (c: Conn, msg: unknown) => c.ws.send(JSON.stringify(msg) + "\n");
  const broadcast = (token: string, method: string, params: unknown[], except?: Conn) => {
    for (const c of conns) {
      if (c !== except && (c.listens.has(token) || c.listens.has("all"))) send(c, { jsonrpc: "2.0", method, params });
    }
  };

  /** As the engine does: tuner.on_off follows, and every param listener hears it, the sender included. */
  const switchTuner = (on: number) => {
    if (tuner) clearInterval(tuner);
    tuner = on ? setInterval(() => broadcast("freq", "tuner_changed", [110.37, -23.94]), 100) : null;
    values.set("tuner.on_off", on);
    broadcast("param", "set", ["tuner.on_off", on]);
  };

  const handle = (c: Conn, req: Record<string, unknown>) => {
    const method = String(req.method);
    const p: unknown[] = Array.isArray(req.params) ? req.params : [];
    calls.push({ method, params: p });
    const reply = (value: unknown) => {
      if (req.id !== undefined) send(c, { jsonrpc: "2.0", id: String(req.id), result: value });
    };
    const error = (code: number, message: string) => send(c, { jsonrpc: "2.0", id: null, error: { code, message } });

    switch (method) {
      case "banks":
        return reply(banks);
      case "getversion":
      case "pluginlist":
      case "parameterlist":
        return reply(result(method));
      case "getstate":
        return reply(state.engine);
      case "get_rack_unit_order":
        return reply(racks[rackKey(Number(p[0]))]);
      case "insert_rack_unit": {
        // Observed on 0.46.0: inserts before p[1], or at the end for ""; moves a unit already
        // in the rack; a new unit starts switched off. The new order goes to "logger" listeners.
        const [unit, before, stereo] = [String(p[0]), String(p[1]), Number(p[2]) ? 1 : 0];
        if (!params.has(`${unit}.on_off`)) return error(-32602, `insert_rack_unit: Invalid param -- unit ${unit} unknown`);
        const key = rackKey(stereo);
        const rack = racks[key].filter((u) => u !== unit);
        const at = before === "" ? -1 : rack.indexOf(before);
        if (!racks[key].includes(unit)) values.set(`${unit}.on_off`, 0);
        rack.splice(at < 0 ? rack.length : at, 0, unit);
        racks[key] = rack;
        return broadcast("logger", "rack_units_changed", [[stereo, ...rack]]);
      }
      case "remove_rack_unit": {
        const [unit, stereo] = [String(p[0]), Number(p[1]) ? 1 : 0];
        const key = rackKey(stereo);
        if (!racks[key].includes(unit)) return;
        racks[key] = racks[key].filter((u) => u !== unit);
        values.set(`${unit}.on_off`, 0);
        return broadcast("logger", "rack_units_changed", [[stereo, ...racks[key]]]);
      }
      case "presets": {
        if (p.length !== 1) return error(-32602, "presets: Invalid param -- wrong argument count");
        const bank = banks.find((b) => b.name === String(p[0]));
        if (!bank) return error(-32602, "presets: Invalid params -- unknown bank");
        return reply(bank.presets);
      }
      case "save_preset": {
        // Observed on 0.46.0: a missing bank is created (type "file", mutable), and the
        // saved preset becomes the current one.
        const [bankName, name] = [String(p[0]), String(p[1])];
        let bank = banks.find((b) => b.name === bankName);
        if (bank && !bank.mutable) return error(-32001, "save_preset: bank is immutable");
        if (!bank) {
          bank = { name: bankName, mutable: 1, type: "file", presets: [] };
          banks = [bank, ...banks];
        }
        if (!bank.presets.includes(name)) bank.presets.push(name);
        state.bank = bankName;
        state.preset = name;
        broadcast("presetlist_changed", "presetlist_changed", []);
        return broadcast("preset", "preset_changed", [state.bank, state.preset]);
      }
      case "save_current": {
        const bank = banks.find((b) => b.name === state.bank);
        // Verbatim from the engine on 2026-11-28 for a factory bank.
        if (!bank?.mutable) return error(-32001, "save_current: bank is immutable");
        return;
      }
      case "get": {
        const out: Record<string, unknown> = {};
        for (const id of p.map(String)) {
          if (id === "system.current_bank") out[id] = state.bank;
          else if (id === "system.current_preset") out[id] = state.preset;
          else if (id === "sys.visible_mono_plugins" || id === "sys.visible_stereo_plugins") {
            // Recorded with another preset loaded: box_visible follows this engine's racks.
            const entry = result(`get:${JSON.stringify([id])}`);
            const list = isRecord(entry) && Array.isArray(entry[id]) ? entry[id] : [];
            const rack = racks[id.includes("stereo") ? "stereo" : "mono"];
            out[id] = list.map((pl: unknown) => (isRecord(pl) ? { ...pl, box_visible: rack.includes(String(pl.id)) ? 1 : 0 } : pl));
          } else if (id.startsWith("sys.")) {
            const entry = result(`get:${JSON.stringify([id])}`);
            out[id] = isRecord(entry) ? entry[id] : null;
          } else out[id] = getValue(id);
        }
        return reply(out);
      }
      case "set": {
        for (let i = 0; i + 1 < p.length; i += 2) {
          const id = String(p[i]);
          const v = p[i + 1];
          const options = params.get(id)?.options;
          // The engine accepts an enum as index or option id; keep the index.
          values.set(id, options && typeof v === "string" ? options.findIndex((o) => o.id === v) : v);
        }
        return broadcast("param", "set", p, c);
      }
      case "setpreset":
        state.bank = String(p[0]);
        state.preset = String(p[1]);
        return broadcast("preset", "preset_changed", [state.bank, state.preset]);
      case "setstate":
        state.engine = String(p[0]);
        return broadcast("state", "state_changed", [state.engine]);
      case "switch_tuner":
        return switchTuner(Number(p[0]) ? 1 : 0);
      case "get_updates": {
        for (const id of p.map(String)) {
          if (params.get(id)?.kind !== "Float") {
            // The 0.46.0 engine dereferences a null cast here and dies.
            c.ws.terminate();
            return;
          }
        }
        return broadcast("param", "set", p.flatMap((id) => [id, 0.25]));
      }
      case "listen":
        for (const t of p) c.listens.add(String(t));
        return;
      case "unlisten":
        for (const t of p) c.listens.delete(String(t));
        return;
      default:
        return error(-32601, `Method not found -- '${method}'`);
    }
  };

  const coachIdle = {
    title: "The Act We Act", position: null, song: null, next: null, played: "N",
    match: null, checked: 0, matched: 0, confidence: 0,
  };
  let coachSnapshot: unknown = coachIdle;
  const coachStreams = new Set<ServerResponse>();
  const sendCoach = (res: ServerResponse) => res.write(`data: ${JSON.stringify(coachSnapshot)}\n\n`);

  const http: Server = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/coach/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      coachStreams.add(res);
      sendCoach(res);
      req.on("close", () => coachStreams.delete(res));
    } else if (req.method === "POST" && req.url === "/coach/snapshot") {
      let body = "";
      req.on("data", (chunk: Buffer) => (body += chunk.toString()));
      req.on("end", () => {
        coachSnapshot = JSON.parse(body);
        for (const r of coachStreams) sendCoach(r);
        res.writeHead(204).end();
      });
    } else if (req.method === "GET" && req.url === "/calls") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(calls));
    } else if (req.method === "POST" && req.url === "/switch_tuner") {
      // Another client (a voice command) switching the tuner; a JSON body {"on": 0|1}.
      let body = "";
      req.on("data", (chunk: Buffer) => (body += chunk.toString()));
      req.on("end", () => {
        const parsed: unknown = JSON.parse(body);
        switchTuner(isRecord(parsed) && Number(parsed.on) ? 1 : 0);
        res.writeHead(204).end();
      });
    } else if (req.method === "POST" && req.url === "/reset") {
      reset();
      coachSnapshot = coachIdle;
      for (const r of coachStreams) sendCoach(r);
      for (const c of conns) c.ws.terminate();
      res.writeHead(204).end();
    } else {
      res.writeHead(404).end();
    }
  });
  const wss = new WebSocketServer({ server: http, path: "/json" });
  wss.on("connection", (ws) => {
    const c: Conn = { ws, listens: new Set() };
    conns.add(c);
    const stream = new JsonStream();
    ws.on("message", (data) => {
      for (const msg of stream.push(data.toString())) if (isRecord(msg)) handle(c, msg);
    });
    ws.on("close", () => conns.delete(c));
  });

  return new Promise((resolve) => {
    http.listen(port, "127.0.0.1", () => {
      const address = http.address();
      resolve({
        port: typeof address === "object" && address ? address.port : port,
        calls,
        close: () =>
          new Promise((done) => {
            if (tuner) clearInterval(tuner);
            for (const c of conns) c.ws.terminate();
            for (const r of coachStreams) r.end();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}

if (process.argv[1] && process.argv[1].endsWith("server.ts")) {
  const port = Number(process.env.FAKE_ENGINE_PORT ?? 7700);
  void startFakeEngine(port).then((e) => console.log(`fake guitarix engine on ws://127.0.0.1:${e.port}/json`));
}
