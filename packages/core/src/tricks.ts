import type { Card, Seat, Strain, Suit } from "./index.js";

export interface TrickCardPlay {
  seat: Seat;
  card: Card;
}

/** Zwycięzca lewy: najwyższy atut, a bez atutu najwyższa karta w kolorze prowadzonym. */
export function trickWinner(trick: readonly TrickCardPlay[], trump: Suit | null): Seat {
  const led = trick[0]!.card.suit;
  const strength = ({ card }: TrickCardPlay) =>
    (trump !== null && card.suit === trump ? 200 : card.suit === led ? 100 : 0) + card.rank;
  let best = trick[0]!;
  for (const play of trick.slice(1)) if (strength(play) > strength(best)) best = play;
  return best.seat;
}

/** Atut dla odmiany kontraktu (null przy bez atutów). */
export const trumpOf = (strain: Strain): Suit | null => (strain === "NT" ? null : strain);
