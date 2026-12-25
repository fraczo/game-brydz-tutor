import { networkInterfaces } from "node:os";
import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { Server as SocketServer, type Socket } from "socket.io";
import qrcode from "qrcode";
import { PROTOCOL_VERSION, ENGINE_VERSION, SEATS, type Seat } from "@brydz/core";
import { checkLesson, LESSONS } from "@brydz/tutor";
import type { ClientMessage, ServerMessage } from "@brydz/protocol";
import type { ScoringMode } from "@brydz/engine";
import type { Store } from "./db.js";
import { Room } from "./room.js";
import { Rooms } from "./rooms.js";
import { Assistant, AssistantError, assistantConfigFromEnv } from "./assistant.js";
import { PUBLIC_RULES } from "./public-rules.js";
import { playerView, tableView } from "./views.js";

export interface AppOptions {
  store: Store | null;
  port: number;
  staticDir?: string;
  publicHost?: string | null;
  botDelayMs?: number;
  /** Asystent Gemini (opcjonalny). Domyślnie z zmiennych środowiskowych. */
  assistant?: Assistant;
}

interface Conn {
  socket: Socket;
  role: "table" | "phone" | null;
  roomCode: string | null;
  token: string | null;
}

/** Adres IPv4 w sieci LAN (preferowane sieci prywatne, bez Dockera/WSL). */
export function lanIp(): string | null {
  const candidates: string[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (/docker|veth|br-|vEthernet \(WSL|vboxnet|vmnet/i.test(name)) continue;
    for (const a of addrs ?? []) if (a.family === "IPv4" && !a.internal) candidates.push(a.address);
  }
  const score = (ip: string) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  return candidates.sort((a, b) => score(a) - score(b))[0] ?? null;
}

export async function buildServer(opts: AppOptions): Promise<{ app: FastifyInstance; rooms: Rooms; io: SocketServer }> {
  const app = Fastify({ logger: false });
  const assistant = opts.assistant ?? new Assistant(assistantConfigFromEnv(process.env), PUBLIC_RULES);
  const conns = new Set<Conn>();

  const broadcast = (room: Room) => {
    for (const c of conns) {
      if (c.roomCode !== room.code || !c.role) continue;
      if (c.role === "table") send(c.socket, { type: "table", view: tableView(room) });
      else send(c.socket, { type: "player", view: playerView(room, room.seatOfToken(c.token)) });
    }
  };

  const rooms = new Rooms({ store: opts.store, botDelayMs: opts.botDelayMs, onChange: broadcast });
  rooms.restoreAll();

  app.get("/api/health", async () => ({ status: "ok", protocolVersion: PROTOCOL_VERSION, engineVersion: ENGINE_VERSION }));
  app.get("/api/lessons", async () => LESSONS);
  app.get("/api/assistant", async () => ({ rules: assistant.rulesEnabled, tts: assistant.ttsEnabled }));
  // Lektor: czyta tylko teksty publiczne (lekcje, zasady). Prywatne podpowiedzi nie trafiają tutaj.
  app.post<{ Body: { text?: unknown } }>("/api/tts", async (req, reply) => {
    try {
      const wav = await assistant.speak(String(req.body?.text ?? ""));
      return reply.type("audio/wav").send(wav);
    } catch (err) {
      return reply.code(err instanceof AssistantError ? 503 : 500).send({ error: err instanceof AssistantError ? err.message : "błąd lektora" });
    }
  });

  app.post<{ Body: { scoring?: ScoringMode } }>("/api/rooms", async (req) => {
    const scoring = req.body?.scoring === "punktowy" ? "punktowy" : "robra";
    const room = rooms.create(scoring);
    return { code: room.code };
  });

  app.get<{ Params: { code: string } }>("/api/rooms/:code", async (req, reply) => {
    const room = rooms.get(req.params.code);
    if (!room) return reply.code(404).send({ exists: false });
    return { exists: true, code: room.code };
  });

  app.get<{ Querystring: { text: string } }>("/api/qr", async (req, reply) => {
    const text = String(req.query.text ?? "").slice(0, 300);
    if (!text) return reply.code(400).send("brak tekstu");
    const svg = await qrcode.toString(text, { type: "svg", margin: 1 });
    return reply.type("image/svg+xml").send(svg);
  });

  app.get<{ Querystring: { ip?: string } }>("/api/connect", async (req) => {
    const publicHost = opts.publicHost?.trim();
    const requestedIp = req.query.ip?.trim();
    const hostHeader = req.headers.host?.trim();
    const privateIp = requestedIp && /^(10\.\d{1,3}\.)/.test(requestedIp);
    const privateIp192 = requestedIp && /^192\.168\.\d{1,3}\.\d{1,3}$/.test(requestedIp);
    const privateIp172 = requestedIp && /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(requestedIp);
    let ip = publicHost || (privateIp || privateIp192 || privateIp172 ? requestedIp : lanIp()) || "localhost";
    let port = opts.port;

    // Host header is the address used from the browser (usually LAN IP).
    // It is safer than container interfaces, which often expose only 172.x Docker IP.
    if (!publicHost && !requestedIp && hostHeader) {
      const match = hostHeader.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
      if (match) {
        ip = match[1]!;
        if (match[2]) port = Number(match[2]);
      }
    }
    if (publicHost?.includes(":")) {
      const match = publicHost.match(/^([^:]+|\[[^\]]+\]):(\d+)$/);
      if (match) {
        ip = match[1]!;
        port = Number(match[2]);
      }
    }
    return { ip, port, base: `http://${ip}:${port}` };
  });

  if (opts.staticDir) {
    await app.register(fastifyStatic, { root: opts.staticDir, prefix: "/", index: ["index.html"] });
    app.get("/stol", async (_req, reply) => reply.redirect("/stol/"));
    app.get("/graj", async (_req, reply) => reply.redirect("/graj/"));
  }

  await app.ready();
  const io = new SocketServer(app.server, { serveClient: false });

  io.on("connection", (socket) => {
    const conn: Conn = { socket, role: null, roomCode: null, token: null };
    conns.add(conn);

    socket.on("message", (msg: ClientMessage) => {
      handle(conn, msg).catch((err) => send(socket, { type: "error", message: String(err?.message ?? err) }));
    });

    socket.on("disconnect", () => {
      const room = conn.roomCode ? rooms.get(conn.roomCode) : undefined;
      const seat = room?.seatOfToken(conn.token) ?? null;
      conns.delete(conn);
      if (room && seat) {
        room.setOnline(seat, false);
        broadcast(room);
      }
    });
  });

  async function handle(conn: Conn, msg: ClientMessage): Promise<void> {
    const { socket } = conn;
    if (msg.type === "join") {
      const room = rooms.get(String(msg.roomCode));
      if (!room) return send(socket, { type: "error", message: "nie ma takiego pokoju" });
      conn.roomCode = room.code;
      conn.role = msg.role;
      conn.token = msg.role === "phone" && typeof msg.token === "string" ? msg.token : null;
      const seat = room.seatOfToken(conn.token);
      if (seat) room.setOnline(seat, true);
      send(socket, { type: "joined", roomCode: room.code, token: conn.token, seat });
      broadcast(room);
      return;
    }
    if (msg.type === "ask_rules") {
      try {
        const text = await assistant.askRules(String(msg.question ?? ""));
        return send(socket, { type: "rules_answer", text });
      } catch (err) {
        return send(socket, { type: "error", message: err instanceof AssistantError ? err.message : "błąd asystenta" });
      }
    }
    if (msg.type === "lesson_check") {
      // Lekcje nie zależą od pokoju: odpowiedź ocenia trener, bez stanu stołu.
      const result = checkLesson(String(msg.id), msg.answer);
      if (!result) return send(socket, { type: "error", message: "to nie jest ćwiczenie" });
      return send(socket, { type: "lesson_result", id: String(msg.id), result });
    }
    const room = conn.roomCode ? rooms.get(conn.roomCode) : undefined;
    if (!room) return send(socket, { type: "error", message: "najpierw dołącz do pokoju" });
    if (msg.type === "guided") {
      const err = await room.setGuided(conn.token, Boolean(msg.on));
      if (err) send(socket, { type: "error", message: err });
      return;
    }

    if (msg.type === "sit") {
      if (conn.role !== "phone") return send(socket, { type: "error", message: "tylko telefon siada przy stole" });
      if (!SEATS.includes(msg.seat as Seat)) return send(socket, { type: "error", message: "zły kierunek" });
      const name = String(msg.name ?? "").trim().slice(0, 20) || `Gracz ${msg.seat}`;
      const err = await room.setSeat(conn.token, msg.seat, { controller: "human", name });
      if (err) return send(socket, { type: "error", message: err });
      conn.token = room.seats[msg.seat].token;
      room.setOnline(msg.seat, true);
      send(socket, { type: "joined", roomCode: room.code, token: conn.token, seat: msg.seat });
      // Rozgłoszenie z setSeat poszło, zanim połączenie dostało token: bez tego telefon nie widzi swojego miejsca do następnego ruchu.
      broadcast(room);
      return;
    }
    if (msg.type === "set_controller") {
      const err = await room.setSeat(conn.token, msg.seat, { controller: msg.controller });
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "next_deal") {
      const err = await room.nextDeal();
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "training") {
      const err = await room.setTraining(msg.on);
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "start") {
      const err = await room.start();
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "reset") {
      const err = await room.reset();
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "reveal") {
      const err = await room.reveal(conn.token, msg.scope, msg.on);
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "undo" || msg.type === "retry") {
      const err = msg.type === "undo" ? await room.undo() : await room.retry();
      if (err) send(socket, { type: "error", message: err });
      return;
    }
    if (msg.type === "ask") {
      const res = await room.ask(conn.token, msg.kind, msg.index);
      if (typeof res === "string") send(socket, { type: "error", message: res });
      else send(socket, { type: "advice", kind: msg.kind, advice: res });
      return;
    }
    if (msg.type === "review") {
      const res = await room.review();
      if (typeof res === "string") send(socket, { type: "error", message: res });
      else send(socket, { type: "review", review: res });
      return;
    }
    if (msg.type === "alt") {
      const res = await room.alt(Number(msg.index));
      if (typeof res === "string") send(socket, { type: "error", message: res });
      else send(socket, { type: "alt", view: res });
      return;
    }
    const err = await room.submit(conn.token, msg);
    if (err) send(socket, { type: "error", message: err });
  }

  return { app, rooms, io };
}

function send(socket: Socket, msg: ServerMessage): void {
  socket.emit("message", msg);
}

