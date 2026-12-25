# Śledzenie wymagań

Stan na etap 3. Status: ✅ zrealizowane i sprawdzone testem, 🟡 częściowo, ⬜ jeszcze nie.

| ID | Status | Gdzie / test |
|---|---|---|
| TBL-01 | 🟡 | `packages/client/src/tablet/TableBoard.tsx` (bez historii zapisu rozdań) |
| TBL-02 | ✅ | `server.test.ts`: „tablet nie dostaje zakrytych kart przed pierwszą zagrywką”; `views.ts` |
| TBL-03 | ✅ | `GameView.tsx`, `Hand.tsx` (tylko `legalCards`, także karty dziadka); `ui.test.tsx`; `engine.test.ts` (zagrywanie) |
| TBL-04 | ✅ | `room.ts` `submit`, ruchy tylko przez komendy |
| TBL-05 | 🟡 | Układ bez przewijania od 320×568 (`.phone-game` w `styles.css`), sprawdzony ręcznie w Chromium; brak testu E2E w repo |
| TBL-06 | ✅ | `TableBoard.tsx` (kod QR i adres w oknie „Jak dołączyć?”), `/api/qr`, `/api/connect` |
| TBL-07 | ⬜ | – |
| PLY-01 | ✅ | `rooms.ts`, `setSeat` |
| PLY-02 | ✅ | `bots/src/index.ts` (tylko `KnowledgeContext`); `room.ts` `knowledge()` |
| PLY-03 | ✅ | `server.test.ts`: odzyskanie miejsca po tokenie, widok od razu po zajęciu miejsca; kod pokoju w adresie telefonu |
| PLY-04 | ✅ | `set_controller` w `app.ts` (oddanie botowi) |
| GAM-01 | ✅ | `engine.test.ts`: rozdanie 52 kart, deterministyczne |
| GAM-02 | ✅ | `engine.test.ts`: licytacja, kontra, rekontra, pasy |
| GAM-03 | ✅ | `engine.test.ts`: 200 rozdań losowych |
| GAM-04 | ✅ | `game.ts`: `dummy_revealed` |
| GAM-05 | ✅ | `scoring.ts`: tabele w testach |
| GAM-06 | ✅ | Renons odrzucany przez silnik (`game.ts`) |
| TUT-01 | ✅ | „Co to znaczy?” – `tutor/src/advise.ts` `meaningOf`; test „znaczenie odzywki” w `training.test.ts` |
| TUT-02 | ✅ | „Podpowiedź” – `recommendCall` i `adviseCard`; test `tutor.test.ts`; niepewność w polu `confidence` |
| TUT-03 | ✅ | „Dlaczego?” – `explainLast` w `room.ts`, z wiedzą z chwili decyzji |
| TUT-04 | ✅ | `meaningOf`: odzywka spoza systemu → „nie pasuje do wersji szkoleniowej”; test w `tutor.test.ts` |
| TUT-05 | ✅ | `reveal` w `room.ts`, testy w `training.test.ts` |
| TUT-06 | ✅ | `undo` i `retry` w `room.ts`; test cofnięcia w `training.test.ts` |
| TUT-07 | 🟡 | Recenzja zagrań z pełną wiedzą i oceną z wiedzą gracza (`analysis.ts`, `review`); licytacja nieobjęta; próbki bez wag z licytacji (RULES §9) |
| TUT-08 | 🟡 | Prowadzone rozdanie (`guideFor`, przełącznik na telefonie) i 5 ćwiczeń (`lessons.ts`); scenariusze i prowadzenie gry zagrywanej są podstawowe |
| TUT-09 | 🟡 | Pytania o zasady przez `ask_rules` (`assistant.ts`), testy z atrapą HTTP; brak testu z prawdziwym kluczem |
| TUT-10 | 🟡 | Lektor `POST /api/tts` (tylko teksty publiczne), WAV z PCM; brak testu z prawdziwym kluczem |
| SCR-01 | ✅ | `scoring.ts` (`breakdown`), `TableBoard.tsx` |
| SCR-02 | ✅ | `vulnerability.ts` (`addBelowLine`), test robra |
| SCR-03 | 🟡 | Tryb `punktowy` i `robra` w `POST /api/rooms`; bez przełącznika na stole |
| SCR-04 | 🟡 | Wyniki w tabeli `results` (`db.ts`); brak widoku historii |
| SCR-05 | ⬜ | – |
| PLT-01 | ✅ | Obraz Dockera zbudowany i sprawdzony (health, assistant, stol, rooms) |
| PLT-02 | ✅ | `/api/health` |
| PLT-03 | ✅ | `db.ts` (`node:sqlite`), odtwarzanie pokoi w `rooms.ts` `restoreAll` |
| PLT-04 | ✅ | Brak API secure context; klient używa tylko `fetch`, `WebSocket`, `localStorage` |
| NFR-01 | ✅ | Test prywatności stołu; brak kart w logach (serwer nie loguje komend) |
| NFR-02 | ✅ | `engine.test.ts`: odtworzenie z dziennika zgodne |
| NFR-03 | ✅ | Gra nie wymaga Gemini ani internetu |
| – | 🟡 | Dostępność i motywy: kontrast tokenów w `contrast.test.ts`, komponenty w `ui.test.tsx`; audyt axe wykonany ręcznie, bez testu w repo |
| NFR-04 | 🟡 | Boty na regułach WJ v0, decyzje natychmiastowe (bez solvera) |
| – | ✅ | Pytanie o zasady otwarte (TUT-09) nie jest wymagane do gry |
