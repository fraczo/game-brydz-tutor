export type ThemeChoice = "auto" | "light" | "dark";

const KEY = "brydz:theme";
const media = () => window.matchMedia("(prefers-color-scheme: light)");

export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

function apply(choice: ThemeChoice): void {
  document.documentElement.dataset.theme = choice === "auto" ? (media().matches ? "light" : "dark") : choice;
}

export function saveTheme(choice: ThemeChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Tryb prywatny: wybór działa do zamknięcia karty.
  }
  apply(choice);
}

/** Ustawia motyw przed pierwszym renderem i śledzi zmianę motywu systemu. */
export function initTheme(): void {
  apply(readTheme());
  media().addEventListener("change", () => apply(readTheme()));
}
