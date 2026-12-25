import type { Bid, Seat, Side } from "@brydz/core";
export { PROTOCOL_VERSION } from "@brydz/core";

/** Kontrakt wszystkich komunikatów sieciowych. Zmiana niezgodna wstecz podbija PROTOCOL_VERSION. */

export type Phase = "bidding" | "playing" | "finished" | "passed_out";

export interface SeatInfo {
  seat: Seat;
  /** Czy miejsce obsadza człowiek (przez telefon), czy bot. */
  controller: "human" | "bot";
  name: string | null;
  online: boolean;
}

export interface TrickCard {
  seat: Seat;
  cardId: string;
}

/** Analiza z próbkami rozkładów (solver). Przybliżenie: rozkład kart nie jest znany. */
export interface SolverNoteView {
  samples: number;
  bestCardId: string;
  bestShare: number;
  alternatives: { cardId: string; meanRegret: number }[];
  confidence: "wysoka" | "średnia" | "niska";
  text: string;
}

/** Porada trenera wysyłana tylko do pytającego telefonu. */
export interface AdviceView {
  title: string;
  text: string;
  confidence: "wysoka" | "średnia" | "niska";
  ruleId: string | null;
  solver?: SolverNoteView;
}

/** Recenzja zagrania po zakończeniu rozdania (z pełną wiedzą; przy dużej stracie także z wiedzą gracza). */
export interface ReviewDecisionView {
  index: number;
  seat: Seat;
  cardId: string;
  bestCardId: string;
  loss: number;
  withKnowledge: null | { verdict: string; bestCardId: string };
}

export interface ReviewView {
  decisions: ReviewDecisionView[];
  lossBySide: Record<Side, number>;
  note: string;
}

/** „Sprawdź inaczej”: wartość legalnych kart w tej pozycji. Nie zmienia zapisu rozdania. */
export interface AltView {
  index: number;
  cards: { cardId: string; tricks: number; played: boolean; best: boolean }[];
}

export type AskKind = "hint" | "why" | "meaning";

export interface ResultView {
  contract: string;
  declarer: Seat;
  made: boolean;
  tricks: number;
  /** Wynik z perspektywy N–S (łącznie z premią za robr). */
  nsDelta: number;
  breakdown: { label: string; points: number }[];
}

/** Widok stołu: to, co widać na tablecie. Bez zakrytych kart. */
export interface TableView {
  roomCode: string;
  /** Lobby może być skonfigurowane przed pierwszym rozdaniem. */
  started: boolean;
  boardNo: number;
  dealer: Seat;
  scoring: "robra" | "punktowy";
  vulnerable: Record<Side, boolean>;
  phase: Phase;
  seats: SeatInfo[];
  auction: { seat: Seat; label: string }[];
  contract: string | null;
  declarer: Seat | null;
  dummy: Seat | null;
  dummyRevealed: boolean;
  /** Ręka dziadka – tylko po odkryciu. */
  dummyHand: string[] | null;
  turn: Seat | null;
  trick: TrickCard[];
  lastTrick: TrickCard[] | null;
  tricksWon: Record<Side, number>;
  rubber: { gamesWon: Record<Side, number>; below: Record<Side, number>; finished: boolean; bonus: Record<Side, number> } | null;
  result: ResultView | null;
  /** Tryb treningowy: karty mogą być odsłonięte, a rozdanie cofane. */
  training: boolean;
  /** Odsłonięte ręce (tylko w treningu). */
  revealed: Partial<Record<Seat, string[]>>;
  /** Rozdanie było cofane, więc wynik zapisany jest z oznaczeniem „z cofnięciem”. */
  tainted: boolean;
}

/** Wskazówka prowadzonego rozdania (tylko dla telefonu, którego dotyczy). */
export interface GuideView {
  title: string;
  text: string;
}

/** Widok telefonu: stół + własne karty i legalne ruchy. */
export interface PlayerView {
  table: TableView;
  seat: Seat | null;
  hand: string[];
  /** Ręka, którą steruje ten telefon: własna, a dla rozgrywającego także dziadka. */
  actingHand: string[];
  legalBids: Bid[];
  legalCards: string[];
  /** Miejsce, którym steruje ten telefon w tej chwili (także dziadek przez rozgrywającego). */
  actingFor: Seat | null;
  /** Czy miejsce ma włączone prowadzone rozdanie. */
  guided: boolean;
  /** Wskazówka prowadzonego rozdania dla tego telefonu (null, gdy wyłączone albo nie ma czego wyjaśniać). */
  guide: GuideView | null;
}

/** Ćwiczenie lekcji (bez poprawnej odpowiedzi: ocenia ją serwer). */
export type ExerciseView =
  | { kind: "points"; prompt: string; hand: string[]; measure: "hcp" | "pc"; options: number[] }
  | { kind: "call"; prompt: string; hand: string[]; seat: Seat; auction: { seat: Seat; bid: Bid }[]; options: Bid[] }
  | { kind: "card"; prompt: string; hand: string[]; strain: "C" | "D" | "H" | "S" | "NT"; options: string[] };

export interface LessonView {
  id: string;
  title: string;
  text: string;
  exercise?: ExerciseView;
}

export type LessonAnswer = number | string | Bid;

export interface LessonResultView {
  correct: boolean;
  text: string;
}

export type ClientMessage =
  | { type: "join"; roomCode: string; token?: string; role: "table" | "phone" }
  | { type: "sit"; seat: Seat; name: string }
  | { type: "bid"; bid: Bid }
  | { type: "play"; cardId: string }
  | { type: "next_deal" }
  | { type: "start" }
  | { type: "reset" }
  | { type: "set_controller"; seat: Seat; controller: "human" | "bot" }
  | { type: "training"; on: boolean }
  | { type: "reveal"; scope: "self" | "all"; on: boolean }
  | { type: "undo" }
  | { type: "retry" }
  | { type: "ask"; kind: AskKind; index?: number }
  | { type: "review" }
  | { type: "alt"; index: number }
  | { type: "guided"; on: boolean }
  | { type: "lesson_check"; id: string; answer: LessonAnswer }
  | { type: "ask_rules"; question: string };

export type ServerMessage =
  | { type: "joined"; roomCode: string; token: string | null; seat: Seat | null }
  | { type: "table"; view: TableView }
  | { type: "player"; view: PlayerView }
  | { type: "advice"; kind: AskKind; advice: AdviceView }
  | { type: "review"; review: ReviewView }
  | { type: "alt"; view: AltView }
  | { type: "lesson_result"; id: string; result: LessonResultView }
  | { type: "rules_answer"; text: string }
  | { type: "error"; message: string };

export const ROOM_CODE_LENGTH = 4;
