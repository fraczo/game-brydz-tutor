import { cardId, type Card, type Seat, type Suit } from "@brydz/core";

export interface TrickPlay {
  seat: Seat;
  card: Card;
}

/** Legalne karty dla ręki w danej lewie (obowiązek dokładania do koloru prowadzonego). */
export function legalPlays(hand: readonly Card[], trick: readonly TrickPlay[]): Card[] {
  if (trick.length === 0) return hand.slice();
  const led = trick[0]!.card.suit;
  const follow = hand.filter((c) => c.suit === led);
  return follow.length > 0 ? follow : hand.slice();
}

/** Zwycięzca lewy: najwyższy atut, a bez atutu najwyższa karta w kolorze prowadzonym. */
export function trickWinner(trick: readonly TrickPlay[], trump: Suit | null): Seat {
  const led = trick[0]!.card.suit;
  const strength = ({ card }: TrickPlay) =>
    (trump !== null && card.suit === trump ? 200 : card.suit === led ? 100 : 0) + card.rank;
  let best = trick[0]!;
  for (const play of trick.slice(1)) if (strength(play) > strength(best)) best = play;
  return best.seat;
}

export const isInHand = (hand: readonly Card[], card: Card): boolean =>
  hand.some((c) => cardId(c) === cardId(card));
