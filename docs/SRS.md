# SRS – Trener brydża

**Wersja:** 0.1 (etap 0) · **Data:** 2026-12-25 · **Status:** do zatwierdzenia przed etapem 1
**Priorytet:** MUST (MVP), SHOULD (MVP, jeśli czas), COULD (po MVP)

## 1. Cel
Gra uczy początkujących brydża przy prawdziwym stole. Tablet na stole pokazuje informacje, które normalnie są widoczne przy stole. Każdy gracz obsługuje swoje karty i licytację z telefonu. Wolne miejsca zajmują boty. Trener wyjaśnia, rekomenduje, tłumaczy ruchy innych i recenzuje rozdanie.

## 2. Zakres
- Jedno stolik, 4 miejsca (N, E, S, W). Każde miejsce: człowiek lub bot.
- System licytacyjny: uproszczony Wspólny Język (WJ).
- Pełne rozdanie: licytacja, rozgrywka, punktacja, zapis.
- Poza zakresem MVP: gra przez internet, wersja w chmurze z wieloma stołami, IMP/MP, pełny WJ, turnieje.

## 3. Wymagania

### 3.1 Stół i telefony
| ID | Priorytet | Wymaganie |
|---|---|---|
| TBL-01 | MUST | Tablet `/stol` pokazuje: stronę, rozdającego, zagrane założenia, licytację, kontrakt i rozgrywającego, bieżącą i ostatnią lewę, liczbę lew, dziadka po odkryciu, zapis. |
| TBL-02 | MUST | Tablet nie pokazuje zakrytych kart, chyba że tryb treningowy je odsłania. |
| TBL-03 | MUST | Telefon `/graj` pokazuje rękę (kolory), licytówkę i zagrania. Zagrać można tylko legalną kartę. |
| TBL-04 | MUST | Każdy ruch (odzywka, zagranie, potwierdzenie dziadka) wykonywany jest z telefonu. Tablet tylko odzwierciedla stan. |
| TBL-05 | MUST | Telefon działa bez przewijania na ekranie 360×640 CSS px lub większym. Ręka mieści się w jednym rzędzie, a licytówka i przyciski są stale widoczne. |
| TBL-06 | MUST | Tablet wyświetla kod QR i adres do dołączenia. |
| TBL-07 | SHOULD | Napisy na tablecie są obrócone do strony gracza (N, E, S, W). |

### 3.2 Gracze i boty
| ID | Priorytet | Wymaganie |
|---|---|---|
| PLY-01 | MUST | Gospodarz tworzy pokój, każde miejsce obsadza człowiek lub bot. |
| PLY-02 | MUST | Bot licytuje i zagrywa wyłącznie na podstawie `KnowledgeContext` swojego miejsca. |
| PLY-03 | MUST | Rozłączony gracz wraca na swoje miejsce po odświeżeniu lub uśpieniu telefonu (token miejsca). Rozłączenie niczego nie odsłania. |
| PLY-04 | SHOULD | Gospodarz może oddać miejsce botowi i je odebrać. |

### 3.3 Rozgrywka
| ID | Priorytet | Wymaganie |
|---|---|---|
| GAM-01 | MUST | Rozdanie 52 kart, po 13 na miejsce, generowane z seedu. |
| GAM-02 | MUST | Licytacja, legalność zgodnie z [RULES.md](RULES.md) §3. |
| GAM-03 | MUST | Rozgrywka zgodnie z [RULES.md](RULES.md) §4. |
| GAM-04 | MUST | Dziadek odkrywany zgodnie z [RULES.md](RULES.md) §4.3. |
| GAM-05 | MUST | Wynik rozdania zgodnie z [RULES.md](RULES.md) §5. |
| GAM-06 | MUST | Renons wykrywany i zgłaszany graczom. Kara zgodnie z decyzją w RULES §6. |

### 3.4 Trener
| ID | Priorytet | Wymaganie |
|---|---|---|
| TUT-01 | MUST | Przy każdej odzywce gracz może zapytać „Co to znaczy?”. Odpowiedź opisuje znaczenie w systemie, nie zakłada cudzej ręki. |
| TUT-02 | MUST | „Podpowiedz” daje rekomendację z uzasadnieniem z reguł i poziomem niepewności. Podpowiedź widzi tylko pytający. |
| TUT-03 | MUST | „Dlaczego?” wyjaśnia, dlaczego wybrano daną odzywkę lub kartę, na podstawie informacji dostępnej graczowi. |
| TUT-04 | MUST | Odzywka spoza systemu jest przyjmowana i opisana jako „nie pasuje do systemu”. |
| TUT-05 | MUST | Trening: odsłonięcie własnej ręki na tablecie, odsłonięcie wszystkich rąk przez gospodarza (widoczny baner). |
| TUT-06 | MUST | Trening: cofnięcie decyzji (licytacja, zagranie, dziadek). Rozdanie oznaczane jako „z cofnięciem”. |
| TUT-07 | MUST | Recenzja po rozdaniu z odróżnieniem: analiza z pełną wiedzą, rekomendacja przy niepełnej wiedzy, ocena decyzji gracza. |
| TUT-08 | SHOULD | Prowadzone rozdanie: pojęcia tłumaczone w chwili, gdy się pojawiają. Każdy gracz może to wyłączyć. |
| TUT-09 | COULD | Pytania otwarte o zasady do Gemini (opcjonalnie, z kluczem). |
| TUT-10 | COULD | Lektor czyta objaśnienia (Gemini TTS). Prywatne podpowiedzi nie są wysyłane. |

### 3.5 Punktacja i zapis
| ID | Priorytet | Wymaganie |
|---|---|---|
| SCR-01 | MUST | Wynik pojedynczego rozdania z rozpisaniem składników. |
| SCR-02 | MUST | Stan robra: założenia, partie, premia za robra. |
| SCR-03 | MUST | Zapis robrowy (domyślny) i zapis punktowy (przełącznik). |
| SCR-04 | MUST | Historia rozdań zapisywana w bazie i dopisywana po każdym rozdaniu. |
| SCR-05 | SHOULD | Widok arkusza dla całego pokoju. |

### 3.6 Platforma
| ID | Priorytet | Wymaganie |
|---|---|---|
| PLT-01 | MUST | Serwer Node.js 22 w Dockerze, port 8082. |
| PLT-02 | MUST | `GET /api/health` zwraca stan serwera. |
| PLT-03 | MUST | Dane w SQLite w `/data`. |
| PLT-04 | MUST | Klient bez API wymagających secure context (strona działa po `http://<IP>`). |
| PLT-05 | COULD | Statyczna wersja solo do chmury (bez bazy danych, z botami). |

## 4. Wymagania niefunkcjonalne
- **NFR-01 Prywatność:** ukryte karty nie występują w HTTP, Socket.IO, logach, błędach, żądaniach do Gemini ani w stanie klienta, do którego nie należą.
- **NFR-02 Powtarzalność:** to samo seed i dziennik komend dają ten sam stan.
- **NFR-03 Niezależność:** gra działa bez Gemini i bez internetu.
- **NFR-04 Wydajność:** decyzja bota w ciągu 1 s; solver z limitem czasu, po przekroczeniu bot gra regułami.

## 5. Testy wymagań
Każde wymaganie MUST ma test w `docs/traceability.md` (tworzony w etapie 1). Testy jakości porad to osobny zestaw pozycji referencyjnych.
