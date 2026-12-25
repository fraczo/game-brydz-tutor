import { useEffect, useRef, useState, type ReactNode } from "react";
import { bidLabel, SEATS, type Bid, type Seat } from "@brydz/core";
import type { AdviceView, AskKind, LessonAnswer, LessonResultView, LessonView, PlayerView } from "@brydz/protocol";
import { openLink, type Link } from "../lib/socket.js";
import { cardText, SEAT_NAME } from "../lib/cards.js";

const tokenKey = (code: string) => `brydz:token:${code}`;
const SUITS = ["S", "H", "D", "C"] as const;
const STRAINS = ["C", "D", "H", "S", "NT"] as const;
const STRAIN_SYMBOL: Record<string, string> = { C: "♣", D: "♦", H: "♥", S: "♠", NT: "BA" };

/** Klucz odzywki do porównania z listą legalnych ruchów. */
export const bidKey = (b: Bid): string =>
  b.kind === "contract" ? `${b.level}${b.strain}` : b.kind === "pass" ? "pass" : b.kind === "double" ? "X" : "XX";

/** Telefon gracza: własna ręka, licytacja i zagrania. Bez przewijania. */
export function PhoneApp() {
  const params = new URLSearchParams(location.search);
  const [code, setCode] = useState(params.get("r") ?? "");
  const [joinedCode, setJoinedCode] = useState<string | null>(params.get("r") && /^\d{4}$/.test(params.get("r")!) ? params.get("r") : null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<{ kind: AskKind; advice: AdviceView } | null>(null);
  const [lessonResult, setLessonResult] = useState<{ id: string; result: LessonResultView } | null>(null);
  const [rulesAnswer, setRulesAnswer] = useState<string | null>(null);
  const linkRef = useRef<Link | null>(null);

  useEffect(() => {
    if (!joinedCode) return;
    const token = localStorage.getItem(tokenKey(joinedCode)) ?? undefined;
    const link: Link = openLink(
      (m) => {
        if (m.type === "player") {
          setView(m.view);
          setError(null);
        }
        if (m.type === "joined" && m.token) localStorage.setItem(tokenKey(joinedCode), m.token);
        if (m.type === "advice") setAdvice({ kind: m.kind, advice: m.advice });
        if (m.type === "lesson_result") setLessonResult({ id: m.id, result: m.result });
        if (m.type === "rules_answer") setRulesAnswer(m.text);
        if (m.type === "error") setError(m.message);
      },
      () => link.send({ type: "join", roomCode: joinedCode, role: "phone", token }),
    );
    linkRef.current = link;
    return () => link.close();
  }, [joinedCode]);

  if (!joinedCode) {
    return (
      <Screen>
        <h1 className="text-2xl font-bold text-amber-200">Dołącz do stołu</h1>
        <input
          inputMode="numeric"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="Kod z tabletu"
          className="w-48 rounded-xl bg-black/30 px-4 py-3 text-center font-mono text-3xl tracking-widest"
        />
        <button
          disabled={!/^\d{4}$/.test(code)}
          onClick={() => setJoinedCode(code)}
          className="rounded-xl bg-amber-300 px-6 py-3 font-semibold text-emerald-950 disabled:opacity-40"
        >
          Dołącz
        </button>
      </Screen>
    );
  }

  if (!view) return <Screen>{error ? error : "Łączenie…"}</Screen>;

  if (!view.seat) {
    return (
      <SeatPicker
        view={view}
        error={error}
        onSit={(seat, name) => linkRef.current?.send({ type: "sit", seat, name })}
      />
    );
  }

  return (
    <GameView
      view={view}
      error={error}
      advice={advice}
      lessonResult={lessonResult}
      rulesAnswer={rulesAnswer}
      onAskRules={(question) => {
        setRulesAnswer(null);
        linkRef.current?.send({ type: "ask_rules", question });
      }}
      onLessonAnswer={(id, answer: LessonAnswer) => {
        setLessonResult(null);
        linkRef.current?.send({ type: "lesson_check", id, answer });
      }}
      onGuided={(on) => linkRef.current?.send({ type: "guided", on })}
      onCloseAdvice={() => setAdvice(null)}
      onAsk={(kind, index) => {
        setError(null);
        linkRef.current?.send({ type: "ask", kind, index });
      }}
      onReveal={(on) => linkRef.current?.send({ type: "reveal", scope: "self", on })}
      onBid={(bid) => {
        setError(null);
        linkRef.current?.send({ type: "bid", bid });
      }}
      onPlay={(cardId) => {
        setError(null);
        linkRef.current?.send({ type: "play", cardId });
      }}
      onNextDeal={() => linkRef.current?.send({ type: "next_deal" })}
    />
  );
}

function SeatPicker({
  view,
  error,
  onSit,
}: {
  view: PlayerView;
  error: string | null;
  onSit: (seat: Seat, name: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <Screen>
      <h1 className="text-xl font-bold text-amber-200">Wybierz miejsce</h1>
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 20))}
        placeholder="Twoje imię"
        className="w-64 rounded-xl bg-black/30 px-4 py-2 text-center"
      />
      <div className="grid w-64 grid-cols-2 gap-3">
        {SEATS.map((seat) => {
          const info = view.table.seats.find((s) => s.seat === seat)!;
          const taken = info.controller === "human";
          return (
            <button
              key={seat}
              disabled={taken}
              onClick={() => onSit(seat, name.trim())}
              className="rounded-xl bg-black/30 px-3 py-4 text-left disabled:opacity-40"
            >
              <div className="font-semibold">{SEAT_NAME[seat]}</div>
              <div className="text-xs text-emerald-100/70">{taken ? info.name ?? "zajęte" : "wolne (bot)"}</div>
            </button>
          );
        })}
      </div>
      {error && <div className="text-sm text-red-300">{error}</div>}
    </Screen>
  );
}

