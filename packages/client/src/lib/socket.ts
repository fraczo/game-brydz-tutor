import { io, type Socket } from "socket.io-client";
import type { ClientMessage, ServerMessage } from "@brydz/protocol";

export interface Link {
  send: (msg: ClientMessage) => void;
  close: () => void;
}

/** Połączenie z serwerem; komunikaty przychodzą jako zdarzenie `message`. */
export function openLink(onMessage: (m: ServerMessage) => void, onConnect?: () => void): Link {
  const socket: Socket = io({ transports: ["websocket"] });
  socket.on("connect", () => onConnect?.());
  socket.on("message", onMessage);
  return {
    send: (msg) => socket.emit("message", msg),
    close: () => socket.close(),
  };
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (await res.json()) as T;
}
