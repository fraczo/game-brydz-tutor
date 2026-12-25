// Typy i konwersje wspólne dla serwera i wątku solvera.
import type { Seat, Suit } from "@brydz/core";

/** Pozycja do rozwiązania: ręce (wszystkie cztery), atut, lewa w toku. Karty z lewy nie są w rękach. */
export interface SolvePosition {
  hands: Record<Seat, string[]>;
  trump: Suit | "NT";
  /** Miejsce, które zaczęło bieżącą lewę (albo prowadzi następną, gdy lewa pusta). */
  leader: Seat;
  trick: { seat: Seat; cardId: string }[];
}

export interface SolveRequest { id: number; position: SolvePosition }
export type SolveResponse =
  | { id: number; ok: true; cards: { suit: number; rank: number; tricks: number }[] }
  | { id: number; ok: false; error: string };

/** Wynik po stronie serwera: lewy dla strony, która zagra w tej pozycji (DDS). */
export interface CardTricks { cardId: string; tricks: number }

const SUIT_BY_INDEX = ["S", "H", "D", "C"] as const;
const RANK_CHARS = "23456789TJQKA";

export function fromDdsCard(suit: number, rank: number): string {
  return `${SUIT_BY_INDEX[suit]}${RANK_CHARS[rank - 2]}`;
}
