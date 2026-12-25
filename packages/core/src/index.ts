/** Wersja protokołu komend i zdarzeń. Zmiana niezgodna wstecz podbija ją. */
export const PROTOCOL_VERSION = 1;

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

export * from "./cards.js";

/**
 * Co dany uczestnik wie w danej chwili rozdania. Boty, trener, solver i ocena decyzji
 * dostają wyłącznie ten obiekt, nigdy stan gry (docs/superpowers/specs/2026-12-25-brydz-tutor-design.md).
 */
export interface KnowledgeContext {
  /** Miejsce uczestnika, dla którego liczona jest wiedza. */
  readonly seat: Seat;
  /** Karty własne (identyfikatory kart, np. "SA"). */
  readonly ownHand: readonly string[];
  /** Karty dziadka, jeśli zostały odkryte; w przeciwnym razie null. */
  readonly dummyHand: readonly string[] | null;
  /** Publiczna historia licytacji (odzywki, pasy, kontry). */
  readonly auction: readonly string[];
  /** Publiczna historia zagranych kart w kolejności. */
  readonly play: readonly string[];
  /** Publiczne dane rozdania: rozdający, strefa, konwencje. */
  readonly board: { readonly dealer: Seat; readonly vulnerable: readonly Side[] };
}
export * from "./bidding-types.js";
