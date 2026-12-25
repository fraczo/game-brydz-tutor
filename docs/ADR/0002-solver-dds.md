# ADR-0002: Solver double dummy w osobnym wątku serwera

**Status:** przyjęta (etap 4)

## Kontekst
Trener ma oceniać zagrania (podpowiedź z niepewnością, recenzja, „Sprawdź inaczej”). Potrzebny jest solver double dummy. Biblioteka `bridge-dds` (npm, Apache-2.0) to DDS w WebAssembly; jest blokująca, a jej wywołania trwają od dziesiątek milisekund do sekund.

## Decyzja
1. Solver działa tylko po stronie serwera, w `worker_threads` (`packages/server/src/solver-worker.ts`). Serwer gry nie blokuje się w czasie obliczeń.
2. Klient wątku (`solver.ts`) przetwarza zapytania po kolei i ma limit czasu. Po przekroczeniu wątek jest zabijany i tworzony od nowa.
3. Analiza z próbkami (`tutor/src/sampling.ts`) jest w pakiecie `tutor`, bo używa tylko `KnowledgeContext` (ADR-0001). Samo wywołanie solvera jest w `server/src/analysis.ts`.
4. Wywołania solvera nie są komendami rozdania: nie idą przez kolejkę pokoju i nic nie zapisują (ADR z zasadami kolejki w CLAUDE.md).
5. Patch `patches/bridge-dds@1.4.0.patch` dodaje rozszerzenie `.js` do importu w pakiecie. Bez tego pakiet nie ładuje się jako natywny ESM w wątku.

## Konsekwencje
- Gdy solver nie zdąży, trener zwraca odpowiedź bez analizy. Gra nie zależy od solvera.
- Bundle serwera (`pnpm build`) tworzy też `dist/solver-worker.mjs`. Obraz Dockera kopiuje ten plik.
- Próbki nie uwzględniają licytacji (wersja v1, `docs/RULES.md` §9). Ich wiarygodność jest ograniczona i tak jest komunikowana.
