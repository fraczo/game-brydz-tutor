import { parentPort } from "node:worker_threads";
import { Dds, loadDds } from "bridge-dds";
import type { SolvePosition, SolveRequest, SolveResponse } from "./solver-protocol.js";

/**
 * Wątek roboczy solvera double dummy (bridge-dds, DDS w WebAssembly, Apache-2.0).
 * Blokujące wywołania są tu, żeby nie zatrzymywać serwera gry (CLAUDE.md: jedna kolejka na pokój).
 * Plik importuje tylko typy z solver-protocol, żeby działał też przez tsx.
 */
const dds = new Dds(await loadDds());

const SEAT_INDEX: Record<string, number> = { N: 0, E: 1, S: 2, W: 3 };
const SUIT_INDEX: Record<string, number> = { S: 0, H: 1, D: 2, C: 3 };
const RANK_CHARS = "23456789TJQKA";
const SEATS = ["N", "E", "S", "W"] as const;

/** Format PBN: „N:” i ręce N,E,S,W; każda ręka to kolory S.H.D.C z rangami malejąco. */
function toPbn(hands: SolvePosition["hands"]): string {
  const hand = (cards: string[]) =>
    ["S", "H", "D", "C"]
      .map((suit) => cards.filter((c) => c[0] === suit).map((c) => c[1]!).sort((a, b) => RANK_CHARS.indexOf(b) - RANK_CHARS.indexOf(a)).join(""))
      .join(".");
  return `N:${SEATS.map((s) => hand(hands[s])).join(" ")}`;
}

function toDds(p: SolvePosition) {
  return {
    trump: p.trump === "NT" ? 4 : SUIT_INDEX[p.trump]!,
    first: SEAT_INDEX[p.leader]!,
    currentTrickSuit: p.trick.map((t) => SUIT_INDEX[t.cardId[0]!]!),
    currentTrickRank: p.trick.map((t) => RANK_CHARS.indexOf(t.cardId[1]!) + 2),
    remainCards: toPbn(p.hands),
  };
}

parentPort!.on("message", (req: SolveRequest) => {
  try {
    const result = dds.SolveBoardPBN(toDds(req.position), -1, 3, 1);
    // DDS podaje po jednej karcie z każdej grupy równoważnych (bit `equals` = ranga równoważnej karty).
    const cards: { suit: number; rank: number; tricks: number }[] = [];
    for (let i = 0; i < result.cards; i++) {
      const suit = result.suit[i]!;
      const tricks = result.score[i]!;
      cards.push({ suit, rank: result.rank[i]!, tricks });
      for (let rank = 2; rank <= 14; rank++) {
        if ((result.equals[i]! >> rank) & 1) cards.push({ suit, rank, tricks });
      }
    }
    const res: SolveResponse = { id: req.id, ok: true, cards };
    parentPort!.postMessage(res);
  } catch (err) {
    const res: SolveResponse = { id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) };
    parentPort!.postMessage(res);
  }
});
