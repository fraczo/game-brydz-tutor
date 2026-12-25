import { bidLabel, cardSymbol, parseCard, partnerOf, sideOf, trickWinner, trumpOf, type Bid, type KnowledgeContext, type Seat } from "@brydz/core";
import { analyzeHand, describeHand } from "./hand.js";
import { RULES, type CallContext, type Rule } from "./system.js";

export type Confidence = "wysoka" | "średnia" | "niska";

/** Wynik analizy z próbkami rozkładów (solver). Przybliżenie, bo rozkład kart nie jest znany. */
export interface SolverNote {
  samples: number;
  bestCardId: string;
  /** Odsetek próbek, w których najlepsza karta nie traci lewy. */
  bestShare: number;
  alternatives: { cardId: string; meanRegret: number }[];
  confidence: Confidence;
  text: string;
}

/** Odpowiedź trenera dla gracza. Zawsze krótka, po polsku, z uzasadnieniem. */
export interface Advice {
  title: string;
  text: string;
  confidence: Confidence;
  /** Identyfikator reguły, jeśli odpowiedź pochodzi z systemu. */
  ruleId: string | null;
  /** Zalecana odzywka (strukturalnie, do botów i interfejsu). */
  bid?: Bid;
  /** Zalecana karta (identyfikator). */
  cardId?: string;
  /** Analiza z próbkami rozkładów, jeśli została wykonana. */
  solver?: SolverNote;
}

const sameCall = (a: Bid, b: Bid) =>
  a.kind === b.kind && (a.kind !== "contract" || (b.kind === "contract" && a.level === b.level && a.strain === b.strain));

const label = bidLabel;

function ctxAt(auction: KnowledgeContext["auction"], index: number, dealer: Seat): CallContext {
  return { before: auction.slice(0, index), seat: auction[index]!.seat, dealer };
}

function bestRule(candidates: Rule[]): Rule | undefined {
  return candidates.slice().sort((a, b) => b.priority - a.priority)[0];
}

/**
 * Rekomendacja odzywki dla własnej ręki. Wybiera najwyższy priorytet spośród legalnych reguł,
 * których warunki kontekstu i ręki są spełnione. Korzysta wyłącznie z KnowledgeContext.
 */
export function recommendCall(k: KnowledgeContext, legal: readonly Bid[]): Advice {
  const hand = analyzeHand(k.ownHand);
  const ctx: CallContext = { before: k.auction, seat: k.seat, dealer: k.board.dealer };
  const matches = RULES.filter(
    (r) => legal.some((b) => sameCall(b, r.call)) && r.when(ctx) && r.hand(hand),
  );
  const rule = bestRule(matches);
  if (rule) {
    return {
      title: `Zalecam: ${label(rule.call)}`,
      text: `${rule.meaning} ${rule.explain(hand)}`,
      confidence: rule.forcing ? "wysoka" : "średnia",
      ruleId: rule.id,
      bid: rule.call,
    };
  }
  const pass = legal.find((b) => b.kind === "pass");
  if (pass) {
    return {
      title: "Zalecam: pas",
      text: `${describeHand(hand)}. W wersji szkoleniowej systemu nie ma tu odzywki dla tej ręki, więc pasuję. Sprawdź w podręczniku, czy partner nie oczekuje innej odpowiedzi.`,
      confidence: "niska",
      ruleId: null,
      bid: pass,
    };
  }
  return { title: "Brak rekomendacji", text: "Nie mam tu odzywki w wersji szkoleniowej systemu.", confidence: "niska", ruleId: null };
}

/**
 * Znaczenie odzywki w licytacji (Co to znaczy?). Zależy tylko od kontekstu i odzywki,
 * nigdy od ręki mówiącego: nie zakładamy, że przeciwnik ma to, co zadeklarował.
 */
