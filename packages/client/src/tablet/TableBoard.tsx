import { useEffect, useRef, useState } from "react";
import { SEATS, type Seat } from "@brydz/core";
import type { ClientMessage, TableView } from "@brydz/protocol";
import { SEAT_NAME } from "../lib/cards.js";
import { HandLine, PlayingCard } from "../ui/cards.js";
import { Badge, Button, Dialog, Notice, OfflineNotice, ThemePicker } from "../ui/ui.js";

export interface JoinInfo {
  address: string;
  qrSrc: string;
}

/** Od 768 px miejsca leżą wokół stołu; na węższym ekranie są pod nim, w dwóch kolumnach. */
const SEAT_PLACE: Record<Seat, string> = {
  N: "md:col-start-2 md:row-start-1",
  W: "md:col-start-1 md:row-start-2 md:self-center",
  E: "md:col-start-3 md:row-start-2 md:self-center",
  S: "md:col-start-2 md:row-start-3",
};
const CARD_PLACE: Record<Seat, string> = {
  N: "col-start-2 row-start-1",
  W: "col-start-1 row-start-2",
  E: "col-start-3 row-start-2",
  S: "col-start-2 row-start-3",
};

function vulnerableText(v: TableView["vulnerable"]): string {
  if (v.NS && v.EW) return "obie strony";
  return v.NS ? "N–S" : v.EW ? "E–W" : "nikt";
}

