import {
  nextSeat, parseCard, SEATS, trickWinner, trumpOf, cardId, fullDeck, partnerOf,
  type KnowledgeContext, type Seat, type Suit,
} from "@brydz/core";

/** Rozkład kart: ręce wszystkich czterech miejsc (identyfikatory kart). */
export type Hands = Record<Seat, string[]>;

/** Stan rozgrywki odczytany wyłącznie z KnowledgeContext. */
export interface PlayReading {
  /** Miejsca, które nie mogą mieć koloru (pokazały go, nie dokładając). */
  voids: Record<Seat, Suit[]>;
  /** Liczba kart, które miejsce ma jeszcze na ręku. */
  remaining: Record<Seat, number>;
  /** Miejsce, które zaczyna bieżącą lewę (albo rozpoczynałoby, gdy lewa jest pusta). */
  leader: Seat | null;
}

/** Odczyt zagrań: pustki wynikające z niedołożenia do koloru oraz liczba kart na ręce. */
export function readPlay(k: KnowledgeContext): PlayReading {
  const voids = Object.fromEntries(SEATS.map((s) => [s, [] as Suit[]])) as Record<Seat, Suit[]>;
  const played = Object.fromEntries(SEATS.map((s) => [s, 0])) as Record<Seat, number>;
  if (!k.contract) return { voids, remaining: Object.fromEntries(SEATS.map((s) => [s, 13])) as Record<Seat, number>, leader: null };
  const trump = trumpOf(k.contract.strain);
  let leader: Seat = nextSeat(k.contract.declarer);
  const completed = k.play;
  for (let i = 0; i < completed.length; i += 4) {
    const group = completed.slice(i, i + 4);
    if (group.length < 4) break;
    const led = group[0]!.cardId[0] as Suit;
    for (const p of group) {
      played[p.seat]++;
      if (p.cardId[0] !== led && !voids[p.seat].includes(led)) voids[p.seat].push(led);
    }
    leader = trickWinner(group.map((p) => ({ seat: p.seat, card: parseCard(p.cardId) })), trump);
  }
  // Bieżąca lewa także dostarcza informacji o pustkach (zwycięzca poprzedniej lewy prowadzi).
  const current = k.trick;
  if (current.length > 0) {
    const led = current[0]!.cardId[0] as Suit;
    for (const p of current) {
      played[p.seat]++;
      if (p.cardId[0] !== led && !voids[p.seat].includes(led)) voids[p.seat].push(led);
    }
  }
  const remaining = Object.fromEntries(SEATS.map((s) => [s, 13 - played[s]!])) as Record<Seat, number>;
  return { voids, remaining, leader };
}

/** Miejsce, które zagra następne (dla bieżącej lewy). */
export function moverOf(k: KnowledgeContext, reading: PlayReading): Seat | null {
  if (!k.contract) return null;
  if (k.trick.length === 0) return reading.leader;
  return nextSeat(k.trick[k.trick.length - 1]!.seat);
}

/** Ręce znane uczestnikowi: własna i, po odkryciu, ręka dziadka (dziadek = partner rozgrywającego). */
export function knownHands(k: KnowledgeContext): Partial<Record<Seat, string[]>> {
  const known: Partial<Record<Seat, string[]>> = { [k.seat]: [...k.ownHand] };
  if (k.dummyHand && k.contract) known[partnerOf(k.contract.declarer)] = [...k.dummyHand];
  return known;
}

/** Prosty generator liczb pseudolosowych (mulberry32), deterministyczny dla seeda. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Losuje rozkłady kart zgodne z tym, co uczestnik wie: własne (i dziadka) ręce, zagrane karty,
 * pustki z zagrań. Nie używa wag z licytacji (wersja v1, udokumentowane w docs/RULES.md §9).
 * Zwraca do `count` rozkładów; przy zbyt ciasnych ograniczeniach pomija próbkę.
 */
export function sampleDeals(k: KnowledgeContext, count: number, seed: number): Hands[] {
  const reading = readPlay(k);
  const known = knownHands(k);
  const used = new Set<string>([...k.play, ...k.trick].map((p) => p.cardId));
  for (const hand of Object.values(known)) for (const id of hand!) used.add(id);
  const pool = fullDeck().map(cardId).filter((id) => !used.has(id));
  const unknownSeats = SEATS.filter((s) => known[s] === undefined);
  const rand = seededRandom(seed);
  const out: Hands[] = [];

  for (let n = 0; n < count; n++) {
    let assigned: Hands | null = null;
    for (let attempt = 0; attempt < 50 && !assigned; attempt++) {
      assigned = dealWithVoids(pool, unknownSeats, reading, known, rand);
    }
    if (assigned) out.push(assigned);
  }
  return out;
}

/**
 * Jedna próba: karty z puli po kolei trafiają do miejsc, które jeszcze mają wolne miejsca
 * i nie mają pustki w kolorze karty. Losowanie proporcjonalne do liczby wolnych miejsc.
 */
function dealWithVoids(
  pool: readonly string[],
  unknownSeats: readonly Seat[],
  reading: PlayReading,
  known: Partial<Record<Seat, string[]>>,
  rand: () => number,
): Hands | null {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const free: Record<Seat, number> = { ...reading.remaining };
  const hands = Object.fromEntries(SEATS.map((s) => [s, [...(known[s] ?? [])]])) as Hands;
  for (const card of shuffled) {
    const suit = card[0] as Suit;
    const candidates = unknownSeats.filter((s) => free[s] > 0 && !reading.voids[s].includes(suit));
    if (candidates.length === 0) return null;
    const total = candidates.reduce((sum, s) => sum + free[s], 0);
    let pick = rand() * total;
    let chosen = candidates[0]!;
    for (const s of candidates) {
      pick -= free[s];
      if (pick < 0) { chosen = s; break; }
    }
    hands[chosen].push(card);
    free[chosen]--;
  }
  return hands;
}
