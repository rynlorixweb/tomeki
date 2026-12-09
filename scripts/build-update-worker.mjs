import { build } from "vite";
// A local-only entry point for Android JobScheduler. No router, UI, or remote code.
await build({
  configFile: false,
  publicDir: false,
  build: {
    outDir: "dist/client",
    emptyOutDir: false,
    lib: {
      entry: "src/lib/releases/background.ts",
      name: "ReleaseWorker",
      formats: ["iife"],
      fileName: () => "release-worker.js",
    },
  },
});
