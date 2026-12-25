# Śledzenie wymagań

Stan na etap 2. Status: ✅ zrealizowane i sprawdzone testem, 🟡 częściowo, ⬜ jeszcze nie.

| ID | Status | Gdzie / test |
|---|---|---|
| TBL-01 | 🟡 | `packages/client/src/tablet/TableApp.tsx` (bez historii zapisu rozdań) |
| TBL-02 | ✅ | `server.test.ts`: „tablet nie dostaje zakrytych kart przed pierwszą zagrywką”; `views.ts` |
| TBL-03 | ✅ | `PhoneApp.tsx` (`legalCards` tylko legalne); `engine.test.ts` (zagrywanie) |
| TBL-04 | ✅ | `room.ts` `submit`, ruchy tylko przez komendy |
| TBL-05 | 🟡 | Układ bez przewijania (`PhoneApp.tsx`); brak testu E2E wysokości ekranu |
| TBL-06 | ✅ | `TableApp.tsx`, `/api/qr`, `/api/connect` |
| TBL-07 | ⬜ | – |
| PLY-01 | ✅ | `rooms.ts`, `setSeat` |
| PLY-02 | ✅ | `bots/src/index.ts` (tylko `KnowledgeContext`); `room.ts` `knowledge()` |
| PLY-03 | ✅ | `server.test.ts`: odzyskanie miejsca po tokenie |
| PLY-04 | ✅ | `set_controller` w `app.ts` (oddanie botowi) |
| GAM-01 | ✅ | `engine.test.ts`: rozdanie 52 kart, deterministyczne |
| GAM-02 | ✅ | `engine.test.ts`: licytacja, kontra, rekontra, pasy |
| GAM-03 | ✅ | `engine.test.ts`: 200 rozdań losowych |
| GAM-04 | ✅ | `game.ts`: `dummy_revealed` |
| GAM-05 | ✅ | `scoring.ts`: tabele w testach |
| GAM-06 | ✅ | Renons odrzucany przez silnik (`game.ts`) |
| TUT-01..10 | ⬜ | Etap 3–6 |
| SCR-01 | ✅ | `scoring.ts` (`breakdown`), `TableApp.tsx` |
| SCR-02 | ✅ | `vulnerability.ts` (`addBelowLine`), test robra |
| SCR-03 | 🟡 | Tryb `punktowy` i `robra` w `POST /api/rooms`; bez przełącznika na stole |
| SCR-04 | 🟡 | Wyniki w tabeli `results` (`db.ts`); brak widoku historii |
| SCR-05 | ⬜ | – |
| PLT-01 | 🟡 | Kod gotowy; obraz Dockera **niezbudowany** (demon Dockera nie działał) |
| PLT-02 | ✅ | `/api/health` |
| PLT-03 | ✅ | `db.ts` (`node:sqlite`), odtwarzanie pokoi w `rooms.ts` `restoreAll` |
| PLT-04 | ✅ | Brak API secure context; klient używa tylko `fetch`, `WebSocket`, `localStorage` |
| NFR-01 | ✅ | Test prywatności stołu; brak kart w logach (serwer nie loguje komend) |
| NFR-02 | ✅ | `engine.test.ts`: odtworzenie z dziennika zgodne |
| NFR-03 | ✅ | Gra nie wymaga Gemini ani internetu |
| NFR-04 | 🟡 | Boty bez solvera, decyzje natychmiastowe |
