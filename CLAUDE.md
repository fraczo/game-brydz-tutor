# CLAUDE.md – Trener brydża (game-brydz-tutor)

Gra do nauki brydża przy stole: tablet pokazuje informacje jak przy prawdziwym stole, każdy gracz obsługuje swoje karty i ruchy z telefonu. Serwer na Dockerze w sieci LAN, HTTP/WS bez TLS.

Wymagania: [docs/SRS.md](docs/SRS.md), śledzenie: [docs/traceability.md](docs/traceability.md). Kontrakt sieciowy: [docs/API.md](docs/API.md). Wdrożenie: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Zasady gry: [docs/RULES.md](docs/RULES.md). Projekt: [docs/superpowers/specs/2026-12-25-brydz-tutor-design.md](docs/superpowers/specs/2026-12-25-brydz-tutor-design.md). Decyzje: [docs/ADR/](docs/ADR/).

## Aktualny stan projektu
- MVP i podstawowy monorepo działają.
- Pokój `/stol` ma lobby przed startem: obsadzenie miejsc człowiekiem/botami, wspólny QR, tryb treningowy i osobną komendę `start`.
- Wolne miejsca mogą być obsadzane botami; obecnie start wymaga co najmniej jednego człowieka.
- Telefon po zajęciu miejsca pokazuje ekran oczekiwania, dopóki gospodarze nie zatwierdzą startu.
- UI stołu i lobby jest iterowany; aktualne obserwacje i kryteria wizualne są w [docs/BACKLOG.md](docs/BACKLOG.md).
- Premium UI jest kierunkiem docelowym, ale nie uznawać obecnego widoku za zakończony bez ponownej oceny ze zrzutu.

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
- **Flow lobby:** nowe rozdanie nie startuje automatycznie; stół przechodzi przez lobby, konfigurację i start.
- **Obsada:** wspólny QR prowadzi telefon do wyboru miejsca; wolne miejsca obsadza bot.
- **Tryb treningowy:** ustawiany na stole przed rozpoczęciem rozgrywki i egzekwowany przez serwer.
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

## Wymagania UI
- Ekran stołu ma być planszowy i działać bez przewijania na typowym tablecie landscape.
- Centralny blat i zagrania kart mają dominować nad informacjami pomocniczymi.
- Karty dziadka są widoczne na stole; własna ręka telefonu nie może zniknąć po przejściu sterowania dziadkiem.
- Licznik lew pary jest jeden i widoczny stale; nie duplikować go na środku blatu.
- Nie pokazywać na środku etykiet „Bieżąca lewa” i „Ostatnia lewa”.
- Ekran wyniku po rozdaniu ma być kompaktowym overlayem i nie przepychać planszy.
- QR, pokój, reset i licytacja mają być kompaktowane przy krawędziach/rogach.
- UI musi mieć czytelny kontrast, touch targets co najmniej 48 px i skalowanie landscape/portrait.
- Animacje i dźwięki są celem premium UI, ale nie mogą opóźniać ani zastępować stanu serwera.

## Docker i hosty LAN
- Domyślna konfiguracja lokalna: Docker Compose wystawia aplikację na porcie 8082.
- QR ma wskazywać host/publiczny adres osiągalny z telefonów; `PUBLIC_HOST` może nadpisywać wykrywanie hosta.
- Przed zmianą konfiguracji sieciowej sprawdzić `docker compose up -d --build`, `/api/health` i `/api/connect`.