export function meaningOf(k: KnowledgeContext, index: number): Advice {
  const entry = k.auction[index];
  if (!entry) return { title: "Brak odzywki", text: "Nie ma odzywki o tym numerze.", confidence: "niska", ruleId: null };
  const ctx = ctxAt(k.auction, index, k.board.dealer);
  const rule = bestRule(RULES.filter((r) => sameCall(r.call, entry.bid) && r.when(ctx)));
  const who = `${entry.seat} mówi ${label(entry.bid)}`;
  if (rule) return { title: who, text: rule.meaning, confidence: "wysoka", ruleId: rule.id };
  return {
    title: who,
    text: "Ta odzywka nie pasuje do wersji szkoleniowej systemu. Gra to dopuszcza, ale nie ma tu opisu, więc nie zakładam, co oznacza.",
    confidence: "niska",
    ruleId: null,
  };
}

/**
 * Wyjaśnienie własnej odzywki („Dlaczego?”). Przyjmuje KnowledgeContext z chwili tej decyzji.
 */
export function explainCall(k: KnowledgeContext, bid: Bid): Advice {
  const hand = analyzeHand(k.ownHand);
  const ctx: CallContext = { before: k.auction, seat: k.seat, dealer: k.board.dealer };
  const rule = bestRule(RULES.filter((r) => sameCall(r.call, bid) && r.when(ctx) && r.hand(hand)));
  if (rule) return { title: `Dlaczego ${label(bid)}?`, text: rule.explain(hand), confidence: "wysoka", ruleId: rule.id };
  return {
    title: `Dlaczego ${label(bid)}?`,
    text: `${describeHand(hand)}. Dla tej ręki i tej sytuacji nie ma w wersji szkoleniowej odzywki ${label(bid)}.`,
    confidence: "niska",
    ruleId: null,
  };
}

/**
 * Podpowiedź zagrania. Zasady: partner bierze lewę → najniższa; mogę wziąć lewę → najniższa, która bierze;
 * inaczej najniższa. Nie zagląda w ręce innych miejsc (tylko w KnowledgeContext).
 */
export function adviseCard(k: KnowledgeContext, seat: Seat, hand: readonly string[], legal: readonly string[]): Advice {
  const byRank = (a: string, b: string) => "23456789TJQKA".indexOf(a[1]!) - "23456789TJQKA".indexOf(b[1]!);
  const trump = k.contract ? trumpOf(k.contract.strain) : null;

  if (k.trick.length === 0) {
    const counts = { S: 0, H: 0, D: 0, C: 0 } as Record<string, number>;
    for (const id of hand) counts[id[0]!]!++;
    const suits = Object.keys(counts).filter((s) => s !== trump);
    const longest = suits.sort((a, b) => counts[b]! - counts[a]!)[0];
    const pick = legal.filter((id) => id[0] === longest).sort(byRank)[0] ?? [...legal].sort(byRank)[0]!;
    return {
      title: `Zalecam: ${cardSymbol(pick)}`,
      cardId: pick,
      text: "Atakuję najniższą kartą z najdłuższego koloru, bez atutów. Zwykle to bezpieczny początek, zanim zobaczę rękę dziadka.",
      confidence: "średnia",
      ruleId: null,
    };
  }

  const plays = k.trick.map((p) => ({ seat: p.seat, card: parseCard(p.cardId) }));
  const winner = trickWinner(plays, trump);
  const partnerWinning = winner === partnerOf(seat) || sideOf(winner) === sideOf(seat);
  const lowest = [...legal].sort(byRank)[0]!;
  if (partnerWinning) {
    return {
      title: `Zalecam: ${cardSymbol(lowest)}`,
      cardId: lowest,
      text: `Partner bierze lewę, więc dokładam najniższą kartą, żeby nie oddać wartościowej karty.`,
      confidence: "średnia",
      ruleId: null,
    };
  }
  const winning = legal
    .filter((id) => trickWinner([...plays, { seat, card: parseCard(id) }], trump) === seat)
    .sort(byRank);
  if (winning.length > 0) {
    return {
      title: `Zalecam: ${cardSymbol(winning[0]!)}`,
      cardId: winning[0],
      text: "Mogę wziąć lewę najniższą kartą, która bije. Biorę lewę tanio.",
      confidence: "średnia",
      ruleId: null,
    };
  }
  return {
    title: `Zalecam: ${cardSymbol(lowest)}`,
    cardId: lowest,
    text: "Nie mogę wziąć lewy, więc zagrywam najniższą kartę i nie oddaję wartości.",
    confidence: "średnia",
    ruleId: null,
  };
}

