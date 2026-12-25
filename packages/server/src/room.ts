import { randomBytes } from "node:crypto";
import { cardId, SEATS, type Seat, type KnowledgeContext } from "@brydz/core";
import {
  bidLabel, legalBids, legalPlays, newDeal, reduce, replay, type Command, type DealState, type Event,
  type Rubber, type ScoringMode,
} from "@brydz/engine";
import { decideBid, decidePlay } from "@brydz/bots";
import type { ClientMessage } from "@brydz/protocol";
import type { Store } from "./db.js";
import { actingSeat } from "./views.js";

export interface SeatState {
  controller: "human" | "bot";
  name: string | null;
  /** Token telefonu, który obsadza miejsce (do odzyskania po rozłączeniu). */
  token: string | null;
}
export type Seats = Record<Seat, SeatState>;

export interface RoomOptions {
  code: string;
  scoring: ScoringMode;
  seed: string;
  seats?: Seats;
  /** Robr na początku bieżącego rozdania (nowy pokój: null). */
  startRubber?: Rubber | null;
  /** Opóźnienie ruchu bota (ms). Testy ustawiają 0. */
  botDelayMs?: number;
  /** Wywoływane po każdej zmianie stanu (rozgłoszenie). */
  onChange: (room: Room) => void;
}

export const emptySeats = (): Seats =>
  Object.fromEntries(SEATS.map((s) => [s, { controller: "bot", name: null, token: null }])) as Seats;

const BOT_DELAY_MS = 700;

function newToken(): string {
  return randomBytes(12).toString("hex");
}

/**
 * Pokój: jeden stół, jedna sekwencyjna kolejka komend (CLAUDE.md). Timery botów wracają do kolejki.
 * Serwer jest źródłem prawdy: klient wysyła komendę i dostaje nowy widok.
 */
export class Room {
  readonly code: string;
  readonly scoring: ScoringMode;
  readonly seed: string;
  seats: Seats;
  state: DealState;
  private seq = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private botPending = false;
  private online = new Set<Seat>();
  private readonly botDelayMs: number;
  private readonly onChange: (room: Room) => void;
  /** Robr, z którym zaczęło się bieżące rozdanie (potrzebny do odtworzenia). */
  startRubber: Rubber | null;

  constructor(
    opts: RoomOptions,
    private readonly store: Store | null,
    state?: DealState,
  ) {
    this.code = opts.code;
    this.scoring = opts.scoring;
    this.seed = opts.seed;
    this.seats = opts.seats ?? emptySeats();
    this.botDelayMs = opts.botDelayMs ?? BOT_DELAY_MS;
    this.onChange = opts.onChange;
    this.startRubber = opts.startRubber ?? null;
    this.state = state ?? newDeal({ seed: this.seed, boardNo: 1, scoring: this.scoring }, this.startRubber);
  }

  setOnline(seat: Seat, on: boolean): void {
    if (on) this.online.add(seat);
    else this.online.delete(seat);
  }

  isOnline(seat: Seat): boolean {
    return this.online.has(seat);
  }

  /** Miejsce, które obsadza dany token (albo null). */
  seatOfToken(token: string | null): Seat | null {
    if (!token) return null;
    return SEATS.find((s) => this.seats[s].token === token) ?? null;
  }

  /** Sterowanie ruchem w danej chwili: dziadkiem steruje rozgrywający. */
  controllerOfTurn(): "human" | "bot" | null {
    const s = this.state;
    if (s.turn === null) return null;
    const seat = s.turn === s.dummy && s.contract ? s.contract.declarer : s.turn;
    return this.seats[seat].controller;
  }

  /** Wykonuje ruch człowieka: sprawdza, kto steruje miejscem, potem komenda przez kolejkę. */
  submit(token: string | null, msg: ClientMessage): Promise<string | null> {
    return this.enqueue(() => {
      const actor = this.seatOfToken(token);
      if (!actor) return "to miejsce nie jest obsadzone przez ten telefon";
      const s = this.state;
      let cmd: Command | null = null;
      if (msg.type === "bid") {
        if (s.turn !== actor) return "nie twoja kolej";
        cmd = { type: "bid", seat: actor, bid: msg.bid };
      } else if (msg.type === "play") {
        const seat = s.turn;
        if (seat === null) return "nie trwa rozgrywka";
        if (actingSeat(s, actor) !== seat) return "nie twoja kolej";
        cmd = { type: "play", actor, seat, cardId: msg.cardId };
      }
      if (!cmd) return "nieobsługiwana komenda";
      const events = this.apply(cmd);
      const rejection = events.find((e) => e.type === "rejected");
      if (rejection && rejection.type === "rejected") return rejection.reason;
      this.afterChange();
      return null;
    });
  }

