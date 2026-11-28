import { GxClient, type SocketLike } from "./GxClient";

class FakeSocket implements SocketLike {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  closed = false;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.onclose?.();
  }
  open() {
    this.onopen?.();
  }
  deliver(text: string) {
    this.onmessage?.({ data: text });
  }
  lastRequest(): { method: string; params: unknown[]; id?: string } {
    const raw = this.sent.at(-1);
    if (raw === undefined) throw new Error("nothing sent");
    // test helper: the client always sends JSON-RPC request objects
    return JSON.parse(raw) as { method: string; params: unknown[]; id?: string };
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const client = new GxClient("ws://test/json", () => {
    const s = new FakeSocket();
    sockets.push(s);
    return s;
  }, { reconnectMs: 10 });
  client.connect();
  const sock = sockets[0]!;
  sock.open();
  return { client, sock, sockets };
}

describe("GxClient", () => {
  it("sends requests without a trailing newline and resolves by string id", async () => {
    const { client, sock } = setup();
    const p = client.call("getversion");
    const req = sock.lastRequest();
    expect(sock.sent.at(-1)!.endsWith("}")).toBe(true);
    expect(req).toMatchObject({ jsonrpc: "2.0", method: "getversion", params: [] });
    // Guitarix echoes a numeric id back as a string
    sock.deliver(`{"jsonrpc": "2.0","id": "${req.id}","result": [1,1,"0.46.0"]}`);
    await expect(p).resolves.toEqual([1, 1, "0.46.0"]);
  });

  it("reports an id-null error without touching pending calls", async () => {
    const { client, sock } = setup();
    const errors: string[] = [];
    client.onEngineError((m) => errors.push(m));
    const pending = client.call("getstate");
    const id = sock.lastRequest().id;
    // Verbatim from the engine on 2026-11-28, after the notification save_current on a factory bank.
    // Notifications can fail too, so an id-null error cannot be matched to a call.
    sock.deliver('{"jsonrpc": "2.0","id": null,"error": {"code": -32001,"message": "save_current: bank is immutable"}}\n');
    expect(errors).toEqual(["save_current: bank is immutable"]);
    sock.deliver(`{"jsonrpc":"2.0","id":"${id}","result":"running"}`);
    await expect(pending).resolves.toBe("running");
  });

  it("rejects a call the engine never answers", async () => {
    vi.useFakeTimers();
    try {
      const sockets: FakeSocket[] = [];
      const client = new GxClient("ws://test/json", () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      }, { callTimeoutMs: 5000 });
      client.connect();
      sockets[0]!.open();
      const p = client.call("presets", ["no such bank"]);
      const check = expect(p).rejects.toThrow(/presets: no reply within 5000 ms/);
      vi.advanceTimersByTime(5001);
      await check;
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses to call a procedure or notify a function", () => {
    const { client, sock } = setup();
    // save_current answers an id'd call with invalid JSON; bank_remove ignores a notification.
    expect(() => client.call("save_current")).toThrow(/procedure/);
    expect(() => client.notify("bank_remove", ["x"])).toThrow(/function/);
    expect(() => client.notify("no_such_method")).toThrow(/unknown/);
    expect(sock.sent).toEqual([]);
  });

  it("delivers notifications to subscribers", () => {
    const { client, sock } = setup();
    const seen: [string, unknown[]][] = [];
    client.onNotification((m, p) => seen.push([m, p]));
    sock.deliver('{"jsonrpc": "2.0","method": "set","params": ["amp.tonestack.Bass", 0.51]}');
    sock.deliver('{"jsonrpc":"2.0","method":"tuner_changed","params":[110.37,-23.94]}');
    expect(seen).toEqual([
      ["set", ["amp.tonestack.Bass", 0.51]],
      ["tuner_changed", [110.37, -23.94]],
    ]);
  });

  it("notify sends no id", () => {
    const { client, sock } = setup();
    client.notify("set", ["amp.out_master", -12]);
    expect(sock.lastRequest()).toEqual({ jsonrpc: "2.0", method: "set", params: ["amp.out_master", -12] });
  });

  it("rejects pending calls when the socket closes and reconnects", async () => {
    vi.useFakeTimers();
    try {
      const { client, sock, sockets } = setup();
      const statuses: string[] = [];
      client.onStatus((s) => statuses.push(s));
      const p = client.call("banks");
      sock.close();
      await expect(p).rejects.toThrow(/closed/);
      vi.advanceTimersByTime(20);
      expect(sockets).toHaveLength(2);
      sockets[1]!.open();
      expect(statuses).toEqual(["closed", "connecting", "open"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not send while disconnected", async () => {
    const sockets: FakeSocket[] = [];
    const client = new GxClient("ws://test/json", () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    });
    client.connect();
    await expect(client.call("banks")).rejects.toThrow(/not connected/);
    expect(sockets[0]!.sent).toEqual([]);
  });
});
