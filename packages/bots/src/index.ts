import type { Bid, KnowledgeContext } from "@brydz/core";

/**
 * Boty działają wyłącznie na KnowledgeContext swojego miejsca (ADR-0001).
 * Dostają listę legalnych ruchów od serwera i tylko z niej wybierają.
 */

const HCP: Record<string, number> = { A: 4, K: 3, Q: 2, J: 1 };

export function hcp(cards: readonly string[]): number {
  return cards.reduce((n, id) => n + (HCP[id[1]!] ?? 0), 0);
}

function longestSuit(cards: readonly string[]): "C" | "D" | "H" | "S" {
  const count = { C: 0, D: 0, H: 0, S: 0 };
  for (const id of cards) count[id[0] as keyof typeof count]++;
  const order = ["S", "H", "D", "C"] as const;
  return order.reduce((best, s) => (count[s] > count[best] ? s : best), "C" as "C" | "D" | "H" | "S");
}

/** Prosta licytacja: otwarcie 1 w najdłuższym kolorze przy 12+ PC, reszta pas. */
export function decideBid(ctx: KnowledgeContext, legal: readonly Bid[]): Bid {
  const contractsMade = ctx.auction.some((a) => a !== "pas");
  if (!contractsMade && hcp(ctx.ownHand) >= 12) {
    const want: Bid = { kind: "contract", level: 1, strain: longestSuit(ctx.ownHand) };
    if (legal.some((b) => JSON.stringify(b) === JSON.stringify(want))) return want;
  }
  return legal.find((b) => b.kind === "pass") ?? legal[0]!;
}

/** Gra najniższą legalną kartą (nie wygrywa lewy bez potrzeby). */
export function decidePlay(_ctx: KnowledgeContext, legal: readonly string[]): string {
  const byRank = (id: string) => "23456789TJQKA".indexOf(id[1]!);
  return legal.slice().sort((a, b) => byRank(a) - byRank(b))[0]!;
}
