import type { Bid } from "@brydz/core";
import { STRAINS } from "@brydz/core";
import { bidKey, contractBidName, SUIT_SYMBOL, suitClass } from "../lib/cards.js";

const LEVELS = [1, 2, 3, 4, 5, 6, 7] as const;
const CALLS: { label: string; name: string; bid: Bid }[] = [
  { label: "pas", name: "pas", bid: { kind: "pass" } },
  { label: "X", name: "X, kontra", bid: { kind: "double" } },
  { label: "XX", name: "XX, rekontra", bid: { kind: "redouble" } },
];
const OFF = "disabled:bg-control-off disabled:text-off";

/** Siatka licytacji dopasowuje wysokość do dostępnego miejsca (7 poziomów i wiersz pasów), bez przewijania. */
export function BidPanel({ legal, disabled, onBid }: { legal: Bid[]; disabled: boolean; onBid: (bid: Bid) => void }) {
  const allowed = new Set(legal.map(bidKey));
  return (
    <div className="grid max-h-[34rem] grid-rows-[1fr_auto] gap-1">
      <div className="bid-grid">
        {LEVELS.flatMap((level) =>
          STRAINS.map((strain) => (
            <button
              key={`${level}${strain}`}
              type="button"
              aria-label={contractBidName(level, strain)}
              disabled={disabled || !allowed.has(`${level}${strain}`)}
              onClick={() => onBid({ kind: "contract", level, strain })}
              className={`rounded-md bg-card text-base leading-none lg:text-xl font-semibold ${OFF} ${strain === "NT" ? "text-card-black" : suitClass(strain)}`}
            >
              {level}
              {strain === "NT" ? "BA" : SUIT_SYMBOL[strain]}
            </button>
          )),
        )}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {CALLS.map(({ label, name, bid }) => (
          <button
            key={label}
            type="button"
            aria-label={name}
            disabled={disabled || !allowed.has(bidKey(bid))}
            onClick={() => onBid(bid)}
            className={`min-h-11 rounded-md bg-accent text-base font-bold text-accent-ink ${OFF}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
