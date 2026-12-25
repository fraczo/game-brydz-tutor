import { useEffect, useRef, useState } from "react";
import type { Bid } from "@brydz/core";
import type { AdviceView, AskKind, LessonAnswer, LessonResultView, PlayerView } from "@brydz/protocol";
import { SEAT_NAME } from "../lib/cards.js";
import { PlayingCard } from "../ui/cards.js";
import { Button, Dialog, Notice, OfflineNotice, ThemePicker } from "../ui/ui.js";
import { BidPanel } from "./BidPanel.js";
import { Hand } from "./Hand.js";
import { LessonsDialog } from "./LessonsDialog.js";

/** Pytanie, na które telefon czeka (podpowiedź z solverem może trwać kilka sekund). */
export type Asking = AskKind | "rules" | null;
export type ShownAdvice = { kind: AskKind; advice: AdviceView };
export type LessonFeedback = { id: string; result: LessonResultView };

export interface GameViewProps {
  view: PlayerView;
  online: boolean;
  error: string | null;
  asking: Asking;
  advice: ShownAdvice | null;
  lessonResult: LessonFeedback | null;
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
}

export function GameView(props: GameViewProps) {
  const { view, online, error, asking, advice, onAsk } = props;
  const [panel, setPanel] = useState<"lessons" | "menu" | "guide" | null>(null);
  const t = view.table;
  const seat = view.seat!;
  const acting = view.actingFor;
  const forDummy = acting !== null && acting !== seat;
  const actionClass = "flex-auto !px-1.5 text-[0.8125rem]";

  const turnText = acting
    ? forDummy
      ? `Zagrywasz za dziadka (${acting})`
      : "Twoja kolej"
    : t.turn
      ? `Kolej: ${SEAT_NAME[t.turn]}`
      : "Koniec rozdania";

  return (
    <main className="phone-game">
      <header className="flex items-center justify-between gap-2 [grid-area:head]">
        <div className="min-w-0">
          <h1 className="text-xs text-muted">
            {SEAT_NAME[seat]} · rozdanie {t.boardNo}
          </h1>
          <p role="status" className="font-semibold text-accent-text">
            {turnText}
          </p>
        </div>
        <div className="flex-none text-right text-xs text-muted">
          {t.contract ? (
            <>
              <div className="text-lg leading-tight font-bold text-accent-text">{t.contract}</div>
              rozgrywa {SEAT_NAME[t.declarer!]}
            </>
          ) : (
            t.phase === "bidding" && "licytacja"
          )}
        </div>
      </header>

      <div className="[grid-area:info]">
        {!online ? (
          <OfflineNotice />
        ) : error ? (
          <Notice tone="danger">{error}</Notice>
        ) : (
          view.guide && (
            <button
              type="button"
              onClick={() => setPanel("guide")}
              className="block w-full rounded-lg bg-note px-3 py-1.5 text-left text-xs leading-snug text-note-ink"
            >
              <span className="line-clamp-2">
                <strong>{view.guide.title}.</strong> {view.guide.text}
              </span>
              <span className="sr-only"> Pokaż całą wskazówkę</span>
            </button>
          )
        )}
      </div>

      <div className="flex gap-1.5 [grid-area:actions]">
        <Button variant="info" className={actionClass} disabled={!acting || !online} busy={asking === "hint"} onClick={() => onAsk("hint")}>
          {asking === "hint" ? "Myślę…" : "Podpowiedź"}
        </Button>
        <Button className={actionClass} disabled={!online} busy={asking === "why"} onClick={() => onAsk("why")}>
          Dlaczego?
        </Button>
        <Button className={actionClass} onClick={() => setPanel("lessons")}>
          Nauka
        </Button>
        <Button className={actionClass} onClick={() => setPanel("menu")}>
          Menu
        </Button>
      </div>

      <AuctionStrip auction={t.auction} disabled={!online} onMeaning={(index) => onAsk("meaning", index)} />

      <section aria-label={t.phase === "bidding" ? "Licytówka" : "Stół"} className="grid max-h-[34rem] [grid-area:play]">
        {t.phase === "bidding" &&
          (acting ? (
            <BidPanel legal={view.legalBids} disabled={!online} onBid={props.onBid} />
          ) : (
            <p className="self-center text-center text-sm text-muted">Czekaj na swoją kolej w licytacji.</p>
          ))}
        {t.phase === "playing" && <Trick view={view} />}
        {(t.phase === "finished" || t.phase === "passed_out") && (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-lg">
              {t.result
                ? `${t.result.contract} ${t.result.made ? "wykonany" : "przegrany"} · N–S ${t.result.nsDelta > 0 ? "+" : ""}${t.result.nsDelta}`
                : "Pas przez wszystkich"}
            </p>
            <Button variant="primary" disabled={!online} className="text-base" onClick={props.onNextDeal}>
              Następne rozdanie
            </Button>
          </div>
        )}
      </section>

      <div className="flex min-h-0 flex-col gap-2 [grid-area:hand]">
        {view.hand.length > 0 && (
          <Hand
            cards={view.hand}
            label="Twoje karty"
            playable={t.phase === "playing" && !forDummy && acting && online ? view.legalCards : null}
            compact={t.phase === "bidding"}
            onPlay={props.onPlay}
          />
        )}
        {forDummy && view.actingHand.length > 0 && (
          <Hand
            cards={view.actingHand}
            label={`Ręka dziadka (${acting})`}
            playable={t.phase === "playing" && online ? view.legalCards : null}
            compact={t.phase === "bidding"}
            onPlay={props.onPlay}
          />
        )}
      </div>

      {panel === "guide" && view.guide && (
        <Dialog title={view.guide.title} onClose={() => setPanel(null)}>
          <p>{view.guide.text}</p>
        </Dialog>
      )}
      {panel === "menu" && (
        <Dialog title="Menu" onClose={() => setPanel(null)}>
          <Button disabled={!online} onClick={() => props.onGuided(!view.guided)}>
            Prowadzenie krok po kroku: {view.guided ? "włączone" : "wyłączone"}
          </Button>
          {t.training && (
            <Button disabled={!online} onClick={() => props.onReveal(!t.revealed[seat])}>
              {t.revealed[seat] ? "Ukryj moją rękę na stole" : "Odsłoń moją rękę na stole"}
            </Button>
          )}
          <ThemePicker />
        </Dialog>
      )}
      {panel === "lessons" && (
        <LessonsDialog
          online={online}
          error={error}
          result={props.lessonResult}
          rulesAnswer={props.rulesAnswer}
          askingRules={asking === "rules"}
          onAskRules={props.onAskRules}
          onAnswer={props.onLessonAnswer}
          onClose={() => setPanel(null)}
        />
      )}
      {advice && (
        <Dialog title={advice.advice.title} onClose={props.onCloseAdvice}>
          <p>{advice.advice.text}</p>
          <p className="text-sm text-muted">Pewność: {advice.advice.confidence}</p>
        </Dialog>
      )}
    </main>
  );
}

