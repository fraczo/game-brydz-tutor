import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const dir = fileURLToPath(new URL(".", import.meta.url));

const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  packages: "bundle",
};

// Serwer gry.
await build({ ...common, entryPoints: [`${dir}src/main.ts`], outfile: `${dir}dist/server.mjs` });
// Wątek solvera (DDS w WebAssembly), ładowany przez worker_threads obok serwera.
await build({ ...common, entryPoints: [`${dir}src/solver-worker.ts`], outfile: `${dir}dist/solver-worker.mjs` });
