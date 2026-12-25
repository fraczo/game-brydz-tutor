import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import type { AddressInfo } from "node:net";
import { buildServer } from "../src/app.js";
import { Store } from "../src/db.js";
import type { ClientMessage, PlayerView, ServerMessage, TableView } from "@brydz/protocol";

const CARD_ID = /"[SHDC][2-9TJQKA]"/;

interface Client {
  socket: Socket;
  msgs: ServerMessage[];
  send: (m: ClientMessage) => void;
  close: () => void;
}

let server: Awaited<ReturnType<typeof buildServer>>;
let base: string;
const clients: Client[] = [];

function open(): Client {
  const socket = connect(base, { transports: ["websocket"], forceNew: true });
  const msgs: ServerMessage[] = [];
  socket.on("message", (m: ServerMessage) => msgs.push(m));
  const c: Client = { socket, msgs, send: (m) => socket.emit("message", m), close: () => socket.close() };
  clients.push(c);
  return c;
}

async function waitFor<T>(read: () => T | undefined, label: string, timeout = 8000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const v = read();
    if (v !== undefined) return v;
    if (Date.now() - start > timeout) throw new Error(`timeout: ${label}`);
    await new Promise((r) => setTimeout(r, 15));
  }
}

const lastTable = (c: Client) =>
  [...c.msgs].reverse().find((m): m is { type: "table"; view: TableView } => m.type === "table")?.view;
const lastPlayer = (c: Client) =>
  [...c.msgs].reverse().find((m): m is { type: "player"; view: PlayerView } => m.type === "player")?.view;
const lastJoined = (c: Client) =>
  [...c.msgs].reverse().find((m): m is Extract<ServerMessage, { type: "joined" }> => m.type === "joined");

async function createRoom(): Promise<string> {
  const res = await fetch(`${base}/api/rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  return ((await res.json()) as { code: string }).code;
}

async function startServer(botDelayMs: number): Promise<void> {
  server = await buildServer({ store: new Store(":memory:"), port: 0, botDelayMs });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.app.server.address() as AddressInfo;
  base = `http://127.0.0.1:${addr.port}`;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  await server.app.close();
});

describe("pokoje i boty", () => {
  it("cztery boty dogrywają rozdanie do końca", async () => {
    await startServer(0);
    const code = await createRoom();
    const table = open();
    table.send({ type: "join", roomCode: code, role: "table" });
    const view = await waitFor(() => {
      const v = lastTable(table);
      return v && (v.phase === "finished" || v.phase === "passed_out") ? v : undefined;
    }, "koniec rozdania");
    expect(view.boardNo).toBe(1);
    expect(view.phase === "passed_out" || view.result !== null).toBe(true);
  });

  it("tablet nie dostaje zakrytych kart przed pierwszą zagrywką", async () => {
    await startServer(1_000_000);
    const code = await createRoom();
    const table = open();
    table.send({ type: "join", roomCode: code, role: "table" });
    const phone = open();
    phone.send({ type: "join", roomCode: code, role: "phone" });
    await waitFor(() => lastTable(table), "widok stołu");
    const before = table.msgs.filter((m) => m.type === "table").map((m) => JSON.stringify(m));
    expect(before.length).toBeGreaterThan(0);
    expect(before.some((s) => CARD_ID.test(s))).toBe(false);
  });
});

describe("telefon i miejsce", () => {
  it("człowiek siada przy S, dostaje legalne odzywki, a po rozłączeniu odzyskuje miejsce", async () => {
    await startServer(1000);
    const code = await createRoom();
    const table = open();
    table.send({ type: "join", roomCode: code, role: "table" });

    const phone = open();
    phone.send({ type: "join", roomCode: code, role: "phone" });
    phone.send({ type: "sit", seat: "S", name: "Ala" });
    const joined = await waitFor(() => lastJoined(phone), "joined po sit");
    expect(joined.seat).toBe("S");
    expect(joined.token).toMatch(/^[0-9a-f]{24}$/);

    const player = await waitFor(() => {
      const v = lastPlayer(phone);
      return v && v.actingFor === "S" && v.table.phase === "bidding" ? v : undefined;
    }, "kolej S");
    expect(player.legalBids.length).toBeGreaterThan(0);
    expect(player.hand).toHaveLength(13);
    expect(player.actingHand).toHaveLength(13);

    const dummyPhone = open();
    dummyPhone.send({ type: "join", roomCode: code, role: "phone" });
    dummyPhone.send({ type: "sit", seat: "N", name: "Bob" });
    await waitFor(() => lastJoined(dummyPhone), "N zajęte przez drugiego");
    const duplicate = open();
    duplicate.send({ type: "join", roomCode: code, role: "phone" });
    duplicate.send({ type: "sit", seat: "S", name: "Cyryl" });
    await waitFor(() => duplicate.msgs.find((m) => m.type === "error"), "błąd zajętego miejsca");

    phone.close();
    await new Promise((r) => setTimeout(r, 50));
    const back = open();
    back.send({ type: "join", roomCode: code, role: "phone", token: joined.token ?? undefined });
    const again = await waitFor(() => lastJoined(back), "odzyskanie miejsca");
    expect(again.seat).toBe("S");
    const view = await waitFor(() => lastPlayer(back), "widok po odzyskaniu");
    expect(view.seat).toBe("S");
    expect(view.hand).toHaveLength(13);
  });

  it("po zajęciu miejsca telefon od razu widzi swoje miejsce, także gdy nikt nie wykonuje ruchu", async () => {
    await startServer(1_000_000);
    const code = await createRoom();
    const phone = open();
    phone.send({ type: "join", roomCode: code, role: "phone" });
    phone.send({ type: "sit", seat: "S", name: "Ala" });
    const seat = await waitFor(() => lastPlayer(phone)?.seat ?? undefined, "widok z miejscem", 2000);
    expect(seat).toBe("S");
  });

  it("odrzuca odzywkę spoza kolejki i odzywkę nielegalną", async () => {
    await startServer(1000);
    const code = await createRoom();
    const phone = open();
    phone.send({ type: "join", roomCode: code, role: "phone" });
    phone.send({ type: "sit", seat: "S", name: "Ala" });
    const joined = await waitFor(() => lastJoined(phone), "joined");
    expect(joined.seat).toBe("S");
    await waitFor(() => (lastPlayer(phone)?.actingFor === "S" && lastPlayer(phone)?.table.phase === "bidding" ? true : undefined), "kolej S");
    phone.send({ type: "bid", bid: { kind: "redouble" } });
    const err = await waitFor(
      () => [...phone.msgs].reverse().find((m) => m.type === "error"),
      "błąd kontry",
    );
    expect(err.type).toBe("error");
  });
});