function Trick({ view }: { view: PlayerView }) {
  const t = view.table;
  const current = t.trick.length > 0;
  const cards = current ? t.trick : t.lastTrick ?? [];
  return (
    <div className="flex flex-col items-center justify-center gap-2 text-sm text-muted">
      {cards.length === 0 ? <p>Czekamy na pierwszą kartę.</p> : <h2>{current ? "Bieżąca lewa" : "Ostatnia lewa"}</h2>}
      <ol className="flex gap-2">
        {cards.map((c) => (
          <li key={c.seat} className="flex flex-col items-center gap-0.5">
            <PlayingCard id={c.cardId} />
            <span>
              <span className="sr-only">{SEAT_NAME[c.seat]}</span>
              <span aria-hidden="true">{c.seat}</span>
            </span>
          </li>
        ))}
      </ol>
      <p>
        Lewy: N–S {t.tricksWon.NS} · E–W {t.tricksWon.EW}
      </p>
    </div>
  );
}

/** Przebieg licytacji. Stuknięcie odzywki wyjaśnia jej znaczenie. Długa licytacja przewija się w bok, do najnowszej. */
function AuctionStrip({
  auction,
  disabled,
  onMeaning,
}: {
  auction: PlayerView["table"]["auction"];
  disabled: boolean;
  onMeaning: (index: number) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [auction.length]);
  return (
    <ol
      ref={ref}
      aria-label="Przebieg licytacji"
      className="flex min-h-8 items-center gap-1 overflow-x-auto p-0.5 text-xs whitespace-nowrap [grid-area:auction] [scrollbar-width:none]"
    >
      {auction.map((a, i) => (
        <li key={i} className="flex-none">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onMeaning(i)}
            title="Co to znaczy?"
            className="min-h-7 min-w-7 rounded bg-surface px-2 text-ink hover:underline"
          >
            {a.seat}: {a.label}
            <span className="sr-only">, co to znaczy?</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
