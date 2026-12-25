import { useEffect, useState, type ReactNode } from "react";
import { SEATS, type Seat } from "@brydz/core";
import type { AltView, ReviewView, TableView, TrickCard } from "@brydz/protocol";
import { openLink, postJson, type Link } from "../lib/socket.js";
import { cardText, SEAT_NAME } from "../lib/cards.js";

const SEAT_CLASS: Record<Seat, string> = {
  N: "col-start-2 row-start-1",
  W: "col-start-1 row-start-2 self-center",
  E: "col-start-3 row-start-2 self-center",
  S: "col-start-2 row-start-3",
};

/** Tablet na stole: to, co zwykle widać przy stole. Zakryte karty nie są wysyłane. */
export function TableApp() {
  const [view, setView] = useState<TableView | null>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<Link | null>(null);
  const [review, setReview] = useState<ReviewView | null>(null);
  const [alt, setAlt] = useState<AltView | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const scoring = params.get("scoring") === "punktowy" ? "punktowy" : "robra";
    let current: Link | null = null;
    let cancelled = false;

    (async () => {
      let roomCode = params.get("r");
      if (!roomCode || !/^\d{4}$/.test(roomCode)) {
        roomCode = (await postJson<{ code: string }>("/api/rooms", { scoring })).code;
      }
      if (cancelled) return;
      history.replaceState(null, "", `?r=${roomCode}`);
      const info = (await fetch("/api/connect").then((r) => r.json())) as { base: string };
      if (cancelled) return;
      setQrSrc(`/api/qr?text=${encodeURIComponent(`${info.base}/graj/?r=${roomCode}`)}`);
      const code = roomCode;
      current = openLink(
        (m) => {
          if (m.type === "table") {
            setView(m.view);
            setError(null);
          }
          if (m.type === "review") setReview(m.review);
          if (m.type === "alt") setAlt(m.view);
          if (m.type === "error") setError(m.message);
        },
        () => current?.send({ type: "join", roomCode: code, role: "table" }),
      );
      setLink(current);
    })().catch((e) => setError(String(e)));

    return () => {
      cancelled = true;
      current?.close();
    };
  }, []);

  if (!view) {
    return <Centered>{error ? `Błąd: ${error}` : "Łączenie…"}</Centered>;
  }

  const seatInfo = (s: Seat) => view.seats.find((x) => x.seat === s)!;
  const trick = view.trick.length > 0 ? view.trick : [];
  const cardAt = (cards: TrickCard[], seat: Seat) => cards.find((c) => c.seat === seat);
  const finished = view.phase === "finished" || view.phase === "passed_out";

  return (
    <div className="flex h-dvh flex-col gap-3 p-4">
      <header className="flex items-center gap-4">
        <div className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-2">
          <div>
            <div className="text-xs uppercase tracking-wider text-amber-200/70">Pokój</div>
            <div className="font-mono text-3xl font-bold tracking-widest text-amber-200">{view.roomCode}</div>
          </div>
          {qrSrc && <img src={qrSrc} alt="Kod QR do dołączenia" className="h-24 w-24 rounded bg-white p-1" />}
        </div>
        <div className="text-sm text-emerald-100/80">
          <div>Rozdanie {view.boardNo} · rozdaje {SEAT_NAME[view.dealer]}</div>
          <div>
            Strefy: {view.vulnerable.NS ? "N–S" : "—"} / {view.vulnerable.EW ? "E–W" : "—"} ·{" "}
            {view.scoring === "robra" ? "zapis robrowy" : "zapis punktowy"}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => link?.send({ type: "training", on: !view.training })}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${view.training ? "bg-amber-300 text-emerald-950" : "bg-white/15"}`}
          >
            Tryb treningowy: {view.training ? "włączony" : "wyłączony"}
          </button>
          {view.training && (
            <div className="flex gap-2">
              <button className="rounded bg-white/15 px-3 py-1 text-sm" onClick={() => link?.send({ type: "undo" })}>Cofnij</button>
              <button className="rounded bg-white/15 px-3 py-1 text-sm" onClick={() => link?.send({ type: "retry" })}>Powtórz rozdanie</button>
              <button
                className="rounded bg-white/15 px-3 py-1 text-sm"
                onClick={() => link?.send({ type: "reveal", scope: "all", on: Object.keys(view.revealed).length < 4 })}
              >
                {Object.keys(view.revealed).length < 4 ? "Odsłoń wszystkie" : "Ukryj wszystkie"}
              </button>
            </div>
          )}
        </div>
        {error && <div className="ml-auto rounded bg-red-900/70 px-3 py-2 text-sm">{error}</div>}
      </header>
      {view.training && (
        <div className="rounded-lg bg-amber-300/25 px-4 py-1 text-center text-sm text-amber-100">
          Tryb treningowy: odsłonięte ręce są widoczne na stole. Rozdanie z cofnięciem jest oznaczone.
        </div>
      )}

      <main className="grid flex-1 grid-cols-[1fr_1.4fr_1fr] grid-rows-[1fr_1.6fr_1fr] gap-3">
        {SEATS.map((seat) => (
          <div key={seat} className={`${SEAT_CLASS[seat]} w-full`}>
            <SeatPanel seat={seat} info={seatInfo(seat)} view={view} />
          </div>
        ))}

        <section className="col-start-2 row-start-2 flex flex-col items-center justify-center gap-2 rounded-[2rem] border border-amber-200/20 bg-emerald-800/40 p-4 shadow-inner">
          <div className="text-sm text-emerald-100/70">
            {view.contract ? (
              <>
                Kontrakt <span className="text-2xl font-bold text-amber-200">{view.contract}</span> · rozgrywa{" "}
                {SEAT_NAME[view.declarer!]}
              </>
            ) : view.phase === "passed_out" ? (
              "Pas przez wszystkich"
            ) : view.turn ? (
              `Licytacja · kolej: ${SEAT_NAME[view.turn]}`
            ) : (
              "—"
            )}
          </div>
          <div className="relative h-56 w-72">
            {SEATS.map((seat) => {
              const c = cardAt(trick.length ? trick : view.lastTrick ?? [], seat);
              const pos: Record<Seat, string> = {
                N: "left-1/2 top-0 -translate-x-1/2",
                S: "bottom-0 left-1/2 -translate-x-1/2",
                W: "left-0 top-1/2 -translate-y-1/2",
                E: "right-0 top-1/2 -translate-y-1/2",
              };
              return (
                <div key={seat} className={`absolute ${pos[seat]}`}>
                  {c ? <PlayingCard id={c.cardId} /> : null}
                </div>
              );
            })}
            <div className="absolute inset-0 flex items-center justify-center text-sm text-emerald-100/60">
              {view.tricksWon.NS + view.tricksWon.EW > 0 && (
                <span>
                  N–S {view.tricksWon.NS} · E–W {view.tricksWon.EW}
                </span>
              )}
            </div>
          </div>
        </section>

        <aside className="col-start-3 row-start-1 flex min-h-0 flex-col gap-2 rounded-2xl bg-black/25 p-3 text-sm">
          <AuctionTable view={view} />
          {view.rubber && (
            <div className="mt-auto text-xs text-emerald-100/70">
              Robr: N–S {view.rubber.gamesWon.NS} · E–W {view.rubber.gamesWon.EW} partie
            </div>
          )}
        </aside>

        {finished && view.result && (
          <section className="col-span-3 row-start-4 flex items-center justify-between rounded-2xl bg-black/35 px-5 py-3">
            <div>
              <div className="text-lg font-semibold">
                {view.result.contract} {view.result.made ? "wykonany" : "zadany"} ({SEAT_NAME[view.result.declarer]})
                {view.tainted && <span className="ml-2 rounded bg-amber-300/30 px-2 text-sm">z cofnięciem</span>}
              </div>
              <div className="text-sm text-emerald-100/80">
                {view.result.breakdown.map((b) => `${b.label} ${b.points}`).join(" · ")}
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-amber-200">N–S {view.result.nsDelta > 0 ? "+" : ""}{view.result.nsDelta}</div>
              <div className="mt-1 flex justify-end gap-2">
                <button
                  className="rounded-lg bg-white/15 px-4 py-2 font-semibold"
                  onClick={() => { setAlt(null); link?.send({ type: "review" }); }}
                >
                  Recenzja rozdania
                </button>
                <button
                  className="rounded-lg bg-amber-300 px-4 py-2 font-semibold text-emerald-950"
                  onClick={() => link?.send({ type: "next_deal" })}
                >
                  Następne rozdanie
                </button>
              </div>
            </div>
          </section>
        )}
        {finished && !view.result && (
          <section className="col-span-3 row-start-4 flex items-center justify-between rounded-2xl bg-black/35 px-5 py-3">
            <div className="text-lg">Rozdanie bez gry (pas przez wszystkich)</div>
            <button
              className="rounded-lg bg-amber-300 px-4 py-2 font-semibold text-emerald-950"
              onClick={() => link?.send({ type: "next_deal" })}
            >
              Następne rozdanie
            </button>
          </section>
        )}
      </main>
      {review && (
        <ReviewPanel
          review={review}
          alt={alt}
          onAlt={(index) => link?.send({ type: "alt", index })}
          onClose={() => { setReview(null); setAlt(null); }}
        />
      )}
    </div>
  );
}

/**
 * Recenzja po rozdaniu: strata względem najlepszej karty przy pełnej wiedzy (analiza solverem),
 * a dla najgroźniejszych zagrań także ocena z wiedzą gracza. „Sprawdź inaczej” nic nie zapisuje.
 */
function ReviewPanel({ review, alt, onAlt, onClose }: {
  review: ReviewView;
  alt: AltView | null;
  onAlt: (index: number) => void;
  onClose: () => void;
}) {
  const flagged = review.decisions.filter((d) => d.loss > 0);
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-6">
      <div className="flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-hidden rounded-2xl bg-emerald-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Recenzja rozdania</h2>
          <button className="rounded bg-white/15 px-3 py-1 text-sm" onClick={onClose}>Zamknij</button>
        </div>
        <p className="text-sm text-emerald-100/80">
          Strata względem najlepszej karty przy pełnej wiedzy: N–S {review.lossBySide.NS} lew, E–W {review.lossBySide.EW} lew.
          {" "}{review.note}
        </p>
        <ul className="flex flex-col gap-1 overflow-y-auto text-sm">
          {flagged.length === 0 && <li className="text-emerald-100/70">Wszystkie zagrania były najlepsze przy pełnej wiedzy.</li>}
          {flagged.map((d) => (
            <li key={d.index} className="rounded-lg bg-black/25 px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <span>
                  {SEAT_NAME[d.seat]}: zagrano <CardText id={d.cardId} />, najlepsza przy pełnej wiedzy <CardText id={d.bestCardId} />
                  {" "}(strata {d.loss} {d.loss === 1 ? "lewa" : "lewy"})
                </span>
                <button className="shrink-0 rounded bg-white/15 px-2 py-1 text-xs" onClick={() => onAlt(d.index)}>
                  Sprawdź inaczej
                </button>
              </div>
              {d.withKnowledge && (
                <div className="mt-1 text-emerald-100/80">{d.withKnowledge.verdict}</div>
              )}
              {alt?.index === d.index && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {alt.cards.map((c) => (
                    <span
                      key={c.cardId}
                      className={`rounded px-2 py-1 ${c.played ? "bg-amber-300/30" : "bg-white/10"} ${c.best ? "ring-1 ring-emerald-300" : ""}`}
                    >
                      <CardText id={c.cardId} /> → {c.tricks} lew{c.played ? " (zagrana)" : ""}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SeatPanel({ seat, info, view }: { seat: Seat; info: TableView["seats"][number]; view: TableView }) {
  const isTurn = view.turn === seat;
  const dummyCards = view.dummy === seat && view.dummyHand ? view.dummyHand : view.revealed[seat] ?? null;
  return (
    <div
      className={`w-full rounded-2xl border p-3 transition ${
        isTurn ? "border-amber-300 bg-amber-300/15" : "border-white/10 bg-black/25"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wider text-emerald-100/60">{SEAT_NAME[seat]} ({seat})</div>
          <div className="font-semibold">{info.controller === "bot" ? "Bot" : info.name ?? "Gracz"}</div>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs">
          {view.dealer === seat && <span className="rounded bg-white/10 px-2">rozdaje</span>}
          {view.declarer === seat && <span className="rounded bg-amber-300/20 px-2 text-amber-200">rozgrywa</span>}
          {view.dummy === seat && <span className="rounded bg-white/10 px-2">dziadek</span>}
          {info.controller === "human" && (
            <span className={info.online ? "text-emerald-300" : "text-red-300"}>{info.online ? "● online" : "○ offline"}</span>
          )}
        </div>
      </div>
      {dummyCards && (
        <div className="mt-2 grid gap-0.5 text-sm">
          {(["S", "H", "D", "C"] as const).map((suit) => {
            const ids = dummyCards.filter((id) => id[0] === suit);
            if (ids.length === 0) return null;
            return (
              <div key={suit} className="flex gap-1">
                {ids.map((id) => (
                  <CardText key={id} id={id} />
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AuctionTable({ view }: { view: TableView }) {
  const columns = SEATS.map((seat) => ({ seat, calls: view.auction.filter((a) => a.seat === seat) }));
  const rows = Math.max(0, ...columns.map((c) => c.calls.length));
  const start = SEATS.indexOf(view.dealer);
  const ordered = [...columns.slice(start), ...columns.slice(0, start)];
  return (
    <div>
      <div className="mb-1 text-xs uppercase tracking-wider text-emerald-100/60">Licytacja</div>
      <table className="w-full text-center text-sm">
        <thead>
          <tr className="text-emerald-100/60">
            {ordered.map((c) => (
              <th key={c.seat} className="font-normal">{c.seat}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {ordered.map((c) => (
                <td key={c.seat} className="px-1 py-0.5">{c.calls[r]?.label ?? ""}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayingCard({ id }: { id: string }) {
  const c = cardText(id);
  return (
    <div className="flex h-20 w-14 flex-col items-center justify-center rounded-lg bg-white text-zinc-900 shadow-lg">
      <div className={`text-xl font-bold ${c.red ? "text-red-600" : ""}`}>{c.rank}</div>
      <div className={`text-2xl ${c.red ? "text-red-600" : ""}`}>{c.suit}</div>
    </div>
  );
}

function CardText({ id }: { id: string }) {
  const c = cardText(id);
  return (
    <span className={`font-mono ${c.red ? "text-red-300" : "text-zinc-100"}`}>
      {c.rank}
      {c.suit}
    </span>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex h-dvh items-center justify-center text-xl text-emerald-100">{children}</div>;
}
