import { cardId, nextSeat, partnerOf, sideOf, SEATS, type Seat, type Side } from "@brydz/core";
import { auctionStatus, isLegalBid, type AuctionEntry, type Bid, type Contract } from "./bidding.js";
import { deal, type Hands, isFullDeal } from "./deal.js";
import { isInHand, legalPlays, trickWinner, type TrickPlay } from "./play.js";
import { scoreContract, type ContractResult } from "./scoring.js";
import {
  addBelowLine,
  cycleVulnerability,
  newRubber,
  rubberVulnerability,
  type Rubber,
  type ScoringMode,
} from "./vulnerability.js";

export interface DealConfig {
  seed: string;
  boardNo: number;
  /** Rozdający. Domyślnie wg numeru rozdania (1 → N, 2 → E, …). */
  dealer?: Seat;
  scoring: ScoringMode;
}

export type Command =
  | { type: "bid"; seat: Seat; bid: Bid }
  /** `actor` wykonuje ruch; dla dziadka to rozgrywający (`actor` ≠ `seat`). */
  | { type: "play"; actor: Seat; seat: Seat; cardId: string };

export interface DealResult {
  contract: Contract;
  declarer: Seat;
  contractResult: ContractResult;
  /** Wynik rozdania z perspektywy N–S (łącznie z premią za robr, jeśli padła w tym rozdaniu). */
  nsDelta: number;
  rubberBonus: Record<Side, number>;
}

export type Event =
  | { type: "bid"; seat: Seat; bid: Bid }
  | { type: "auction_end"; passedOut: true }
  | { type: "auction_end"; passedOut: false; contract: Contract; declarer: Seat }
  | { type: "card"; seat: Seat; cardId: string }
  | { type: "dummy_revealed"; seat: Seat }
  | { type: "trick_won"; winner: Seat; cards: { seat: Seat; cardId: string }[] }
  | { type: "deal_end"; result: DealResult | null }
  | { type: "rejected"; reason: string };

export type Phase = "bidding" | "playing" | "finished" | "passed_out";

export interface DealState {
  readonly config: Required<DealConfig>;
  /** Ręce rozdane na początku (do recenzji i odtwarzania). */
  readonly dealt: Hands;
  /** Ręce pozostałe w grze. */
  readonly hands: Hands;
  readonly auction: readonly AuctionEntry[];
  readonly phase: Phase;
  readonly contract: Contract | null;
  readonly dummy: Seat | null;
  readonly dummyRevealed: boolean;
  readonly turn: Seat | null;
  readonly trick: readonly TrickPlay[];
  readonly completedTricks: readonly (readonly TrickPlay[])[];
  readonly tricksWon: Record<Side, number>;
  readonly vulnerable: Record<Side, boolean>;
  readonly rubber: Rubber | null;
  readonly result: DealResult | null;
  /** Zaakceptowane komendy, w kolejności. Wystarczą do odtworzenia rozdania. */
  readonly log: readonly Command[];
}

const defaultDealer = (boardNo: number): Seat => SEATS[(boardNo - 1) % 4]!;

/** Stan początkowy rozdania (licytacja). `rubber` z poprzedniego rozdania; zakończony robr zaczyna nowy. */
export function newDeal(input: DealConfig, rubber?: Rubber | null): DealState {
  const config: Required<DealConfig> = { ...input, dealer: input.dealer ?? defaultDealer(input.boardNo) };
  const dealt = deal(config.seed, config.boardNo);
  if (!isFullDeal(dealt)) throw new Error("Błędne rozdanie");
  const activeRubber = config.scoring === "robra" ? (rubber && !rubber.finished ? rubber : newRubber()) : null;
  const vulnerable =
    config.scoring === "robra" ? rubberVulnerability(activeRubber!) : cycleVulnerability(config.boardNo);
  return {
    config,
    dealt,
    hands: { N: [...dealt.N], E: [...dealt.E], S: [...dealt.S], W: [...dealt.W] },
    auction: [],
    phase: "bidding",
    contract: null,
    dummy: null,
    dummyRevealed: false,
    turn: config.dealer,
    trick: [],
    completedTricks: [],
    tricksWon: { NS: 0, EW: 0 },
    vulnerable,
    rubber: activeRubber,
    result: null,
    log: [],
  };
}

type Out = { state: DealState; events: Event[] };

const rejected = (state: DealState, reason: string): Out => ({
  state,
  events: [{ type: "rejected", reason }],
});

/**
 * Jedyne wejście do silnika: stan + komenda → nowy stan + zdarzenia.
 * Odrzucona komenda nie zmienia stanu i nie trafia do dziennika.
 */
export function reduce(state: DealState, cmd: Command): { state: DealState; events: Event[] } {
  return cmd.type === "bid" ? reduceBid(state, cmd) : reducePlay(state, cmd);
}

