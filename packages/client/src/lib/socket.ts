import { io, type Socket } from "socket.io-client";
import type { ClientMessage, ServerMessage } from "@brydz/protocol";

export interface Link {
  /** Wysyła komendę. Bez połączenia nic nie wysyła i zwraca false (komenda nie czeka w buforze). */
  send: (msg: ClientMessage) => boolean;
  close: () => void;
}

export interface LinkHandlers {
  onMessage: (m: ServerMessage) => void;
  onConnect: () => void;
  /** Zmiana stanu połączenia. Po zerwaniu socket.io łączy się ponownie sam. */
  onStatus: (online: boolean) => void;
}

/** Połączenie z serwerem; komunikaty przychodzą jako zdarzenie `message`. */
export function openLink({ onMessage, onConnect, onStatus }: LinkHandlers): Link {
  const socket: Socket = io({ transports: ["websocket"] });
  socket.on("connect", () => {
    onStatus(true);
    onConnect();
  });
  socket.on("disconnect", () => onStatus(false));
  socket.on("connect_error", () => onStatus(false));
  socket.on("message", onMessage);
  return {
    send: (msg) => {
      if (!socket.connected) return false;
      socket.emit("message", msg);
      return true;
    },
    close: () => {
      socket.off();
      socket.close();
    },
  };
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Serwer odpowiedział błędem ${res.status}.`);
  return (await res.json()) as T;
}

export const getJson = async <T>(url: string): Promise<T> => readJson<T>(await fetch(url));

export const postJson = async <T>(url: string, body: unknown): Promise<T> =>
  readJson<T>(
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  );
