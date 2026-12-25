import { describe, expect, it } from "vitest";
import { fullDeck, cardId, type KnowledgeContext, type Seat } from "@brydz/core";
import { readPlay, sampleDeals } from "../src/index.js";

/**
 * Kontrakt 3BA, rozgrywający N. Lewa 1: E prowadzi SK, S dokłada S2, W S5, N S9 (bierze E).
 * Lewa 2 w toku: E prowadzi HA, S dokłada C3 (S nie ma kiera).
 * Ręka N: 12 kart znanych N (reszta kart rozdania przypisana losowo poza tym).
 */
function scenario(): KnowledgeContext {
  const all = fullDeck().map(cardId);
  const played = ["SK", "S2", "S5", "S9", "HA", "C3"];
  const rest = all.filter((c) => !played.includes(c));
  const nHand = rest.slice(0, 12); // 52 − 6 zagranych − 12 = 34 nieznanych kart: E 11, S 11, W 12 (po odjęciu), reszta ręka W/dziadek
  return {
    seat: "N" as Seat,
    ownHand: nHand,
    dummyHand: null,
    auction: [],
    contract: { level: 3, strain: "NT", modifier: "", declarer: "N" },
    trick: [
      { seat: "E", cardId: "HA" },
      { seat: "S", cardId: "C3" },
    ],
    play: [
      { seat: "E", cardId: "SK" },
      { seat: "S", cardId: "S2" },
      { seat: "W", cardId: "S5" },
      { seat: "N", cardId: "S9" },
    ],
    board: { dealer: "N", vulnerable: [] },
  };
}

describe("odczyt zagrań", () => {
  it("wykrywa pustki z niedołożenia i liczy karty na rękach", () => {
    const r = readPlay(scenario());
    expect(r.leader).toBe("E");
    expect(r.voids.S).toContain("H");
    expect(r.remaining).toEqual({ N: 12, E: 11, S: 11, W: 12 });
  });
});

describe("próbkowanie rozkładów", () => {
  it("zachowuje znane ręce, liczbę kart i pustki; każda karta występuje raz", () => {
    const k = scenario();
    const samples = sampleDeals(k, 25, 7);
    expect(samples.length).toBe(25);
    for (const h of samples) {
      expect([...h.N].sort()).toEqual([...k.ownHand].sort());
      expect(h.E.length + h.S.length + h.W.length + h.N.length).toBe(46);
      expect(h.S.some((c) => c[0] === "H")).toBe(false);
      const everything = [...h.N, ...h.E, ...h.S, ...h.W, ...k.play.map((p) => p.cardId), ...k.trick.map((p) => p.cardId)];
      expect(new Set(everything).size).toBe(52);
    }
  });

  it("jest deterministyczne dla tego samego seeda", () => {
    const k = scenario();
    expect(sampleDeals(k, 3, 11)).toEqual(sampleDeals(k, 3, 11));
  });
});
