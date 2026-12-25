# Projekt: Trener brydża (WJ)

**Data:** 2026-12-25 · **Status:** zatwierdzony w rozmowie, do potwierdzenia przy przeglądzie etapu 0

## Cel
Początkujący uczą się brydża przy prawdziwym stole. Tablet pokazuje to, co zwykle widać przy stole. Telefon obsługuje karty i ruchy gracza. Trener wyjaśnia, rekomenduje i recenzuje.

## Podejście
Jedno rozwiązanie spośród rozważanych: **monorepo pnpm, serwer jako źródło prawdy, czysty silnik, osobny trener**. Odrzucone: gra w całości po stronie klienta (brak wspólnego stanu przy stole) oraz trener oparty wyłącznie na LLM (niedeterministyczne błędy w licytacji).

## Architektura
- `core` – typy wspólne, `KnowledgeContext`, wersje protokołu.
- `engine` – czysty silnik: rozdanie, licytacja, rozgrywka, wynik. Funkcja `reduce(state, command) → {state, events}`.
- `tutor` – deklaratywne reguły licytacji WJ, podpowiedzi, objaśnienia, recenzja. Bez I/O.
- `bots` – boty grające przez `KnowledgeContext`.
- `protocol` – schematy komend i zdarzeń.
- `server` – Fastify + Socket.IO, SQLite, pokoje, QR, Gemini (opcjonalnie).
- `client` – tablet `/stol` i telefon `/graj`, React + Vite.
- `sim` – symulacje botów.

## KnowledgeContext
Co uczestnik wie w danej chwili: własne karty, dziadek po odkryciu, licytacja, zagrania, publiczne dane rozdania, przyjęte konwencje. Trener, boty, solver i ocena decyzji dostają tylko ten obiekt.

## Podpowiedź w rozgrywce
1. Twarde ograniczenia: własna ręka, dziadek (jeśli odkryty), historia zagrań, renonse.
2. Miękkie ograniczenia (wagi): znaczenie licytacji, wnioski z wistu.
3. Próbkowanie rozkładów i ocena zagrań solverem (DDS w WebAssembly, `bridge-dds-wasm`, Apache-2.0; limit czasu).
4. Rekomendacja z uzasadnieniem i poziomem niepewności.

Trzy pojęcia zawsze nazwane na ekranie: analiza z pełną wiedzą, rekomendacja przy niepełnej wiedzy, ocena decyzji gracza.

## Historia i cofanie
Rozdanie = seed + dziennik komend. Decyzje botów też są w dzienniku. Cofnięcie (tylko trening) cofa do poprzedniej decyzji; rozdanie dostaje oznaczenie „z cofnięciem”. „Powtórz rozdanie” zaczyna od tych samych kart. „Sprawdź inaczej” (etap 4) tworzy osobną gałąź.

## Rozłączenia
Token miejsca w telefonie. Po odświeżeniu lub uśpieniu telefon wraca na to samo miejsce z aktualnym widokiem. Gospodarz może oddać miejsce botowi. Rozłączenie niczego nie odsłania.

## Punktacja
Cztery osobne moduły: wynik rozdania, stan robra, historia, widok arkusza.

## Gemini (opcjonalnie)
Pytania otwarte o zasady i lektor. Na zewnątrz idzie tylko pytanie, publiczne zasady i teksty lekcji. Prywatne podpowiedzi i karty nie są wysyłane.

## Wygląd
Wzorce: BBO (stół, licytówka), Funbridge (analiza), Tricky Bridge (nauka). Projekt w Google Stitch; prompty w [docs/design/stitch-prompts.md](../../design/stitch-prompts.md).

## Etapy
Patrz plan w [docs/superpowers/plans/](../plans/) (tworzony przy każdym etapie).
- 0: spec, SRS, RULES, prompty, szkielet, Docker, `/api/health`.
- 1: silnik, punktacja, dziennik, odtwarzanie.
- 2: pokoje, QR, telefony, tablet, boty, reconnect.
- 3: trener WJ, podpowiedzi, objaśnienia, trening z cofaniem, testy jakości licytacji (pierwsza grywalna wersja).
- 4: solver, niepewność, recenzja, „sprawdź inaczej”.
- 5: prowadzone rozdanie, lekcje.
- 6: Gemini, lektor.

## Testy
- Silnik: typy, `fast-check` (legalność), symulacje.
- Reguły licytacji: przykład poprawny, negatywny, konflikt, oczekiwana interpretacja.
- Jakość porad: pozycje referencyjne z oczekiwaną decyzją i uzasadnieniem.
- Prywatność: test niezmienniczy – podmiana zakrytych kart nie zmienia podpowiedzi przy tym samym `KnowledgeContext` i seedzie.

## Otwarte pytania
Patrz [docs/RULES.md](../../RULES.md) pozycje [DECYZJA]. Dodatkowo: zatwierdzenie listy reguł WJ przez kogoś, kto gra WJ (wymagane do zamknięcia etapu 3).
