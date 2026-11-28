import { readFileSync } from "node:fs";
import { join } from "node:path";
import { effectControls, parseParameterList, parsePluginList } from "./params";
import { noteFromSemitones } from "./notes";
import { METER_IDS, MASTER_MAX_DB, AMP_CONTROLS } from "./controls";

const fixture: Record<string, { result?: unknown }> = JSON.parse(
  readFileSync(join(process.cwd(), "test/fixtures/engine-0.46.0.json"), "utf8"),
);

describe("parseParameterList (real engine 0.46.0 reply)", () => {
  const params = parseParameterList(fixture.parameterlist!.result);

  it("reads all 1609 parameters", () => {
    expect(params.size).toBe(1609);
  });

  it("reads a float with its range", () => {
    expect(params.get("amp.out_master")).toMatchObject({ kind: "Float", lower: -50, upper: 4, step: 0.1, name: "Level" });
  });

  it("reads an enum's options as id/label pairs", () => {
    const cab = params.get("cab.select");
    expect(cab?.kind).toBe("Enum");
    expect(cab?.options?.slice(0, 2)).toEqual([
      { id: "4x12", label: "4x12" },
      { id: "2x12", label: "2x12" },
    ]);
    expect(cab?.options).toHaveLength(17);
    expect(params.get("tube.select")?.options).toHaveLength(19);
  });

  it("reads bools", () => {
    expect(params.get("cab.on_off")?.kind).toBe("Bool");
  });

  it("rejects a reply that is not a parameter list", () => {
    expect(() => parseParameterList({ nope: 1 })).toThrow(/parameterlist/);
  });
});

describe("parsePluginList", () => {
  it("maps plugin ids to names", () => {
    const names = parsePluginList(fixture.pluginlist!.result);
    expect(names.get("12AT7")).toBe("12AT7");
    expect(names.size).toBe(199);
  });
});

describe("controls", () => {
  const params = parseParameterList(fixture.parameterlist!.result);

  it("polls float meters only: a non-float id in get_updates crashes the 0.46.0 engine", () => {
    for (const id of METER_IDS) expect(params.get(id)?.kind).toBe("Float");
  });

  it("every amp control exists in the engine with the expected kind", () => {
    for (const c of AMP_CONTROLS) expect(params.get(c.id)?.kind, c.id).toBe(c.kind);
  });

  it("caps master volume at or below the engine's own maximum", () => {
    expect(MASTER_MAX_DB).toBeLessThanOrEqual(params.get("amp.out_master")!.upper!);
  });
});

describe("noteFromSemitones", () => {
  it("reads the engine's semitones-from-A440 value", () => {
    // tuner_changed [110.37, -23.94] was a held A2, 6 cents sharp
    expect(noteFromSemitones(-23.94)).toEqual({ name: "A", octave: 2, cents: 6 });
    expect(noteFromSemitones(0)).toEqual({ name: "A", octave: 4, cents: 0 });
    expect(noteFromSemitones(3.2)).toEqual({ name: "C", octave: 5, cents: 20 });
    expect(noteFromSemitones(-9.4)).toEqual({ name: "C", octave: 4, cents: -40 });
  });
});

describe("effectControls (real engine 0.46.0 reply)", () => {
  const params = parseParameterList(fixture.parameterlist!.result);
  const ids = (unit: string) => effectControls(params, unit).map((p) => p.id);

  it("shows a unit's own named controls, not its on/off, placement or rack bookkeeping", () => {
    expect(ids("chorus_mono")).toEqual(["chorus_mono.freq", "chorus_mono.level", "chorus_mono.wet_dry"]);
    expect(ids("highbooster")).toEqual(["highbooster.Level"]);
  });

  it("leaves out meters (do_not_save)", () => {
    expect(ids("graphiceq")).toHaveLength(11);
    expect(ids("graphiceq").some((id) => /\.v\d+$/.test(id))).toBe(false);
  });

  it("marks log-scale controls (d_flags 1), whose step is a ratio", () => {
    const hz = params.get("distortion2.Hfreq");
    expect(hz).toMatchObject({ logScale: true, lower: 20, upper: 2000, step: 1.08 });
    expect(params.get("distortion2.drive")?.logScale).toBe(false);
  });

  it("returns nothing for an unknown unit", () => {
    expect(ids("no_such_unit")).toEqual([]);
  });
});
