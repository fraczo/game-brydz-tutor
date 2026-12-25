import type { ReactNode } from "react";
import { cardName, cardText, HAND_SUITS, SUIT_SYMBOL, suitClass, suitName } from "../lib/cards.js";

/** Nazwa dla czytnika obok skrótu dla wzroku. */
function Spoken({ name, children, className = "" }: { name: string; children: ReactNode; className?: string }) {
  return (
    <span className={className}>
      <span className="sr-only">{name}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

/** Karta w tekście, np. „10♥”. */
export function CardText({ id }: { id: string }) {
  const c = cardText(id);
  return (
    <Spoken name={cardName(id)} className={`font-mono font-semibold ${c.red ? "text-suit-red" : ""}`}>
      {c.rank}
      {c.suit}
    </Spoken>
  );
}

/** Karta leżąca na stole. */
export function PlayingCard({ id }: { id: string }) {
  const c = cardText(id);
  return (
    <Spoken name={cardName(id)} className={`block rounded-lg bg-card shadow-md ${suitClass(id[0]!)}`}>
      <span className="flex h-16 w-12 flex-col items-center justify-center leading-tight lg:h-20 lg:w-14">
        <span className="text-xl font-bold">{c.rank}</span>
        <span className="text-2xl leading-none">{c.suit}</span>
      </span>
    </Spoken>
  );
}

export function SuitBadge({ suit, className = "size-6" }: { suit: string; className?: string }) {
  return (
    <Spoken
      name={`${suitName(suit)}:`}
      className={`flex flex-none items-center justify-center rounded bg-card leading-none ${suitClass(suit)} ${className}`}
    >
      {SUIT_SYMBOL[suit]}
    </Spoken>
  );
}

/** Ręka tekstem, pogrupowana w kolory: symbol koloru na białym znaczku, potem figury. */
export function HandLine({ ids, stacked = false }: { ids: string[]; stacked?: boolean }) {
  return (
    <ul className={`flex gap-x-3 gap-y-1 text-sm ${stacked ? "flex-col" : "flex-wrap"}`}>
      {HAND_SUITS.map((suit) => {
        const cards = ids.filter((id) => id[0] === suit);
        if (cards.length === 0) return null;
        return (
          <li key={suit} className="flex items-center gap-1 font-mono">
            <SuitBadge suit={suit} className="size-5 text-xs" />
            {cards.map((id) => cardText(id).rank).join(" ")}
          </li>
        );
      })}
    </ul>
  );
}
