import { partnerOf, type Bid, type Seat } from "@brydz/core";
import { describeHand, type HandInfo } from "./hand.js";

/**
 * Wersja szkoleniowa uproszczonego Wspólnego Języka (v0). Zakres i wartości są do zatwierdzenia
 * przez osobę grającą WJ (docs/superpowers/specs/2026-12-25-brydz-tutor-design.md, RULES §8).
 * Reguła ma warunek na kontekst licytacji (`when`) i na rękę (`hand`). Interpretacja cudzej
 * odzywki używa tylko `when`, nigdy ręki mówiącego.
 */

export type Call = Bid;

export interface CallContext {
  /** Licytacja przed odzywką, z miejscami. */
  readonly before: readonly { seat: Seat; bid: Bid }[];
  /** Miejsce, które składa odzywkę. */
  readonly seat: Seat;
  readonly dealer: Seat;
}

export interface Rule {
  id: string;
  call: Call;
  /** Opis odzywki: co znaczy w systemie. */
  meaning: string;
  forcing: boolean;
  /** Im wyższy, tym pierwszeństwo przy wyborze rekomendacji. */
  priority: number;
  when: (c: CallContext) => boolean;
  hand: (h: HandInfo) => boolean;
  /** Dlaczego ta odzywka, dla danej ręki (wyjaśnienie „Dlaczego?”). */
  explain: (h: HandInfo) => string;
}

const contract = (level: 1 | 2 | 3 | 4 | 5 | 6 | 7, strain: "C" | "D" | "H" | "S" | "NT"): Call => ({
  kind: "contract",
  level,
  strain,
});

/** Czy w licytacji były już odzywki inne niż pas. */
const nonPassCalls = (before: CallContext["before"]) => before.filter((e) => e.bid.kind !== "pass");
const isOpening = (c: CallContext) => nonPassCalls(c.before).length === 0;
/** Pierwsza odzywka (otwarcie) i miejsce, które ją złożyło. */
function opening(c: CallContext): { seat: Seat; bid: Bid } | undefined {
  return nonPassCalls(c.before)[0];
}
const partnerOpened = (c: CallContext, bid: (b: Bid) => boolean) => {
  const o = opening(c);
  return !!o && o.seat === partnerOf(c.seat) && bid(o.bid) && nonPassCalls(c.before).length === 1;
};
const isStrain = (b: Bid, s: "C" | "D" | "H" | "S" | "NT") => b.kind === "contract" && b.strain === s;

