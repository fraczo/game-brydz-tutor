import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8082);
const host = process.env.HOST ?? "0.0.0.0";
const staticDir = process.env.STATIC_DIR ?? join(here, "..", "..", "client", "public");

const app = buildApp({ staticDir: existsSync(staticDir) ? staticDir : undefined });
app.listen({ port, host }).then(() => {
  console.log(`Trener brydża: http://localhost:${port}`);
});
