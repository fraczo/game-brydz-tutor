import { afterEach, describe, expect, it } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import type { AddressInfo } from "node:net";
import { buildServer } from "../src/app.js";
import { Store } from "../src/db.js";
import type { ServerMessage } from "@brydz/protocol";

let server: Awaited<ReturnType<typeof buildServer>> | null = null;
const sockets: Socket[] = [];

afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server?.app.close();
  server = null;
});

async function start(): Promise<string> {
  server = await buildServer({ store: new Store(":memory:"), port: 0, botDelayMs: 0 });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.app.server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

describe("lekcje przez serwer", () => {
  it("lista lekcji nie zawiera poprawnych odpowiedzi", async () => {
    const base = await start();
    const lessons = (await (await fetch(`${base}/api/lessons`)).json()) as { id: string; exercise?: Record<string, unknown> }[];
    expect(lessons.length).toBeGreaterThanOrEqual(6);
    const text = JSON.stringify(lessons);
    expect(text).not.toContain("answer");
    expect(lessons.find((l) => l.id === "punkty-ph")?.exercise).toBeDefined();
  });

  it("odpowiedź na ćwiczenie wraca do pytającego z oceną", async () => {
    const base = await start();
    const socket: Socket = connect(base, { transports: ["websocket"], forceNew: true });
    sockets.push(socket);
    const msgs: ServerMessage[] = [];
    socket.on("message", (m: ServerMessage) => msgs.push(m));
    await new Promise<void>((r) => socket.on("connect", () => r()));
    socket.emit("message", { type: "lesson_check", id: "punkty-ph", answer: 10 });
    socket.emit("message", { type: "lesson_check", id: "punkty-ph", answer: 8 });
    const t0 = Date.now();
    while (msgs.filter((m) => m.type === "lesson_result").length < 2 && Date.now() - t0 < 5000) {
      await new Promise((r) => setTimeout(r, 10));
    }
    const results = msgs.filter((m): m is Extract<ServerMessage, { type: "lesson_result" }> => m.type === "lesson_result");
    expect(results[0]?.result.correct).toBe(true);
    expect(results[1]?.result.correct).toBe(false);
    expect(results[1]?.result.text).toContain("prawidłowo 10");
  });
});
