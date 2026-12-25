import { describe, expect, it } from "vitest";
import type { Bid, KnowledgeContext, Seat } from "@brydz/core";
import { analyzeHand, adviseCard, explainCall, meaningOf, recommendCall, RULES } from "../src/index.js";

const k = (over: Partial<KnowledgeContext> & Pick<KnowledgeContext, "seat" | "ownHand">): KnowledgeContext => ({
  dummyHand: null,
  auction: [],
  contract: null,
  trick: [],
  play: [],
  board: { dealer: "N", vulnerable: [] },
  ...over,
});
const pass: Bid = { kind: "pass" };
const bid = (level: 1 | 2 | 3 | 4 | 5 | 6 | 7, strain: "C" | "D" | "H" | "S" | "NT"): Bid => ({ kind: "contract", level, strain });

/** Ręka w układzie 4-3-3-3 z podanym punktowaniem (kolory wypełnione młodszymi kartami). */
// Ręka z 15 PC (PH) i układem 4-3-3-3.
const balanced16 = ["SA", "SJ", "S5", "S3", "HK", "HQ", "H6", "DK", "D8", "D4", "CQ", "C8", "C5"];
const hearts5 = ["HA", "HK", "HJ", "H8", "H4", "SA", "S7", "S3", "DQ", "D5", "C9", "C6", "C2"]; // 5 kierów, 12 PC?

describe("analiza ręki", () => {
  it("liczy PH i PC (dodatek za długość)", () => {
    const h = analyzeHand(["SA", "SK", "SQ", "SJ", "S2", "HA", "H2", "D2", "C2", "C3", "C4", "C5", "C6"]);
    expect(h.hcp).toBe(4 + 3 + 2 + 1 + 4);
    // 5 pików i 5 treflów: po +1 za każdą kartę ponad czwartą.
    expect(h.pc).toBe(h.hcp + 2);
    expect(h.pattern).toEqual([5, 5, 2, 1]);
  });

  it("rozpoznaje układ zrównoważony", () => {
    expect(analyzeHand(balanced16).balanced).toBe(true);
    expect(analyzeHand(hearts5).balanced).toBe(false);
  });
});

describe("rekomendacja odzywki (otwarcia)", () => {
  it("15 PC zrównoważone: 1BA", () => {
    const a = recommendCall(k({ seat: "N", ownHand: balanced16 }), [pass, bid(1, "C"), bid(1, "D"), bid(1, "H"), bid(1, "S"), bid(1, "NT")]);
    expect(a.bid).toEqual(bid(1, "NT"));
    expect(a.ruleId).toBe("O-1BA");
  });

  it("19 PC: 1♣ silnie", () => {
    const hand = ["SA", "SK", "S9", "HA", "HK", "HQ", "H6", "DA", "DK", "D8", "CQ", "C8", "C5"];
    const a = recommendCall(k({ seat: "N", ownHand: hand }), [pass, bid(1, "C"), bid(1, "D"), bid(1, "H"), bid(1, "S")]);
    expect(a.ruleId).toBe("O-1C");
    expect(a.confidence).toBe("wysoka");
  });

  it("5 kierów i 13 PC: 1♥ (nie 1♦)", () => {
    const hand = ["HA", "HK", "HJ", "H8", "H4", "SA", "S7", "S3", "DQ", "D5", "C9", "C6", "C2"];
    const a = recommendCall(k({ seat: "N", ownHand: hand }), [pass, bid(1, "C"), bid(1, "D"), bid(1, "H"), bid(1, "S")]);
    expect(a.bid).toEqual(bid(1, "H"));
  });

  it("słaba ręka: pas", () => {
    const hand = ["S7", "S5", "S3", "S2", "H8", "H6", "H4", "D9", "D7", "D3", "C8", "C6", "C4"];
    const a = recommendCall(k({ seat: "N", ownHand: hand }), [pass, bid(1, "C"), bid(1, "D"), bid(1, "H"), bid(1, "S")]);
    expect(a.bid).toEqual(pass);
  });

  it("wyjaśnienie zawiera punkty i uzasadnienie", () => {
    const a = recommendCall(k({ seat: "N", ownHand: balanced16 }), [pass, bid(1, "NT")]);
    expect(a.text).toContain("15–17 PC");
    expect(a.text).toContain("15 PC");
  });
});

