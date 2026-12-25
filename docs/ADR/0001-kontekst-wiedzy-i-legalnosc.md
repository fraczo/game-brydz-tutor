# ADR-0001: Kontekst wiedzy i rozdział legalności od rekomendacji

**Status:** przyjęta (etap 0)

## Kontekst
Trener, boty i solver muszą korzystać tylko z informacji dostępnej graczowi. Przy wspólnym stanie gry łatwo o wyciek kart (np. przez podpowiedź dla innego gracza). Odzywka spoza Wspólnego Języka może być legalna, mimo że system jej nie przewiduje.

## Decyzja
1. `KnowledgeContext` (w `core`) opisuje wiedzę jednego miejsca w danej chwili. Trener, boty i solver przyjmują tylko ten obiekt.
2. `engine` i `core` określają legalność. `tutor` określa rekomendacje i wyjaśnienia.
3. Test niezmienniczy: podmiana zakrytych kart nie zmienia podpowiedzi przy tym samym `KnowledgeContext` i seedzie.

## Konsekwencje
- Zamiast jednej tabeli reguł potrzebny deklaratywny silnik z kontekstem (warunki, priorytety).
- Testy jakości porad są osobne od testów silnika.
