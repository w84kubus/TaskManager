<p align="center">
  <img src="assets/icons/icon-512.png" width="112" height="112" alt="Logo TaskManager" />
</p>

<h1 align="center">TaskManager</h1>

<p align="center">
  Prosty task manager, który nie stoi na drodze — dodawaj, filtruj i śledź zadania w czasie rzeczywistym.
  <br />
  <a href="README.md">🇬🇧 Read in English</a> · 🇵🇱 <strong>Polski</strong>
  <br />
  <a href="https://w84kubus.github.io/TaskManager/"><strong>🌐 w84kubus.github.io/TaskManager</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?logo=javascript&logoColor=black" alt="JavaScript ES6+" />
  <img src="https://img.shields.io/badge/Firebase-Auth+Firestore-FFCA28?logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/i18n-PL%2FEN-22C55E" alt="i18n PL/EN" />
  <img src="https://img.shields.io/badge/RODO-zgodność-22C55E" alt="Zgodność z RODO" />
</p>

---

## O aplikacji

**TaskManager** to aplikacja webowa do zarządzania zadaniami zrobiona tak, żeby nie przeszkadzać — bez frameworka, bez procesu budowania, po prostu szybka lista, której można zaufać. Odpowiada na cztery pytania natychmiast po otwarciu:

1. 📋 **Co muszę dziś zrobić?**
2. 🎯 **Co jest najpilniejsze w tej chwili?**
3. ✅ **Co już ukończyłem?**
4. 📊 **Jak wygląda mój postęp?**

Wszystko wpisywane ręcznie i synchronizowane w czasie rzeczywistym — bez importu kalendarzy, bez automatycznego planowania. Zadanie, które świadomie wpisałeś, to zadanie, które faktycznie masz szansę zrobić.

## Screenshots

| Logowanie | Lista zadań |
|-----------|-------------|
| ![Logowanie](screenshots/screen-1.png) | ![Zadania](screenshots/screen-2.png) |

| Statystyki | Ustawienia |
|------------|------------|
| ![Statystyki](screenshots/screen-3.png) | ![Ustawienia](screenshots/screen-4.png) |

## Funkcje

### Logowanie i konto
- **Google** - logowanie przez popup Google OAuth
- **E-mail / hasło** - rejestracja z walidacją, zapis w Firebase Auth
- **Weryfikacja e-mail** - link weryfikacyjny przy rejestracji; bez potwierdzenia brak dostępu
- **Reset hasła** - „Zapomniałem hasła?" wysyła link resetujący na e-mail
- **Tryb gościa** - dostęp lokalny bez zakładania konta, dane zostają w przeglądarce

### Synchronizacja w chmurze
- Synchronizacja zadań w **czasie rzeczywistym** (`onSnapshot`)
- Każde zadanie to osobny dokument Firestore - brak konfliktów przy równoczesnym zapisie
- Dark mode, powiadomienia oraz własne priorytety i kategorie synchronizowane między urządzeniami
- Dane izolowane per konto (`request.auth.uid == userId`) oraz zadania udostępnione właśnie Tobie

### Zadania
- Dodawanie, edycja, usuwanie, oznaczanie jako ukończone - aktywne zawsze nad ukończonymi
- Filtrowanie po statusie (wszystkie / aktywne / ukończone), **priorytecie** i **kategorii**, łączone z wyszukiwaniem live
- **Własna kolejność** - przeciąganie zadań (myszą lub palcem) albo strzałki na uchwycie; do tego sortowanie po dacie, priorytecie, terminie lub alfabetycznie
- Modal potwierdzenia zamiast natywnego `confirm()`

### Szczegóły zadania
- Kliknięcie zadania rozwija je: **opis**, **termin** i **lista podpunktów**
- Na pierwszy rzut oka: termin (wyróżniony, gdy dziś lub po terminie), postęp podpunktów, znacznik notatki
- Wyszukiwarka przeszukuje też opisy i podpunkty; eksport TXT/JSON je zawiera

