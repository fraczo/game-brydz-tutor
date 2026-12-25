import type { Bid, Seat, Strain } from "@brydz/core";

/** Kolejność kolorów w ręce. */
export const HAND_SUITS = ["S", "H", "D", "C"] as const;

export const SUIT_SYMBOL: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const SUIT_NAME: Record<string, string> = { S: "pik", H: "kier", D: "karo", C: "trefl" };
const RANK_NAME: Record<string, string> = { A: "as", K: "król", Q: "dama", J: "walet" };
export const SEAT_NAME: Record<Seat, string> = { N: "Północ", E: "Wschód", S: "Południe", W: "Zachód" };

export const isRed = (suit: string) => suit === "H" || suit === "D";

/** Kolor symbolu na białym tle: kier i karo czerwone, trefl i pik czarne. */
export const suitClass = (suit: string) => (isRed(suit) ? "text-card-red" : "text-card-black");

/** Tekst karty. Dziesiątka przychodzi jako „HT” (gra) albo „H10” (lekcje). */
export function cardText(id: string): { rank: string; suit: string; red: boolean } {
  return { rank: id.slice(1).replace("T", "10"), suit: SUIT_SYMBOL[id[0]!] ?? "?", red: isRed(id[0]!) };
}

/** Nazwa karty dla czytnika ekranu, np. „dama kier”. */
export function cardName(id: string): string {
  const { rank } = cardText(id);
  return `${RANK_NAME[rank] ?? rank} ${SUIT_NAME[id[0]!] ?? ""}`.trim();
}

/** Etykieta przycisku karty: zaczyna się od widocznego tekstu, np. „Q, dama kier” (WCAG 2.5.3). */
export function cardLabel(id: string): string {
  const { rank } = cardText(id);
  return RANK_NAME[rank] ? `${rank}, ${cardName(id)}` : cardName(id);
}

export const suitName = (suit: string) => SUIT_NAME[suit] ?? suit;

/** Nazwa odzywki dla czytnika ekranu, np. „1 trefl”, „3BA, bez atutu”. */
export const contractBidName = (level: number, strain: Strain) =>
  strain === "NT" ? `${level}BA, bez atutu` : `${level} ${SUIT_NAME[strain]}`;

/** Klucz odzywki do porównania z listą legalnych ruchów. */
export const bidKey = (b: Bid): string =>
  b.kind === "contract" ? `${b.level}${b.strain}` : b.kind === "pass" ? "pass" : b.kind === "double" ? "X" : "XX";

/** Liczba lew z odmianą: 1 lewa, 2 lewy, 5 lew, 12 lew, 22 lewy. */
export function tricksLabel(n: number): string {
  const tens = n % 100;
  const ones = n % 10;
  if (n === 1) return "1 lewa";
  return `${n} ${ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? "lewy" : "lew"}`;
}