function reduceBid(state: DealState, cmd: Extract<Command, { type: "bid" }>): Out {
  if (state.phase !== "bidding") return rejected(state, "licytacja zakończona");
  if (!isLegalBid(state.config.dealer, state.auction, cmd.seat, cmd.bid)) {
    return rejected(state, "nielegalna odzywka");
  }
  const auction = [...state.auction, { seat: cmd.seat, bid: cmd.bid }];
  const events: Event[] = [{ type: "bid", seat: cmd.seat, bid: cmd.bid }];
  const base = { ...state, auction, log: [...state.log, cmd] };
  const status = auctionStatus(state.config.dealer, auction);
  if (!status.done) return { state: { ...base, turn: status.turn }, events };

  if (status.passedOut) {
    events.push({ type: "auction_end", passedOut: true });
    const next = { ...base, phase: "passed_out" as const, turn: null };
    events.push({ type: "deal_end", result: null });
    return { state: next, events };
  }
  const { contract } = status;
  const dummy = partnerOf(contract.declarer);
  events.push({ type: "auction_end", passedOut: false, contract, declarer: contract.declarer });
  return {
    state: {
      ...base,
      phase: "playing" as const,
      contract,
      dummy,
      turn: nextSeat(contract.declarer),
    },
    events,
  };
}

function reducePlay(state: DealState, cmd: Extract<Command, { type: "play" }>): Out {
  if (state.phase !== "playing" || !state.contract || state.turn === null) {
    return rejected(state, "nie trwa rozgrywka");
  }
  if (cmd.seat !== state.turn) return rejected(state, "nie kolej tego miejsca");
  const controlsSeat = cmd.actor === cmd.seat || (cmd.seat === state.dummy && cmd.actor === state.contract.declarer);
  if (!controlsSeat) return rejected(state, "tym miejscem steruje rozgrywający");

  const hand = state.hands[cmd.seat];
  const card = hand.find((c) => cardId(c) === cmd.cardId);
  if (!card) return rejected(state, "tej karty nie ma na ręce");
  if (!isInHand(legalPlays(hand, state.trick), card)) return rejected(state, "nielegalne zagranie (kolor)");

  const events: Event[] = [{ type: "card", seat: cmd.seat, cardId: cmd.cardId }];
  const hands = { ...state.hands, [cmd.seat]: hand.filter((c) => c !== card) };
  const trick = [...state.trick, { seat: cmd.seat, card }];
  const dummyRevealed = true;
  if (!state.dummyRevealed) events.push({ type: "dummy_revealed", seat: state.dummy! });
  const log = [...state.log, cmd];
  const base = { ...state, hands, trick, dummyRevealed, log };

  if (trick.length < 4) {
    return { state: { ...base, turn: nextSeat(cmd.seat) }, events };
  }

  const winner = trickWinner(trick, state.contract.strain === "NT" ? null : state.contract.strain);
  const tricksWon = { ...state.tricksWon, [sideOf(winner)]: state.tricksWon[sideOf(winner)] + 1 };
  events.push({
    type: "trick_won",
    winner,
    cards: trick.map((p) => ({ seat: p.seat, cardId: cardId(p.card) })),
  });
  const completedTricks = [...state.completedTricks, trick];
  const after = { ...base, trick: [] as TrickPlay[], completedTricks, tricksWon, turn: winner };
  if (completedTricks.length < 13) return { state: after, events };
  return finishDeal(after, events);
}

function finishDeal(state: DealState, events: Event[]) {
  const contract = state.contract!;
  const declarer = contract.declarer;
  const declSide = sideOf(declarer);
  const declTricks = state.tricksWon[declSide];
  const vul = state.vulnerable[declSide];
  const contractResult = scoreContract(contract, declTricks, vul);

  const bonusBefore = state.rubber?.bonus ?? { NS: 0, EW: 0 };
  let rubber = state.rubber;
  if (rubber && contractResult.below > 0) rubber = addBelowLine(rubber, declSide, contractResult.below);
  const rubberBonus = {
    NS: (rubber?.bonus.NS ?? 0) - bonusBefore.NS,
    EW: (rubber?.bonus.EW ?? 0) - bonusBefore.EW,
  };
  const sign = declSide === "NS" ? 1 : -1;
  const result: DealResult = {
    contract,
    declarer,
    contractResult,
    nsDelta: sign * contractResult.total + rubberBonus.NS - rubberBonus.EW,
    rubberBonus,
  };
  events.push({ type: "deal_end", result });
  return {
    state: { ...state, phase: "finished" as const, turn: null, rubber, result },
    events,
  };
}

/** Odtwarza rozdanie z dziennika komend. Rzuca wyjątkiem, jeśli którakolwiek komenda została odrzucona. */
export function replay(config: DealConfig, commands: readonly Command[], rubber?: Rubber | null): DealState {
  let state = newDeal(config, rubber);
  for (const cmd of commands) {
    const out = reduce(state, cmd);
    if (out.events.some((e) => e.type === "rejected")) {
      throw new Error(`Odrzucona komenda w dzienniku: ${JSON.stringify(cmd)}`);
    }
    state = out.state;
  }
  return state;
}

