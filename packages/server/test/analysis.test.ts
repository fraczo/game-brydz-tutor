import { afterAll, describe, expect, it } from "vitest";
import { cardId, cardSymbol } from "@brydz/core";
import { newDeal, replay } from "@brydz/engine";
import { Room } from "../src/room.js";
import { Solver } from "../src/solver.js";
import { sampledHint } from "../src/analysis.js";
import { knowledgeOf } from "../src/views.js";
import { solverPositionOfDeal } from "./helpers.js";

/** Surowy identyfikator karty w tekście dla gracza, np. „HA”. */
const RAW_CARD = /\b[SHDC](?:[2-9TJQKA]|10)\b/;

const solver = new Solver(20000);
afterAll(() => solver.close());

async function finishedRoom(): Promise<Room> {
  for (const seed of ["analiza-1", "analiza-2", "analiza-3", "analiza-4", "analiza-5"]) {
    const room = new Room(
      { code: "1234", scoring: "punktowy", seed, botDelayMs: 0, onChange: () => undefined },
      null,
    );
    room.kick();
    const start = Date.now();
    while (room.state.phase !== "finished" && room.state.phase !== "passed_out" && Date.now() - start < 15000) {
      await new Promise((r) => setTimeout(r, 20));
    }
    await room.idle();
    if (room.state.phase === "finished") return room;
  }
  throw new Error("żadne z testowych rozdań nie zakończyło się kontraktem");
}

describe("solver double dummy (bridge-dds)", () => {
  it("zwraca wartość dokładnie dla legalnych kart osoby zaczynającej lewę", async () => {
    const deal = newDeal({ seed: "solver-1", boardNo: 1, scoring: "punktowy" });
    const pos = solverPositionOfDeal(deal);
    const cards = await solver.solve(pos);
    const leaderCards = pos.hands[pos.leader].slice().sort();
    expect(cards.map((c) => c.cardId).sort()).toEqual(leaderCards);
    for (const c of cards) expect(c.tricks).toBeGreaterThanOrEqual(0);
    for (const c of cards) expect(c.tricks).toBeLessThanOrEqual(13);
    expect(cardId(deal.hands[deal.turn!][0]!)).toBeTypeOf("string");
  });
});

describe("recenzja i „Sprawdź inaczej”", () => {
  it("ocenia każde zagranie i sumy strat zgadzają się", async () => {
    const room = await finishedRoom();
    const review = await room.review();
    if (typeof review === "string") throw new Error(review);
    expect(review.decisions.length).toBe(52);
    for (const d of review.decisions) {
      expect(d.loss).toBeGreaterThanOrEqual(0);
      expect(d.bestCardId).toMatch(/^[SHDC][2-9TJQKA]$/);
    }
    const total = review.decisions.reduce((sum, d) => sum + d.loss, 0);
    expect(review.lossBySide.NS + review.lossBySide.EW).toBe(total);
    expect(review.note).toContain("Licytacji");
    const verdicts = review.decisions.flatMap((d) => d.withKnowledge?.verdict ?? []);
    expect(verdicts.length).toBeGreaterThan(0);
    for (const v of verdicts) expect(v).not.toMatch(RAW_CARD);
    // Drugie wywołanie korzysta z pamięci podręcznej (ten sam wynik).
    expect(await room.review()).toEqual(review);
  }, 90000);

  it("„Sprawdź inaczej” pokazuje wszystkie karty i zaznacza zagraną", async () => {
    const room = await finishedRoom();
    const firstPlay = room.state.log.findIndex((c) => c.type === "play");
    const alt = await room.alt(firstPlay);
    if (typeof alt === "string") throw new Error(alt);
    expect(alt.cards.filter((c) => c.played).length).toBe(1);
    expect(alt.cards.some((c) => c.best)).toBe(true);
    // Zapis rozdania się nie zmienia.
    expect(room.state.log.filter((c) => c.type === "play").length).toBe(52);
  }, 60000);

  it("recenzja jest niedostępna w trakcie rozdania", async () => {
    const room = new Room({ code: "9999", scoring: "punktowy", seed: "trwa", botDelayMs: 100000, onChange: () => undefined }, null);
    expect(await room.review()).toBe("recenzja jest dostępna po zakończeniu rozdania");
  });
});



describe("podpowiedź z próbkami w połowie rozdania", () => {
  it("zwraca pewność i najlepszą kartę z legalnych dla grającego", async () => {
    const room = await finishedRoom();
    const cardPlays = room.state.log.map((c, i) => ({ c, i })).filter((x) => x.c.type === "play");
    const cut = cardPlays[20]!.i;
    const state = replay({ seed: room.seed, boardNo: room.state.config.boardNo, scoring: room.scoring }, room.state.log.slice(0, cut), room.startRubber);
    const k = knowledgeOf(state, state.turn!);
    const hint = await sampledHint(solver, k, { samples: 10, budgetMs: 15000 });
    expect(hint).not.toBeNull();
    const note = hint!.note;
    expect(note.samples).toBeGreaterThan(0);
    expect(note.samples).toBeLessThanOrEqual(10);
    expect(note.bestShare).toBeGreaterThanOrEqual(0);
    expect(note.bestShare).toBeLessThanOrEqual(1);
    expect(["wysoka", "średnia", "niska"]).toContain(note.confidence);
    expect(k.ownHand).toContain(note.bestCardId);
    expect(note.text).toContain(cardSymbol(note.bestCardId));
    expect(note.text).not.toMatch(RAW_CARD);
  }, 60000);
});