### Udostępnianie
- Udostępnij zadanie innej osobie po **e-mailu** (do 20 osób), dostęp możesz cofnąć w każdej chwili
- Odbiorca widzi je w zakładce **„Udostępnione dla mnie”**, może odhaczać zadanie i podpunkty albo usunąć je ze swojej listy - treści nie zmieni
- Zmiany widać **na żywo** po obu stronach, razem z informacją, kto zmienił ostatnio
- Wymaga konta ze zweryfikowanym e-mailem po obu stronach (niedostępne w trybie gościa)

### Własne priorytety i kategorie
- **Zakładki w Ustawieniach** - Ogólne, Priorytety, Kategorie
- **Priorytety** - poza Niskim / Średnim / Wysokim możesz dodać własne (do 8) z nazwą i jednym z 8 kolorów
- **Kategorie** - dodawaj własne (do 20) z nazwą i jedną z 20 ikon
- **Zarządzanie** - zmiana nazwy i koloru, kolejność (wyznacza sortowanie po priorytecie), usuwanie; licznik pokazuje, w ilu zadaniach użyto danej pozycji
- Usunięcie używanej pozycji przenosi jej zadania na pozycję zastępczą („Średni” / „Inne”) po potwierdzeniu; „Przywróć domyślne” przywraca wbudowane

### Statystyki
- Karty podsumowujące - wszystkich, aktywnych, ukończonych, procent ukończenia
- Wykresy słupkowe według kategorii i priorytetu

### Dwujęzyczny interfejs (PL/EN)
- Przełącznik języka w headerze i na ekranie logowania
- Cały interfejs przetłumaczony, łącznie z Polityką Prywatności
- Wybór języka zapamiętywany w `localStorage`

### Eksport danych
- **JSON** - pełna kopia zapasowa z metadanymi
- **TXT** - czytelna lista zadań, w wybranym języku

### Zgodność z RODO
- Pełna Polityka Prywatności w stopce i przy rejestracji (9 sekcji)
- Obowiązkowy checkbox zgody przy rejestracji
- **Usuń konto** - trwale usuwa konto Firebase Auth i wszystkie dane z Firestore
- Eksport danych jako realizacja prawa do przenoszenia
- Usunięcie konta usuwa też Twój adres z zadań udostępnionych Ci przez innych

### Mobile
- Obsługa iOS safe-area (notch / Dynamic Island)
- `apple-mobile-web-app-capable` do dodawania na ekran główny
- Kompaktowa, ikonowa nawigacja na małych ekranach

## Stack technologiczny

