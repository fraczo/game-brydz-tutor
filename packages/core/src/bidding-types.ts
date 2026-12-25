import type { Seat } from "./index.js";
import type { Strain } from "./cards.js";

export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Bid =
  | { kind: "pass" }
  | { kind: "double" }
  | { kind: "redouble" }
  | { kind: "contract"; level: Level; strain: Strain };

export interface Contract {
  level: Level;
  strain: Strain;
  /** Stan kontry: bez zmian, skontrowana albo zrekontrowana. */
  modifier: "" | "X" | "XX";
  /** Rozgrywający: pierwszy z drużyny kontraktu, który zadeklarował ostateczną odmianę. */
  declarer: Seat;
}

const SYMBOL: Record<Strain, string> = { C: "♣", D: "♦", H: "♥", S: "♠", NT: "BA" };

/** Etykieta odzywki po polsku: „pas”, „X”, „XX”, „1♣”, „3BA”. */
export function bidLabel(bid: Bid): string {
  if (bid.kind === "pass") return "pas";
  if (bid.kind === "double") return "X";
  if (bid.kind === "redouble") return "XX";
  return `${bid.level}${SYMBOL[bid.strain]}`;
}

/** Etykieta kontraktu z modyfikatorem, np. „4♠X”. */
export function contractLabel(c: { level: Level; strain: Strain; modifier: "" | "X" | "XX" }): string {
  return bidLabel({ kind: "contract", level: c.level, strain: c.strain }) + c.modifier;
}
