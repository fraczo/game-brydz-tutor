import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { PROTOCOL_VERSION, ENGINE_VERSION } from "@brydz/core";

export interface AppOptions {
  /** Katalog ze zbudowanym klientem; brak = tylko API. */
  staticDir?: string;
}

export function buildApp(opts: AppOptions = {}) {
  const app = Fastify({ logger: false });

  app.get("/api/health", async () => ({
    status: "ok",
    protocolVersion: PROTOCOL_VERSION,
    engineVersion: ENGINE_VERSION,
  }));

  if (opts.staticDir) {
    app.register(fastifyStatic, { root: opts.staticDir, prefix: "/" });
  }

  return app;
}
