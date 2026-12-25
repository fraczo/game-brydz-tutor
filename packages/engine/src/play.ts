import { cardId, type Card, type Seat } from "@brydz/core";
export { trickWinner } from "@brydz/core";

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

export const isInHand = (hand: readonly Card[], card: Card): boolean =>
  hand.some((c) => cardId(c) === cardId(card));
