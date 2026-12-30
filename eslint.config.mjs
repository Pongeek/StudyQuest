// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from "eslint-plugin-storybook";

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".next-e2e/**",
    "storybook-static/**",
  ]),
  ...storybook.configs["flat/recommended"],
  {
    rules: {
      // 12 existing effects reset state this way. They work, and most sit in the
      // four quiz engines that are due to be merged, so they stay as warnings.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
