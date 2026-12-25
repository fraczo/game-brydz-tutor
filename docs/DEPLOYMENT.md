# Wdrożenie

## Docker (sieć LAN)
```bash
docker compose up -d --build
```
Serwer słucha na porcie **8082**. Tablet: `http://<IP>:8082/stol/`. Telefony skanują kod QR na tablecie.

## Zmienne środowiskowe
| Zmienna | Domyślnie | Opis |
|---|---|---|
| `PORT` | `8082` | Port HTTP/WS |
| `HOST` | `0.0.0.0` | Adres nasłuchu |
| `DATA_DIR` | `./data` (w Dockerze `/data`) | Katalog z `brydz.sqlite` |
| `STATIC_DIR` | `packages/client/dist` (w Dockerze `/app/public`) | Zbudowany klient |
| `PUBLIC_HOST` | (wykrywany) | Adres IP w kodzie QR, gdy wykrywanie wybiera złą kartę sieciową |
| `GEMINI_API_KEY` | (brak) | Klucz do asystenta zasad i lektora. Bez klucza gra działa, a pytania i lektor są wyłączone |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model do pytań o zasady |
| `GEMINI_TTS_MODEL` | `gemini-2.5-flash-preview-tts` | Model lektora |
| `GEMINI_TTS_VOICE` | `Kore` | Głos lektora |

## Rozwój
```bash
corepack pnpm install
corepack pnpm dev            # serwer z przeładowaniem
corepack pnpm dev:client     # Vite na :5173 (proxy do :8082)
corepack pnpm build          # klient + bundle serwera (dist/server.mjs)
```