  /** Nowe rozdanie po zakończonym. Numer rozdania rośnie, robr jest kontynuowany. */
  nextDeal(): Promise<string | null> {
    return this.enqueue(() => {
      if (this.state.phase !== "finished" && this.state.phase !== "passed_out") return "rozdanie trwa";
      const rubber = this.state.rubber;
      this.startRubber = rubber;
      this.state = newDeal(
        { seed: this.seed, boardNo: this.state.config.boardNo + 1, scoring: this.scoring },
        rubber,
      );
      this.seq = 0;
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Zmiana sterowania miejscem (siadanie człowieka, oddanie botowi). */
  setSeat(token: string | null, seat: Seat, update: { controller: "human" | "bot"; name?: string }): Promise<string | null> {
    return this.enqueue(() => {
      const current = this.seats[seat];
      if (update.controller === "human") {
        if (current.controller === "human" && current.token !== token) return "miejsce zajęte";
        const previous = this.seatOfToken(token);
        if (previous && previous !== seat) this.seats[previous] = { controller: "bot", name: null, token: null };
        this.seats[seat] = { controller: "human", name: update.name ?? current.name, token: token ?? newToken() };
      } else {
        if (current.token && current.token !== token) return "miejsce zajęte przez człowieka";
        this.seats[seat] = { controller: "bot", name: null, token: null };
      }
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Czeka, aż kolejka będzie pusta (testy). */
  idle(): Promise<void> {
    return this.queue.then(() => undefined);
  }

  private enqueue<T>(fn: () => T): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  /** Wykonuje komendę: najpierw zapis, dopiero potem stan w pamięci. */
  private apply(cmd: Command): Event[] {
    const out = reduce(this.state, cmd);
    if (out.events.some((e) => e.type === "rejected")) return out.events;
    this.store?.appendCommand(this.code, this.state.config.boardNo, this.seq++, cmd);
    const wasOpen = this.state.phase === "bidding" || this.state.phase === "playing";
    this.state = out.state;
    if (wasOpen && (out.state.phase === "finished" || out.state.phase === "passed_out")) {
      this.store?.saveResult(this.code, out.state.config.boardNo, out.state.result);
      this.persistRoom();
    }
    return out.events;
  }

  private afterChange(): void {
    this.onChange(this);
    this.scheduleBot();
  }

  /** Uruchamia ruchy botów, jeśli kolej należy do bota (start pokoju, odtworzenie). */
  kick(): void {
    this.scheduleBot();
  }

  /** Jeśli kolej należy do bota, planuje jego ruch przez kolejkę. */
  private scheduleBot(): void {
    if (this.botPending || this.controllerOfTurn() !== "bot") return;
    this.botPending = true;
    setTimeout(() => {
      this.enqueue(() => {
        this.botPending = false;
        if (this.controllerOfTurn() !== "bot") return;
        this.botMove();
        this.onChange(this);
        this.scheduleBot();
      });
    }, this.botDelayMs);
  }

  private botMove(): void {
    const s = this.state;
    const seat = s.turn!;
    if (s.phase === "bidding") {
      const legal = legalBids(s.config.dealer, s.auction, seat);
      this.apply({ type: "bid", seat, bid: decideBid(this.knowledge(seat), legal) });
    } else if (s.phase === "playing") {
      const actor = seat === s.dummy ? s.contract!.declarer : seat;
      const legal = legalPlays(s.hands[seat], s.trick).map(cardId);
      const chosen = decidePlay(this.knowledge(seat), legal);
      this.apply({ type: "play", actor, seat, cardId: chosen });
    }
  }

  /** KnowledgeContext bota: tylko to, co wie jego miejsce (ADR-0001). */
  knowledge(seat: Seat): KnowledgeContext {
    const s = this.state;
    const dummyHand = s.dummyRevealed && s.dummy ? s.hands[s.dummy].map(cardId) : null;
    return {
      seat,
      ownHand: s.hands[seat].map(cardId),
      dummyHand,
      auction: s.auction.map((e) => bidLabel(e.bid)),
      play: s.completedTricks.flat().map((p) => cardId(p.card)),
      board: { dealer: s.config.dealer, vulnerable: (["NS", "EW"] as const).filter((side) => s.vulnerable[side]) },
    };
  }

  /** Zapisuje pokój (miejsca, numer rozdania, robr startowy). */
  persistRoom(): void {
    this.store?.saveRoom({
      code: this.code,
      seed: this.seed,
      scoring: this.scoring,
      boardNo: this.state.config.boardNo,
      seats: this.seats,
      startRubber: this.startRubber,
    });
  }

  /** Odtwarza pokój z dziennika (start serwera). */
  static restore(opts: RoomOptions, store: Store, boardNo: number, commands: Command[]): Room {
    const config = { seed: opts.seed, boardNo, scoring: opts.scoring };
    const state = replay(config, commands, opts.startRubber ?? null);
    const room = new Room(opts, store, state);
    room.seq = commands.length;
    return room;
  }
}

