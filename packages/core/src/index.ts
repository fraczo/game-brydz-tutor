/** Wersja protokołu komend i zdarzeń. Zmiana niezgodna wstecz podbija ją. */
export const PROTOCOL_VERSION = 3;

/** Wersja silnika reguł. Zmiana reguł lub formatu stanu podbija ją. */
export const ENGINE_VERSION = 2;

export const SEATS = ["N", "E", "S", "W"] as const;
export type Seat = (typeof SEATS)[number];

/** Partner miejsca (N–S, E–W). */
export const partnerOf = (seat: Seat): Seat => SEATS[(SEATS.indexOf(seat) + 2) % 4]!;

/** Następne miejsce zgodnie z ruchem wskazówek zegara. */
export const nextSeat = (seat: Seat): Seat => SEATS[(SEATS.indexOf(seat) + 1) % 4]!;

/** Strona: N–S albo E–W. */
export type Side = "NS" | "EW";
export const sideOf = (seat: Seat): Side => (seat === "N" || seat === "S" ? "NS" : "EW");

import type { Bid, Contract } from "./bidding-types.js";

export * from "./cards.js";

/**
 * Co dany uczestnik wie w danej chwili rozdania. Boty, trener, solver i ocena decyzji
 * dostają wyłącznie ten obiekt, nigdy stan gry (docs/superpowers/specs/2026-12-25-brydz-tutor-design.md).
 */
export interface KnowledgeContext {
  /** Miejsce uczestnika, dla którego liczona jest wiedza. */
  readonly seat: Seat;
  /** Ręka, którą uczestnik ma teraz (identyfikatory kart, np. "SA"). */
  readonly ownHand: readonly string[];
  /** Ręka dziadka, jeśli została odkryta; w przeciwnym razie null. */
  readonly dummyHand: readonly string[] | null;
  /** Publiczna historia licytacji z miejscami, w kolejności. */
  readonly auction: readonly { readonly seat: Seat; readonly bid: Bid }[];
  /** Kontrakt, jeśli licytacja się zakończyła. */
  readonly contract: Contract | null;
  /** Karty bieżącej lewy w kolejności zagrywania. */
  readonly trick: readonly { readonly seat: Seat; readonly cardId: string }[];
  /** Wszystkie zagrane karty w kolejności (publiczne). */
  readonly play: readonly { readonly seat: Seat; readonly cardId: string }[];
  /** Publiczne dane rozdania. */
  readonly board: { readonly dealer: Seat; readonly vulnerable: readonly Side[] };
}
export * from "./bidding-types.js";
export * from "./tricks.js";
