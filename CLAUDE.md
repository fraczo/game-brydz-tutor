# CLAUDE.md – Trener brydża (game-brydz-tutor)

Gra do nauki brydża przy stole: tablet pokazuje informacje jak przy prawdziwym stole, każdy gracz obsługuje swoje karty i ruchy z telefonu. Serwer na Dockerze w sieci LAN, HTTP/WS bez TLS.

Wymagania: [docs/SRS.md](docs/SRS.md), śledzenie: [docs/traceability.md](docs/traceability.md). Kontrakt sieciowy: [docs/API.md](docs/API.md). Wdrożenie: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Zasady gry: [docs/RULES.md](docs/RULES.md). Projekt: [docs/superpowers/specs/2026-12-25-brydz-tutor-design.md](docs/superpowers/specs/2026-12-25-brydz-tutor-design.md). Decyzje: [docs/ADR/](docs/ADR/).

## Polecenia
```bash
corepack pnpm install
corepack pnpm dev            # serwer (port 8082) z przeładowaniem
corepack pnpm dev:client     # Vite na :5173, proxy do serwera
corepack pnpm typecheck
corepack pnpm test
corepack pnpm sim --games 10000
corepack pnpm build          # klient, potem bundle serwera
docker compose up -d --build
```

## Twarde reguły
- **Serwer jest źródłem prawdy.** Klient nie zmienia stanu lokalnie.
- **`packages/engine` jest czysty:** bez I/O, `Date.now()`, `Math.random()`. Losowość tylko z RNG z seedem. Rozdanie = seed + dziennik komend.
- **Legalność a rekomendacja:** `engine` i `core` mówią, co jest legalne. `tutor` mówi, co jest zalecane. Odzywka spoza systemu jest legalna.
- **`KnowledgeContext`:** boty, trener, solver i ocena decyzji dostają wyłącznie obiekt wiedzy uczestnika, nigdy stanu gry.
- **Granice zależności:** `core ← engine`, `core ← tutor ← bots`, `core ← protocol`, `server → engine, tutor, bots, protocol`, `client → core, protocol`, `sim → engine, bots`. Klient nie importuje `engine` ani `tutor`. Pilnuje tego `packages/core/test/architecture.test.ts`.
- **Prywatność kart:** karty gracza trafiają tylko do jego widoku. Tablet pokazuje karty zakryte, chyba że tryb treningowy je odsłania. Nie trafiają do logów, błędów, Gemini ani stanu klienta innych graczy.
- **Bez API wymagających secure context** w kliencie (`crypto.randomUUID`, Service Worker, Wake Lock, Clipboard, Push). Identyfikatory przez `crypto.getRandomValues`.
- **Telefon bez przewijania:** cała gra na jednym ekranie, bez scrolla.
- **Wersje:** kompatybilność wsteczna nie jest wymagana. Zmiana reguł podbija `ENGINE_VERSION`, zmiana protokołu `PROTOCOL_VERSION` (`packages/core`).
- **Treść autorska:** nazwa „Trener brydża” (roboczo), bez kopiowania tekstów i grafik z podręczników i gier komercyjnych.
- **Gemini jest opcjonalne:** gra działa bez klucza i bez internetu.
