export const SUIT_SYMBOL: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const isRed = (suit: string) => suit === "H" || suit === "D";

export function cardText(id: string): { rank: string; suit: string; red: boolean } {
  return { rank: id[1]!.replace("T", "10"), suit: SUIT_SYMBOL[id[0]!] ?? "?", red: isRed(id[0]!) };
}

export const SEAT_NAME: Record<string, string> = { N: "Północ", E: "Wschód", S: "Południe", W: "Zachód" };

