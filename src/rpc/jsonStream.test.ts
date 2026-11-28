import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JsonStream } from "./jsonStream";

describe("JsonStream", () => {
  it("splits several objects in one chunk, with or without newlines", () => {
    const s = new JsonStream();
    expect(s.push('{"a":1}\n{"b":2}{"c":"}{"}')).toEqual([{ a: 1 }, { b: 2 }, { c: "}{" }]);
  });

  it("joins an object split across chunks, including inside a string with escapes", () => {
    const s = new JsonStream();
    expect(s.push('{"name":"Clean - \\"Hou')).toEqual([]);
    expect(s.push('se\\" {x}"')).toEqual([]);
    expect(s.push("}\n")).toEqual([{ name: 'Clean - "House" {x}' }]);
  });

  it("parses the real engine replies when fed in 997-byte pieces", () => {
    const fixture = JSON.parse(readFileSync(join(process.cwd(), "test/fixtures/engine-0.46.0.json"), "utf8")) as Record<
      // the fixture maps call names to the engine's raw replies
      string,
      unknown
    >;
    const replies = ["getversion", "banks", "pluginlist", "parameterlist"].map((k) => fixture[k]);
    const wire = replies.map((r) => JSON.stringify(r) + "\n").join("");
    const s = new JsonStream();
    const out: unknown[] = [];
    for (let i = 0; i < wire.length; i += 997) out.push(...s.push(wire.slice(i, i + 997)));
    expect(out).toEqual(replies);
  });

  it("throws on bytes that cannot start a JSON object", () => {
    const s = new JsonStream();
    expect(() => s.push("garbage")).toThrow(/unexpected/);
  });
});
