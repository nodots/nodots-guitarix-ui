import type { ParamKind } from "./params";

export interface ControlSpec {
  id: string;
  label: string;
  kind: ParamKind;
}

/** The amp head: model selectors, their on/off switches, and the main knobs. */
export const AMP_SELECTS: readonly (ControlSpec & { toggle?: string })[] = [
  { id: "tube.select", label: "Amp", kind: "Enum" },
  { id: "pre.select", label: "Preamp", kind: "Enum", toggle: "pre.on_off" },
  { id: "amp.tonestack.select", label: "Tonestack", kind: "Enum" },
  { id: "cab.select", label: "Cabinet", kind: "Enum", toggle: "cab.on_off" },
];

export const AMP_KNOBS: readonly ControlSpec[] = [
  { id: "amp2.stage1.Pregain", label: "Pregain", kind: "Float" },
  { id: "amp2.stage2.gain1", label: "Drive", kind: "Float" },
  { id: "amp.tonestack.Bass", label: "Bass", kind: "Float" },
  { id: "amp.tonestack.Middle", label: "Middle", kind: "Float" },
  { id: "amp.tonestack.Treble", label: "Treble", kind: "Float" },
];

export const MASTER_ID = "amp.out_master";

/**
 * Upper end of the master slider, in dB. The engine allows +4 dB; at -2 dB the
 * output already peaked at 1.84 (above full scale) on 2026-11-28.
 */
export const MASTER_MAX_DB = -6;

/**
 * Meter ids polled with `get_updates`. They must be float parameters: Guitarix
 * 0.46.0 segfaults on a non-float id there (jsonrpc.cpp, get_updates).
 */
export const METER_IDS = ["maxlevel.left", "maxlevel.right"] as const;

export const AMP_CONTROLS: readonly ControlSpec[] = [
  ...AMP_SELECTS,
  ...AMP_SELECTS.flatMap((s) => (s.toggle ? [{ id: s.toggle, label: `${s.label} on`, kind: "Bool" as const }] : [])),
  ...AMP_KNOBS,
  { id: MASTER_ID, label: "Master", kind: "Float" },
];
