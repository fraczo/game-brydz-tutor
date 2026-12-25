import { useState } from "react";
import { SEATS, type Seat } from "@brydz/core";
import type { PlayerView } from "@brydz/protocol";
import { SEAT_NAME } from "../lib/cards.js";
import { Button, Field, Notice, OfflineNotice, Screen, ThemePicker } from "../ui/ui.js";

export function CodeForm({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <h1 className="text-2xl font-bold text-accent-text">Dołącz do stołu</h1>
      <form
        noValidate
        className="flex w-full flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{4}$/.test(code)) onJoin(code);
          else setError("Kod ma 4 cyfry. Znajdziesz go na ekranie stołu.");
        }}
      >
        <Field
          label="Kod ze stołu (4 cyfry)"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={code}
          error={error}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ""));
            setError(null);
          }}
          className="text-center font-mono text-3xl tracking-widest"
        />
        <Button type="submit" variant="primary" className="text-base">
          Dołącz
        </Button>
      </form>
      <ThemePicker />
    </Screen>
  );
}

export function SeatPicker({
  view,
  error,
  online,
  onSit,
}: {
  view: PlayerView;
  error: string | null;
  online: boolean;
  onSit: (seat: Seat, name: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <Screen>
      <h1 className="text-xl font-bold text-accent-text">Wybierz miejsce</h1>
      <Field
        label="Twoje imię (opcjonalnie)"
        autoComplete="given-name"
        maxLength={20}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="grid w-full grid-cols-2 gap-3">
        {SEATS.map((seat) => {
          const info = view.table.seats.find((s) => s.seat === seat)!;
          const taken = info.controller === "human";
          return (
            <Button key={seat} disabled={taken || !online} onClick={() => onSit(seat, name.trim())} className="min-h-16 min-w-0 text-left">
              <span className="block text-base">{SEAT_NAME[seat]}</span>
              <span className="block truncate text-xs font-normal">{taken ? `zajęte: ${info.name ?? "gracz"}` : "wolne (gra bot)"}</span>
            </Button>
          );
        })}
      </div>
      {!online ? <OfflineNotice /> : error && <Notice tone="danger">{error}</Notice>}
    </Screen>
  );
}
