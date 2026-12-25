import { useEffect, useRef, useState, type ReactNode } from "react";
import { SEATS, type Bid, type Seat } from "@brydz/core";
import type { AdviceView, AskKind, PlayerView } from "@brydz/protocol";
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
