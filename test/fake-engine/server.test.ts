// @vitest-environment node
import WebSocket from "ws";
import { GxClient, type SocketLike } from "../../src/rpc/GxClient";
import { startFakeEngine, type FakeEngine } from "./server";

function nodeSocket(url: string): SocketLike {
  const ws = new WebSocket(url);
  const s: SocketLike = {
    onopen: null,
    onclose: null,
    onmessage: null,
    send: (d) => ws.send(d),
    close: () => ws.close(),
  };
  ws.on("open", () => s.onopen?.());
  ws.on("close", () => s.onclose?.());
  ws.on("message", (d) => s.onmessage?.({ data: d.toString() }));
  return s;
}

async function open(engine: FakeEngine): Promise<GxClient> {
  const c = new GxClient(`ws://127.0.0.1:${engine.port}/json`, nodeSocket, { reconnectMs: 60_000, callTimeoutMs: 300 });
  await new Promise<void>((resolve) => {
    const off = c.onStatus((s) => {
      if (s === "open") {
        off();
        resolve();
      }
    });
    c.connect();
  });
  return c;
}

describe("fake engine with the real client", () => {
  let engine: FakeEngine;
  beforeEach(async () => {
    engine = await startFakeEngine(0);
  });
  afterEach(async () => {
    await engine.close();
  });

  it("answers recorded calls", async () => {
    const c = await open(engine);
    await expect(c.call("getversion")).resolves.toEqual([1, 1, "0.46.0"]);
    await expect(c.call("get", ["system.current_bank", "system.current_preset"])).resolves.toEqual({
      "system.current_bank": "Musiclab",
      "system.current_preset": "Clean - House of the Rising Sun",
    });
    const errors: string[] = [];
    c.onEngineError((m) => errors.push(m));
    await expect(c.call("presets")).rejects.toThrow(/presets: no reply within 300 ms/);
    expect(errors).toEqual(["presets: Invalid param -- wrong argument count"]);
    c.close();
  });

  it("sends set to other listeners, not the sender", async () => {
    const a = await open(engine);
    const b = await open(engine);
    const seenA: unknown[] = [];
    const seenB: unknown[] = [];
    a.onNotification((m, p) => seenA.push([m, p]));
    b.onNotification((m, p) => seenB.push([m, p]));
    a.notify("listen", ["param"]);
    b.notify("listen", ["param"]);
    await a.call("getstate");
    await b.call("getstate");
    a.notify("set", ["amp.tonestack.Bass", 0.7]);
    await expect(b.call("get", ["amp.tonestack.Bass"])).resolves.toEqual({ "amp.tonestack.Bass": 0.7 });
    expect(seenB).toEqual([["set", ["amp.tonestack.Bass", 0.7]]]);
    expect(seenA).toEqual([]);
    a.close();
    b.close();
  });

  it("broadcasts tuner.on_off to every param listener on switch_tuner, the sender too, like the real engine", async () => {
    // Recorded on the office-media Pi's engine on 2026-12-11.
    const a = await open(engine);
    const b = await open(engine);
    const seenA: unknown[] = [];
    const seenB: unknown[] = [];
    a.onNotification((m, p) => m === "set" && seenA.push(p));
    b.onNotification((m, p) => m === "set" && seenB.push(p));
    a.notify("listen", ["param"]);
    b.notify("listen", ["param"]);
    await a.call("getstate");
    await b.call("getstate");
    a.notify("switch_tuner", [1]);
    await expect(b.call("get", ["tuner.on_off"])).resolves.toEqual({ "tuner.on_off": 1 });
    a.notify("switch_tuner", [0]);
    await expect(a.call("get", ["tuner.on_off"])).resolves.toEqual({ "tuner.on_off": 0 });
    await b.call("getstate");
    expect(seenA).toEqual([["tuner.on_off", 1], ["tuner.on_off", 0]]);
    expect(seenB).toEqual([["tuner.on_off", 1], ["tuner.on_off", 0]]);
    a.close();
    b.close();
  });

  it("drops the connection on a non-float get_updates id, like the real engine", async () => {
    const c = await open(engine);
    const closed = new Promise<void>((resolve) => c.onStatus((s) => s === "closed" && resolve()));
    c.notify("get_updates", ["gx_outputlevel.on_off"]);
    await closed;
    c.close();
  });
});
