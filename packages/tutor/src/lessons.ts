import { bidLabel, cardSymbol, type Bid, type KnowledgeContext, type Seat, type Strain } from "@brydz/core";
import { analyzeHand, describeHand } from "./hand.js";
import { adviseCard, explainCall, recommendCall } from "./advise.js";

/** Ćwiczenie: odpowiedź jest liczona przez trenera, nie zapisana w danych (nie da się jej podejrzeć w odpowiedziach). */
export type Exercise =
  | { kind: "points"; prompt: string; hand: string[]; measure: "hcp" | "pc"; options: number[] }
  | { kind: "call"; prompt: string; hand: string[]; seat: Seat; auction: { seat: Seat; bid: Bid }[]; options: Bid[] }
  | { kind: "card"; prompt: string; hand: string[]; strain: Strain; options: string[] };

export interface Lesson {
  id: string;
  title: string;
  text: string;
  exercise?: Exercise;
}

/** Odpowiedź ucznia: liczba (punkty), odzywka albo karta. */
export type LessonAnswer = number | Bid | string;

export interface LessonResult {
  correct: boolean;
  text: string;
}

export const LESSONS: Lesson[] = [
  {
    id: "punkty-ph",
    title: "Punkty honorowe",
    text: "Asy są warte 4 punkty, króle 3, damy 2, walety 1. Suma tych punktów to punkty honorowe (PH). Policz je dla całej ręki.",
    exercise: {
      kind: "points",
      prompt: "Ile punktów honorowych (PH) ma ta ręka?",
      hand: ["SA", "S7", "S4", "HK", "H9", "H5", "DQ", "DJ", "D6", "C10", "C8", "C3", "C2"],
      measure: "hcp",
      options: [8, 10, 12, 14],
    },
  },
  {
    id: "punkty-pc",
    title: "Punkty do licytacji",
    text: "PC to PH plus 1 punkt za każdą kartę ponad czwartą w kolorze. Długi kolor przydaje się w licytacji i w grze.",
    exercise: {
      kind: "points",
      prompt: "Ile punktów do licytacji (PC) ma ta ręka?",
      hand: ["SA", "SK", "SJ", "S8", "S4", "HQ", "H7", "H2", "DK", "D9", "D3", "C6", "C2"],
      measure: "pc",
      options: [13, 14, 15, 16],
    },
  },
  {
    id: "otwarcie-1ba",
    title: "Otwarcie 1BA",
    text: "Zrównoważona ręka z 15–17 PC otwiera się 1 bez atutów (1BA). Układ 4-3-3-3 albo 4-4-3-2 liczy się jako zrównoważony.",
    exercise: {
      kind: "call",
      prompt: "Rozdający ty. Co otwierasz?",
      hand: ["SA", "SJ", "S5", "S3", "HK", "HQ", "H6", "DK", "D8", "D4", "CQ", "C8", "C5"],
      seat: "N",
      auction: [],
      options: [
        { kind: "contract", level: 1, strain: "NT" },
        { kind: "contract", level: 1, strain: "S" },
        { kind: "contract", level: 1, strain: "C" },
        { kind: "pass" },
      ],
    },
  },
  {
    id: "otwarcie-1s",
    title: "Otwarcie w starszym kolorze",
    text: "Ręka z 12+ PC i co najmniej 5 kartami w kolorze otwiera się w tym kolorze. W razie dwóch pięciokartowych kolorów wybieramy starszy.",
    exercise: {
      kind: "call",
      prompt: "Rozdający ty. Co otwierasz?",
      hand: ["SA", "SK", "SJ", "S8", "S4", "HQ", "H7", "H2", "DK", "D9", "D3", "C6", "C2"],
      seat: "N",
      auction: [],
      options: [
        { kind: "contract", level: 1, strain: "NT" },
        { kind: "contract", level: 1, strain: "S" },
        { kind: "contract", level: 1, strain: "C" },
        { kind: "pass" },
      ],
    },
  },
  {
    id: "stayman",
    title: "Stayman po 1BA",
    text: "Gdy partner otworzył 1BA, a ty masz 8+ PC i cztery karty w starszym kolorze, pytasz o dopasowanie odzywką 2♣ (Stayman).",
    exercise: {
      kind: "call",
      prompt: "Partner otworzył 1BA. Co odpowiadasz?",
      hand: ["SK", "S9", "S6", "S2", "HA", "H8", "H4", "DQ", "D7", "D3", "CK", "C9", "C5"],
      seat: "S",
      auction: [{ seat: "N", bid: { kind: "contract", level: 1, strain: "NT" } }],
      options: [
        { kind: "contract", level: 2, strain: "C" },
        { kind: "contract", level: 2, strain: "D" },
        { kind: "contract", level: 3, strain: "NT" },
        { kind: "pass" },
      ],
    },
  },
  {
    id: "zagranie-atak",
    title: "Pierwsza karta w obronie",
    text: "Atakując bez atutów, zwykle zagrywamy najniższą kartę z najdłuższego koloru. Pozostałe kolory dają mniej okazji do wzięcia lewy.",
    exercise: {
      kind: "card",
      prompt: "Grasz w obronie bez atutów. Którą kartą zaczynasz?",
      hand: ["SA", "S8", "S4", "H9", "H5", "H3", "DK", "DJ", "D7", "D2", "CQ", "C6", "C4"],
      strain: "NT",
      options: ["D2", "DK", "S4"],
    },
  },
  {
    id: "finezja",
    title: "Finezja",
    text: "Finezja to próba wzięcia lewy kartą niższą, gdy wyższa karta przeciwnika (zwykle króla) siedzi za naszą ręką. Działa z szansą około 50%, więc sprawdź najpierw, czy nie ma lepszego sposobu wzięcia lewy.",
  },
  {
    id: "liczenie",
    title: "Liczenie lew",
    text: "Przed zagraniem policz lewy: dla każdej pewnej lewy (asy, pewne sekwencje, atuty) i te, które można wyrobić długością lub finezją. Jeśli suma jest za mała, szukaj drugiego źródła lew.",
  },
];

