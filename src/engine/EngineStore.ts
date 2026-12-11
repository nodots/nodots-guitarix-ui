import { GxClient, type ConnectionStatus } from "../rpc/GxClient";
import { effectControls, parseParameterList, parsePluginList, type ParamInfo } from "../model/params";
import { AMP_CONTROLS, MASTER_ID, MASTER_MAX_DB, METER_IDS } from "../model/controls";

export type EngineRunState = "running" | "bypassed" | "stopped";

/** A preset bank; factory banks (`mutable: 0` from the engine) are read-only. */
export interface BankInfo {
  name: string;
  mutable: boolean;
}

/** An effect that can be added to a rack (from `sys.visible_*_plugins`). */
export interface AvailableEffect {
  id: string;
  name: string;
  category: string;
}

/** The amp head: first in the mono rack, not moved or removed from the UI. */
export const AMP_UNIT = "ampstack";

export interface EngineSnapshot {
  status: ConnectionStatus;
  version: string | null;
  error: string | null;
  params: ReadonlyMap<string, ParamInfo>;
  values: Readonly<Record<string, unknown>>;
  pluginNames: ReadonlyMap<string, string>;
  banks: readonly BankInfo[];
  /** Last error the engine reported (id-null errors), until dismissed. */
  engineMessage: string | null;
  presets: Readonly<Record<string, readonly string[]>>;
  current: { bank: string; preset: string };
  runState: EngineRunState | null;
  /** Mono rack order (the guitar chain, amp first). */
  rack: readonly string[];
  /** Stereo rack order (after the amp, e.g. reverbs). */
  stereoRack: readonly string[];
  available: { mono: readonly AvailableEffect[]; stereo: readonly AvailableEffect[] };
  tuner: { on: boolean; hz: number; semitones: number } | null;
  meters: { left: number; right: number };
}

const EMPTY: EngineSnapshot = {
  status: "closed",
  version: null,
  error: null,
  params: new Map(),
  values: {},
  pluginNames: new Map(),
  banks: [],
  engineMessage: null,
  presets: {},
  current: { bank: "", preset: "" },
  runState: null,
  rack: [],
  stereoRack: [],
  available: { mono: [], stereo: [] },
  tuner: null,
  meters: { left: 0, right: 0 },
};

// Guitarix 0.46.0 sends rack_units_changed to "logger" listeners (send_rack_changed uses f_log_message).
const LISTEN = ["preset", "state", "param", "freq", "presetlist_changed", "units_changed", "logger"];
const METER_POLL_MS = 100;
const TUNER_ON = "tuner.on_off";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isRunState(v: unknown): v is EngineRunState {
  return v === "running" || v === "bypassed" || v === "stopped";
}

function strings(v: unknown, what: string): string[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) {
    throw new Error(`${what}: expected a list of names, got ${JSON.stringify(v).slice(0, 120)}`);
  }
  return v;
}

