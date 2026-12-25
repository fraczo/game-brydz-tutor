import { cardLabel, cardName, cardText, HAND_SUITS, suitClass } from "../lib/cards.js";
import { SuitBadge } from "../ui/cards.js";

/**
 * Ręka: cztery stałe rzędy (kolor), karty kurczą się w poziomie, więc zawsze mieszczą się na ekranie.
 * `playable` = null: karty tylko do oglądania. Inaczej przyciski, a nielegalne są przygaszone.
 */
export function Hand({
  cards,
  label,
  playable,
  compact,
  onPlay,
}: {
  cards: string[];
  label: string;
  playable: string[] | null;
  compact: boolean;
  onPlay: (cardId: string) => void;
}) {
  const face = "flex h-full w-full flex-col items-center justify-center rounded-md border-2 bg-card leading-none";
  return (
    <section aria-label={label} className="flex flex-col gap-1 [grid-area:hand]">
      <h2 className="text-xs text-muted">{label}</h2>
      {HAND_SUITS.map((suit) => (
        <div
          key={suit}
          className="flex items-center gap-1"
          style={{ height: compact ? "var(--hand-row-compact)" : "var(--hand-row)" }}
        >
          <SuitBadge suit={suit} />
          <ul className="flex h-full min-w-0 flex-1 gap-0.5">
            {cards
              .filter((id) => id[0] === suit)
              .map((id) => {
                const c = cardText(id);
                const content = (
                  <>
                    <span className="font-bold">{c.rank}</span>
                    {!compact && <span className="text-sm">{c.suit}</span>}
                  </>
                );
                return (
                  <li key={id} className="h-full w-11 min-w-0 shrink">
                    {playable ? (
                      <button
                        type="button"
                        aria-label={cardLabel(id)}
                        disabled={!playable.includes(id)}
                        onClick={() => onPlay(id)}
                        className={`${face} ${suitClass(suit)} border-accent disabled:border-transparent disabled:opacity-45`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={`${face} ${suitClass(suit)} border-transparent`}>
                        <span className="sr-only">{cardName(id)}</span>
                        <span aria-hidden="true" className="flex flex-col items-center">
                          {content}
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </section>
  );
}
