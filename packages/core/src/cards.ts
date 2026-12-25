/** Kolory w kolejności licytacji: ♣ < ♦ < ♥ < ♠. */
export const SUITS = ["C", "D", "H", "S"] as const;
export type Suit = (typeof SUITS)[number];

/** Odmiana w odzywce: kolor albo bez atutów. */
export type Strain = Suit | "NT";
export const STRAINS: readonly Strain[] = [...SUITS, "NT"];

export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

const RANK_CHARS = "23456789TJQKA";

/** Identyfikator karty, np. "SA" (pik as), "HT" (kier dziesiątka). */
export function cardId(card: Card): string {
  return `${card.suit}${RANK_CHARS[card.rank - 2]}`;
}

export function parseCard(id: string): Card {
  const suit = id[0] as Suit;
  const rank = RANK_CHARS.indexOf(id[1]!) + 2;
  if (!SUITS.includes(suit) || rank < 2) throw new Error(`Zła karta: ${id}`);
  return { suit, rank: rank as Rank };
}

const SUIT_SYMBOL: Record<Suit, string> = { C: "♣", D: "♦", H: "♥", S: "♠" };

/** Karta w tekście dla gracza: „HA” → „A♥”, „CT” → „10♣”. Identyfikatorów nie pokazujemy (DK to nie dama karo). */
export function cardSymbol(id: string): string {
  return `${id.slice(1).replace("T", "10")}${SUIT_SYMBOL[id[0] as Suit]}`;
}

/** Wszystkie 52 karty w ustalonej kolejności. */
export function fullDeck(): Card[] {
  const out: Card[] = [];
  for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) out.push({ suit, rank: rank as Rank });
  return out;
}
