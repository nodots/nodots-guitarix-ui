import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import noUncommentedAs from "../eslint-rules/no-uncommented-as.js";

describe("no-uncommented-as", () => {
  const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
  it("flags casts without a comment and allows commented casts and `as const`", () => {
    tester.run("no-uncommented-as", noUncommentedAs, {
      valid: [
        "const a = [1, 2] as const;",
        "// JSON.parse returns any; the engine's reply shape is checked below\nconst b = JSON.parse(s) as Reply;",
        "const c = x as number; // x is a slider value",
      ],
      invalid: [{ code: "const d = JSON.parse(s) as Reply;", errors: [{ messageId: "uncommented" }] }],
    });
  });
});

describe("dependencies", () => {
  it("has no Tailwind packages", () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
      // package.json is parsed for its dependency maps only
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(names.filter((n) => n.includes("tailwind"))).toEqual([]);
  });

  it("uses MUI", () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
      // package.json is parsed for its dependency map only
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies["@mui/material"]).toBeDefined();
  });
});
