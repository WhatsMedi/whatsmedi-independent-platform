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
    // Isolated local validation/dev outputs use an opt-in Next distDir.
    // They are generated artifacts, not application source.
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The Master Website is preserved as a separately tested static
    // application boundary, not part of WACRM's Next.js lint program.
    "apps/master-website/**",
    "original-wacrm/**",
    // Vendored minified opus-recorder encoder worker (served statically).
    "public/opus/**",
  ]),
]);

export default eslintConfig;
