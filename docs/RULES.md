# Zasady gry – specyfikacja legalności

Ten dokument określa, co jest **legalne** w silniku (`packages/engine`). System licytacyjny (`packages/tutor`) określa, co jest **zalecane**. Pozycje oznaczone **[DECYZJA]** wymagają potwierdzenia; rozstrzygnięte są opisane jako zaimplementowane.

## 1. Talia i miejsca
- 52 karty, 4 kolory (pik ♠, kier ♥, karo ♦, trefl ♣), wartości 2–A.
- Miejsca: N, E, S, W. Partnerzy: N–S i E–W. Kolejność ruchu: N → E → S → W (zgodnie z ruchem wskazówek zegara).
- Rozdający: zmienia się po każdym rozdaniu zgodnie z ruchem wskazówek. Rozdanie 1: N.
- Strefy zależą od trybu punktacji: `robra` – strona, która wygrała jedną partię w robrze, jest w strefie; `punktowy` – standardowy cykl 16 rozdań (1 brak, 2 N–S, 3 E–W, 4 obie, …). Kod: `packages/engine/src/vulnerability.ts`.

## 2. Hierarchia
- Kolory odzywek od najniższego: ♣ < ♦ < ♥ < ♠ < BA (bez atutów).
- Poziomy 1–7. Kontrakt `poziom + kolor`, np. `3♠`, `2BA`.
- Kolejna odzywka musi być wyższa (poziom lub kolor) od ostatniego kontraktu.

## 3. Licytacja
1. Zaczyna rozdający. Odzywki: pas, kontrakt, kontra (X), rekontra (XX).
2. **Kontra (X)** jest legalna, gdy ostatnią odzywką innej niż pas jest kontrakt przeciwnika i nie było już X ani XX od tego kontraktu.
3. **Rekontra (XX)** jest legalna, gdy ostatnią odzywką innej niż pas jest kontra drużyny, która była zadeklarowana (kontrakt przeciwnika podwójnie zakontrowany).
4. Kontrakt, kontra lub rekontra kończy poprzednie X/XX. Pas nie kończy.
5. **Koniec licytacji:** trzy kolejne pasy po ostatniej odzywce innej niż pas. Jeśli wszyscy czterej spasowali od początku, rozdanie jest **passed out** (bez gry, bez wyniku).
6. **Kontrakt końcowy:** ostatni kontrakt (z X/XX jeśli były).
7. **Rozgrywający:** pierwszy z drużyny kontraktu, który zadeklarował kolor końcowego kontraktu (lub BA). Partner to **dziadek** (dummy).
8. Odzywki spoza Wspólnego Języka są legalne. Silnik nie sprawdza zgodności z systemem.

## 4. Rozgrywka
### 4.1 Pierwsza zagrywka
- Pierwszą kartę zagrywa gracz po lewej stronie rozgrywającego (obrońca).
- Kolor prowadzony przez tę kartę obowiązuje w lewie.

### 4.2 Obowiązek dokładania
- Gracz musi dołożyć do koloru prowadzonego, jeśli ma go na ręce.
- Jeśli nie ma koloru prowadzonego: może zagrać atut (jeśli kontrakt ma atut), albo dowolną kartę.
- Dziadek nie zagrywa sam; rozgrywający zagrywa za niego.

### 4.3 Dziadek
- Dziadek odkrywa karty po zagraniu pierwszej karty w rozdaniu (przez pierwszego obrońcę). Zaimplementowane: zdarzenie `dummy_revealed` po pierwszej karcie.
- Dziadek nie zagrywa. Rozgrywający zagrywa z obu rąk (własnej i dziadka) w swoim ruchu.
- Trening: karty dziadka są widoczne na tablecie od odkrycia.

### 4.4 Lewa
- Lewę bierze najwyższa karta w kolorze prowadzonym, chyba że zagrano atut – wtedy najwyższy atut.
- Zwycięzca lewy zagrywa pierwszy w następnej lewie.
- Po 13 lewach rozdanie się kończy.

### 4.5 Renons
- Renons = nieprzestrzeganie obowiązku dokładania.
- Silnik odrzuca zagranie niezgodne z obowiązkiem dokładania, więc renons w grze cyfrowej nie może wystąpić. Kara (§6) nie dotyczy gry.

