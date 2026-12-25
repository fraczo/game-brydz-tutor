import { randomBytes } from "node:crypto";
import { cardId, cardSymbol, SEATS, type Seat } from "@brydz/core";
import {
  legalBids, legalPlays, newDeal, reduce, replay, type Command, type DealConfig, type DealState, type Event,
  type Rubber, type ScoringMode,
} from "@brydz/engine";
import { decideBid, decidePlay } from "@brydz/bots";
import { adviseCard, explainCall, meaningOf, recommendCall, type Advice } from "@brydz/tutor";
import type { AltView, AskKind, ClientMessage, ReviewView } from "@brydz/protocol";
import type { KnowledgeContext } from "@brydz/core";
import type { Store } from "./db.js";
import { actingSeat, knowledgeOf } from "./views.js";
import { alternatives, reviewPlays, sampledHint, type ReviewItem } from "./analysis.js";
import { sharedSolver } from "./solver.js";

/** Analiza z próbkami w podpowiedzi: liczba rozkładów i łączny limit czasu (ms). */
const HINT_SAMPLES = 20;
const HINT_BUDGET_MS = 8000;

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
  training?: boolean;
  tainted?: boolean;
  /** Czy stół został uruchomiony i może wykonywać ruchy. */
  started?: boolean;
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
  /** Robr, z którym zaczęło się bieżące rozdanie (potrzebny do odtworzenia). */
  startRubber: Rubber | null;
  training: boolean;
  /** Rozdanie cofane lub powtarzane w treningu. */
  tainted: boolean;
  started: boolean;
  /** Miejsca, których ręce są odsłonięte (tylko w treningu). */
  readonly revealed = new Set<Seat>();
  private seq = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private botPending = false;
  private readonly disconnectedHumans = {} as Partial<Record<Seat, SeatState>>;
  private reviewCache: { key: string; view: ReviewView } | null = null;
  /** Prowadzone rozdanie włączone przez każde miejsce (domyślnie tak). Nie jest zapisywane. */
  readonly guided: Record<Seat, boolean> = { N: true, E: true, S: true, W: true };
  private online = new Set<Seat>();
  private readonly botDelayMs: number;
  private readonly onChange: (room: Room) => void;

  constructor(opts: RoomOptions, private readonly store: Store | null, state?: DealState) {
    this.code = opts.code;
    this.scoring = opts.scoring;
    this.seed = opts.seed;
    this.seats = opts.seats ?? emptySeats();
    this.botDelayMs = opts.botDelayMs ?? BOT_DELAY_MS;
    this.onChange = opts.onChange;
    this.startRubber = opts.startRubber ?? null;
    this.training = opts.training ?? false;
    this.tainted = opts.tainted ?? false;
    this.started = opts.started ?? false;
    this.state = state ?? newDeal({ seed: this.seed, boardNo: 1, scoring: this.scoring }, this.startRubber);
  }

  private get config(): DealConfig {
    return { seed: this.seed, boardNo: this.state.config.boardNo, scoring: this.scoring };
  }

  setOnline(seat: Seat, on: boolean): void {
    if (on) {
      this.online.add(seat);
      const backup = this.disconnectedHumans[seat];
      if (backup) {
        this.seats[seat] = backup;
        delete this.disconnectedHumans[seat];
        this.persistRoom();
        this.afterChange();
      }
    } else {
      this.online.delete(seat);
      if (this.started && this.seats[seat].controller === "human") {
        this.disconnectedHumans[seat] = { ...this.seats[seat] };
        this.seats[seat] = { controller: "bot", name: null, token: null };
        this.persistRoom();
        this.afterChange();
      }
    }
  }

  isOnline(seat: Seat): boolean {
    return this.online.has(seat);
  }

  /** Miejsce, które obsadza dany token (albo null). */
  seatOfToken(token: string | null): Seat | null {
    if (!token) return null;
    return SEATS.find((s) => this.seats[s].token === token || this.disconnectedHumans[s]?.token === token) ?? null;
  }

  /** Kto steruje ruchem w danej chwili: dziadkiem steruje rozgrywający. */
  controllerOfTurn(): "human" | "bot" | null {
    const s = this.state;
    if (s.turn === null) return null;
    const seat = s.turn === s.dummy && s.contract ? s.contract.declarer : s.turn;
    return this.seats[seat].controller;
  }

  /** Ruch człowieka: sprawdza, kto steruje miejscem, potem komenda przez kolejkę. */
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
      const rejection = this.apply(cmd).find((e) => e.type === "rejected");
      if (rejection && rejection.type === "rejected") return rejection.reason;
      this.afterChange();
      return null;
    });
  }

  /** Nowe rozdanie po zakończonym. Numer rośnie, robr jest kontynuowany. */
  nextDeal(): Promise<string | null> {
    return this.enqueue(() => {
      if (this.state.phase !== "finished" && this.state.phase !== "passed_out") return "rozdanie trwa";
      const rubber = this.state.rubber;
      this.startRubber = rubber;
      this.state = newDeal({ seed: this.seed, boardNo: this.state.config.boardNo + 1, scoring: this.scoring }, rubber);
      this.seq = 0;
      this.tainted = false;
      this.revealed.clear();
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
        delete this.disconnectedHumans[seat];
        this.seats[seat] = { controller: "bot", name: null, token: null };
      }
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Tryb treningowy: włączenie i wyłączenie (wyłączenie zdejmuje odsłonięcia). */
  setTraining(on: boolean): Promise<string | null> {
    return this.enqueue(() => {
      if (this.started) return "tryb można ustawić przed rozpoczęciem gry";
      this.training = on;
      if (!on) this.revealed.clear();
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Odsłonięcie własnej ręki (telefon) albo wszystkich (gospodarz). Tylko w treningu. */
  reveal(token: string | null, scope: "self" | "all", on: boolean): Promise<string | null> {
    return this.enqueue(() => {
      if (!this.training) return "odsłanianie działa tylko w treningu";
      if (scope === "all") {
        if (on) SEATS.forEach((s) => this.revealed.add(s));
        else this.revealed.clear();
      } else {
        const seat = this.seatOfToken(token);
        if (!seat) return "nie masz miejsca przy stole";
        if (on) this.revealed.add(seat);
        else this.revealed.delete(seat);
      }
      this.afterChange();
      return null;
    });
  }

  /** Cofnięcie ostatniej decyzji (tylko w treningu). Dziennik jest obcinany, stan odtwarzany. */
  undo(): Promise<string | null> {
    return this.enqueue(() => {
      if (!this.training) return "cofanie działa tylko w treningu";
      const log = this.state.log;
      if (log.length === 0) return "nic do cofnięcia";
      const kept = log.slice(0, -1);
      this.store?.truncateCommands(this.code, this.state.config.boardNo, kept.length);
      this.store?.deleteResult(this.code, this.state.config.boardNo);
      this.state = replay(this.config, kept, this.startRubber);
      this.seq = kept.length;
      this.tainted = true;
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Powtórka rozdania: te same karty od początku licytacji (tylko w treningu). */
  retry(): Promise<string | null> {
    return this.enqueue(() => {
      if (!this.training) return "powtórka działa tylko w treningu";
      this.store?.clearCommands(this.code, this.state.config.boardNo);
      this.store?.deleteResult(this.code, this.state.config.boardNo);
      this.state = newDeal(this.config, this.startRubber);
      this.seq = 0;
      this.tainted = true;
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /**
   * Porada dla pytającego miejsca. Zwraca odpowiedź albo komunikat błędu.
   * Trener dostaje tylko KnowledgeContext tego miejsca (ADR-0001).
   */
  async ask(token: string | null, kind: AskKind, index?: number): Promise<Advice | string> {
    const res = await this.enqueue((): Advice | string | { advice: Advice; asker: KnowledgeContext } => {
      const seat = this.seatOfToken(token);
      if (!seat) return "nie masz miejsca przy stole";
      const s = this.state;
      if (kind === "hint") {
        const acting = actingSeat(s, seat);
        if (!acting) return "to nie twoja kolej";
        const k = knowledgeOf(s, acting);
        if (s.phase === "bidding") return recommendCall(k, legalBids(s.config.dealer, s.auction, acting));
        if (s.phase === "playing") {
          const legal = legalPlays(s.hands[acting], s.trick).map(cardId);
          // Próbki rozkładów liczy się z wiedzy pytającego (przy grze za dziadka: rozgrywającego).
          return { advice: adviseCard(k, acting, k.ownHand, legal), asker: knowledgeOf(s, seat) };
        }
        return "rozdanie nie trwa";
      }
      if (kind === "meaning") {
        if (index === undefined || !s.auction[index]) return "nie ma takiej odzywki";
        return meaningOf(knowledgeOf(s, seat), index);
      }
      return this.explainLast(seat);
    });
    if (typeof res === "string" || !("asker" in res)) return res;
    // Analiza solverem poza kolejką: nie blokuje innych komend pokoju.
    const hint = await sampledHint(sharedSolver(), res.asker, { samples: HINT_SAMPLES, budgetMs: HINT_BUDGET_MS })
      .catch(() => null);
    if (!hint) return res.advice;
    return { ...res.advice, text: `${res.advice.text} ${hint.note.text}`, solver: hint.note };
  }

  /** Zagrane karty z pozycją przed każdą z nich i wiedzą gracza, który decydował. */
  private playItems(): ReviewItem[] {
    const items: ReviewItem[] = [];
    let st = newDeal(this.config, this.startRubber);
    this.state.log.forEach((cmd, index) => {
      if (cmd.type === "play") {
        const knower = st.dummy && st.turn === st.dummy && st.contract ? st.contract.declarer : st.turn!;
        items.push({ index, seat: cmd.seat, cardId: cmd.cardId, before: st, knowledge: knowledgeOf(st, knower) });
      }
      st = reduce(st, cmd).state;
    });
    return items;
  }

  /** Recenzja zakończonego rozdania (po zakończeniu gry). Wynik jest zapamiętany dla tego dziennika. */
  async review(): Promise<ReviewView | string> {
    const snap = await this.enqueue((): string | { view: ReviewView } | { key: string; items: ReviewItem[] } => {
      const s = this.state;
      if (s.phase !== "finished" && s.phase !== "passed_out") return "recenzja jest dostępna po zakończeniu rozdania";
      const key = JSON.stringify(s.log);
      const cached = this.reviewCache;
      if (cached && cached.key === key) return { view: cached.view };
      return { key, items: this.playItems() };
    });
    if (typeof snap === "string") return snap;
    if ("view" in snap) return snap.view;
    const view = await reviewPlays(sharedSolver(), snap.items);
    this.reviewCache = { key: snap.key, view };
    return view;
  }

  /** „Sprawdź inaczej”: wartość kart w pozycji sprzed ruchu `index`. Nic nie zapisuje. */
  async alt(index: number): Promise<AltView | string> {
    const snap = await this.enqueue(() => {
      const s = this.state;
      if (s.phase !== "finished" && s.phase !== "passed_out") return "analiza dostępna po zakończeniu rozdania";
      const item = this.playItems().find((i) => i.index === index);
      return item ?? "nie ma takiej karty w tym rozdaniu";
    });
    if (typeof snap === "string") return snap;
    const cards = await alternatives(sharedSolver(), snap.before, snap.cardId);
    if (!cards) return "brak pozycji do analizy";
    return { index, cards };
  }

  /** Włącza lub wyłącza prowadzone rozdanie dla miejsca tego telefonu. */
  setGuided(token: string | null, on: boolean): Promise<string | null> {
    return this.enqueue(() => {
      const seat = this.seatOfToken(token);
      if (!seat) return "nie masz miejsca przy stole";
      this.guided[seat] = on;
      this.afterChange();
      return null;
    });
  }

  /** „Dlaczego?”: wyjaśnienie ostatniej własnej decyzji w tym rozdaniu, z wiedzą z chwili tej decyzji. */
  private explainLast(seat: Seat): Advice | string {
    const s = this.state;
    const log = s.log;
    let i = log.length - 1;
    while (i >= 0) {
      const cmd = log[i]!;
      if (cmd.type === "bid" ? cmd.seat === seat : cmd.actor === seat) break;
      i--;
    }
    if (i < 0) return "Jeszcze nie wykonałeś ruchu w tym rozdaniu.";
    const cmd = log[i]!;
    const before = replay(this.config, log.slice(0, i), this.startRubber);
    if (cmd.type === "bid") {
      return { ...explainCall(knowledgeOf(before, seat), cmd.bid), title: "Dlaczego ta odzywka?" };
    }
    const legal = legalPlays(before.hands[cmd.seat], before.trick).map(cardId);
    const advice = adviseCard(knowledgeOf(before, cmd.seat), cmd.seat, before.hands[cmd.seat].map(cardId), legal);
    const same = advice.cardId === cmd.cardId;
    const prefix = same
      ? "Zgadza się z podpowiedzią. "
      : `Zalecałem ${advice.cardId ? cardSymbol(advice.cardId) : "inną kartę"}, a zagrałeś ${cardSymbol(cmd.cardId)}. `;
    return { ...advice, title: "Dlaczego ta karta?", text: prefix + advice.text };
  }

  /** Wykonuje ruchy botów, dopóki kolej należy do bota (kolejka). */
  kick(): void {
    this.scheduleBot();
  }

  /** Uruchamia rozdanie po obsadzeniu lobby. Co najmniej jedno miejsce musi być ludzkie. */
  start(): Promise<string | null> {
    return this.enqueue(() => {
      if (this.started) return "gra już trwa";
      if (!SEATS.some((seat) => this.seats[seat].controller === "human")) return "obsadź co najmniej jedno miejsce człowiekiem";
      this.started = true;
      this.persistRoom();
      this.afterChange();
      return null;
    });
  }

  /** Zamyka bieżącą rozgrywkę i przywraca stół do pustego lobby. */
  reset(): Promise<string | null> {
    return this.enqueue(() => {
      this.store?.clearRoomHistory(this.code);
      this.seats = emptySeats();
      SEATS.forEach((seat) => delete this.disconnectedHumans[seat]);
      this.online.clear();
      this.started = false;
      this.training = false;
      this.tainted = false;
      this.startRubber = null;
      this.seq = 0;
      this.revealed.clear();
      this.reviewCache = null;
      this.state = newDeal({ seed: this.seed, boardNo: 1, scoring: this.scoring }, null);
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

  /** Jeśli kolej należy do bota, planuje jego ruch przez kolejkę. */
  private scheduleBot(): void {
    if (!this.started) return;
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
      this.apply({ type: "bid", seat, bid: decideBid(knowledgeOf(s, seat), legal) });
    } else if (s.phase === "playing") {
      const actor = seat === s.dummy ? s.contract!.declarer : seat;
      const legal = legalPlays(s.hands[seat], s.trick).map(cardId);
      this.apply({ type: "play", actor, seat, cardId: decidePlay(knowledgeOf(s, seat), legal) });
    }
  }

  private persistRoom(): void {
    this.store?.saveRoom({
      code: this.code,
      seed: this.seed,
      scoring: this.scoring,
      boardNo: this.state.config.boardNo,
      seats: this.seats,
      startRubber: this.startRubber,
      training: this.training,
      tainted: this.tainted,
      started: this.started,
    });
  }

  /** Zapisuje pokój (miejsca, numer rozdania, robr startowy, tryb). */
  save(): void {
    this.persistRoom();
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