const sameBid = (a: Bid, b: Bid) =>
  a.kind === b.kind && (a.kind !== "contract" || (b.kind === "contract" && a.level === b.level && a.strain === b.strain));

/** Sprawdza odpowiedź ucznia. Zwraca null, gdy lekcja nie ma ćwiczenia albo odpowiedź ma zły typ. */
export function checkLesson(id: string, answer: LessonAnswer): LessonResult | null {
  const lesson = LESSONS.find((l) => l.id === id);
  const ex = lesson?.exercise;
  if (!ex) return null;

  if (ex.kind === "points") {
    if (typeof answer !== "number") return null;
    const h = analyzeHand(ex.hand);
    const right = ex.measure === "hcp" ? h.hcp : h.pc;
    const why = `${describeHand(h)}. Liczymy: A=4, K=3, Q=2, J=1${ex.measure === "pc" ? ", plus 1 za każdą kartę ponad czwartą w kolorze" : ""}.`;
    return answer === right
      ? { correct: true, text: `Zgadza się: ${right}. ${why}` }
      : { correct: false, text: `Nie tym razem: prawidłowo ${right}. ${why}` };
  }

  if (ex.kind === "call") {
    if (typeof answer !== "object" || !("kind" in answer)) return null;
    const k: KnowledgeContext = {
      seat: ex.seat,
      ownHand: ex.hand,
      dummyHand: null,
      auction: ex.auction,
      contract: null,
      trick: [],
      play: [],
      board: { dealer: "N", vulnerable: [] },
    };
    const advice = recommendCall(k, ex.options);
    const right = advice.bid ?? { kind: "pass" as const };
    const correct = sameBid(answer, right);
    const why = advice.text;
    return correct
      ? { correct: true, text: `Zgadza się: ${bidLabel(right)}. ${why}` }
      : { correct: false, text: `Nie tym razem: prawidłowo ${bidLabel(right)}. ${why} Twoja odzywka ${bidLabel(answer)}: ${explainCall(k, answer).text}` };
  }

  if (typeof answer !== "string") return null;
  const k: KnowledgeContext = {
    seat: "W",
    ownHand: ex.hand,
    dummyHand: null,
    auction: [],
    contract: null,
    trick: [],
    play: [],
    board: { dealer: "N", vulnerable: [] },
  };
  const advice = adviseCard(k, "W", ex.hand, ex.options);
  const right = advice.cardId ?? ex.options[0]!;
  return answer === right
    ? { correct: true, text: `Zgadza się: ${cardSymbol(right)}. ${advice.text}` }
    : { correct: false, text: `Nie tym razem: prawidłowo ${cardSymbol(right)}. ${advice.text}` };
}