/** Holds what the UI shows and turns UI actions into engine calls. */
export class EngineStore {
  private snap: EngineSnapshot = EMPTY;
  private listeners = new Set<() => void>();
  private meterTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly client: GxClient) {
    client.onStatus((status) => {
      this.update({ status });
      if (status === "open") void this.load();
      else this.stopMeters();
    });
    client.onNotification((method, params) => this.onNotification(method, params));
    client.onEngineError((engineMessage) => this.update({ engineMessage }));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): EngineSnapshot => this.snap;

  start(): void {
    this.client.connect();
  }

  stop(): void {
    this.stopMeters();
    this.client.close();
  }

  setParam(id: string, value: number): void {
    const info = this.snap.params.get(id);
    if (!info) throw new Error(`unknown parameter ${id}`);
    let v = value;
    if (info.lower !== undefined) v = Math.max(info.lower, v);
    if (info.upper !== undefined) v = Math.min(info.upper, v);
    if (id === MASTER_ID) v = Math.min(MASTER_MAX_DB, v);
    this.client.notify("set", [id, v]);
    this.update({ values: { ...this.snap.values, [id]: v } });
  }

  loadPreset(bank: string, preset: string): void {
    this.client.notify("setpreset", [bank, preset]);
  }

  async showBank(bank: string): Promise<void> {
    if (this.snap.presets[bank]) return;
    const list = strings(await this.client.call("presets", [bank]), `presets ${bank}`);
    this.update({ presets: { ...this.snap.presets, [bank]: list } });
  }

  canSaveCurrent(): boolean {
    const { current, banks } = this.snap;
    return current.preset !== "" && banks.some((b) => b.name === current.bank && b.mutable);
  }

  /** Overwrites the current preset with the current settings. */
  saveCurrent(): void {
    if (!this.canSaveCurrent()) {
      throw new Error(`${this.snap.current.bank} is read-only: save the preset to another bank`);
    }
    this.client.notify("save_current", []);
  }

  /** Saves the current settings as `preset` in `bank`, creating the bank if needed. */
  savePresetAs(bank: string, preset: string): void {
    const name = preset.trim();
    const bankName = bank.trim();
    if (!name || !bankName) throw new Error("bank and preset names must not be empty");
    if (this.snap.banks.some((b) => b.name === bankName && !b.mutable)) {
      throw new Error(`${bankName} is read-only: save the preset to another bank`);
    }
    this.client.notify("save_preset", [bankName, name]);
    void this.refreshBanks().catch((e: unknown) => this.fail(e));
  }

  dismissMessage(): void {
    this.update({ engineMessage: null });
  }

  /** Adds an effect at the end of its rack. The engine adds it switched off. */
  addUnit(id: string, stereo: boolean): void {
    this.client.notify("insert_rack_unit", [id, "", stereo ? 1 : 0]);
    this.setRack(stereo, [...this.rackOf(stereo).filter((u) => u !== id), id]);
    this.refreshSoon();
  }

  /** Moves an effect one place up (-1) or down (1). The amp stays first. */
  moveUnit(id: string, stereo: boolean, direction: -1 | 1): void {
    if (id === AMP_UNIT) throw new Error("The amp stays first in the rack");
    const rack = [...this.rackOf(stereo)];
    const from = rack.indexOf(id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= rack.length) return;
    if (rack[to] === AMP_UNIT) throw new Error("Effects can't move above the amp");
    rack.splice(from, 1);
    rack.splice(to, 0, id);
    this.client.notify("insert_rack_unit", [id, rack[to + 1] ?? "", stereo ? 1 : 0]);
    this.setRack(stereo, rack);
  }

  removeUnit(id: string, stereo: boolean): void {
    if (id === AMP_UNIT) throw new Error("The amp can't be removed");
    this.client.notify("remove_rack_unit", [id, stereo ? 1 : 0]);
    this.setRack(stereo, this.rackOf(stereo).filter((u) => u !== id));
    this.refreshSoon();
  }

  private rackOf(stereo: boolean): readonly string[] {
    return stereo ? this.snap.stereoRack : this.snap.rack;
  }

  private setRack(stereo: boolean, order: string[]) {
    this.update(stereo ? { stereoRack: order } : { rack: order });
  }

  private refreshSoon() {
    void this.refreshPreset().catch((e: unknown) => this.fail(e));
  }

  setRunState(state: EngineRunState): void {
    this.client.notify("setstate", [state]);
    this.update({ runState: state });
  }

  setTuner(on: boolean): void {
    this.client.notify("switch_tuner", [on ? 1 : 0]);
    this.update({ tuner: on ? { on: true, hz: 0, semitones: 0 } : null });
  }

  /**
   * The engine broadcasts tuner.on_off to every "param" listener when any client
   * switches the tuner (switch_tuner), so a tuner switched by voice shows here too.
   */
  private followTuner(v: unknown) {
    const on = Boolean(Number(v));
    if (on && !this.snap.tuner) this.update({ tuner: { on: true, hz: 0, semitones: 0 } });
    else if (!on && this.snap.tuner) this.update({ tuner: null });
  }

  private update(patch: Partial<EngineSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l();
  }

  private fail(err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("guitarix:", message);
    this.update({ error: message });
  }

  private async load() {
    try {
      this.client.notify("listen", LISTEN);
      const [version, paramList, pluginList, banks, current, runState] = await Promise.all([
        this.client.call("getversion"),
        this.client.call("parameterlist"),
        this.client.call("pluginlist"),
        this.client.call("banks"),
        this.client.call("get", ["system.current_bank", "system.current_preset"]),
        this.client.call("getstate"),
      ]);
      const params = parseParameterList(paramList);
      this.update({
        version: Array.isArray(version) ? String(version[2]) : null,
        params,
        pluginNames: parsePluginList(pluginList),
        banks: this.readBanks(banks),
        current: this.readCurrent(current),
        runState: isRunState(runState) ? runState : null,
        error: null,
      });
      await this.refreshPreset();
      await this.showBank(this.snap.current.bank);
      const tuner = await this.client.call("get", [TUNER_ON]);
      if (!isRecord(tuner)) throw new Error(`get ${TUNER_ON}: unexpected reply ${JSON.stringify(tuner)}`);
      this.followTuner(tuner[TUNER_ON]);
      this.startMeters();
    } catch (err) {
      this.fail(err);
    }
  }

  private readBanks(v: unknown): BankInfo[] {
    if (!Array.isArray(v)) throw new Error(`banks: unexpected reply ${JSON.stringify(v).slice(0, 120)}`);
    return v.flatMap((b) => (isRecord(b) && typeof b.name === "string" ? [{ name: b.name, mutable: Boolean(b.mutable) }] : []));
  }

  /** Banks, their preset lists and the current preset, after a save or a presetlist change. */
  private async refreshBanks() {
    const [banks, current] = await Promise.all([
      this.client.call("banks"),
      this.client.call("get", ["system.current_bank", "system.current_preset"]),
    ]);
    this.update({ banks: this.readBanks(banks), presets: {}, current: this.readCurrent(current) });
    await this.showBank(this.snap.current.bank);
  }

  private readCurrent(v: unknown): { bank: string; preset: string } {
    if (!isRecord(v)) throw new Error(`current preset: unexpected reply ${JSON.stringify(v)}`);
    return { bank: String(v["system.current_bank"] ?? ""), preset: String(v["system.current_preset"] ?? "") };
  }

  /** Rack orders, addable effects and the values the UI shows; all change when a preset loads. */
  private async refreshPreset() {
    const [mono, stereo, visible] = await Promise.all([
      this.client.call("get_rack_unit_order", [0]),
      this.client.call("get_rack_unit_order", [1]),
      this.client.call("get", ["sys.visible_mono_plugins", "sys.visible_stereo_plugins"]),
    ]);
    const rack = strings(mono, "rack order");
    const stereoRack = strings(stereo, "stereo rack order");
    if (!isRecord(visible)) throw new Error("get sys.visible_*_plugins: unexpected reply");
    const available = {
      mono: this.readAvailable(visible["sys.visible_mono_plugins"], rack),
      stereo: this.readAvailable(visible["sys.visible_stereo_plugins"], stereoRack),
    };
    const units = [...rack, ...stereoRack];
    const effectIds = units.flatMap((u) => effectControls(this.snap.params, u).map((p) => p.id));
    const ids = [
      ...AMP_CONTROLS.map((c) => c.id),
      ...units.map((u) => `${u}.on_off`),
      ...units.map((u) => `${u}.pp`),
      ...effectIds,
    ].filter((id) => this.snap.params.has(id));
    const values = await this.client.call("get", ids);
    if (!isRecord(values)) throw new Error("get: unexpected reply");
    this.update({ rack, stereoRack, available, values: { ...this.snap.values, ...this.normalizeAll(values) } });
  }

  /**
   * Enum values arrive as the option id from `get` ("6C16", "4x12" on 0.46.0) and as
   * whatever the sender sent in `set` notifications. The UI keeps the option index.
   */
  private normalize(id: string, v: unknown): unknown {
    const options = this.snap.params.get(id)?.options;
    if (!options || typeof v !== "string") return v;
    const index = options.findIndex((o) => o.id === v);
    if (index < 0) {
      console.error(`guitarix: ${id} = ${JSON.stringify(v)} is not one of its options`);
      return v;
    }
    return index;
  }

  private normalizeAll(values: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [id, v] of Object.entries(values)) out[id] = this.normalize(id, v);
    return out;
  }

  private readAvailable(list: unknown, rack: readonly string[]): AvailableEffect[] {
    if (!Array.isArray(list)) return [];
    const inRack = new Set(rack);
    return list.flatMap((p) =>
      isRecord(p) && typeof p.id === "string" && !inRack.has(p.id) && p.id !== AMP_UNIT
        ? [{ id: p.id, name: typeof p.name === "string" && p.name ? p.name : p.id, category: typeof p.category === "string" ? p.category : "" }]
        : [],
    );
  }

  private onNotification(method: string, params: unknown[]) {
    switch (method) {
      case "set": {
        const values: Record<string, unknown> = { ...this.snap.values };
        let meters = this.snap.meters;
        let tunerSet = false;
        for (let i = 0; i + 1 < params.length; i += 2) {
          const id = String(params[i]);
          const v = params[i + 1];
          if (id === TUNER_ON) tunerSet = true;
          if (id === "maxlevel.left" && typeof v === "number") meters = { ...meters, left: v };
          else if (id === "maxlevel.right" && typeof v === "number") meters = { ...meters, right: v };
          else values[id] = this.normalize(id, v);
        }
        this.update({ values, meters });
        if (tunerSet) this.followTuner(values[TUNER_ON]);
        return;
      }
      case "preset_changed":
        this.update({ current: { bank: String(params[0] ?? ""), preset: String(params[1] ?? "") } });
        void this.refreshPreset().catch((e: unknown) => this.fail(e));
        void this.showBank(String(params[0] ?? "")).catch((e: unknown) => this.fail(e));
        return;
      case "state_changed":
        if (isRunState(params[0])) this.update({ runState: params[0] });
        return;
      case "tuner_changed":
        if (this.snap.tuner && typeof params[0] === "number" && typeof params[1] === "number") {
          this.update({ tuner: { on: true, hz: params[0], semitones: params[1] } });
        }
        return;
      case "rack_units_changed": {
        // params: [[stereo, unit, unit, ...]]
        const msg = params[0];
        if (Array.isArray(msg) && msg.length > 0) {
          this.setRack(Boolean(msg[0]), msg.slice(1).map(String));
        }
        this.refreshSoon();
        return;
      }
      case "presetlist_changed":
        void this.refreshBanks().catch((e: unknown) => this.fail(e));
        return;
    }
  }

  private startMeters() {
    this.stopMeters();
    this.meterTimer = setInterval(() => this.client.notify("get_updates", [...METER_IDS]), METER_POLL_MS);
  }

  private stopMeters() {
    if (this.meterTimer) clearInterval(this.meterTimer);
    this.meterTimer = null;
  }
}
