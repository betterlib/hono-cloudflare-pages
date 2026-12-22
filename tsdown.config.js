import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  // Node >= 22 supports ES2024
  target: "node22",
  platform: "node",
  // Hono comes from the user's project (it is a peer dependency).
  deps: {
    neverBundle: [/^hono(\/|$)/],
  },
});