export const RULES: Rule[] = [
  // Otwarcia
  {
    id: "O-1BA",
    call: contract(1, "NT"),
    meaning: "1BA: 15–17 PC, układ zrównoważony.",
    forcing: false,
    priority: 90,
    when: isOpening,
    hand: (h) => h.pc >= 15 && h.pc <= 17 && h.balanced,
    explain: (h) => `${describeHand(h)}. To mieści się w zakresie 15–17 PC i układ jest zrównoważony, więc otwieram 1BA.`,
  },
  {
    id: "O-1C",
    call: contract(1, "C"),
    meaning: "1♣: silne i forsujące, 18+ PC, układ dowolny. Partner odpowiada 1♦ z 0–7 PC.",
    forcing: true,
    priority: 85,
    when: isOpening,
    hand: (h) => h.pc >= 18,
    explain: (h) => `${describeHand(h)}. Przy 18 PC i więcej otwieram silnie 1♣, bo partner musi usłyszeć, że mam silną rękę.`,
  },
  {
    id: "O-1H",
    call: contract(1, "H"),
    meaning: "1♥: naturalne, 12–17 PC, co najmniej 5 kart w kierach.",
    forcing: false,
    priority: 75,
    when: isOpening,
    hand: (h) => h.pc >= 12 && h.pc <= 17 && h.shape.H >= 5 && h.shape.H >= h.shape.S,
    explain: (h) => `${describeHand(h)}. Mam 5 lub więcej kierów i w zakresie 12–17 PC, więc otwieram w kierach.`,
  },
  {
    id: "O-1S",
    call: contract(1, "S"),
    meaning: "1♠: naturalne, 12–17 PC, co najmniej 5 kart w pikach.",
    forcing: false,
    priority: 75,
    when: isOpening,
    hand: (h) => h.pc >= 12 && h.pc <= 17 && h.shape.S >= 5 && h.shape.S > h.shape.H,
    explain: (h) => `${describeHand(h)}. Mam 5 lub więcej pików, więcej niż kierów, i 12–17 PC, więc otwieram w pikach.`,
  },
  {
    id: "O-1D",
    call: contract(1, "D"),
    meaning: "1♦: naturalne, 12–17 PC, co najmniej 4 karty w karo, bez piątki w starszym kolorze.",
    forcing: false,
    priority: 70,
    when: isOpening,
    hand: (h) => h.pc >= 12 && h.pc <= 17 && h.shape.D >= 4 && h.shape.H < 5 && h.shape.S < 5 && !h.balanced,
    explain: (h) => `${describeHand(h)}. Mam 4 karta w karo i brak piątki w kierach lub pikach, więc otwieram 1♦.`,
  },
  {
    id: "O-PAS",
    call: { kind: "pass" },
    meaning: "pas: za mało punktów na otwarcie (poniżej 12 PC, a przy 1♣ poniżej 18).",
    forcing: false,
    priority: 10,
    when: isOpening,
    hand: (h) => h.pc < 12,
    explain: (h) => `${describeHand(h)}. Poniżej 12 PC nie otwieram.`,
  },

  // Odpowiedzi na 1BA
  {
    id: "R-1BA-STAYMAN",
    call: contract(2, "C"),
    meaning: "2♣ (Stayman): pytanie o 4-kartowy starszy kolor, zapowiedź 8+ PC, forsuje.",
    forcing: true,
    priority: 80,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "NT")),
    hand: (h) => h.pc >= 8 && (h.shape.H >= 4 || h.shape.S >= 4),
    explain: (h) => `${describeHand(h)}. Mam 8 PC lub więcej i 4 karty w kierach lub pikach, więc pytam partnera 2♣.`,
  },
  {
    id: "R-1BA-3NT",
    call: contract(3, "NT"),
    meaning: "3BA: 10–15 PC, bez czwartej karty w starszym kolorze (bez Staymana).",
    forcing: false,
    priority: 60,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "NT")),
    hand: (h) => h.pc >= 10 && h.pc <= 15 && h.shape.H < 4 && h.shape.S < 4,
    explain: (h) => `${describeHand(h)}. Mam 10–15 PC i nie mam czwartej karty w starszym kolorze, więc idę do 3BA.`,
  },
  {
    id: "R-1BA-PAS",
    call: { kind: "pass" },
    meaning: "pas po 1BA: poniżej 8 PC bez kolorów do pytania.",
    forcing: false,
    priority: 10,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "NT")),
    hand: (h) => h.pc < 8 && h.shape.H < 4 && h.shape.S < 4,
    explain: (h) => `${describeHand(h)}. Za mało punktów na grę i nie mam czwartej karty w starszym kolorze, więc pasuję.`,
  },

  // Odpowiedzi na 1♣ (silne): negatywna 1♦
  {
    id: "R-1C-NEG",
    call: contract(1, "D"),
    meaning: "1♦ po 1♣: negatywna odzywka, 0–7 PC.",
    forcing: false,
    priority: 80,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "C")),
    hand: (h) => h.pc <= 7,
    explain: (h) => `${describeHand(h)}. Partner pokazał silną rękę, a ja mam 7 PC lub mniej, więc odpowiadam negatywnie 1♦.`,
  },

  // Odpowiedzi na naturalne otwarcie w kolorze
  {
    id: "R-RAISE-MAJOR",
    call: contract(2, "H"),
    meaning: "Podbicie w kierach: 3+ karty w kierach, 6–9 PC.",
    forcing: false,
    priority: 60,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "H")),
    hand: (h) => h.shape.H >= 3 && h.pc >= 6 && h.pc <= 9,
    explain: (h) => `${describeHand(h)}. Mam trzy karty w kierach i 6–9 PC, więc podbijam do 2♥.`,
  },
  {
    id: "R-RAISE-SPADE",
    call: contract(2, "S"),
    meaning: "Podbicie w pikach: 3+ karty w pikach, 6–9 PC.",
    forcing: false,
    priority: 60,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "S")),
    hand: (h) => h.shape.S >= 3 && h.pc >= 6 && h.pc <= 9,
    explain: (h) => `${describeHand(h)}. Mam trzy karty w pikach i 6–9 PC, więc podbijam do 2♠.`,
  },
  {
    id: "R-NEW-SUIT-1H",
    call: contract(1, "H"),
    meaning: "1♥ jako nowy kolor: 6+ PC, co najmniej 4 karty w kierach.",
    forcing: false,
    priority: 55,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "D")),
    hand: (h) => h.pc >= 6 && h.shape.H >= 4,
    explain: (h) => `${describeHand(h)}. Mam 6 PC lub więcej i 4 karty w kierach, więc pokazuję kier na poziomie jeden.`,
  },
  {
    id: "R-NEW-SUIT-1S",
    call: contract(1, "S"),
    meaning: "1♠ jako nowy kolor: 6+ PC, co najmniej 4 karty w pikach.",
    forcing: false,
    priority: 55,
    when: (c) => partnerOpened(c, (b) => isStrain(b, "D") || isStrain(b, "H")),
    hand: (h) => h.pc >= 6 && h.shape.S >= 4,
    explain: (h) => `${describeHand(h)}. Mam 6 PC lub więcej i 4 karty w pikach, więc pokazuję pik na poziomie jeden.`,
  },
  {
    id: "R-1BA-NO-FIT",
    call: contract(1, "NT"),
    meaning: "1BA: 6–10 PC bez dopasowania w kolorze partnera.",
    forcing: false,
    priority: 50,
    when: (c) => partnerOpened(c, (b) => b.kind === "contract" && b.level === 1),
    hand: (h) => h.pc >= 6 && h.pc <= 10 && h.balanced,
    explain: (h) => `${describeHand(h)}. Mam 6–10 PC, układ zrównoważony i brak dopasowania, więc odpowiadam 1BA.`,
  },
  {
    id: "R-PAS-LOW",
    call: { kind: "pass" },
    meaning: "pas: za mało punktów, żeby odpowiedzieć.",
    forcing: false,
    priority: 5,
    when: (c) => partnerOpened(c, () => true),
    hand: (h) => h.pc < 6,
    explain: (h) => `${describeHand(h)}. Za mało punktów na odpowiedź, więc pasuję.`,
  },
];

