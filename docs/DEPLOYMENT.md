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

## Rozwój
```bash
corepack pnpm install
corepack pnpm dev            # serwer z przeładowaniem
corepack pnpm dev:client     # Vite na :5173 (proxy do :8082)
corepack pnpm build          # klient + bundle serwera (dist/server.mjs)
```