## 5. Wynik
- Kontrakt wykonany: suma lew ≥ 6 + poziom.
- **Przebicia** (ponad kontrakt) i **zadanie** (poniżej) według tabeli wartości (`packages/engine/src/scoring.ts`).
- Punktacja zapisu robrowego: część pod kreską (za zadanie kontraktu), część nad kreską (premie: partia, małe/wielkie szlemy, przebicia). Wartości (lewy, premie, przebicia, zadanie) są w `packages/engine/src/scoring.ts`. Potwierdzić z aktualnym podręcznikiem przed etapem 3.
- Zapis punktowy (przełącznik): wynik pojedynczego rozdania bez robra.

## 6. Kary za renons
Nie dotyczy: silnik nie dopuszcza renonsu (§4.5).

## 7. Co silnik zapisuje
- Seed rozdania, dziennik komend, dziennik zdarzeń.
- Każde rozdanie: rozdający, strefy, licytacja, kontrakt, rozgrywający, zagrania, lewy, wynik.

## 8. System licytacyjny: wersja szkoleniowa (v0)
Trener i boty korzystają z reguł w `packages/tutor/src/system.ts`. **Wersja v0 wymaga zatwierdzenia przez osobę grającą Wspólny Język.** Do tego czasu opisy i wartości są robocze.

Punkty:
- **PH** (punkty honorowe): A=4, K=3, Q=2, J=1.
- **PC** (punkty do licytacji): PH + 1 za każdą kartę ponad czwartą w kolorze.
- **Układ zrównoważony**: 4-3-3-3, 4-4-3-2, albo 5-3-3-2 z piątką w karo lub trefl.

Otwarcia (pierwsza odzywka w licytacji):
| Odzywka | Zakres |
|---|---|
| 1BA | 15–17 PC, układ zrównoważony |
| 1♣ | 18+ PC, dowolny układ, silna i forsująca (partner odpowiada 1♦ z 0–7 PC) |
| 1♦ | 12–17 PC, 4+ karty w karo, bez piątki w kierach lub pikach, nie zrównoważona |
| 1♥ / 1♠ | 12–17 PC, 5+ kart, w starszym kolorze jeśli obydwa |
| pas | poniżej 12 PC |

Odpowiedzi (wybrane): Stayman 2♣ (8+ PC, 4 karty w starszym kolorze), 3BA (10–15 PC, bez czwartej w starszym), podbicie w starszym kolorze (3+ karty, 6–9 PC), nowy kolor na poziomie jeden (6+ PC, 4 karty), 1BA bez dopasowania (6–10 PC), negatywna 1♦ po 1♣ (0–7 PC).

Zakres poza v0 (trener mówi „brak opisu”): bloki, interwencje przeciwników, rebidy otwierającego, transfery, Blackwood, konwencje obronne.

Zasada: znaczenie cudzej odzywki zależy od kontekstu i odzywki, nigdy od ręki mówiącego.

## 9. Analiza solverem (etap 4): założenia
Analiza kart (podpowiedź w rozgrywce, recenzja, „Sprawdź inaczej”) używa solvera double dummy (`bridge-dds`, DDS w WebAssembly). Solver nie jest częścią reguł gry: zawsze zakłada, że zagrania są legalne (ustala je silnik) i zwraca liczbę lew dla strony, która zagra w danej pozycji.

- **Podpowiedź z próbkami (v1):** losowanie rozkładów kart zgodnych z wiedzą gracza: własna ręka, ręka dziadka po odkryciu, zagrane karty, pustki wynikające z niedołożenia do koloru. Wagi z licytacji nie są używane w tej wersji, więc rozkłady są rozmieszczone równomiernie. Stąd każda ocena jest przybliżeniem i tak jest opisana w trenerze.
- **Pewność:** odsetek próbek, w których karta nie traci lewy, oraz różnica średniej straty do drugiej karty. Gdy różnica jest mała, trener mówi, że zagrania są zbliżone.
- **Recenzja:** każde zagranie porównywane z najlepszą kartą przy pełnej wiedzy. Najgroźniejsze decyzje (do sześciu) oceniane także z wiedzą gracza. Strata przy pełnej wiedzy nie jest automatycznie błędem gracza.
- **Zakres recenzji:** tylko zagrania. Licytacji nie oceniamy w tej wersji.
- **Limity:** podpowiedź korzysta z do 20 próbek i łącznie 8 s; recenzja z ośmiu próbek na decyzję. Przekroczenie czasu nie blokuje gry (wynik częściowy albo brak analizy).
