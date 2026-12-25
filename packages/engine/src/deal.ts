import { SEATS, fullDeck, cardId, type Card, type Seat } from "@brydz/core";
import { createRng, seedFromString, shuffle } from "./rng.js";

export type Hands = Record<Seat, Card[]>;

/**
 * Rozdanie z seedu i numeru rozdania. Ta sama para zawsze daje te same ręce.
 * Ręka każdego miejsca jest posortowana: kolory malejąco, w kolorze wartości malejąco.
 */
export function deal(seed: string, boardNo: number): Hands {
  const rng = createRng(seedFromString(`${seed}#${boardNo}`));
  const deck = shuffle(fullDeck(), rng);
  const hands = {} as Hands;
  SEATS.forEach((seat, i) => {
    hands[seat] = sortHand(deck.slice(i * 13, i * 13 + 13));
  });
  return hands;
}

const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 } as const;

export function sortHand(cards: readonly Card[]): Card[] {
  return cards.slice().sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || b.rank - a.rank);
}

/** Sprawdza, czy rozdanie zawiera 52 różne karty. */
export function isFullDeal(hands: Hands): boolean {
  const ids = new Set(SEATS.flatMap((s) => hands[s].map(cardId)));
  return ids.size === 52;
}
