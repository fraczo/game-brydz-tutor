# Backlog

## Priorytet wysokiego priorytetu

- [ ] **UI stołu — ciągłe dopracowanie interfejsu**
  - Interfejs stołu w trakcie rozgrywki i lobby nadal wymaga iteracyjnego dopracowania.
  - Priorytet: czytelność, hierarchia informacji, proporcje planszy i kart, pełny ekran bez przewijania oraz zgodność z wzorcem premium UI.
  - Zakres obejmuje także ekran wyniku, miejsca graczy, centralny blat, licytację i responsywność landscape/portrait.
  - Status: otwarte; nie uznawać za ukończone po jednej iteracji wizualnej.

  ### Stan i obserwacje bieżące

  - Kierunek premium jest zaimplementowany częściowo: ciemny felt, centralny blat, aktywny stan miejsca i panel statusu są obecne.
  - Ekran wyniku po rozdaniu musi być kompaktowym overlayem; obecny stan nie może wypychać planszy ani dominuje nad bieżącą rozgrywką.
  - Licznik lew pary ma pozostać w jednym stałym miejscu; nie powinien być duplikowany na środku stołu.
  - Na środku stołu nie powinny być wyświetlane dodatkowe napisy „Bieżąca lewa” ani „Ostatnia lewa”.
  - Karty zagrywane na stole muszą mieć mocniejszą hierarchię wizualną i być wyraźnie większe niż pozostałe etykiety.
  - Kontrakt i potrzeba liczby lew nie mogą kolidować ani zachodzić na karty.
  - Elementy pomocnicze (QR, pokój, reset, tryb treningowy, licytacja) mogą być kompaktowane i umieszczane przy krawędziach/rogach.
  - Pełny ekran tabletu musi działać bez przewijania dla typowego landscape; layout musi zachować czytelne proporcje i dotykowe strefy.

  ### Kryteria kolejnej iteracji

  - [ ] Plansza jest czytelna i kompletna w typowym widoku tabletu landscape bez przewijania.
  - [ ] Centralne zagrania kart są natychmiast dominującym elementem środka stołu.
  - [ ] Aktywne miejsce, kontrakt, rozdający i rozgrywający są jednoznacznie czytelne.
  - [ ] Licznik lew występuje tylko raz i jest widoczny stale.
  - [ ] Ekran wyniku jest kompaktowym overlayem albo wyraźnie oddzielonym stanem, bez przepychania głównej planszy.
  - [ ] Dziadek i ręka rozgrywającego są czytelnie rozdzielone.
  - [ ] Licytacja nie konkuruje wizualnie z centralnym blatem.
  - [ ] Ekran ma być oceniony ponownie ze zrzutu przed uznaniem za ukończony.
