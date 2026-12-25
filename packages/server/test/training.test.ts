import { afterEach, describe, expect, it } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import type { AddressInfo } from "node:net";
import { buildServer } from "../src/app.js";
import { Store } from "../src/db.js";
import type { AdviceView, ClientMessage, PlayerView, ServerMessage, TableView } from "@brydz/protocol";

interface Client {
  msgs: ServerMessage[];
  send: (m: ClientMessage) => void;
  close: () => void;
}

const CARD_ID = /"[SHDC][2-9TJQKA]"/;
let server: Awaited<ReturnType<typeof buildServer>> | null = null;
const clients: Client[] = [];

async function start(botDelayMs: number): Promise<string> {
  server = await buildServer({ store: new Store(":memory:"), port: 0, botDelayMs });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.app.server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

function open(base: string): Client {
  const socket: Socket = connect(base, { transports: ["websocket"], forceNew: true });
  const msgs: ServerMessage[] = [];
  socket.on("message", (m: ServerMessage) => msgs.push(m));
  const c: Client = { msgs, send: (m) => socket.emit("message", m), close: () => socket.close() };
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

const last = <T extends ServerMessage["type"]>(c: Client, type: T) =>
  [...c.msgs].reverse().find((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
const lastTable = (c: Client) => last(c, "table")?.type === "table" ? (last(c, "table") as { view: TableView }).view : undefined;
const lastPlayer = (c: Client) => (last(c, "player") as { view: PlayerView } | undefined)?.view;

async function roomWithSeatedS(base: string) {
  const res = await fetch(`${base}/api/rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const code = ((await res.json()) as { code: string }).code;
  const table = open(base);
  table.send({ type: "join", roomCode: code, role: "table" });
  const phone = open(base);
  phone.send({ type: "join", roomCode: code, role: "phone" });
  phone.send({ type: "sit", seat: "S", name: "Ala" });
  const turn = await waitFor(() => {
    const v = lastPlayer(phone);
    return v && v.actingFor === "S" && v.table.phase === "bidding" ? v : undefined;
  }, "kolej S");
  return { code, table, phone, turn };
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  if (server) await server.app.close();
  server = null;
});

describe("tryb treningowy", () => {
  it("cofnięcie ostatniej decyzji przywraca licytację i oznacza rozdanie", async () => {
    const base = await start(1000);
    const { table, phone, turn } = await roomWithSeatedS(base);
    expect(turn.table.training).toBe(false);

    table.send({ type: "training", on: true });
    await waitFor(() => (lastTable(table)?.training ? true : undefined), "tryb treningu");

    const before = lastTable(table)!.auction.length;
    phone.send({ type: "bid", bid: { kind: "pass" } });
    await waitFor(() => ((lastTable(table)?.auction.length ?? 0) > before ? true : undefined), "pas S");
    phone.send({ type: "undo" });
    const after = await waitFor(() => {
      const v = lastTable(table);
      return v && v.auction.length === before ? v : undefined;
    }, "cofnięcie");
    expect(after.tainted).toBe(true);
    expect(after.turn).toBe("S");
  });

  it("cofanie i odsłanianie są zablokowane poza treningiem", async () => {
    const base = await start(1000);
    const { phone } = await roomWithSeatedS(base);
    phone.send({ type: "undo" });
    const err = await waitFor(() => last(phone, "error"), "błąd cofnięcia");
    expect(err.type === "error" && err.message).toContain("tylko w treningu");
  });

  it("telefon odsłania własną rękę, widoczną na tablecie; wyłączenie treningu zdejmuje odsłonięcia", async () => {
    const base = await start(1000);
    const { table, phone } = await roomWithSeatedS(base);
    table.send({ type: "training", on: true });
    phone.send({ type: "reveal", scope: "self", on: true });
    const v = await waitFor(() => {
      const t = lastTable(table);
      return t && t.revealed.S ? t : undefined;
    }, "odsłonięcie S");
    expect(v.revealed.S).toHaveLength(13);
    expect(Object.keys(v.revealed)).toEqual(["S"]);

    table.send({ type: "training", on: false });
    await waitFor(() => (lastTable(table) && Object.keys(lastTable(table)!.revealed).length === 0 ? true : undefined), "wyłączenie");
  });

  it("powtórka rozdania: ta sama licytacja zaczyna się od początku", async () => {
    const base = await start(1000);
    const { table, phone, turn } = await roomWithSeatedS(base);
    table.send({ type: "training", on: true });
    phone.send({ type: "bid", bid: { kind: "pass" } });
    await waitFor(() => (lastTable(table)?.auction.length ?? 0) >= 1 ? true : undefined, "pierwsza odzywka");
    phone.send({ type: "retry" });
    const v = await waitFor(() => {
      const t = lastTable(table);
      return t && t.auction.length === 0 && t.boardNo === turn.table.boardNo ? t : undefined;
    }, "powtórka");
    expect(v.tainted).toBe(true);
  });
});

describe("podpowiedzi i wyjaśnienia (tylko do pytającego)", () => {
  it("podpowiedź licytacji nie zawiera kart; wyjaśnia odzywkę z reguły", async () => {
    const base = await start(1000);
    const { phone } = await roomWithSeatedS(base);
    phone.send({ type: "ask", kind: "hint" });
    const adv = await waitFor(() => last(phone, "advice"), "podpowiedź");
    expect(adv.kind).toBe("hint");
    expect(adv.advice.title.length).toBeGreaterThan(0);
    expect(CARD_ID.test(JSON.stringify(adv))).toBe(false);
  });

  it("odpowiedź trenera nie trafia do innych telefonów", async () => {
    const base = await start(1000);
    const { code, phone } = await roomWithSeatedS(base);
    const other = open(base);
    other.send({ type: "join", roomCode: code, role: "phone" });
    await waitFor(() => lastPlayer(other), "inny telefon");
    phone.send({ type: "ask", kind: "hint" });
    await waitFor(() => last(phone, "advice"), "podpowiedź");
    expect(other.msgs.some((m) => m.type === "advice")).toBe(false);
  });

  it("znaczenie odzywki: ta sama odpowiedź niezależnie od tego, kto pyta", async () => {
    const base = await start(1000);
    const { code, table, phone } = await roomWithSeatedS(base);
    const other = open(base);
    other.send({ type: "join", roomCode: code, role: "phone" });
    other.send({ type: "sit", seat: "W", name: "Bob" });
    // Klient pyta dopiero po potwierdzeniu miejsca (joined), jak interfejs.
    await waitFor(() => (last(other, "joined")?.type === "joined" ? true : undefined), "W usiadł");
    await waitFor(() => (lastTable(table)?.auction.length ?? 0) >= 1 ? true : undefined, "pierwsza odzywka");
    const idx = 0;
    phone.send({ type: "ask", kind: "meaning", index: idx });
    other.send({ type: "ask", kind: "meaning", index: idx });
    const a = await waitFor(() => last(phone, "advice"), "znaczenie S");
    const b = await waitFor(() => last(other, "advice"), "znaczenie W");
    expect(a.type === "advice" && b.type === "advice" && a.advice).toEqual(b.type === "advice" ? b.advice : undefined);
  });
});
