// @vitest-environment node
import WebSocket from "ws";
import { GxClient, type SocketLike } from "../rpc/GxClient";
import { EngineStore, type EngineSnapshot } from "./EngineStore";
import { startFakeEngine, type FakeEngine } from "../../test/fake-engine/server";
import { MASTER_MAX_DB } from "../model/controls";

function nodeSocket(url: string): SocketLike {
  const ws = new WebSocket(url);
  const s: SocketLike = { onopen: null, onclose: null, onmessage: null, send: (d) => ws.send(d), close: () => ws.close() };
  ws.on("open", () => s.onopen?.());
  ws.on("close", () => s.onclose?.());
  ws.on("message", (d) => s.onmessage?.({ data: d.toString() }));
  return s;
}

function until(store: EngineStore, pred: (s: EngineSnapshot) => boolean, ms = 3000): Promise<EngineSnapshot> {
  return new Promise((resolve, reject) => {
    const check = () => {
      const s = store.getSnapshot();
      if (pred(s)) {
        off();
        clearTimeout(t);
        resolve(s);
      }
    };
    const off = store.subscribe(check);
    const t = setTimeout(() => {
      off();
      reject(new Error(`timed out; last snapshot error=${store.getSnapshot().error}`));
    }, ms);
    check();
  });
}

describe("EngineStore against the fake engine", () => {
  let engine: FakeEngine;
  let store: EngineStore;
  beforeEach(async () => {
    engine = await startFakeEngine(0);
    store = new EngineStore(new GxClient(`ws://127.0.0.1:${engine.port}/json`, nodeSocket, { reconnectMs: 60_000 }));
    store.start();
  });
  afterEach(async () => {
    store.stop();
    await engine.close();
  });

  it("loads version, current preset, its bank's presets, rack and control values", async () => {
    const s = await until(store, (s) => s.rack.length > 0 && (s.presets.Musiclab?.length ?? 0) > 0);
    expect(s.version).toBe("0.46.0");
    expect(s.current).toEqual({ bank: "Musiclab", preset: "Clean - House of the Rising Sun" });
    expect(s.presets.Musiclab).toContain("Acoustic - Angie");
    expect(s.rack).toEqual(["ampstack", "chorus_mono", "highbooster", "distortion2", "graphiceq", "eq"]);
    expect(s.values["cab.select"]).toBe(0);
    expect(s.values["chorus_mono.on_off"]).toBeDefined();
    expect(s.runState).toBe("running");
    expect(s.values["chorus_mono.freq"]).toEqual(expect.any(Number));
    expect(s.values["distortion2.Hfreq"]).toEqual(expect.any(Number));
    expect(s.values).not.toHaveProperty("graphiceq.v1");
  });

  it("polls float meters and shows their levels", async () => {
    const s = await until(store, (s) => s.meters.left > 0);
    expect(s.meters).toEqual({ left: 0.25, right: 0.25 });
    const updates = engine.calls.filter((c) => c.method === "get_updates");
    expect(updates[0]?.params).toEqual(["maxlevel.left", "maxlevel.right"]);
  });

  it("clamps master volume to MASTER_MAX_DB", async () => {
    await until(store, (s) => s.params.size > 0);
    store.setParam("amp.out_master", 4);
    expect(store.getSnapshot().values["amp.out_master"]).toBe(MASTER_MAX_DB);
    await vi.waitFor(() => {
      expect(engine.calls.filter((c) => c.method === "set").at(-1)?.params).toEqual(["amp.out_master", MASTER_MAX_DB]);
    });
  });

  it("follows a preset change", async () => {
    await until(store, (s) => s.rack.length > 0);
    store.loadPreset("Musiclab", "Acoustic - Angie");
    const s = await until(store, (s) => s.current.preset === "Acoustic - Angie");
    expect(s.current.bank).toBe("Musiclab");
  });

  it("lists banks with their read-only flag", async () => {
    const s = await until(store, (s) => s.banks.length > 0);
    expect(s.banks).toEqual([
      { name: "Scratchpad", mutable: true },
      { name: "Musiclab", mutable: false },
    ]);
    expect(store.canSaveCurrent()).toBe(false);
  });

  it("saves as a new preset in a new bank and makes it current", async () => {
    await until(store, (s) => s.rack.length > 0);
    store.savePresetAs("My Rig", "Clean test");
    const s = await until(store, (s) => s.current.preset === "Clean test" && s.banks.some((b) => b.name === "My Rig"));
    expect(s.current.bank).toBe("My Rig");
    await until(store, (s) => (s.presets["My Rig"] ?? []).includes("Clean test"));
    expect(store.canSaveCurrent()).toBe(true);
    store.saveCurrent();
    await vi.waitFor(() => expect(engine.calls.at(-1)).toEqual({ method: "save_current", params: [] }));
  });

  it("refuses to save over a factory preset", async () => {
    await until(store, (s) => s.rack.length > 0);
    expect(() => store.saveCurrent()).toThrow(/read-only/);
    expect(() => store.savePresetAs("Musiclab", "x")).toThrow(/read-only/);
  });

  it("shows engine errors", async () => {
    await until(store, (s) => s.rack.length > 0);
    // bypass the store's guard to make the engine itself refuse
    (store as unknown as { client: { notify(m: string, p: unknown[]): void } }).client.notify("save_current", []);
    const s = await until(store, (s) => s.engineMessage !== null);
    expect(s.engineMessage).toBe("save_current: bank is immutable");
  });

  it("shows tuner readings while the tuner is on", async () => {
    await until(store, (s) => s.params.size > 0);
    store.setTuner(true);
    const s = await until(store, (s) => (s.tuner?.hz ?? 0) > 0);
    expect(s.tuner).toEqual({ on: true, hz: 110.37, semitones: -23.94 });
    store.setTuner(false);
    expect(store.getSnapshot().tuner).toBeNull();
  });
});
