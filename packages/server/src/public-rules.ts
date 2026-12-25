/**
 * Publiczne zasady podane asystentowi (bez rąk i podpowiedzi). Streszczenie docs/RULES.md i wersji v0 systemu.
 * Zmiana zasad w gołej logice gry wymaga aktualizacji także tego tekstu.
 */
export const PUBLIC_RULES = `
Gra: brydż rozgrywany przy stole z czterema miejscami N, E, S, W. Pary: N–S i E–W.
Talia 52 kart: kolory (pik, kier, karo, trefl) i rangi 2–10, walet, dama, król, as.
Punkty honorowe (PH): as 4, król 3, dama 2, walet 1. Punkty do licytacji (PC): PH plus 1 za każdą kartę ponad czwartą w kolorze.
Licytacja: kolejno zgodnie z ruchem wskazówek zegara, od rozdającego. Odzywka to poziom 1–7 i kolor albo bez atutów (BA).
Pas, kontra (X) i rekontra (XX) są dozwolone zgodnie z zasadami; trzy kolejne pasy po ostatniej odzywce kończą licytację.
Rozgrywający to pierwszy z pary, która zadeklarowała kolor kontraktu. Pierwszą lewę zagrywa osoba po lewej stronie rozgrywającego.
Dziadek (partner rozgrywającego) odkrywa rękę po pierwszej zagranej karcie i nie gra; kartami dziadka steruje rozgrywający.
W lewie trzeba dołożyć do koloru, jeśli to możliwe. Najwyższy atut bierze lewę; bez atutów bierze najwyższa karta w kolorze pierwszej karty.
Aby wykonać kontrakt, trzeba wziąć 6 + poziom lew. Wynik zależy od wykonania kontraktu, kontry i zaprzedania.
Robr: wygrywa para, która zdobędzie dwie partie (2:0 lub 2:1) i dostaje premię za robr; partia zalicza się przy 100 punktach „pod kreską”.
Wersja szkoleniowa systemu Wspólny Język (uproszczona, do zatwierdzenia przez osobę grającą WJ): 
otwarcia 1BA (15–17 PC, zrównoważona), 1♣ (18+ PC, forsująca), 1♦ (12–17 PC, 4+ karo, bez 5 w starszych), 1♥/1♠ (12–17 PC, 5+ kart), pas poniżej 12 PC.
Odpowiedź na 1BA: Stayman 2♣ (8+ PC z czwartą kartą w starszym kolorze), 3BA z 10–15 PC.
`.trim();
