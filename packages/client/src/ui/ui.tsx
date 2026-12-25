import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { readTheme, saveTheme, type ThemeChoice } from "../lib/theme.js";

const VARIANT = {
  primary: "bg-accent text-accent-ink",
  info: "bg-info text-info-ink",
  neutral: "bg-control text-ink",
} as const;

/** Podstawowy przycisk: pole dotykowe min. 44 px, wspólny wygląd stanów. `busy` blokuje i ogłasza oczekiwanie. */
export function Button({
  variant = "neutral",
  busy = false,
  className = "",
  disabled,
  ...rest
}: ComponentProps<"button"> & { variant?: keyof typeof VARIANT; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold enabled:hover:brightness-110 enabled:active:brightness-90 disabled:bg-control-off disabled:text-off ${VARIANT[variant]} ${className}`}
    />
  );
}

const TONE = {
  danger: "bg-danger text-danger-ink",
  note: "bg-note text-note-ink",
  success: "bg-success text-success-ink",
} as const;

/** Komunikat. Błędy są ogłaszane natychmiast, reszta w wolnej chwili. */
export function Notice({ tone, children, className = "" }: { tone: keyof typeof TONE; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm ${TONE[tone]} ${className}`}>
      {children}
    </div>
  );
}

export const OfflineNotice = () => <Notice tone="danger">Brak połączenia z serwerem. Łączę ponownie…</Notice>;

export function Badge({ strong = false, children }: { strong?: boolean; children: ReactNode }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${strong ? "bg-accent text-accent-ink" : "bg-control text-ink"}`}>
      {children}
    </span>
  );
}

/** Pole tekstowe z widoczną etykietą i błędem powiązanym przez aria-describedby. */
export function Field({
  label,
  error,
  className = "",
  ...rest
}: ComponentProps<"input"> & { label: string; error?: string | null }) {
  const id = useId();
  return (
    <div className="flex w-full flex-col gap-1 text-left">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`min-h-11 w-full min-w-0 rounded-xl border border-muted bg-surface px-3 py-2 text-base text-ink placeholder:text-muted ${className}`}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="rounded bg-danger px-2 py-1 text-sm text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Okno modalne na natywnym <dialog>: przeglądarka pilnuje fokusu, klawisza Esc i powrotu fokusu.
 * Na telefonie zajmuje cały ekran, na większym jest wyśrodkowane.
 */
export function Dialog({
  title,
  onClose,
  onBack,
  children,
}: {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-line"
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold text-accent-text">
            {title}
          </h2>
          <div className="flex flex-none gap-2">
            {onBack && <Button onClick={onBack}>Wstecz</Button>}
            <Button onClick={() => ref.current?.close()}>Zamknij</Button>
          </div>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const THEMES: [ThemeChoice, string][] = [
  ["auto", "Systemowy"],
  ["light", "Jasny"],
  ["dark", "Ciemny"],
];

export function ThemePicker() {
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-sm text-muted">Motyw</legend>
      <div className="flex flex-wrap gap-2">
        {THEMES.map(([value, label]) => (
          <label key={value} className="flex min-h-11 items-center gap-2 rounded-xl bg-control px-3 text-sm font-semibold">
            <input
              type="radio"
              name={name}
              checked={theme === value}
              onChange={() => {
                setTheme(value);
                saveTheme(value);
              }}
              className="size-6 accent-current"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ekran z wyśrodkowaną treścią: dołączanie, łączenie, błąd. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-4 text-center">{children}</main>
  );
}
