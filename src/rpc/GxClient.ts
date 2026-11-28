import { JsonStream } from "./jsonStream";
import { FUNCTIONS, PROCEDURES } from "./methods";

/** The subset of the browser WebSocket the client uses; tests supply a fake. */
export interface SocketLike {
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  send(data: string): void;
  close(): void;
}

export type ConnectionStatus = "connecting" | "open" | "closed";
export type NotificationHandler = (method: string, params: unknown[]) => void;

interface Pending {
  id: string;
  method: string;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * JSON-RPC 2.0 client for Guitarix's engine, over a WebSocket proxied to its TCP port.
 *
 * Engine quirks it handles (observed on 0.46.0):
 * - The reply `id` is a string even when the request's was a number.
 * - Errors raised while handling a message come back with `id: null`, for calls and
 *   notifications alike, so they cannot be matched to a call. They go to
 *   onEngineError; a call that gets no reply is rejected after callTimeoutMs.
 * - FUNCTION methods must be calls and PROCEDURE methods notifications (see methods.ts).
 * - Requests must not end with "\n" over the WebSocket: the engine parses each frame
 *   on its own and answers a stray newline with a parse error.
 */
export class GxClient {
  private socket: SocketLike | null = null;
  private status: ConnectionStatus = "closed";
  private pending: Pending[] = [];
  private nextId = 1;
  private stream = new JsonStream();
  private notificationHandlers = new Set<NotificationHandler>();
  private statusHandlers = new Set<(s: ConnectionStatus) => void>();
  private errorHandlers = new Set<(message: string) => void>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private readonly reconnectMs: number;
  private readonly callTimeoutMs: number;

  constructor(
    private readonly url: string,
    private readonly makeSocket: (url: string) => SocketLike = browserSocket,
    options: { reconnectMs?: number; callTimeoutMs?: number } = {},
  ) {
    this.reconnectMs = options.reconnectMs ?? 1000;
    this.callTimeoutMs = options.callTimeoutMs ?? 10_000;
  }

  connect(): void {
    this.stopped = false;
    this.setStatus("connecting");
    this.stream = new JsonStream();
    const socket = this.makeSocket(this.url);
    this.socket = socket;
    socket.onopen = () => this.setStatus("open");
    socket.onmessage = (ev) => this.receive(ev.data);
    socket.onclose = () => this.handleClose(socket);
  }

  close(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.socket?.close();
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  call(method: string, params: unknown[] = []): Promise<unknown> {
    if (!FUNCTIONS.has(method)) {
      throw new Error(PROCEDURES.has(method) ? `${method} is a procedure: use notify()` : `unknown engine method ${method}`);
    }
    if (this.status !== "open" || !this.socket) {
      return Promise.reject(new Error(`Guitarix engine not connected (calling ${method})`));
    }
    const id = String(this.nextId++);
    const socket = this.socket;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = this.pending.filter((p) => p.id !== id);
        reject(new Error(`${method}: no reply within ${this.callTimeoutMs} ms`));
      }, this.callTimeoutMs);
      this.pending.push({ id, method, resolve, reject, timer });
      socket.send(JSON.stringify({ jsonrpc: "2.0", method, params, id }));
    });
  }

  notify(method: string, params: unknown[] = []): void {
    if (!PROCEDURES.has(method)) {
      throw new Error(FUNCTIONS.has(method) ? `${method} is a function: use call()` : `unknown engine method ${method}`);
    }
    if (this.status !== "open" || !this.socket) return;
    this.socket.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
  }

  onNotification(handler: NotificationHandler): () => void {
    this.notificationHandlers.add(handler);
    return () => this.notificationHandlers.delete(handler);
  }

  onEngineError(handler: (message: string) => void): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  onStatus(handler: (s: ConnectionStatus) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private setStatus(s: ConnectionStatus) {
    this.status = s;
    for (const h of this.statusHandlers) h(s);
  }

  private handleClose(socket: SocketLike) {
    if (socket !== this.socket) return;
    this.socket = null;
    const pending = this.pending;
    this.pending = [];
    for (const p of pending) clearTimeout(p.timer);
    for (const p of pending) p.reject(new Error(`Guitarix connection closed before ${p.method} returned`));
    this.setStatus("closed");
    if (!this.stopped) {
      this.reconnectTimer = setTimeout(() => this.connect(), this.reconnectMs);
    }
  }

  private receive(data: unknown) {
    if (typeof data !== "string") {
      throw new Error(`Guitarix sent a non-text frame (${Object.prototype.toString.call(data)})`);
    }
    for (const msg of this.stream.push(data)) this.dispatch(msg);
  }

  private dispatch(msg: unknown) {
    if (!isRecord(msg)) throw new Error(`Guitarix sent a non-object message: ${JSON.stringify(msg)}`);
    if (typeof msg.method === "string") {
      const params = Array.isArray(msg.params) ? msg.params : [];
      for (const h of this.notificationHandlers) h(msg.method, params);
      return;
    }
    if (msg.id === null || msg.id === undefined) {
      const err = isRecord(msg.error) ? msg.error : {};
      const message = typeof err.message === "string" ? err.message : JSON.stringify(msg).slice(0, 200);
      console.error("guitarix engine error:", message);
      for (const h of this.errorHandlers) h(message);
      return;
    }
    const id = String(msg.id);
    const index = this.pending.findIndex((p) => p.id === id);
    const target = this.pending[index];
    if (index < 0 || !target) {
      throw new Error(`Guitarix reply matches no pending call: ${JSON.stringify(msg).slice(0, 200)}`);
    }
    this.pending.splice(index, 1);
    clearTimeout(target.timer);
    if (isRecord(msg.error)) {
      const message = typeof msg.error.message === "string" ? msg.error.message : JSON.stringify(msg.error);
      target.reject(new Error(message));
    } else {
      target.resolve(msg.result);
    }
  }
}

/** Adapts the browser WebSocket to SocketLike. */
export function browserSocket(url: string): SocketLike {
  const ws = new WebSocket(url);
  const s: SocketLike = {
    onopen: null,
    onclose: null,
    onmessage: null,
    send: (data) => ws.send(data),
    close: () => ws.close(),
  };
  ws.onopen = () => s.onopen?.();
  ws.onclose = () => s.onclose?.();
  ws.onmessage = (ev) => s.onmessage?.({ data: ev.data });
  return s;
}

export function engineUrl(location: { protocol: string; host: string }): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${location.host}/json`;
}