export function TableBoard({
  view,
  joinInfo,
  online,
  error,
  reviewing,
  onSend,
  onReview,
}: {
  view: TableView;
  joinInfo: JoinInfo | null;
  online: boolean;
  error: string | null;
  reviewing: boolean;
  onSend: (msg: ClientMessage) => void;
  onReview: () => void;
}) {
  const [joinOpen, setJoinOpen] = useState(false);
  const allRevealed = Object.keys(view.revealed).length === SEATS.length;
  const finished = view.phase === "finished" || view.phase === "passed_out";
  const nextDeal = (
    <Button variant="primary" disabled={!online} onClick={() => onSend({ type: "next_deal" })}>
      Następne rozdanie
    </Button>
  );

  return (
    <main className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-2 p-3">
      <h1 className="sr-only">Stół {view.roomCode}</h1>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => setJoinOpen(true)}
          className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2 text-left"
        >
          <span>
            <span className="block text-xs text-muted">Pokój</span>
            <span className="block font-mono text-2xl font-bold tracking-widest text-accent-text lg:text-3xl">{view.roomCode}</span>
            <span className="block text-xs underline">Jak dołączyć?</span>
          </span>
          {joinInfo && <img src={joinInfo.qrSrc} alt="" width={80} height={80} className="size-20 rounded bg-white" />}
        </button>
        <div className="min-w-40 flex-1 text-sm text-muted">
          <p>
            Rozdanie {view.boardNo} · rozdaje {SEAT_NAME[view.dealer]}
          </p>
          <p>
            Po partii: {vulnerableText(view.vulnerable)} · {view.scoring === "robra" ? "zapis robrowy" : "zapis punktowy"}
          </p>
          {view.rubber && (
            <p>
              Robr, wygrane partie:{" "}
              <span className="whitespace-nowrap">
                N–S {view.rubber.gamesWon.NS} · E–W {view.rubber.gamesWon.EW}
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {view.training && (
            <>
              <Button disabled={!online} onClick={() => onSend({ type: "undo" })}>
                Cofnij
              </Button>
              <Button disabled={!online} onClick={() => onSend({ type: "retry" })}>
                Powtórz rozdanie
              </Button>
              <Button disabled={!online} onClick={() => onSend({ type: "reveal", scope: "all", on: !allRevealed })}>
                {allRevealed ? "Ukryj wszystkie" : "Odsłoń wszystkie"}
              </Button>
            </>
          )}
          <Button
            variant={view.training ? "primary" : "neutral"}
            disabled={!online}
            onClick={() => onSend({ type: "training", on: !view.training })}
          >
            Tryb treningowy: {view.training ? "włączony" : "wyłączony"}
          </Button>
        </div>
      </header>

      {!online ? <OfflineNotice /> : error && <Notice tone="danger">{error}</Notice>}
      {view.training && (
        <Notice tone="note" className="!py-1 text-center">
          Tryb treningowy: odsłonięte ręce są widoczne na stole. Rozdanie z cofnięciem jest oznaczone.
        </Notice>
      )}

      {finished && (
        <section aria-label="Wynik rozdania" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl bg-surface px-4 py-3">
          {view.result ? (
            <div className="min-w-48 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                {view.result.contract} {view.result.made ? "wykonany" : "przegrany"} ({SEAT_NAME[view.result.declarer]})
                <span className="text-accent-text">
                  N–S {view.result.nsDelta > 0 ? "+" : ""}
                  {view.result.nsDelta}
                </span>
                {view.tainted && <Badge>z cofnięciem</Badge>}
              </p>
              <p className="text-sm text-muted">{view.result.breakdown.map((b) => `${b.label} ${b.points}`).join(" · ")}</p>
            </div>
          ) : (
            <p className="text-lg">Rozdanie bez gry (pas przez wszystkich)</p>
          )}
          <div className="flex flex-wrap gap-2">
            {view.result && (
              <Button disabled={!online} busy={reviewing} onClick={onReview}>
                {reviewing ? "Analizuję rozdanie…" : "Recenzja rozdania"}
              </Button>
            )}
            {nextDeal}
          </div>
        </section>
      )}

      <div className="grid flex-1 grid-cols-2 content-start gap-2 md:grid-cols-[1fr_1.4fr_1fr] md:grid-rows-[auto_minmax(0,1fr)_auto] md:content-stretch lg:gap-3">
        <TrickArea view={view} />
        {SEATS.map((seat) => (
          <SeatPanel key={seat} seat={seat} view={view} />
        ))}
        <AuctionTable view={view} />
      </div>

      {joinOpen && (
        <Dialog title={`Dołącz do stołu ${view.roomCode}`} onClose={() => setJoinOpen(false)}>
          <p>Zeskanuj kod telefonem w tej samej sieci Wi-Fi.</p>
          {joinInfo && (
            <>
              <img
                src={joinInfo.qrSrc}
                alt="Kod QR z adresem do dołączenia"
                width={288}
                height={288}
                className="mx-auto size-72 max-w-full rounded bg-white"
              />
              <p>
                Albo otwórz <strong>{joinInfo.address}</strong> i wpisz kod <strong>{view.roomCode}</strong>.
              </p>
            </>
          )}
          <ThemePicker />
        </Dialog>
      )}
    </main>
  );
}

/** Środek stołu: kontrakt albo stan licytacji, bieżąca (lub ostatnia) lewa i liczba lew. */
function TrickArea({ view }: { view: TableView }) {
  const cards = view.trick.length > 0 ? view.trick : view.lastTrick ?? [];
  return (
    <section
      aria-label="Stół"
      className="col-span-2 flex flex-col items-center justify-center gap-2 rounded-3xl border border-line bg-felt p-3 md:col-span-1 md:col-start-2 md:row-start-2"
    >
      <p role="status" className="text-center text-sm">
        {view.contract ? (
          <>
            Kontrakt <strong className="text-2xl text-accent-text">{view.contract}</strong> · rozgrywa {SEAT_NAME[view.declarer!]}
          </>
        ) : view.phase === "passed_out" ? (
          "Pas przez wszystkich"
        ) : (
          view.turn && `Licytacja · kolej: ${SEAT_NAME[view.turn]}`
        )}
      </p>
      {view.contract && (
        <div className="grid min-h-52 grid-cols-[3.5rem_minmax(5rem,auto)_3.5rem] grid-rows-3 place-items-center gap-1 lg:min-h-64">
          {cards.map((c) => (
            <div key={c.seat} className={CARD_PLACE[c.seat]}>
              <span className="sr-only">{SEAT_NAME[c.seat]}: </span>
              <PlayingCard id={c.cardId} />
            </div>
          ))}
          <p className="col-start-2 row-start-2 text-center text-sm">
            Lewy
            <br />
            N–S {view.tricksWon.NS} · E–W {view.tricksWon.EW}
          </p>
        </div>
      )}
    </section>
  );
}

function SeatPanel({ seat, view }: { seat: Seat; view: TableView }) {
  const info = view.seats.find((s) => s.seat === seat)!;
  const cards = view.dummy === seat && view.dummyHand ? view.dummyHand : view.revealed[seat];
  const isTurn = view.turn === seat;
  return (
    <section
      aria-label={SEAT_NAME[seat]}
      className={`min-w-0 rounded-2xl border-2 bg-surface p-2 lg:p-3 ${SEAT_PLACE[seat]} ${isTurn ? "border-accent" : "border-transparent"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-1">
        <div className="min-w-0">
          <h2 className="text-xs text-muted">
            {SEAT_NAME[seat]} ({seat})
          </h2>
          <p className="truncate font-semibold">{info.controller === "bot" ? "Bot" : info.name ?? "Gracz"}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {isTurn && <Badge strong>kolej</Badge>}
          {view.dealer === seat && <Badge>rozdaje</Badge>}
          {view.declarer === seat && <Badge>rozgrywa</Badge>}
          {view.dummy === seat && <Badge>dziadek</Badge>}
          {info.controller === "human" && !info.online && (
            <span className="rounded bg-danger px-2 py-0.5 text-xs font-semibold text-danger-ink">rozłączony</span>
          )}
        </div>
      </div>
      {cards && cards.length > 0 && (
        <div className="mt-1">
          <HandLine ids={cards} stacked />
        </div>
      )}
    </section>
  );
}

function AuctionTable({ view }: { view: TableView }) {
  const start = SEATS.indexOf(view.dealer);
  const columns = [...SEATS.slice(start), ...SEATS.slice(0, start)].map((seat) => ({
    seat,
    calls: view.auction.filter((a) => a.seat === seat),
  }));
  const rows = columns[0]!.calls.length;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [view.auction.length]);
  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Licytacja"
      tabIndex={0}
      className="col-span-2 max-h-40 self-start overflow-y-auto rounded-2xl bg-surface p-2 text-sm md:col-span-1 md:col-start-3 md:row-start-1"
    >
      <table className="w-full table-fixed text-center">
        <caption className="pb-1 text-left text-xs text-muted">Licytacja</caption>
        <thead>
          <tr className="text-muted">
            {columns.map((c) => (
              <th key={c.seat} scope="col" className="font-normal">
                <abbr title={SEAT_NAME[c.seat]} className="no-underline">
                  {c.seat}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {columns.map((c) => (
                <td key={c.seat} className="py-0.5">
                  {c.calls[r]?.label}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows === 0 && <p className="text-center text-muted">Nikt jeszcze nie licytował.</p>}
    </div>
  );
}
