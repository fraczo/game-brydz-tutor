import { sideOf, type Side, type Seat, type Strain } from "@brydz/core";
import type { Contract } from "./bidding.js";

/** Wartość lewy w kolorze (bez atutu pierwsza lewa 40, kolejne 30). */
export function trickValue(strain: Strain, count: number): number {
  if (strain === "NT") return count === 0 ? 0 : 40 + 30 * (count - 1);
  return (strain === "C" || strain === "D" ? 20 : 30) * count;
}

const MINOR = (s: Strain) => s === "C" || s === "D";

export interface ContractResult {
  made: boolean;
  tricks: number;
  /** Punkty pod kreską (tylko za lewy kontraktu). */
  below: number;
  /** Punkty nad kreską (premie, przebicia, zadanie). Dla zadania ujemne. */
  above: number;
  /** Wynik z perspektywy drużyny rozgrywającego (ujemny przy zadaniu). */
  total: number;
  breakdown: { label: string; points: number }[];
}

/**
 * Wynik kontraktu wg standardowej punktacji brydżowej (robra i punktowa).
 * `tricks` to lewy zdobyte przez drużynę rozgrywającego.
 */
export function scoreContract(contract: Contract, tricks: number, vulnerable: boolean): ContractResult {
  const need = contract.level + 6;
  const mult = contract.modifier === "XX" ? 4 : contract.modifier === "X" ? 2 : 1;
  const breakdown: { label: string; points: number }[] = [];

  if (tricks >= need) {
    const below = trickValue(contract.strain, contract.level) * mult;
    let above = 0;
    const over = tricks - need;
    if (over > 0) {
      const per =
        mult === 1 ? (MINOR(contract.strain) ? 20 : 30) : mult === 2 ? (vulnerable ? 200 : 100) : vulnerable ? 800 : 400;
      breakdown.push({ label: `przebicia ×${over}`, points: over * per });
      above += over * per;
    }
    if (mult > 1) {
      const insult = mult === 2 ? 50 : 100;
      breakdown.push({ label: "premia za kontrę", points: insult });
      above += insult;
    }
    const game = below >= 100;
    const gameBonus = game ? (vulnerable ? 500 : 300) : 50;
    breakdown.push({ label: game ? "premia za partię" : "premia za partię niepełną", points: gameBonus });
    above += gameBonus;
    if (contract.level === 6) {
      const slam = vulnerable ? 750 : 500;
      breakdown.push({ label: "szlem mały", points: slam });
      above += slam;
    } else if (contract.level === 7) {
      const slam = vulnerable ? 1500 : 1000;
      breakdown.push({ label: "szlem wielki", points: slam });
      above += slam;
    }
    breakdown.unshift({ label: "pod kreską", points: below });
    return { made: true, tricks, below, above, total: below + above, breakdown };
  }

  const down = need - tricks;
  let penalty = 0;
  for (let i = 1; i <= down; i++) {
    let p: number;
    if (mult === 1) p = vulnerable ? 100 : 50;
    else if (mult === 2) p = vulnerable ? (i === 1 ? 200 : 300) : i === 1 ? 100 : i <= 3 ? 200 : 300;
    else p = vulnerable ? (i === 1 ? 400 : 600) : i === 1 ? 200 : i <= 3 ? 400 : 600;
    penalty += p;
  }
  breakdown.push({ label: `zadanie ×${down}`, points: -penalty });
  return { made: false, tricks, below: 0, above: -penalty, total: -penalty, breakdown };
}

/** Strona, która zapisuje wynik (drużyna rozgrywającego). */
export const declarerSide = (declarer: Seat): Side => sideOf(declarer);
