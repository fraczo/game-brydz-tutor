import { bidLabel, type Bid, type KnowledgeContext } from "@brydz/core";
import { recommendCall, adviseCard } from "@brydz/tutor";

/**
 * Boty działają wyłącznie na KnowledgeContext swojego miejsca (ADR-0001) i wybierają
 * tylko spośród legalnych ruchów podanych przez serwer. Licytacja korzysta z tego samego
 * systemu co trener, więc bot i podpowiedź nie mogą sobie przeczyć.
 */

export function decideBid(ctx: KnowledgeContext, legal: readonly Bid[]): Bid {
  const advice = recommendCall(ctx, legal);
  if (advice.bid && legal.some((b) => bidLabel(b) === bidLabel(advice.bid!))) return advice.bid;
  return legal.find((b) => b.kind === "pass") ?? legal[0]!;
}

/** Gra zaleconą kartą (ta sama heurystyka co podpowiedź trenera). */
export function decidePlay(ctx: KnowledgeContext, legal: readonly string[]): string {
  const advice = adviseCard(ctx, ctx.seat, ctx.ownHand, legal);
  return advice.cardId && legal.includes(advice.cardId) ? advice.cardId : legal[0]!;
}
