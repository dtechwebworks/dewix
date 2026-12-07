import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "utils/index": "src/utils/index.ts",
    "theme/index": "src/theme/index.ts",
    "validation/index": "src/validation/index.ts",
    "i18n/index": "src/i18n/index.ts",
    "api/index": "src/api/index.ts"
  },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  splitting: false,
  target: "es2022",
  outDir: "dist"
});