describe("odpowiedzi partnera", () => {
  const afterPartner1NT = [{ seat: "N" as Seat, bid: bid(1, "NT") }, { seat: "E" as Seat, bid: pass }];
  it("8+ PC z czwartą kartą w starszym kolorze: Stayman 2♣", () => {
    const hand = ["SK", "S9", "S5", "S2", "HA", "H8", "H3", "DQ", "D4", "CK", "C8", "C5", "C2"];
    const a = recommendCall(k({ seat: "S", ownHand: hand, auction: afterPartner1NT }), [pass, bid(2, "C"), bid(3, "NT")]);
    expect(a.ruleId).toBe("R-1BA-STAYMAN");
  });

  it("odpowiedź 1♦ na silne 1♣ z 6 PC (negatywna)", () => {
    // 6 PC: HQ, DJ, CK; układ 4-3-3-3.
    const hand = ["S9", "S7", "S5", "S2", "HQ", "H8", "H3", "DJ", "D4", "D2", "CK", "C8", "C5"];
    const auction = [{ seat: "N" as Seat, bid: bid(1, "C") }, { seat: "E" as Seat, bid: pass }];
    const a = recommendCall(k({ seat: "S", ownHand: hand, auction }), [pass, bid(1, "D"), bid(1, "H")]);
    expect(a.ruleId).toBe("R-1C-NEG");
  });
});

describe("znaczenie cudzej odzywki (Co to znaczy?)", () => {
  it("1♣ przeciwnika: silne, 18+ — niezależnie od jego ręki", () => {
    const auction = [{ seat: "N" as Seat, bid: bid(1, "C") }];
    // Ręka E nie ma znaczenia: wyjaśnienie zależy tylko od kontekstu i odzywki.
    const m1 = meaningOf(k({ seat: "W", ownHand: ["S2"], auction }), 0);
    const m2 = meaningOf(k({ seat: "W", ownHand: balanced16, auction }), 0);
    expect(m1).toEqual(m2);
    expect(m1.text).toContain("18+");
  });

  it("odzywka spoza systemu: nie zgadujemy znaczenia", () => {
    const auction = [{ seat: "N" as Seat, bid: bid(5, "C") }];
    const m = meaningOf(k({ seat: "E", ownHand: balanced16, auction }), 0);
    expect(m.ruleId).toBeNull();
    expect(m.text).toContain("nie pasuje do wersji szkoleniowej");
  });

  it("wyjaśnienie własnej odzywki wskazuje regułę", () => {
    const e = explainCall(k({ seat: "N", ownHand: balanced16 }), bid(1, "NT"));
    expect(e.ruleId).toBe("O-1BA");
  });
});

describe("podpowiedź zagrania", () => {
  const base = k({ seat: "E", ownHand: [], contract: { level: 3, strain: "NT", modifier: "", declarer: "S" } });

  it("partner bierze lewę: najniższa karta", () => {
    const a = adviseCard(
      { ...base, trick: [{ seat: "N", cardId: "H2" }, { seat: "E", cardId: "HK" }] },
      "W",
      ["HA", "H9", "H3"],
      ["HA", "H9", "H3"],
    );
    expect(a.cardId).toBe("H3");
  });

  it("mogę wziąć lewę tanio: najniższa kartą, która bije", () => {
    const a = adviseCard(
      { ...base, trick: [{ seat: "N", cardId: "H5" }] },
      "E",
      ["HA", "HJ", "H2"],
      ["HA", "HJ", "H2"],
    );
    expect(a.cardId).toBe("HJ");
    expect(a.title).toBe("Zalecam: J♥");
  });

  it("atak: najniższa z najdłuższego koloru", () => {
    const a = adviseCard({ ...base, trick: [] }, "W", ["SA", "S9", "S3", "HK"], ["SA", "S9", "S3", "HK"]);
    expect(a.cardId).toBe("S3");
  });
});

describe("system", () => {
  it("każda reguła ma unikalny identyfikator i niepusty opis", () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES) expect(r.meaning.length).toBeGreaterThan(10);
  });
});
