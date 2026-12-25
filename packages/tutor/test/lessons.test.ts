import { describe, expect, it } from "vitest";
import type { Bid } from "@brydz/core";
import { checkLesson, guideFor, LESSONS, type Exercise } from "../src/index.js";

const bidOf = (bid: Bid) => bid;

describe("lekcje i ćwiczenia", () => {
  it("poprawne odpowiedzi są liczone przez trenera", () => {
    expect(checkLesson("punkty-ph", 10)?.correct).toBe(true);
    expect(checkLesson("punkty-pc", 14)?.correct).toBe(true);
    expect(checkLesson("otwarcie-1ba", bidOf({ kind: "contract", level: 1, strain: "NT" }))?.correct).toBe(true);
    expect(checkLesson("otwarcie-1s", bidOf({ kind: "contract", level: 1, strain: "S" }))?.correct).toBe(true);
    expect(checkLesson("stayman", bidOf({ kind: "contract", level: 2, strain: "C" }))?.correct).toBe(true);
    expect(checkLesson("zagranie-atak", "D2")?.correct).toBe(true);
  });

  it("zła odpowiedź dostaje wyjaśnienie z poprawną wartością", () => {
    const res = checkLesson("punkty-ph", 14);
    expect(res?.correct).toBe(false);
    expect(res?.text).toContain("prawidłowo 10");
    expect(checkLesson("zagranie-atak", "DK")?.correct).toBe(false);
  });

  it("zły typ odpowiedzi i nieznana lekcja dają null", () => {
    expect(checkLesson("punkty-ph", "D2")).toBeNull();
    expect(checkLesson("nieistnieje", 1)).toBeNull();
    expect(checkLesson("finezja", 1)).toBeNull();
  });

  it("każde ćwiczenie ma co najmniej dwie opcje i identyfikatory są unikalne", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LESSONS) {
      const ex: Exercise | undefined = l.exercise;
      if (ex) expect(ex.options.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("prowadzone rozdanie", () => {
  const k = (ownHand: string[]) => ({
    seat: "N" as const,
    ownHand,
    dummyHand: null,
    auction: [],
    contract: null,
    trick: [],
    play: [],
    board: { dealer: "N" as const, vulnerable: [] },
  });

  it("przy otwarciu mówi o liczbie punktów", () => {
    const note = guideFor(k(["SA", "SK", "SJ", "S8", "S4", "HQ", "H7", "H2", "DK", "D9", "D3", "C6", "C2"]), {
      phase: "bidding", turn: true, dummyPlay: false,
    });
    expect(note?.text).toContain("14 PC");
  });

  it("poza swoją kolejką nie podpowiada", () => {
    expect(guideFor(k(["SA"]), { phase: "bidding", turn: false, dummyPlay: false })).toBeNull();
  });
});
