import { existsSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildServer } from "./app.js";
import { Store } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8082);
const host = process.env.HOST ?? "0.0.0.0";
const dataDir = process.env.DATA_DIR ?? join(here, "..", "..", "..", "data");
const staticDir = process.env.STATIC_DIR ?? join(here, "..", "..", "client", "dist");

mkdirSync(dataDir, { recursive: true });
const store = new Store(join(dataDir, "brydz.sqlite"));
const { app } = await buildServer({
  store,
  port,
  staticDir: existsSync(staticDir) ? staticDir : undefined,
  publicHost: process.env.PUBLIC_HOST || null,
});
await app.listen({ port, host });
console.log(`Trener brydża: http://localhost:${port}`);
