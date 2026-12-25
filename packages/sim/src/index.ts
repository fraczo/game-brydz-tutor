import { cardId, SEATS, type Seat } from "@brydz/core";
import { createRng, legalBids, legalPlays, newDeal, reduce, type DealState, type ScoringMode } from "@brydz/engine";

export interface SimSummary {
  games: number;
  passedOut: number;
  made: number;
  failed: number;
  invariantErrors: string[];
}

/** Gra losowymi legalnymi ruchami; sprawdza niezmienniki rozdania. */
export function simulate(games: number, seed = "sim", scoring: ScoringMode = "robra"): SimSummary {
  const summary: SimSummary = { games, passedOut: 0, made: 0, failed: 0, invariantErrors: [] };
  for (let i = 1; i <= games; i++) {
    const rng = createRng(i * 2654435761);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
    let s: DealState = newDeal({ seed: `${seed}-${i}`, boardNo: i, scoring });
    for (let g = 0; g < 500 && s.phase === "bidding"; g++) {
      const seat: Seat = s.turn!;
      const opts = legalBids(s.config.dealer, s.auction, seat);
      const out = reduce(s, { type: "bid", seat, bid: rng() < 0.5 ? opts[0]! : pick(opts) });
      if (out.events.some((e) => e.type === "rejected")) summary.invariantErrors.push(`rozdanie ${i}: odrzucona odzywka`);
      s = out.state;
    }
    for (let g = 0; g < 500 && s.phase === "playing"; g++) {
      const seat: Seat = s.turn!;
      const actor = seat === s.dummy ? s.contract!.declarer : seat;
      const out = reduce(s, { type: "play", actor, seat, cardId: cardId(pick(legalPlays(s.hands[seat], s.trick))) });
      if (out.events.some((e) => e.type === "rejected")) summary.invariantErrors.push(`rozdanie ${i}: odrzucone zagranie`);
      s = out.state;
    }
    if (s.phase === "passed_out") {
      summary.passedOut++;
      continue;
    }
    if (s.phase !== "finished" || s.completedTricks.length !== 13) {
      summary.invariantErrors.push(`rozdanie ${i}: nie zakończono 13 lew (faza ${s.phase})`);
      continue;
    }
    const total = SEATS.reduce((n, seat) => n + s.hands[seat].length, 0);
    if (total !== 0) summary.invariantErrors.push(`rozdanie ${i}: karty zostały na rękach`);
    if (s.result!.contractResult.made) summary.made++;
    else summary.failed++;
  }
  return summary;
}

if (process.argv[1]?.endsWith("index.ts") && process.argv.includes("--run")) {
  const n = Number(process.argv[process.argv.indexOf("--games") + 1] ?? 1000);
  const r = simulate(n);
  console.log(JSON.stringify({ ...r, invariantErrors: r.invariantErrors.slice(0, 10) }, null, 2));
  process.exit(r.invariantErrors.length ? 1 : 0);
}
