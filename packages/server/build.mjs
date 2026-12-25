import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const dir = fileURLToPath(new URL(".", import.meta.url));

await build({
  entryPoints: [`${dir}src/main.ts`],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${dir}dist/server.mjs`,
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  packages: "bundle",
});
