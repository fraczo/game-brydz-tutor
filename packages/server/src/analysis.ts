import { cardId, cardSymbol, type KnowledgeContext, type Seat, type Side, sideOf, type Strain } from "@brydz/core";
import { moverOf, readPlay, sampleDeals, type Hands, type SolverNote } from "@brydz/tutor";
import type { DealState } from "@brydz/engine";
import type { AltView, ReviewDecisionView, ReviewView } from "@brydz/protocol";
import type { CardTricks, SolvePosition } from "./solver-protocol.js";
import { SolverError, type Solver } from "./solver.js";

const SAMPLE_SEED = 20251225;
const round1 = (n: number) => n.toFixed(1).replace(".", ",");
const pct = (n: number) => `${Math.round(n * 100)}%`;

export interface HintResult {
  note: SolverNote;
  /** Średnia strata względem najlepszej karty w każdej próbce (lewy), dla każdej karty. */
  meanRegret: Record<string, number>;
}

/**
 * Analiza z próbkami rozkładów (TUT-07/TUT-08): losuje rozkłady zgodne z wiedzą miejsca,
 * rozwiązuje każdą pozycję solverem i zlicza, która karta najczęściej nie traci lewy.
 * Dostaje wyłącznie KnowledgeContext (ADR-0001). Zwraca null, jeśli solver nie zdążył.
 */
export async function sampledHint(
  solver: Solver,
  k: KnowledgeContext,
  opts: { samples: number; budgetMs: number },
): Promise<HintResult | null> {
  const reading = readPlay(k);
  const mover = moverOf(k, reading);
  if (!k.contract || !mover) return null;
  const hands = sampleDeals(k, opts.samples, SAMPLE_SEED);
  const deadline = Date.now() + opts.budgetMs;
  const results: CardTricks[][] = [];
  for (const h of hands) {
    if (Date.now() > deadline) break;
    try {
      results.push(await solver.solve(positionOf(h, k.contract.strain, reading.leader ?? mover, k.trick)));
    } catch (err) {
      if (!(err instanceof SolverError)) throw err;
      break;
    }
  }
  if (results.length === 0) return null;
  return summarize(results, results.length);
}

function positionOf(
  hands: Hands,
  strain: Strain,
  leader: Seat,
  trick: readonly { seat: Seat; cardId: string }[],
): SolvePosition {
  return { hands, trump: strain, leader, trick: trick.map((t) => ({ seat: t.seat, cardId: t.cardId })) };
}

function summarize(results: CardTricks[][], n: number): HintResult {
  const cards = new Set(results[0]!.map((c) => c.cardId));
  const regretSum: Record<string, number> = {};
  const bestCount: Record<string, number> = {};
  const tricksSum: Record<string, number> = {};
  for (const id of cards) { regretSum[id] = 0; bestCount[id] = 0; tricksSum[id] = 0; }
  for (const r of results) {
    const best = Math.max(...r.map((c) => c.tricks));
    for (const c of r) {
      regretSum[c.cardId]! += best - c.tricks;
      tricksSum[c.cardId]! += c.tricks;
      if (c.tricks === best) bestCount[c.cardId]!++;
    }
  }
  const meanRegret: Record<string, number> = {};
  for (const id of cards) meanRegret[id] = regretSum[id]! / n;
  const ranked = [...cards].sort((a, b) => meanRegret[a]! - meanRegret[b]! || bestCount[b]! - bestCount[a]!);
  const top = ranked[0]!;
  const runner = ranked[1];
  const share = bestCount[top]! / n;
  const gap = runner ? meanRegret[runner]! - meanRegret[top]! : Infinity;
  const confidence: SolverNote["confidence"] =
    share >= 0.8 && gap >= 0.3 ? "wysoka" : share < 0.5 || gap < 0.15 ? "niska" : "średnia";
  let text = `Sprawdzam ${n} możliwych rozkładów kart (nie znasz ich, więc to przybliżenie). `
    + `${cardSymbol(top)} nie traci lewy w ${pct(share)} z nich.`;
  if (runner) {
    text += gap < 0.15
      ? ` ${cardSymbol(runner)} daje prawie tyle samo: zagrania są w tej chwili zbliżone.`
      : ` ${cardSymbol(runner)} traci średnio o ${round1(gap)} lewy więcej.`;
  }
  const note: SolverNote = {
    samples: n,
    bestCardId: top,
    bestShare: share,
    alternatives: ranked.slice(1, 3).map((id) => ({ cardId: id, meanRegret: meanRegret[id]! })),
    confidence,
    text,
  };
  return { note, meanRegret };
}

