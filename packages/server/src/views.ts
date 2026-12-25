import { cardId, SEATS, type Contract, type KnowledgeContext, type Seat } from "@brydz/core";
import { bidLabel, legalBids, legalPlays, type DealState, type TrickPlay } from "@brydz/engine";
import { guideFor } from "@brydz/tutor";
import type { PlayerView, TableView, TrickCard } from "@brydz/protocol";
import type { Room } from "./room.js";

/** Etykieta kontraktu, np. „4♠X”, „3BA”. */
export const contractLabel = (c: Pick<Contract, "level" | "strain" | "modifier">): string =>
  bidLabel({ kind: "contract", level: c.level, strain: c.strain }) + c.modifier;

/**
 * Wiedza uczestnika w danym stanie (ADR-0001): własna ręka, dziadek tylko po odkryciu,
 * publiczna licytacja i zagrania. Tylko ten obiekt trafia do trenera i botów.
 */
export function knowledgeOf(s: DealState, seat: Seat): KnowledgeContext {
  return {
    seat,
    ownHand: s.hands[seat].map(cardId),
    dummyHand: s.dummyRevealed && s.dummy ? s.hands[s.dummy].map(cardId) : null,
    auction: s.auction,
    contract: s.contract,
    trick: s.trick.map((p) => ({ seat: p.seat, cardId: cardId(p.card) })),
    play: s.completedTricks.flat().map((p) => ({ seat: p.seat, cardId: cardId(p.card) })),
    board: { dealer: s.config.dealer, vulnerable: (["NS", "EW"] as const).filter((side) => s.vulnerable[side]) },
  };
}

const toTrick = (cards: readonly TrickPlay[]): TrickCard[] =>
  cards.map((p) => ({ seat: p.seat, cardId: cardId(p.card) }));

/** Stół dla tabletu: bez zakrytych kart. Ręka dziadka tylko po odkryciu. */
export function tableView(room: Room): TableView {
  const s = room.state;
  const last = s.completedTricks.at(-1);
  return {
    roomCode: room.code,
    started: room.started,
    boardNo: s.config.boardNo,
    dealer: s.config.dealer,
    scoring: s.config.scoring,
    vulnerable: s.vulnerable,
    phase: s.phase,
    seats: SEATS.map((seat) => ({
      seat,
      controller: room.seats[seat].controller,
      name: room.seats[seat].name,
      online: room.seats[seat].controller === "bot" || room.isOnline(seat),
    })),
    auction: s.auction.map((e) => ({ seat: e.seat, label: bidLabel(e.bid) })),
    contract: s.contract ? contractLabel(s.contract) : null,
    declarer: s.contract?.declarer ?? null,
    dummy: s.dummy,
    dummyRevealed: s.dummyRevealed,
    dummyHand: s.dummyRevealed && s.dummy ? s.hands[s.dummy].map(cardId) : null,
    turn: s.turn,
    trick: toTrick(s.trick),
    lastTrick: last ? toTrick(last) : null,
    tricksWon: s.tricksWon,
    rubber: s.rubber
      ? { gamesWon: s.rubber.gamesWon, below: s.rubber.below, finished: s.rubber.finished, bonus: s.rubber.bonus }
      : null,
    training: room.training,
    revealed: Object.fromEntries([...room.revealed].map((seat) => [seat, s.hands[seat].map(cardId)])),
    tainted: room.tainted,
    result: s.result
      ? {
          contract: contractLabel(s.result.contract),
          declarer: s.result.declarer,
          made: s.result.contractResult.made,
          tricks: s.result.contractResult.tricks,
          nsDelta: s.result.nsDelta,
          breakdown: s.result.contractResult.breakdown,
        }
      : null,
  };
}

/** Kto gra teraz tym telefonem: własne miejsce, albo dziadek dla rozgrywającego. */
export function actingSeat(s: DealState, seat: Seat): Seat | null {
  if (s.turn === null) return null;
  if (s.turn === seat) return seat;
  if (s.phase === "playing" && s.contract && s.turn === s.dummy && s.contract.declarer === seat) return s.dummy;
  return null;
}

/** Widok telefonu: stół plus własna ręka i legalne ruchy, jeśli to kolej tego miejsca. */
export function playerView(room: Room, seat: Seat | null): PlayerView {
  const s = room.state;
  const actingFor = seat ? actingSeat(s, seat) : null;
  const hand = seat ? s.hands[seat].map(cardId) : [];
  const actingHand = actingFor ? s.hands[actingFor].map(cardId) : [];
  const legalBidList = actingFor && s.phase === "bidding" ? legalBids(s.config.dealer, s.auction, actingFor) : [];
  const legalCards =
    actingFor && s.phase === "playing" ? legalPlays(s.hands[actingFor], s.trick).map(cardId) : [];
  const guided = seat ? room.guided[seat] : false;
  const guide = seat && guided
    ? guideFor(knowledgeOf(s, seat), {
        phase: s.phase,
        turn: actingFor !== null,
        dummyPlay: actingFor !== null && actingFor !== seat,
      })
    : null;
  return { table: tableView(room), seat, hand, actingHand, actingFor, legalBids: legalBidList, legalCards, guided, guide };
}
