/** Parameter metadata from the engine's `parameterlist` reply. */
export type ParamKind = "Bool" | "Int" | "Float" | "Enum" | "FloatEnum" | "String" | "JConv" | "Osc" | "Seq";

export interface EnumOption {
  id: string;
  label: string;
}

export interface ParamInfo {
  id: string;
  name: string;
  group: string;
  kind: ParamKind;
  value: unknown;
  lower?: number;
  upper?: number;
  step?: number;
  options?: EnumOption[];
  /** `d_flags` bit 1: shown on a log scale; `step` is then a ratio, not an increment. */
  logScale: boolean;
  /** `do_not_save`: a value the engine reports (a meter), not a setting. */
  readOnly: boolean;
}

const KINDS: ReadonlySet<string> = new Set(["Bool", "Int", "Float", "Enum", "FloatEnum", "String", "JConv", "Osc", "Seq"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isKind(v: unknown): v is ParamKind {
  return typeof v === "string" && KINDS.has(v);
}

function num(v: unknown): number | undefined {
  return typeof v === "number" ? v : undefined;
}

/**
 * The reply is a flat array of [kind, body, kind, body, ...]. Enum bodies wrap the
 * numeric parameter (`IntParameter` / `FloatParameter`) and add `value_names`, a flat
 * [id, label, id, label, ...] list; the enum's value is an index into it.
 */
export function parseParameterList(result: unknown): Map<string, ParamInfo> {
  if (!Array.isArray(result) || result.length % 2 !== 0) {
    throw new Error(`parameterlist: expected [kind, body, ...], got ${JSON.stringify(result).slice(0, 120)}`);
  }
  const out = new Map<string, ParamInfo>();
  for (let i = 0; i < result.length; i += 2) {
    const kind: unknown = result[i];
    const body: unknown = result[i + 1];
    if (!isKind(kind) || !isRecord(body)) {
      throw new Error(`parameterlist: bad entry at ${i}: ${JSON.stringify([kind, body]).slice(0, 120)}`);
    }
    const inner = isRecord(body.IntParameter) ? body.IntParameter : isRecord(body.FloatParameter) ? body.FloatParameter : body;
    const p = inner.Parameter;
    if (!isRecord(p) || typeof p.id !== "string") {
      throw new Error(`parameterlist: entry at ${i} has no Parameter.id`);
    }
    const info: ParamInfo = {
      id: p.id,
      name: typeof p.name === "string" ? p.name : p.id,
      group: typeof p.group === "string" ? p.group : "",
      kind,
      value: inner.value,
      lower: num(inner.lower),
      upper: num(inner.upper),
      step: num(inner.step),
      logScale: (Number(p.d_flags) & 1) === 1,
      readOnly: Boolean(p.do_not_save),
    };
    if (Array.isArray(body.value_names)) {
      const names = body.value_names;
      const options: EnumOption[] = [];
      for (let j = 0; j + 1 < names.length; j += 2) {
        options.push({ id: String(names[j]), label: String(names[j + 1]) });
      }
      info.options = options;
    }
    out.set(info.id, info);
  }
  return out;
}

/** `pluginlist` reply: [{id, name, ...}, ...] -> id -> display name. */
export function parsePluginList(result: unknown): Map<string, string> {
  if (!Array.isArray(result)) throw new Error("pluginlist: expected an array");
  const out = new Map<string, string>();
  for (const entry of result) {
    if (isRecord(entry) && typeof entry.id === "string") {
      const name = typeof entry.name === "string" && entry.name !== "" ? entry.name : entry.id;
      out.set(entry.id, name);
    }
  }
  return out;
}

/** Rack bookkeeping and the on/off switch, shown elsewhere or not at all. */
const NOT_CONTROLS = new Set(["on_off", "position", "pp", "s_h"]);
const CONTROL_KINDS: ReadonlySet<ParamKind> = new Set(["Float", "Int", "Enum", "FloatEnum", "Bool"]);

/** The settings a rack unit's panel shows, in the engine's order. */
export function effectControls(params: ReadonlyMap<string, ParamInfo>, unit: string): ParamInfo[] {
  const prefix = `${unit}.`;
  const out: ParamInfo[] = [];
  for (const p of params.values()) {
    if (!p.id.startsWith(prefix)) continue;
    const suffix = p.id.slice(prefix.length);
    if (NOT_CONTROLS.has(suffix) || p.readOnly || p.name === "" || !CONTROL_KINDS.has(p.kind)) continue;
    out.push(p);
  }
  return out;
}
