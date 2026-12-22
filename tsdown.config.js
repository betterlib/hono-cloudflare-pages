import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  // The lowest version in `engines`
  target: "node20",
  platform: "node",
  // Hono comes from the user's project (it is a peer dependency).
  deps: {
    neverBundle: [/^hono(\/|$)/],
  },
});
