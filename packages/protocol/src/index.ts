import type { Bid, Seat, Side } from "@brydz/core";
export { PROTOCOL_VERSION } from "@brydz/core";

/** Kontrakt wszystkich komunikatów sieciowych. Zmiana niezgodna wstecz podbija PROTOCOL_VERSION. */

export type Phase = "bidding" | "playing" | "finished" | "passed_out";

export interface SeatInfo {
  seat: Seat;
  /** Czy miejsce obsadza człowiek (przez telefon), czy bot. */
  controller: "human" | "bot";
  name: string | null;
  online: boolean;
}

export interface TrickCard {
  seat: Seat;
  cardId: string;
}

/** Porada trenera wysyłana tylko do pytającego telefonu. */
export interface AdviceView {
  title: string;
  text: string;
  confidence: "wysoka" | "średnia" | "niska";
  ruleId: string | null;
}

export type AskKind = "hint" | "why" | "meaning";

export interface ResultView {
  contract: string;
  declarer: Seat;
  made: boolean;
  tricks: number;
  /** Wynik z perspektywy N–S (łącznie z premią za robr). */
  nsDelta: number;
  breakdown: { label: string; points: number }[];
}

/** Widok stołu: to, co widać na tablecie. Bez zakrytych kart. */
export interface TableView {
  roomCode: string;
  boardNo: number;
  dealer: Seat;
  scoring: "robra" | "punktowy";
  vulnerable: Record<Side, boolean>;
  phase: Phase;
  seats: SeatInfo[];
  auction: { seat: Seat; label: string }[];
  contract: string | null;
  declarer: Seat | null;
  dummy: Seat | null;
  dummyRevealed: boolean;
  /** Ręka dziadka – tylko po odkryciu. */
  dummyHand: string[] | null;
  turn: Seat | null;
  trick: TrickCard[];
  lastTrick: TrickCard[] | null;
  tricksWon: Record<Side, number>;
  rubber: { gamesWon: Record<Side, number>; below: Record<Side, number>; finished: boolean; bonus: Record<Side, number> } | null;
  result: ResultView | null;
  /** Tryb treningowy: karty mogą być odsłonięte, a rozdanie cofane. */
  training: boolean;
  /** Odsłonięte ręce (tylko w treningu). */
  revealed: Partial<Record<Seat, string[]>>;
  /** Rozdanie było cofane, więc wynik zapisany jest z oznaczeniem „z cofnięciem”. */
  tainted: boolean;
}

/** Widok telefonu: stół + własne karty i legalne ruchy. */
export interface PlayerView {
  table: TableView;
  seat: Seat | null;
  hand: string[];
  /** Ręka, którą steruje ten telefon: własna, a dla rozgrywającego także dziadka. */
  actingHand: string[];
  legalBids: Bid[];
  legalCards: string[];
  /** Miejsce, którym steruje ten telefon w tej chwili (także dziadek przez rozgrywającego). */
  actingFor: Seat | null;
}

export type ClientMessage =
  | { type: "join"; roomCode: string; token?: string; role: "table" | "phone" }
  | { type: "sit"; seat: Seat; name: string }
  | { type: "bid"; bid: Bid }
  | { type: "play"; cardId: string }
  | { type: "next_deal" }
  | { type: "set_controller"; seat: Seat; controller: "human" | "bot" }
  | { type: "training"; on: boolean }
  | { type: "reveal"; scope: "self" | "all"; on: boolean }
  | { type: "undo" }
  | { type: "retry" }
  | { type: "ask"; kind: AskKind; index?: number };

export type ServerMessage =
  | { type: "joined"; roomCode: string; token: string | null; seat: Seat | null }
  | { type: "table"; view: TableView }
  | { type: "player"; view: PlayerView }
  | { type: "advice"; kind: AskKind; advice: AdviceView }
  | { type: "error"; message: string };

export const ROOM_CODE_LENGTH = 4;
