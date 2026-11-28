import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import noUncommentedAs from "./eslint-rules/no-uncommented-as.js";

const local = { rules: { "no-uncommented-as": noUncommentedAs } };

export default tseslint.config(
  { ignores: ["dist", "coverage", "playwright-report", "test-results", "node_modules"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": reactHooks, local },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "local/no-uncommented-as": "error",
      // MUI is the component library for this project; Tailwind is not used.
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["tailwindcss", "tailwindcss/*", "@tailwindcss/*"], message: "Use MUI, not Tailwind." }] },
      ],
    },
  },
  {
    files: ["eslint-rules/**/*.js", "eslint.config.js"],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: globals.node },
  },
);
