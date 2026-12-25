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

  if (!view.started) {
    const humans = view.seats.filter((seat) => seat.controller === "human").length;
    const seatByName = (seat: Seat) => view.seats.find((info) => info.seat === seat)!;
    const PlayerIcon = ({ human }: { human: boolean }) => (
      human ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 fill-none stroke-current" strokeWidth="1.8">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21c.5-4.5 3-7 7-7s6.5 2.5 7 7" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 fill-none stroke-current" strokeWidth="1.8">
          <rect x="5" y="7" width="14" height="11" rx="3" />
          <path d="M12 7V4M9.5 4h5M8.5 12h2M13.5 12h2M9 18v2M15 18v2" />
        </svg>
      )
    );
    const SeatCard = ({ seat }: { seat: Seat }) => {
      const info = seatByName(seat);
      const human = info.controller === "human";
      const side = seat === "W" || seat === "E";
      return (
        <div className={`relative flex h-full w-full items-center gap-3 overflow-hidden rounded-2xl border border-line bg-surface px-4 py-3 ${side ? "justify-center" : ""}`}>
          <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-control text-[0.7rem] font-bold">{seat}</span>
          <div className={`grid size-14 shrink-0 place-items-center rounded-full ${human ? "bg-accent text-accent-ink" : "bg-control text-muted"}`} title={human ? "Gracz ludzki" : "Bot"}>
            <PlayerIcon human={human} />
          </div>
          <div className="min-w-0">
            <strong className="block truncate text-lg">{SEAT_NAME[seat]}</strong>
            <p className="truncate text-sm font-semibold">{human ? (info.name ?? "Gracz") : "Bot"}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted">
              <span className={`size-2 rounded-full ${human ? (info.online ? "bg-success" : "bg-danger") : "bg-off"}`} />
              {human ? (info.online ? "Połączono" : "Rozłączono") : "Wolne (bot)"}
            </p>
            {human && <button type="button" onClick={() => onSend({ type: "set_controller", seat, controller: "bot" })} className="mt-1 text-xs text-muted underline">Zwolnij miejsce</button>}
          </div>
        </div>
      );
    };
    return (
      <main className="mx-auto flex min-h-dvh max-w-[1000px] flex-col p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-accent-text">Nowy stół</h1>
              <span className="rounded-lg border border-line bg-surface px-3 py-1 font-mono text-xl font-bold tracking-widest">{view.roomCode}</span>
            </div>
            <p className="mt-1 text-sm text-muted">Zeskanuj kod QR telefonem lub wpisz kod stołu, aby dołączyć.</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-sm">
            <span className="size-2 rounded-full bg-success" />
            Stół gotowy · {humans} / 4 graczy
          </div>
        </div>
        <section aria-label="Rozmieszczenie miejsc przy stole" className="mx-auto mt-3 grid grid-cols-[240px_220px_240px] grid-rows-[112px_220px_112px] place-items-stretch gap-x-4 gap-y-5">
          <div className="col-start-2 row-start-1"><SeatCard seat="N" /></div>
          <div className="col-start-1 row-start-2"><SeatCard seat="W" /></div>
          <div className="relative col-start-2 row-start-2 grid aspect-square w-full place-items-center rounded-3xl border-4 border-accent/70 bg-felt p-3 shadow-xl">
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-surface px-2 text-xs font-bold text-accent-text">N</span>
            <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-surface px-2 text-xs font-bold text-accent-text">S</span>
            <span className="absolute left-[-10px] top-1/2 -translate-y-1/2 rounded-full bg-surface px-1.5 text-xs font-bold text-accent-text">W</span>
            <span className="absolute right-[-10px] top-1/2 -translate-y-1/2 rounded-full bg-surface px-1.5 text-xs font-bold text-accent-text">E</span>
            {joinInfo && (
              <>
                <img src={joinInfo.qrSrc} alt="Kod QR — środek stołu" width={112} height={112} className="size-28 rounded-xl bg-white p-2" />
                <div className="absolute bottom-2 text-center">
                  <p className="text-xs">Kod stołu: {view.roomCode}</p>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(joinInfo.address)} className="text-xs underline">Kopiuj link</button>
                </div>
              </>
            )}
          </div>
          <div className="col-start-3 row-start-2"><SeatCard seat="E" /></div>
          <div className="col-start-2 row-start-3"><SeatCard seat="S" /></div>
        </section>
        <div className="mt-auto grid grid-cols-[1fr_auto] items-center gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">Tryb treningowy</span>
            <button type="button" role="switch" aria-checked={view.training} disabled={!online} onClick={() => onSend({ type: "training", on: !view.training })} className={`relative h-11 w-16 rounded-full border border-line ${view.training ? "bg-accent" : "bg-control"}`}>
              <span className={`absolute top-1.5 size-8 rounded-full bg-card transition-all ${view.training ? "right-1.5" : "left-1.5"}`} />
            </button>
            <Button variant="neutral" disabled={!online} onClick={() => {
              if (window.confirm("Zresetować stół i wrócić do pustego lobby?")) onSend({ type: "reset" });
            }}>
              Reset stołu
            </Button>
          </div>
          <div className="flex items-center justify-end gap-3">
            <span className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
              <span className="size-2 rounded-full bg-success" />
              Gotowość: {humans} / 4 graczy
            </span>
            <Button variant="primary" disabled={!online || humans < 1} onClick={() => onSend({ type: "start" })}>
              Rozpocznij rozgrywkę
            </Button>
          </div>
        </div>
        {humans < 1 && <Notice tone="note">Obsadź co najmniej jedno miejsce człowiekiem.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
      </main>
    );
  }

  return (
    <main className="relative mx-auto flex h-dvh max-w-[1280px] flex-col gap-1 overflow-hidden bg-[radial-gradient(circle_at_50%_42%,rgba(20,91,69,.24),transparent_34%)] p-2">
      <h1 className="sr-only">Stół {view.roomCode}</h1>
      <header className="flex items-center gap-3">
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
        <section className="grid min-w-72 flex-1 grid-cols-[1fr_auto_auto] items-center gap-2 rounded-xl border border-line bg-surface/95 px-2 py-1">
          <div className="text-sm">
            <strong className="block text-accent-text">{view.contract ?? (view.phase === "bidding" ? "Licytacja" : "Rozdanie")}</strong>
            <span className="text-xs text-muted">Rozdanie {view.boardNo} · rozdaje {SEAT_NAME[view.dealer]} · {vulnerableText(view.vulnerable)}</span>
          </div>
          <div className="rounded-lg bg-felt px-3 py-1 text-center">
            <span className="block text-[0.65rem] text-muted">N–S</span>
            <strong className="text-xl">{view.tricksWon.NS}</strong>
          </div>
          <div className="rounded-lg bg-felt px-3 py-1 text-center">
            <span className="block text-[0.65rem] text-muted">E–W</span>
            <strong className="text-xl">{view.tricksWon.EW}</strong>
          </div>
        </section>
        <div className="absolute right-3 top-3 flex scale-90 flex-wrap gap-2">
          <Button
            variant="neutral"
            disabled={!online}
            onClick={() => {
              if (window.confirm("Zresetować stół i wrócić do pustego lobby?")) onSend({ type: "reset" });
            }}
          >
            Reset
          </Button>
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
        <section aria-label="Wynik rozdania" className="absolute left-1/2 top-24 z-40 grid w-[760px] max-w-[92vw] -translate-x-1/2 grid-cols-[1fr_auto] gap-4 rounded-2xl border border-accent/70 bg-surface/95 px-5 py-4 shadow-[0_24px_80px_rgba(0,0,0,.55)] backdrop-blur">
          {view.result ? (
            <div className="min-w-48">
              <p className="text-xs font-semibold uppercase tracking-[.24em] text-accent-text">Wynik rozdania</p>
              <p className="mt-1 text-3xl font-bold">
                {view.result.nsDelta === 0 ? "Remis" : view.result.nsDelta > 0 ? "Wygrywa para N–S" : "Wygrywa para E–W"}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-base">
                {view.result.contract} {view.result.made ? "wykonany" : "przegrany"} ({SEAT_NAME[view.result.declarer]})
                <span className="text-accent-text">N–S {view.result.nsDelta > 0 ? "+" : ""}{view.result.nsDelta}</span>
                {view.tainted && <Badge>z cofnięciem</Badge>}
              </p>
              <p className="text-sm text-muted">{view.result.breakdown.map((b) => `${b.label} ${b.points}`).join(" · ")}</p>
            </div>
          ) : (
            <p className="text-2xl font-bold">Rozdanie bez gry — pas przez wszystkich</p>
          )}
          <div className="flex min-w-56 flex-col items-end justify-between gap-3">
            <p className="text-right text-sm">Następne rozdanie: <strong>{SEAT_NAME[SEATS[view.boardNo % SEATS.length]!]}</strong></p>
            <div className="flex flex-wrap justify-end gap-2">
              {view.result && (
                <Button disabled={!online} busy={reviewing} onClick={onReview}>
                  {reviewing ? "Analizuję…" : "Recenzja"}
                </Button>
              )}
              {nextDeal}
            </div>
          </div>
        </section>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(180px,1fr)_minmax(360px,1.45fr)_minmax(240px,.9fr)] grid-rows-[minmax(110px,.8fr)_minmax(260px,1.8fr)_minmax(110px,.8fr)] gap-2">
        <div className="col-start-2 row-start-1"><SeatPanel seat="N" view={view} /></div>
        <div className="col-start-1 row-start-2"><SeatPanel seat="W" view={view} /></div>
        <TrickArea view={view} />
        <div className="col-start-3 row-start-2"><SeatPanel seat="E" view={view} /></div>
        <div className="col-start-2 row-start-3"><SeatPanel seat="S" view={view} /></div>
        <div className="col-start-3 row-start-1 row-span-1"><AuctionTable view={view} /></div>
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
  const needed = view.contract ? 6 + Number(view.contract.match(/^\d+/)?.[0] ?? 0) : null;
  return (
    <section
      aria-label="Stół"
      className="col-start-2 row-start-2 flex min-h-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-[2rem] border border-amber-300/60 bg-[radial-gradient(circle_at_50%_45%,rgba(37,133,104,.72),rgba(12,65,49,.96)_68%)] p-2 shadow-[0_18px_60px_rgba(0,0,0,.45),inset_0_0_45px_rgba(0,0,0,.18)]"
    >
      <p role="status" className="text-center text-sm">
        {view.contract ? (
          <>
            Kontrakt <strong className="text-2xl text-accent-text">{view.contract}</strong> · rozgrywa {SEAT_NAME[view.declarer!]}
            {needed && <span className="ml-2 text-xs text-muted">potrzeba {needed} lew</span>}
          </>
        ) : view.phase === "passed_out" ? (
          "Pas przez wszystkich"
        ) : (
          view.turn && `Licytacja · kolej: ${SEAT_NAME[view.turn]}`
        )}
      </p>
      {view.contract && (
        <div className="grid min-h-0 grid-cols-[5.5rem_minmax(7rem,auto)_5.5rem] grid-rows-3 place-items-center gap-1">
          {cards.map((c) => (
            <div key={c.seat} className={CARD_PLACE[c.seat]}>
              <span className="sr-only">{SEAT_NAME[c.seat]}: </span>
              <PlayingCard id={c.cardId} />
            </div>
          ))}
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
      className={`relative min-w-0 rounded-2xl border bg-surface/90 p-2 shadow-[0_12px_30px_rgba(0,0,0,.22)] backdrop-blur lg:p-3 ${isTurn ? "border-accent shadow-[0_0_0_3px_rgba(252,211,77,.18),0_12px_30px_rgba(0,0,0,.22)]" : "border-white/10"}`}
    >
      {isTurn && <span className="absolute -right-1 -top-1 size-3 animate-pulse rounded-full bg-accent" />}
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
      className="max-h-44 self-start overflow-y-auto rounded-2xl border border-white/10 bg-surface/90 p-2 text-sm shadow-[0_12px_30px_rgba(0,0,0,.22)] backdrop-blur"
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