function GameView({
  view,
  error,
  advice,
  lessonResult,
  rulesAnswer,
  onAskRules,
  onLessonAnswer,
  onGuided,
  onCloseAdvice,
  onAsk,
  onReveal,
  onBid,
  onPlay,
  onNextDeal,
}: {
  view: PlayerView;
  error: string | null;
  advice: { kind: AskKind; advice: AdviceView } | null;
  lessonResult: { id: string; result: LessonResultView } | null;
  rulesAnswer: string | null;
  onAskRules: (question: string) => void;
  onLessonAnswer: (id: string, answer: LessonAnswer) => void;
  onGuided: (on: boolean) => void;
  onCloseAdvice: () => void;
  onAsk: (kind: AskKind, index?: number) => void;
  onReveal: (on: boolean) => void;
  onBid: (bid: Bid) => void;
  onPlay: (cardId: string) => void;
  onNextDeal: () => void;
}) {
  const t = view.table;
  const mine = view.actingFor === view.seat;
  const handShown = view.actingFor && view.actingFor !== view.seat ? view.actingHand : view.hand;
  const legalCards = new Set(view.legalCards);
  const legalBids = new Set(view.legalBids.map(bidKey));
  const finished = t.phase === "finished" || t.phase === "passed_out";
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const turnText = view.actingFor
    ? mine
      ? "Twoja kolej"
      : `Zagrywasz za dziadka (${view.actingFor})`
    : t.turn
      ? `Kolej: ${SEAT_NAME[t.turn]}`
      : "";

  return (
    <div className="relative flex h-dvh flex-col gap-2 overflow-hidden p-3">
      {advice && <AdvicePanel advice={advice} onClose={onCloseAdvice} />}
      {lessonsOpen && (
        <LessonsPanel
          result={lessonResult}
          rulesAnswer={rulesAnswer}
          onAskRules={onAskRules}
          onAnswer={onLessonAnswer}
          onClose={() => setLessonsOpen(false)}
        />
      )}
      <header className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wider text-emerald-100/60">
            {SEAT_NAME[view.seat!]} · rozdanie {t.boardNo}
          </div>
          <div className="text-sm font-semibold text-amber-200">{turnText}</div>
        </div>
        <div className="text-right text-sm">
          {t.contract ? (
            <>
              <div className="text-lg font-bold text-amber-200">{t.contract}</div>
              <div className="text-xs text-emerald-100/70">rozgrywa {SEAT_NAME[t.declarer!]}</div>
            </>
          ) : (
            <div className="text-xs text-emerald-100/70">licytacja</div>
          )}
        </div>
      </header>

      {error && <div className="rounded-lg bg-red-900/70 px-3 py-1 text-sm">{error}</div>}

      {view.guide && (
        <div className="line-clamp-3 rounded-lg bg-sky-900/60 px-3 py-2 text-xs leading-snug">
          <span className="font-semibold text-sky-200">{view.guide.title}. </span>
          {view.guide.text}
        </div>
      )}

      <div className="flex gap-2">
        <button
          disabled={!mine}
          onClick={() => onAsk("hint")}
          className="flex-1 rounded-lg bg-sky-300 px-2 py-2 text-sm font-semibold text-sky-950 disabled:opacity-40"
        >
          Podpowiedź
        </button>
        <button
          onClick={() => onAsk("why")}
          className="flex-1 rounded-lg bg-white/15 px-2 py-2 text-sm font-semibold"
        >
          Dlaczego?
        </button>
        {t.training && (
          <button
            onClick={() => onReveal(!t.revealed[view.seat!])}
            className="flex-1 rounded-lg bg-amber-300/30 px-2 py-2 text-sm font-semibold"
          >
            {t.revealed[view.seat!] ? "Ukryj rękę" : "Odsłoń rękę"}
          </button>
        )}
      </div>

      <div className="flex gap-2 text-xs">
        <button onClick={() => setLessonsOpen(true)} className="flex-1 rounded-lg bg-white/10 px-2 py-1 font-semibold">
          Nauka
        </button>
        <button onClick={() => onGuided(!view.guided)} className="flex-1 rounded-lg bg-white/10 px-2 py-1 font-semibold">
          Prowadzenie: {view.guided ? "wł." : "wył."}
        </button>
      </div>

      <AuctionStrip view={view} onAsk={onAsk} />

      <div className="min-h-0 flex-1">
        {t.phase === "bidding" && mine && <BidPanel legal={legalBids} onBid={onBid} />}
        {t.phase === "bidding" && !mine && (
          <div className="flex h-full items-center justify-center text-sm text-emerald-100/70">Czekaj na swoją kolej w licytacji.</div>
        )}
        {t.phase === "playing" && <TrickStrip view={view} />}
        {finished && (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <div className="text-center text-lg">
              {t.result
                ? `${t.result.contract} ${t.result.made ? "wykonany" : "zadany"} · N–S ${t.result.nsDelta > 0 ? "+" : ""}${t.result.nsDelta}`
                : "Pas przez wszystkich"}
            </div>
            <button onClick={onNextDeal} className="rounded-xl bg-amber-300 px-6 py-3 font-semibold text-emerald-950">
              Następne rozdanie
            </button>
          </div>
        )}
      </div>

      {view.hand.length > 0 && (
        <Hand
          cards={handShown}
          label={view.actingFor && view.actingFor !== view.seat ? `Ręka dziadka (${view.actingFor})` : "Twoje karty"}
          playable={t.phase === "playing" && mine ? legalCards : new Set()}
          onPlay={onPlay}
        />
      )}
    </div>
  );
}