| Warstwa | Technologia |
|---|---|
| Znaczniki | Semantyczny HTML5 |
| Style | Własny CSS (bez frameworka) - zmienne CSS, Flexbox, Grid |
| Logika | Vanilla JavaScript (ES6+), bez procesu budowania |
| Autoryzacja | Firebase Authentication (email + Google OAuth) |
| Baza danych | Cloud Firestore (synchronizacja real-time) |
| i18n | Własny system tłumaczeń (`data-i18n`, słownik JS) |
| Ikony | [Phosphor Icons](https://phosphoricons.com/) (MIT), wbudowane jako lokalny sprite SVG |
| Czcionki | Fraunces (display), Instrument Sans (UI) |
| Hosting | GitHub Pages |
| Testy | Testy reguł bezpieczeństwa Firestore na lokalnym emulatorze (bez zależności npm) |

## Architektura

```
TaskManager/
├── index.html              # Znaczniki, sprite ikon SVG, wszystkie widoki i modale
├── assets/
│   └── icons/              # Ikona aplikacji (favicon, apple-touch, logo w UI)
├── styles/
│   └── style.css           # Pełny arkusz stylów (theming, layout, komponenty)
├── scripts/
│   ├── app.js              # Stan aplikacji, Firebase, renderowanie, słownik i18n
│   ├── task-details.js     # Opis, termin, podpunkty, karta zadania
│   ├── reorder.js          # Kolejność: przeciąganie i klawiatura
│   └── sharing.js          # Udostępnianie po e-mailu, „Udostępnione dla mnie”
├── firestore.rules         # Reguły bezpieczeństwa
├── firestore.indexes.json  # Indeks collection group dla udostępniania
├── tests/                  # Testy reguł bezpieczeństwa
├── screenshots/            # Zrzuty ekranu do README
├── README.md               # English version
└── README.pl.md            # Ten plik
```

### Kluczowe decyzje projektowe

- **Bez frameworka, bez builda** - czysty HTML/CSS/JS wdrażany prosto na GitHub Pages. Nic do kompilacji, nic do zepsucia.
- **Jedno zadanie = jeden dokument Firestore** - eliminuje konflikty zapisu i upraszcza synchronizację; `onSnapshot` robi resztę.
- **Udostępnianie bez kopii** - zadanie zostaje w kolekcji właściciela z listą `sharedWith`, a odbiorcy znajdują je zapytaniem collection group, więc nie ma dwóch wersji do uzgadniania. Częściowe zapisy `update()` sprawiają, że jedna strona nie nadpisuje drugiej.
- **Uprawnień odbiorcy pilnują reguły, nie interfejs** - nawet zmodyfikowany klient nie zmieni treści, nie doda osób i nie przeczyta innych zadań.
- **Odczyt offline-first** - `localStorage` czytany jest jako pierwszy przy starcie, potem uzgadniany z Firestore po jego odpowiedzi.
- **i18n przez atrybuty, nie bibliotekę** - `data-i18n` / `data-i18n-placeholder` / `data-i18n-html` na elementach, aplikowane jednym przebiegiem `applyLanguage()`; zero zależności.
- **Nuklearny reset border-radius** - każdy element ma domyślnie ostre kąty (`* { border-radius: 0 }`), z dwoma świadomymi wyjątkami (przełącznik toggle, awatary) dla ostrego stylu „notatnika".

## Uruchomienie lokalne

### Wymagania
- Dowolna nowoczesna przeglądarka
- Projekt Firebase z włączonym Authentication (email/hasło + Google) i Firestore

### Instalacja
```bash
git clone https://github.com/w84kubus/TaskManager.git
cd TaskManager
```

Otwórz `index.html` bezpośrednio albo serwuj lokalnie:
```bash
# Node.js
npx serve .

# Python
python -m http.server 3000
```

Konfiguracja Firebase znajduje się bezpośrednio w `scripts/app.js` (`FIREBASE_CONFIG`) - podmień na klucze swojego projektu, żeby uruchomić na własnym backendzie.

### Reguły i indeks Firestore
Reguły są w [`firestore.rules`](firestore.rules): właściciel ma pełny dostęp do swoich danych, a osoby, którym udostępniono zadanie (tylko ze zweryfikowanym e-mailem), mogą je czytać, odhaczać i usunąć ze swojej listy - nic więcej. Lista „Udostępnione dla mnie” wymaga indeksu collection group z [`firestore.indexes.json`](firestore.indexes.json).

```bash
firebase deploy --only firestore
```

Test reguł na lokalnym emulatorze (wymaga Javy i `firebase-tools`):
```bash
firebase emulators:exec --only firestore --project demo-taskmanager "node tests/firestore-rules.test.mjs"
```

### Autoryzowane domeny
- `localhost`
- `w84kubus.github.io`

## Testy

| Scenariusz | Status |
|---|---|
| Chrome / Firefox / Safari (desktop) | ✅ |
| Safari iOS | ✅ |
| Responsywność ≤480px / ≤768px / desktop | ✅ |
| Sync real-time (Firestore) | ✅ |
| Rejestracja + weryfikacja e-mail | ✅ |
| Logowanie Google OAuth | ✅ |
| Usunięcie konta (RODO) | ✅ |
| Własne priorytety i kategorie (dodawanie / edycja / kolejność / usuwanie) | ✅ |
| Ręczna kolejność: przeciąganie, klawiatura, zapamiętywanie | ✅ |
| Szczegóły zadania: opis, termin, podpunkty | ✅ |
| Udostępnianie między dwoma kontami, na żywo (emulator) | ✅ |
| Reguły bezpieczeństwa - 42 przypadki zezwól/odrzuć (emulator) | ✅ |
| Filtrowanie po priorytecie i kategorii | ✅ |
| Przełączanie języka PL/EN | ✅ |
| Konsola — 0 błędów | ✅ |

## Licencja

Projekt prywatny. Kod źródłowy dostępny publicznie w celach edukacyjnych.

## Autor

Stworzone i utrzymywane przez [w84kubus](https://github.com/w84kubus).
