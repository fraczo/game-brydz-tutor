import { nextSeat, sideOf, STRAINS, type Seat, type Strain } from "@brydz/core";

export type Bid =
  | { kind: "pass" }
  | { kind: "double" }
  | { kind: "redouble" }
  | { kind: "contract"; level: 1 | 2 | 3 | 4 | 5 | 6 | 7; strain: Strain };

export interface AuctionEntry {
  seat: Seat;
  bid: Bid;
}

export interface Contract {
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  strain: Strain;
  /** Stan kontry: bez zmian, skontrowana albo zrekontrowana. */
  modifier: "" | "X" | "XX";
  /** Rozgrywający: pierwszy z drużyny kontraktu, który zadeklarował ostateczną odmianę. */
  declarer: Seat;
}

export type AuctionStatus =
  | { done: false; turn: Seat }
  | { done: true; passedOut: true }
  | { done: true; passedOut: false; contract: Contract };

const strainRank = (s: Strain) => STRAINS.indexOf(s);
export const contractRank = (level: number, strain: Strain) => level * 5 + strainRank(strain);

/** Ostatnia odzywka różna od pasa. */
function lastCall(entries: readonly AuctionEntry[]): AuctionEntry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.bid.kind !== "pass") return entries[i];
  }
  return undefined;
}

function lastContract(entries: readonly AuctionEntry[]): AuctionEntry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.bid.kind === "contract") return entries[i];
  }
  return undefined;
}

export function auctionStatus(dealer: Seat, entries: readonly AuctionEntry[]): AuctionStatus {
  const turn = entries.length === 0 ? dealer : nextSeat(entries[entries.length - 1]!.seat);
  if (entries.length === 4 && entries.every((e) => e.bid.kind === "pass")) {
    return { done: true, passedOut: true };
  }
  const last = lastCall(entries);
  if (last && entries.length >= 3) {
    const tail = entries.slice(-3);
    const endedByPasses = tail.every((e) => e.bid.kind === "pass") && entries.indexOf(last) < entries.length - 3;
    if (endedByPasses) {
      const contractEntry = lastContract(entries)!;
      return { done: true, passedOut: false, contract: buildContract(entries, contractEntry) };
    }
  }
  return { done: false, turn };
}

function buildContract(entries: readonly AuctionEntry[], contractEntry: AuctionEntry): Contract {
  const bid = contractEntry.bid as Extract<Bid, { kind: "contract" }>;
  const side = sideOf(contractEntry.seat);
  const finalStrain = bid.strain;
  // Rozgrywający: pierwszy z drużyny kontraktu, który podał ostateczną odmianę.
  const declarer = entries.find(
    (e) => e.bid.kind === "contract" && e.bid.strain === finalStrain && sideOf(e.seat) === side,
  )!.seat;
  const after = entries.slice(entries.indexOf(contractEntry) + 1);
  const modifier = after.some((e) => e.bid.kind === "redouble") ? "XX" : after.some((e) => e.bid.kind === "double") ? "X" : "";
  return { level: bid.level, strain: finalStrain, modifier, declarer };
}

/** Czy odzywka jest legalna w tym momencie licytacji. */
export function isLegalBid(dealer: Seat, entries: readonly AuctionEntry[], seat: Seat, bid: Bid): boolean {
  const status = auctionStatus(dealer, entries);
  if (status.done || status.turn !== seat) return false;
  switch (bid.kind) {
    case "pass":
      return true;
    case "contract": {
      const last = lastContract(entries);
      if (!last) return true;
      const lastBid = last.bid as Extract<Bid, { kind: "contract" }>;
      return contractRank(bid.level, bid.strain) > contractRank(lastBid.level, lastBid.strain);
    }
    case "double": {
      const lc = lastCall(entries);
      if (!lc || lc.bid.kind !== "contract") return false;
      if (sideOf(lc.seat) === sideOf(seat)) return false;
      return !entries.slice(entries.indexOf(lc) + 1).some((e) => e.bid.kind === "double" || e.bid.kind === "redouble");
    }
    case "redouble": {
      const lc = lastCall(entries);
      if (!lc || lc.bid.kind !== "double") return false;
      return sideOf(lc.seat) !== sideOf(seat);
    }
  }
}

/** Wszystkie legalne odzywki dla miejsca (do menu na telefonie i do trenera). */
export function legalBids(dealer: Seat, entries: readonly AuctionEntry[], seat: Seat): Bid[] {
  const out: Bid[] = [{ kind: "pass" }];
  for (let level = 1; level <= 7; level++) {
    for (const strain of STRAINS) {
      const bid: Bid = { kind: "contract", level: level as 1, strain };
      if (isLegalBid(dealer, entries, seat, bid)) out.push(bid);
    }
  }
  for (const kind of ["double", "redouble"] as const) {
    if (isLegalBid(dealer, entries, seat, { kind })) out.push({ kind });
  }
  return out;
}

export const bidLabel = (bid: Bid): string => {
  if (bid.kind === "pass") return "pas";
  if (bid.kind === "double") return "X";
  if (bid.kind === "redouble") return "XX";
  const sym: Record<string, string> = { C: "♣", D: "♦", H: "♥", S: "♠", NT: "BA" };
  return `${bid.level}${sym[bid.strain]}`;
};

