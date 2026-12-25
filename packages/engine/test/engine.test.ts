import { describe, expect, it } from "vitest";
import { cardId, SEATS, type Seat } from "@brydz/core";
import {
  addBelowLine, auctionStatus, bidLabel, cycleVulnerability, deal, isLegalBid, legalBids, legalPlays,
  newDeal, newRubber, reduce, replay, scoreContract, trickWinner, createRng, type Bid, type Command,
  type DealState, type Contract,
} from "../src/index.js";

const c = (modifier: "" | "X" | "XX", level: 1 | 2 | 3 | 4 | 5 | 6 | 7, strain: "C" | "D" | "H" | "S" | "NT"): Contract => ({
  level, strain, modifier, declarer: "N",
});
const bid = (level: 1 | 2 | 3 | 4 | 5 | 6 | 7, strain: "C" | "D" | "H" | "S" | "NT"): Bid => ({ kind: "contract", level, strain });

/** Wykonuje licytację, zwraca stan. */
function bidAll(state: DealState, calls: [Seat, Bid][]): DealState {
  let s = state;
  for (const [seat, b] of calls) {
    const out = reduce(s, { type: "bid", seat, bid: b });
    expect(out.events.some((e) => e.type === "rejected"), JSON.stringify(out.events)).toBe(false);
    s = out.state;
  }
  return s;
}

describe("rozdanie", () => {
  it("daje 52 różne karty po 13 na miejsce", () => {
    const h = deal("seed-a", 1);
    const all = SEATS.flatMap((s) => h[s].map(cardId));
    expect(new Set(all).size).toBe(52);
    for (const s of SEATS) expect(h[s]).toHaveLength(13);
  });

  it("jest deterministyczne i zależy od numeru rozdania", () => {
    expect(deal("x", 3)).toEqual(deal("x", 3));
    expect(deal("x", 3)).not.toEqual(deal("x", 4));
  });

  it("rozdający rotuje wg numeru rozdania", () => {
    expect(newDeal({ seed: "s", boardNo: 1, scoring: "punktowy" }).turn).toBe("N");
    expect(newDeal({ seed: "s", boardNo: 2, scoring: "punktowy" }).turn).toBe("E");
    expect(newDeal({ seed: "s", boardNo: 5, scoring: "punktowy" }).turn).toBe("N");
  });

  it("cykl stref dla rozdań 1–16", () => {
    expect(cycleVulnerability(1)).toEqual({ NS: false, EW: false });
    expect(cycleVulnerability(2)).toEqual({ NS: true, EW: false });
    expect(cycleVulnerability(4)).toEqual({ NS: true, EW: true });
    expect(cycleVulnerability(17)).toEqual({ NS: false, EW: false });
  });
});

describe("licytacja", () => {
  const dealer: Seat = "N";

  it("cztery pasy: rozdanie passed out", () => {
    const entries = (["N", "E", "S", "W"] as Seat[]).map((seat) => ({ seat, bid: { kind: "pass" } as Bid }));
    expect(auctionStatus(dealer, entries)).toEqual({ done: true, passedOut: true });
  });

  it("1BA i trzy pasy kończą licytację, rozgrywający to pierwszy z drużyny kontraktu", () => {
    const s = bidAll(newDeal({ seed: "a", boardNo: 1, scoring: "punktowy" }), [
      ["N", bid(1, "NT")], ["E", { kind: "pass" }], ["S", { kind: "pass" }], ["W", { kind: "pass" }],
    ]);
    expect(s.phase).toBe("playing");
    expect(s.contract).toMatchObject({ level: 1, strain: "NT", modifier: "", declarer: "N" });
    expect(s.dummy).toBe("S");
    expect(s.turn).toBe("E");
  });

  it("rozgrywający: pierwszy z drużyny, który podał ostateczny kolor", () => {
    const s = bidAll(newDeal({ seed: "a", boardNo: 1, scoring: "punktowy" }), [
      ["N", bid(1, "S")], ["E", bid(1, "NT")], ["S", bid(2, "S")], ["W", { kind: "pass" }],
      ["N", { kind: "pass" }], ["E", { kind: "pass" }],
    ]);
    expect(s.contract?.declarer).toBe("N");
  });

  it("nie można podać niższej odzywki ani kontry partnera", () => {
    const base = newDeal({ seed: "a", boardNo: 1, scoring: "punktowy" });
    const s = bidAll(base, [["N", bid(2, "H")]]);
    expect(isLegalBid(s.config.dealer, s.auction, "E", bid(1, "S"))).toBe(false);
    expect(isLegalBid(s.config.dealer, s.auction, "E", { kind: "double" })).toBe(true);
    const s2 = bidAll(s, [["E", { kind: "double" }]]);
    expect(isLegalBid(s2.config.dealer, s2.auction, "W", { kind: "double" })).toBe(false);
  });

  it("kontra, rekontra i zmiana stanu kontraktu", () => {
    let s = bidAll(newDeal({ seed: "a", boardNo: 1, scoring: "punktowy" }), [
      ["N", bid(1, "H")], ["E", { kind: "double" }], ["S", { kind: "redouble" }],
      ["W", { kind: "pass" }], ["N", { kind: "pass" }], ["E", { kind: "pass" }],
    ]);
    expect(s.contract).toMatchObject({ modifier: "XX", declarer: "N" });
    expect(s.phase).toBe("playing");
    s = newDeal({ seed: "a", boardNo: 1, scoring: "punktowy" });
    expect(legalBids("N", [], "N").map(bidLabel)).toContain("1♣");
    expect(bidLabel({ kind: "contract", level: 3, strain: "NT" })).toBe("3BA");
  });

  it("odzywka spoza systemu jest legalna", () => {
    expect(isLegalBid("N", [], "N", { kind: "contract", level: 5, strain: "C" })).toBe(true);
  });
});

