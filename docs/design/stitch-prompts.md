# Prompty do Google Stitch

Dla: projektanta, który generuje ekrany w Google Stitch (Gemini 3). Wybrany wariant zapisujemy jako eksport lub `DESIGN.md`.

## Wspólne zasady (wklej przed każdym promptem)
Ciemne sukno (zielono-granatowe, bez czerni), złote akcenty, duże czytelne karty z wyraźnymi kolorami (♠ ♥ ♦ ♣), polskie napisy. Interfejs bez przewijania na telefonie w pionie (360×640). Brak tekstu w obrazkach. Dostępność: kontrast WCAG AA, przyciski min. 44 px.

## 1. Stół (tablet, poziomo)
"Widok stołu brydżowego na tablecie w poziomie. Pośrodku zielony stół z czterema strefami N, E, S, W, opisanymi małymi etykietami obróconymi do gracza. W środku bieżąca lewa (4 karty) i liczba lew. Po lewej stronie zakryte karty dziadka (rewers). Nad stołem: kod QR i adres do dołączenia, rozdający, strefa po/przed. Pasek licytacji po prawej, z odzywkami w tabeli 4 kolumny (W, N, E, S). Kontrakt i rozgrywający w rogu. Zapis rozdania w dolnej części. Brak przewijania."

## 2. Ręka i licytacja (telefon, pionowo)
"Ekran telefonu w pionie, 360×640. Na górze: miejsce gracza (np. S) i strefa. Środek: licytówka w siatce 7×5 poziomów i kolorów (♣ ♦ ♥ ♠ BA) plus przyciski Pas, X, XX. Na dole: ręka 13 kart w jednym rzędzie, nachodzące się, pogrupowane kolorami, wszystkie widoczne. Pod ręką dwa przyciski: Podpowiedz i Dlaczego?. Brak przewijania."

## 3. Ręka i zagranie (telefon, pionowo)
"Ekran telefonu w pionie podczas rozgrywki. Na górze: kontrakt, atut, liczba lew, ostatnia lewa. Środek: pole lewy (karty zagrane przez każdego gracza). Dół: ręka 13 kart, tylko legalne karty są aktywne, reszta przygaszona. Przycisk Podpowiedz i Dlaczego? nad ręką."

## 4. Panel wyjaśnienia (nakładka na telefonie)
"Panel wysuwany od dołu (bottom sheet) na telefonie. Tytuł: pytanie (np. 'Dlaczego 1♠?'). Treść: 2–3 zdania, krótkie punkty. Uzasadnienie z poziomem pewności (wysoki, średni, niski). Przycisk Zamknij. Brak przewijania; treść mieści się w panelu."

## 5. Tryb treningowy (baner)
"Pasek na górze tabletu w kolorze bursztynu: 'Tryb treningowy: karty odsłonięte'. Z przyciskami Cofnij i Powtórz rozdanie."

## Co oddać
- eksport ekranów 1–5 (PNG lub HTML),
- `DESIGN.md` z kolorami, typografią i odstępami,
- uwagi o dostępności.
