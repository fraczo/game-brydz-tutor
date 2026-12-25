# API – kontrakt sieciowy

Wersja protokołu: `PROTOCOL_VERSION` w `packages/core` (aktualnie 1). Typy: `packages/protocol/src/index.ts`.

## HTTP
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/health` | Stan serwera, wersje protokołu i silnika |
| POST | `/api/rooms` | Tworzy pokój. Body: `{"scoring":"robra"｜"punktowy"}`. Odpowiedź: `{"code":"1234"}` |
| GET | `/api/rooms/:code` | Czy pokój istnieje |
| GET | `/api/qr?text=…` | Kod QR w formacie SVG |
| GET | `/api/connect` | Adres LAN serwera: `{ip, port, base}` (dla kodu QR na tablecie) |

Strony: `/stol/?r=KOD` (tablet), `/graj/?r=KOD` (telefon).

## WebSocket (Socket.IO, zdarzenie `message`)

### Klient → serwer (`ClientMessage`)
| Typ | Pola | Kto | Opis |
|---|---|---|---|
| `join` | `roomCode`, `role` (`table`｜`phone`), `token?` | każdy | Dołączenie. Telefon z tokenem odzyskuje miejsce |
| `sit` | `seat`, `name` | telefon | Zajęcie miejsca (zastępuje bota) |
| `bid` | `bid` | telefon na swojej kolejce | Odzywka |
| `play` | `cardId` | telefon na swojej kolejce (także za dziadka) | Zagranie karty |
| `next_deal` | – | każdy | Nowe rozdanie po zakończonym |
| `start` | – | każdy | Uruchamia rozgrywkę z lobby; co najmniej jedno miejsce musi być ludzkie |
| `reset` | – | każdy | Resetuje rozdanie i obsadę, przywracając stół do pustego lobby |
| `set_controller` | `seat`, `controller` (`human`｜`bot`) | telefon | Oddanie miejsca botowi |

### Serwer → klient (`ServerMessage`)
| Typ | Adresat | Opis |
|---|---|---|
| `joined` | telefon, tablet | Potwierdzenie; `token` do zapisania w przeglądarce |
| `table` | tablet | `TableView`: stół bez zakrytych kart |
| `player` | telefon | `PlayerView`: stół + własna ręka, `actingHand`, legalne odzywki i karty |
| `error` | nadawca | Komenda odrzucona, z powodem |

## Zasady widoczności
- `TableView` zawiera ręce tylko po odkryciu dziadka (`dummyHand`).
- `PlayerView.hand` to ręka tego telefonu. `actingHand` to ręka, którą steruje (dla rozgrywającego także dziadka).
- Zakryte karty nie trafiają do logów ani do innych telefonów.

## Kolejka i zapis
Każda komenda przechodzi przez sekwencyjną kolejkę pokoju. Najpierw zapis w SQLite, potem zmiana stanu i rozgłoszenie. Boty wykonują ruchy tą samą kolejką.

## Tryb treningowy i podpowiedzi (etap 3)
| Komunikat | Kto | Opis |
|---|---|---|
| `training` `{on}` | każdy | W lobby włącza lub wyłącza tryb treningowy; po starcie jest zablokowane |
| `reveal` `{scope: self｜all, on}` | telefon / każdy | Odsłonięcie ręki (tylko w treningu) |
| `undo` | każdy | Cofa ostatnią decyzję, rozdanie oznaczane „z cofnięciem” (tylko w treningu) |
| `retry` | każdy | Powtórka: te same karty od początku licytacji (tylko w treningu) |
| `ask` `{kind: hint｜why｜meaning, index?}` | telefon z miejscem | Odpowiedź `advice` tylko do pytającego |

`advice` zawiera `title`, `text`, `confidence` (wysoka / średnia / niska) i `ruleId`. Trener dostaje wyłącznie `KnowledgeContext` tego miejsca (ADR-0001).

### Analiza solverem (etap 4, ADR-0002)
| Komunikat | Kto wysyła / odbiera | Opis |
|---|---|---|
| `ask` `hint` w rozgrywce | telefon | `advice` zawiera pole `solver` (`SolverNoteView`: próbki, najlepsza karta, odsetek próbek bez straty, alternatywy, `confidence`, `text`). Pole jest opcjonalne i brakuje go, gdy solver nie zdążył. |
| `review` | tablet lub telefon, po zakończeniu rozdania | Odpowiedź `review` (`ReviewView`): każde zagranie z `loss` względem najlepszej karty przy pełnej wiedzy, sumy `lossBySide`, opcjonalnie `withKnowledge`. Błąd, jeśli rozdanie trwa. |
| `alt` `{index}` | tablet, po zakończeniu rozdania | Odpowiedź `alt` (`AltView`): wartość każdej legalnej karty w pozycji sprzed ruchu `index`. Niczego nie zapisuje. |

Recenzja i „Sprawdź inaczej” są w pełnej wiedzy, więc wysyłane są po zakończeniu rozdania. W trakcie gry nie ujawniają kart.

## Prowadzone rozdanie i lekcje (etap 5)
| Komunikat | Kto | Opis |
|---|---|---|
| `guided` `{on}` | telefon z miejscem | Włącza lub wyłącza prowadzone rozdanie dla tego miejsca (domyślnie włączone, nie jest zapisywane) |
| `lesson_check` `{id, answer}` | każdy | Odpowiedź `lesson_result` (`correct`, `text`). Odpowiedź może być liczbą (punkty), odzywką albo kartą. Nie wymaga pokoju. |
| `GET /api/lessons` | każdy | Lista lekcji (`LessonView`). Ćwiczenia nie zawierają poprawnych odpowiedzi: ocenia je trener. |

`player` zawiera `guided` i `guide` (`title`, `text`) tylko dla telefonu, którego kolej dotyczy. Wskazówka korzysta wyłącznie z `KnowledgeContext` tego miejsca.

## Asystent Gemini i lektor (etap 6, opcjonalne)
Działają tylko z `GEMINI_API_KEY` (DEPLOYMENT §3). Bez klucza gra działa, a `GET /api/assistant` zwraca `{rules: false, tts: false}`.

| Komunikat / trasa | Kto | Opis |
|---|---|---|
| `ask_rules` `{question}` | telefon | Odpowiedź `rules_answer` (`text`) albo `error`. Asystent dostaje tylko pytanie i publiczne zasady (`public-rules.ts`), nigdy ręce ani podpowiedzi. |
| `POST /api/tts` `{text}` | każdy | WAV z lektorem. Czyta tylko teksty publiczne (lekcje). 503, gdy lektor jest wyłączony lub nie odpowiada. |
| `GET /api/assistant` | każdy | Dostępność: `rules`, `tts`. |

Klucz idzie w nagłówku `x-goog-api-key`, nie w adresie. Odpowiedzi mają timeout 15 s i nie blokują kolejki pokoju.
