import { HCP_VALUES } from "./constants.js";

export type Shape = { S: number; H: number; D: number; C: number };

/** Analiza ręki (wyłącznie z kart przekazanych w KnowledgeContext). */
export interface HandInfo {
  hcp: number;
  /** Punkty do licytacji: PH + 1 za każdą kartę ponad czwartą w kolorze. */
  pc: number;
  shape: Shape;
  /** Liczby kart w kolorach posortowane malejąco, np. [4,3,3,3]. */
  pattern: number[];
  balanced: boolean;
}

export function analyzeHand(ids: readonly string[]): HandInfo {
  const shape: Shape = { S: 0, H: 0, D: 0, C: 0 };
  let hcp = 0;
  for (const id of ids) {
    const suit = id[0] as keyof Shape;
    shape[suit]++;
    hcp += HCP_VALUES[id[1]!] ?? 0;
  }
  const pc = hcp + (["S", "H", "D", "C"] as const).reduce((n, s) => n + Math.max(0, shape[s] - 4), 0);
  const pattern = Object.values(shape).sort((a, b) => b - a);
  const balanced = isBalanced(shape, pattern);
  return { hcp, pc, shape, pattern, balanced };
}

/** Zrównoważony: 4-3-3-3, 4-4-3-2, albo 5-3-3-2 z piątką w kolorze niższym (karo lub trefl). */
function isBalanced(shape: Shape, pattern: number[]): boolean {
  const key = pattern.join("");
  if (key === "4333" || key === "4432") return true;
  if (key === "5332") {
    const five = (Object.keys(shape) as (keyof Shape)[]).find((s) => shape[s] === 5)!;
    return five === "C" || five === "D";
  }
  return false;
}

/** Opis ręki po polsku dla wyjaśnień, np. „16 PC (14 pkt honorowych, 2 za długość), układ 4-3-3-3”. */
export function describeHand(h: HandInfo): string {
  const dist = h.pc - h.hcp;
  const distText = dist > 0 ? `, ${dist} za długość` : "";
  return `Masz ${h.pc} PC (${h.hcp} pkt honorowych${distText}), układ ${h.pattern.join("-")}`;
}