describe("zagrywanie", () => {
  const hand = [
    { suit: "S", rank: 10 }, { suit: "S", rank: 3 }, { suit: "H", rank: 12 },
  ] as const;

  it("obowiązek dokładania do koloru", () => {
    const trick = [{ seat: "N" as Seat, card: { suit: "S", rank: 7 } as const }];
    expect(legalPlays([...hand], trick).map(cardId)).toEqual(["ST", "S3"]);
    expect(legalPlays([{ suit: "H", rank: 12 } as const], trick)).toHaveLength(1);
  });

  it("zwycięzca lewy: atut bije, w przeciwnym razie najwyższa z koloru prowadzonego", () => {
    const trick = [
      { seat: "N" as Seat, card: { suit: "H", rank: 9 } as const },
      { seat: "E" as Seat, card: { suit: "H", rank: 14 } as const },
      { seat: "S" as Seat, card: { suit: "S", rank: 2 } as const },
      { seat: "W" as Seat, card: { suit: "H", rank: 10 } as const },
    ];
    expect(trickWinner(trick, null)).toBe("E");
    expect(trickWinner(trick, "S")).toBe("S");
  });
});

describe("punktacja kontraktu (wartości z tabel)", () => {
  it.each([
    ["4♠ wykonany", c("", 4, "S"), 10, false, 420],
    ["3BA wykonany", c("", 3, "NT"), 9, false, 400],
    ["2♠ wykonany", c("", 2, "S"), 8, false, 110],
    ["4♠X wykonany", c("X", 4, "S"), 10, false, 590],
    ["4♠ +1", c("", 4, "S"), 11, false, 450],
    ["6BA wykonany po stronie", c("", 6, "NT"), 12, true, 1440],
    ["7BA wykonany", c("", 7, "NT"), 13, false, 1520],
    ["4♠ -1", c("", 4, "S"), 9, false, -50],
    ["4♠ -1 po stronie", c("", 4, "S"), 9, true, -100],
    ["4♠X -1", c("X", 4, "S"), 9, false, -100],
    ["4♠X -2", c("X", 4, "S"), 8, false, -300],
    ["4♠X -3", c("X", 4, "S"), 7, false, -500],
    ["4♠X -1 po stronie", c("X", 4, "S"), 9, true, -200],
  ] as const)("%s", (_name, contract, tricks, vul, expected) => {
    expect(scoreContract(contract, tricks, vul).total).toBe(expected);
  });
});

describe("robr", () => {
  it("dwie partie dają robr, premia 700 za 2:0", () => {
    let r = newRubber();
    r = addBelowLine(r, "NS", 100);
    expect(r.gamesWon.NS).toBe(1);
    r = addBelowLine(r, "NS", 100);
    expect(r.finished).toBe(true);
    expect(r.bonus.NS).toBe(700);
  });

  it("strefa po wygraniu jednej partii", () => {
    const r = addBelowLine(newRubber(), "EW", 100);
    expect(r.gamesWon.EW).toBe(1);
    const next = newDeal({ seed: "s", boardNo: 2, scoring: "robra" }, r);
    expect(next.vulnerable).toEqual({ NS: false, EW: true });
  });
});

describe("pełne rozdania losowe", () => {
  /** Gra losowymi legalnymi ruchami. Zwraca końcowy stan i dziennik. */
  function playRandom(seed: string, boardNo: number, scoring: "robra" | "punktowy") {
    const rng = createRng(boardNo * 7919 + seed.length);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
    let s = newDeal({ seed, boardNo, scoring });
    for (let guard = 0; guard < 500 && s.phase === "bidding"; guard++) {
      const seat = s.turn!;
      const opts = legalBids(s.config.dealer, s.auction, seat);
      const b = rng() < 0.5 ? opts[0]! : pick(opts);
      s = reduce(s, { type: "bid", seat, bid: b }).state;
    }
    for (let guard = 0; guard < 500 && s.phase === "playing"; guard++) {
      const seat = s.turn!;
      const actor = seat === s.dummy ? s.contract!.declarer : seat;
      const card = pick(legalPlays(s.hands[seat], s.trick));
      const out = reduce(s, { type: "play", actor, seat, cardId: cardId(card) });
      expect(out.events.some((e) => e.type === "rejected")).toBe(false);
      s = out.state;
    }
    return s;
  }

  it("200 rozdań: 13 lew, puste ręce, odtworzenie z dziennika daje ten sam wynik", () => {
    for (let i = 1; i <= 200; i++) {
      const scoring = i % 2 ? "robra" : "punktowy";
      const s = playRandom(`seed-${i}`, i, scoring);
      expect(["finished", "passed_out"]).toContain(s.phase);
      if (s.phase === "finished") {
        expect(s.completedTricks).toHaveLength(13);
        expect(s.tricksWon.NS + s.tricksWon.EW).toBe(13);
        for (const seat of SEATS) expect(s.hands[seat]).toHaveLength(0);
        expect(s.result).not.toBeNull();
      }
      const again = replay({ seed: `seed-${i}`, boardNo: i, scoring }, s.log as Command[]);
      expect(again.phase).toBe(s.phase);
      expect(again.result).toEqual(s.result);
    }
  });

  it("odrzucona komenda nie zmienia stanu ani dziennika", () => {
    const s = newDeal({ seed: "z", boardNo: 1, scoring: "punktowy" });
    const out = reduce(s, { type: "bid", seat: "E", bid: { kind: "pass" } });
    expect(out.events[0]!.type).toBe("rejected");
    expect(out.state).toBe(s);
    expect(s.log).toHaveLength(0);
  });
});