/** Dla kart, które wiadomo na pewno (analiza z pełną wiedzą): wartość każdej legalnej karty. */
export interface FullCardValues { best: number; tricks: Record<string, number> }

function fullPosition(before: DealState): SolvePosition | null {
  if (!before.contract || !before.turn) return null;
  return {
    hands: Object.fromEntries(
      (["N", "E", "S", "W"] as const).map((s) => [s, before.hands[s].map(cardId)]),
    ) as Hands,
    trump: before.contract.strain,
    leader: before.trick[0]?.seat ?? before.turn,
    trick: before.trick.map((p) => ({ seat: p.seat, cardId: cardId(p.card) })),
  };
}

export async function fullValues(solver: Solver, before: DealState): Promise<FullCardValues | null> {
  const pos = fullPosition(before);
  if (!pos) return null;
  const cards = await solver.solve(pos);
  const tricks: Record<string, number> = {};
  for (const c of cards) tricks[c.cardId] = c.tricks;
  return { best: Math.max(...cards.map((c) => c.tricks)), tricks };
}

export interface ReviewItem {
  index: number;
  seat: Seat;
  cardId: string;
  before: DealState;
  knowledge: KnowledgeContext;
}

const KNOWLEDGE_CHECK_LIMIT = 6;

/**
 * Recenzja rozdania po jego zakończeniu. Każda zagrana karta jest porównywana z najlepszą
 * przy pełnej wiedzy (wszystkie ręce). Najgroźniejsze decyzje oceniamy też z wiedzą gracza:
 * decyzja może być rozsądna przy tym, co wiedział, mimo że przy pełnej wiedzy była słabsza.
 */
export async function reviewPlays(solver: Solver, items: ReviewItem[]): Promise<ReviewView> {
  const decisions: ReviewDecisionView[] = [];
  const lossBySide: Record<Side, number> = { NS: 0, EW: 0 };
  for (const item of items) {
    const values = await fullValues(solver, item.before);
    if (!values) continue;
    const played = values.tricks[item.cardId] ?? values.best;
    const bestCardId = Object.keys(values.tricks).find((id) => values.tricks[id] === values.best) ?? item.cardId;
    const loss = values.best - played;
    lossBySide[sideOf(item.seat)] += loss;
    decisions.push({ index: item.index, seat: item.seat, cardId: item.cardId, bestCardId, loss, withKnowledge: null });
  }
  const flagged = decisions.filter((d) => d.loss > 0).sort((a, b) => b.loss - a.loss).slice(0, KNOWLEDGE_CHECK_LIMIT);
  for (const d of flagged) {
    const item = items.find((i) => i.index === d.index)!;
    const hint = await sampledHint(solver, item.knowledge, { samples: 8, budgetMs: 6000 }).catch(() => null);
    if (!hint) continue;
    const playedRegret = hint.meanRegret[d.cardId] ?? 0;
    d.withKnowledge = {
      bestCardId: hint.note.bestCardId,
      verdict: playedRegret < 0.5
        ? "Przy tym, co wiedział, ta karta była rozsądna."
        : `Przy tym, co wiedział, wyraźnie lepsze było zagranie ${cardSymbol(hint.note.bestCardId)}.`,
    };
  }
  return {
    decisions,
    lossBySide,
    note: "Recenzja obejmuje zagrania. Licytacji nie oceniamy w tej wersji. Strata przy pełnej wiedzy to nie zawsze błąd gracza.",
  };
}

/** „Sprawdź inaczej”: wartość wszystkich legalnych kart w tej pozycji, z pełną wiedzą. Nic nie zapisuje. */
export async function alternatives(solver: Solver, before: DealState, playedId: string): Promise<AltView["cards"] | null> {
  const pos = fullPosition(before);
  if (!pos) return null;
  const cards = await solver.solve(pos);
  const best = Math.max(...cards.map((c) => c.tricks));
  return cards
    .map((c) => ({ cardId: c.cardId, tricks: c.tricks, played: c.cardId === playedId, best: c.tricks === best }))
    .sort((a, b) => b.tricks - a.tricks);
}

