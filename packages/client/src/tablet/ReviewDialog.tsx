import type { AltView, ReviewView } from "@brydz/protocol";
import { SEAT_NAME, tricksLabel } from "../lib/cards.js";
import { CardText } from "../ui/cards.js";
import { Badge, Button, Dialog, Notice } from "../ui/ui.js";

/**
 * Recenzja po rozdaniu: strata względem najlepszej karty przy pełnej wiedzy (analiza solverem),
 * a dla najgroźniejszych zagrań także ocena z wiedzą gracza. „Sprawdź inaczej” nic nie zapisuje.
 */
export function ReviewDialog({
  review,
  alt,
  altPending,
  error,
  onAlt,
  onClose,
}: {
  review: ReviewView;
  alt: AltView | null;
  altPending: number | null;
  error: string | null;
  onAlt: (index: number) => void;
  onClose: () => void;
}) {
  const flagged = review.decisions.filter((d) => d.loss > 0);
  return (
    <Dialog title="Recenzja rozdania" onClose={onClose}>
      {error && <Notice tone="danger">{error}</Notice>}
      <p className="text-sm text-muted">
        Strata względem najlepszej karty przy pełnej wiedzy: N–S {tricksLabel(review.lossBySide.NS)}, E–W{" "}
        {tricksLabel(review.lossBySide.EW)}. {review.note}
      </p>
      {flagged.length === 0 && <p>Wszystkie zagrania były najlepsze przy pełnej wiedzy.</p>}
      <ul className="flex flex-col gap-2 text-sm">
        {flagged.map((d) => (
          <li key={d.index} className="flex flex-col gap-2 rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-48 flex-1">
                <strong>{SEAT_NAME[d.seat]}</strong>: zagrano <CardText id={d.cardId} />, najlepsza przy pełnej wiedzy{" "}
                <CardText id={d.bestCardId} /> (strata: {tricksLabel(d.loss)})
              </p>
              <Button busy={altPending === d.index} disabled={altPending !== null} onClick={() => onAlt(d.index)}>
                {altPending === d.index ? "Liczę…" : "Sprawdź inaczej"}
              </Button>
            </div>
            {d.withKnowledge && <p className="text-muted">{d.withKnowledge.verdict}</p>}
            {alt?.index === d.index && (
              <ul aria-label="Wartość kart w tej pozycji" className="flex flex-wrap gap-2">
                {alt.cards.map((c) => (
                  <li key={c.cardId} className={`flex items-center gap-1 rounded border px-2 py-1 ${c.best ? "border-ink" : "border-line"}`}>
                    <CardText id={c.cardId} /> {tricksLabel(c.tricks)}
                    {c.best && <Badge strong>najlepsza</Badge>}
                    {c.played && <Badge>zagrana</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
