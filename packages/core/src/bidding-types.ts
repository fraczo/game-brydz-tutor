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