function BidPanel({ legal, onBid }: { legal: Set<string>; onBid: (bid: Bid) => void }) {
  const levels = [1, 2, 3, 4, 5, 6, 7] as const;
  return (
    <div className="flex h-full flex-col justify-center gap-1">
      <div className="grid grid-cols-5 gap-1">
        {levels.flatMap((level) =>
          STRAINS.map((strain) => {
            const key = `${level}${strain}`;
            const ok = legal.has(key);
            const red = strain === "H" || strain === "D";
            return (
              <button
                key={key}
                disabled={!ok}
                onClick={() => onBid({ kind: "contract", level, strain })}
                className={`h-8 rounded-md text-sm font-semibold ${ok ? "bg-white/90 text-zinc-900" : "bg-black/20 text-white/25"} ${ok && red ? "text-red-700" : ""}`}
              >
                {level}
                {STRAIN_SYMBOL[strain]}
              </button>
            );
          }),
        )}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ["pas", { kind: "pass" }, "pass"],
            ["X", { kind: "double" }, "X"],
            ["XX", { kind: "redouble" }, "XX"],
          ] as const
        ).map(([label, bid, key]) => (
          <button
            key={label}
            disabled={!legal.has(key)}
            onClick={() => onBid(bid as Bid)}
            className="h-9 rounded-md bg-amber-300 text-sm font-bold text-emerald-950 disabled:bg-black/20 disabled:text-white/25"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TrickStrip({ view }: { view: PlayerView }) {
  const t = view.table;
  const cards = t.trick.length ? t.trick : t.lastTrick ?? [];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <div className="flex gap-2">
        {cards.map((c) => (
          <CardFace key={c.seat} id={c.cardId} caption={c.seat} />
        ))}
        {cards.length === 0 && <div className="text-sm text-emerald-100/70">Zagraj kartę na lewę.</div>}
      </div>
      <div className="text-xs text-emerald-100/70">
        Lewy: N–S {t.tricksWon.NS} · E–W {t.tricksWon.EW}
      </div>
    </div>
  );
}

function AuctionStrip({ view, onAsk }: { view: PlayerView; onAsk: (kind: AskKind, index?: number) => void }) {
  const all = view.table.auction;
  const offset = Math.max(0, all.length - 8);
  return (
    <div className="flex min-h-6 flex-wrap gap-1 text-xs text-emerald-100/80">
      {all.slice(offset).map((a, i) => (
        <button
          key={offset + i}
          onClick={() => onAsk("meaning", offset + i)}
          className="rounded bg-black/25 px-1.5 py-0.5 underline-offset-2 hover:underline"
          title="Co to znaczy?"
        >
          {a.seat}: {a.label}
        </button>
      ))}
    </div>
  );
}

/** Lekcje i ćwiczenia (lista z serwera, odpowiedź ocenia trener). Panel przewija się tylko wewnątrz. */
function LessonsPanel({
  result,
  rulesAnswer,
  onAskRules,
  onAnswer,
  onClose,
}: {
  result: { id: string; result: LessonResultView } | null;
  rulesAnswer: string | null;
  onAskRules: (question: string) => void;
  onAnswer: (id: string, answer: LessonAnswer) => void;
  onClose: () => void;
}) {
  const [lessons, setLessons] = useState<LessonView[] | null>(null);
  const [current, setCurrent] = useState<LessonView | null>(null);
  const [assistant, setAssistant] = useState<{ rules: boolean; tts: boolean }>({ rules: false, tts: false });
  const [question, setQuestion] = useState("");

  useEffect(() => {
    fetch("/api/lessons")
      .then((r) => r.json())
      .then((data: LessonView[]) => setLessons(data))
      .catch(() => setLessons([]));
    fetch("/api/assistant")
      .then((r) => r.json())
      .then((a: { rules: boolean; tts: boolean }) => setAssistant(a))
      .catch(() => undefined);
  }, []);

  const shown = current && result?.id === current.id ? result.result : null;
  return (
    <div className="absolute inset-x-0 bottom-0 z-50 flex max-h-[80%] flex-col gap-2 overflow-y-auto rounded-t-2xl border-t border-amber-300/50 bg-emerald-950/95 p-4 shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold text-amber-200">{current ? current.title : "Nauka"}</div>
        <button
          onClick={current ? () => setCurrent(null) : onClose}
          className="rounded bg-white/10 px-2 py-1 text-sm"
        >
          {current ? "Wstecz" : "Zamknij"}
        </button>
      </div>
      {!current && assistant.rules && (
        <div className="flex flex-col gap-2 rounded-lg bg-black/25 p-2">
          <div className="text-xs text-emerald-100/70">Zapytaj o zasadę (odpowiedź z publicznych zasad, nie o twoje karty):</div>
          <div className="flex gap-2">
            <input
              value={question}
              maxLength={500}
              onChange={(e) => setQuestion(e.target.value)}
              className="min-w-0 flex-1 rounded-md bg-black/30 px-2 py-1 text-sm"
              placeholder="np. Kiedy otwieram 1BA?"
            />
            <button
              disabled={!question.trim()}
              onClick={() => onAskRules(question.trim())}
              className="rounded-md bg-sky-300 px-3 text-sm font-semibold text-sky-950 disabled:opacity-40"
            >
              Zapytaj
            </button>
          </div>
          {rulesAnswer && <div className="text-sm leading-snug">{rulesAnswer}</div>}
        </div>
      )}
      {!current && (
        <ul className="flex flex-col gap-1">
          {lessons === null && <li className="text-sm text-emerald-100/70">Ładuję lekcje…</li>}
          {lessons?.map((l) => (
            <li key={l.id}>
              <button onClick={() => setCurrent(l)} className="w-full rounded-lg bg-black/25 px-3 py-2 text-left text-sm">
                {l.title}
                {l.exercise && <span className="ml-2 text-xs text-amber-200">ćwiczenie</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <>
          <p className="text-sm leading-snug">{current.text}</p>
          {assistant.tts && <SpeakButton text={current.text} />}
          {current.exercise && (
            <Exercise
              key={current.id}
              exercise={current.exercise}
              onAnswer={(answer) => onAnswer(current.id, answer)}
            />
          )}
          {shown && (
            <div className={`rounded-lg px-3 py-2 text-sm ${shown.correct ? "bg-emerald-800/70" : "bg-amber-900/60"}`}>
              {shown.text}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Lektor czyta wyłącznie tekst publiczny (lekcja), nigdy podpowiedź dotyczącą ręki. */
function SpeakButton({ text }: { text: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2 text-xs">
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            const res = await fetch("/api/tts", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ text }),
            });
            if (!res.ok) throw new Error("lektor niedostępny");
            const url = URL.createObjectURL(await res.blob());
            const audio = new Audio(url);
            audio.onended = () => URL.revokeObjectURL(url);
            await audio.play();
          } catch {
            setErr("Lektor nie odpowiedział.");
          } finally {
            setBusy(false);
          }
        }}
        className="rounded-md bg-white/10 px-2 py-1 font-semibold disabled:opacity-40"
      >
        {busy ? "Czytam…" : "Przeczytaj na głos"}
      </button>
      {err && <span className="text-amber-200">{err}</span>}
    </div>
  );
}

function Exercise({
  exercise,
  onAnswer,
}: {
  exercise: NonNullable<LessonView["exercise"]>;
  onAnswer: (answer: LessonAnswer) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-semibold">{exercise.prompt}</div>
      {exercise.kind === "call" && (
        <div className="text-xs text-emerald-100/80">
          {exercise.auction.length === 0
            ? "Nikt jeszcze nie licytował."
            : `Licytacja: ${exercise.auction.map((a) => `${SEAT_NAME[a.seat]} ${bidLabel(a.bid)}`).join(", ")}`}
        </div>
      )}
      <HandLine ids={exercise.hand} />
      <div className="flex flex-wrap gap-2">
        {exercise.kind === "points" &&
          exercise.options.map((n) => (
            <button key={n} onClick={() => onAnswer(n)} className="rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold">
              {n}
            </button>
          ))}
        {exercise.kind === "call" &&
          exercise.options.map((bid) => (
            <button
              key={bidLabel(bid)}
              onClick={() => onAnswer(bid)}
              className="rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold"
            >
              {bidLabel(bid)}
            </button>
          ))}
        {exercise.kind === "card" &&
          exercise.options.map((id) => {
            const c = cardText(id);
            return (
              <button
                key={id}
                onClick={() => onAnswer(id)}
                className={`rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold ${c.red ? "text-red-300" : ""}`}
              >
                {c.rank}
                {c.suit}
              </button>
            );
          })}
      </div>
    </div>
  );
}

/** Ręka tekstem, pogrupowana w kolory: „♠ A 7 4 · ♥ K 9 5 …”. */
function HandLine({ ids }: { ids: string[] }) {
  const bySuit = ["S", "H", "D", "C"].map((s) => ids.filter((id) => id[0] === s));
  return (
    <div className="font-mono text-sm">
      {bySuit.map((cards, i) => {
        const suit = cards[0] ? cardText(cards[0]) : null;
        return (
          <span key={i} className={`mr-3 ${suit?.red ? "text-red-300" : ""}`}>
            {suit ? suit.suit : ""} {cards.map((id) => cardText(id).rank).join(" ")}
          </span>
        );
      })}
    </div>
  );
}

function AdvicePanel({
  advice,
  onClose,
}: {
  advice: { kind: AskKind; advice: AdviceView };
  onClose: () => void;
}) {
  const a = advice.advice;
  return (
    <div className="absolute inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-amber-300/50 bg-emerald-950/95 p-4 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="font-semibold text-amber-200">{a.title}</div>
        <button onClick={onClose} className="rounded bg-white/10 px-2 py-1 text-sm">Zamknij</button>
      </div>
      <p className="mt-2 text-sm leading-snug">{a.text}</p>
      <div className="mt-1 text-xs text-emerald-100/60">Pewność: {a.confidence}</div>
    </div>
  );
}

function Hand({
  cards,
  label,
  playable,
  onPlay,
}: {
  cards: string[];
  label: string;
  playable: Set<string>;
  onPlay: (cardId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-xs text-emerald-100/60">{label}</div>
      {SUITS.map((suit) => {
        const row = cards.filter((id) => id[0] === suit);
        return (
          <div key={suit} className="flex h-12 items-center">
            <div className="w-5 text-center text-lg">{cardText(`${suit}2`).suit}</div>
            {row.map((id, i) => {
              const c = cardText(id);
              const ok = playable.has(id);
              return (
                <button
                  key={id}
                  disabled={!ok}
                  onClick={() => onPlay(id)}
                  style={{ marginLeft: i === 0 ? 4 : -10, zIndex: i }}
                  className={`relative h-12 w-9 rounded-md border text-sm font-bold shadow ${
                    ok ? "border-amber-300 bg-white text-zinc-900" : "border-white/20 bg-zinc-200/90 text-zinc-500"
                  } ${c.red ? "text-red-700" : ""}`}
                >
                  {c.rank}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function CardFace({ id, caption }: { id: string; caption: string }) {
  const c = cardText(id);
  return (
    <div className="flex h-16 w-12 flex-col items-center justify-center rounded-md bg-white text-zinc-900 shadow">
      <div className={`text-base font-bold ${c.red ? "text-red-600" : ""}`}>{c.rank}</div>
      <div className={`text-lg ${c.red ? "text-red-600" : ""}`}>{c.suit}</div>
      <div className="text-[10px] text-zinc-500">{caption}</div>
    </div>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 p-4 text-center">{children}</div>
  );
}
