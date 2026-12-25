import { cardId, type Seat } from "@brydz/core";
import type { DealState } from "@brydz/engine";
import type { SolvePosition } from "../src/solver-protocol.js";

/** Pozycja solvera z rozdania bez zagrań: ręce wszystkich miejsc, rozgrywający wybiera pierwszą lewę. */
export function solverPositionOfDeal(s: DealState): SolvePosition {
  const hands = Object.fromEntries(
    (["N", "E", "S", "W"] as Seat[]).map((seat) => [seat, s.hands[seat].map(cardId)]),
  ) as Record<Seat, string[]>;
  return { hands, trump: "NT", leader: s.turn!, trick: [] };
}
