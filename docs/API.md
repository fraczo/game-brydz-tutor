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
