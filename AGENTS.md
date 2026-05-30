# MassCoach - AGENTS.md

## Nazwa aplikacji
MassCoach

## Cel
Aplikacja ma pomagać mi codziennie jeść 4000 kcal, monitorować masę, planować timing jedzenia pod szkołę, siłownię i sen, proponować szybkie kaloryczne dania z lodówki oraz działać jako prywatny chatbot żywieniowy.

## Stack
- Next.js App Router
- TypeScript
- Tailwind CSS
- Supabase: database, auth, storage
- OpenAI API tylko przez backend route/server actions, nigdy w frontendzie
- PWA/mobile-first
- ciemny nowoczesny UI
- prosta architektura, bez overengineeringu

## Priorytety
1. Najpierw działające MVP.
2. Potem AI.
3. Jedna funkcja na raz.
4. Nie przebudowuj całej aplikacji bez potrzeby.
5. Modyfikuj minimalną liczbę plików.
6. Po każdej większej funkcji uruchom:
   - npm run lint jeśli istnieje
   - npm run build
7. Napraw błędy builda przed zakończeniem zadania.
8. Jeśli coś jest niejasne, przyjmij rozsądne założenie i idź dalej.

## Główne funkcje
- licznik kcal dziennych z celem 4000 kcal
- dodawanie posiłków ręcznie
- zdjęcia posiłków z szacowaniem kcal przez AI
- lista produktów w lodówce
- propozycje dań z lodówki, max 15 min
- sugestie jedzenia neutralnego dla trądziku
- timing jedzenia: przed szkołą, w szkole, przed siłownią, po siłowni, przed snem
- chatbot coach
- trackowanie masy i progresu

## Zasady żywieniowe
- użytkownik chce przytyć i jeść 4000 kcal dziennie
- posiłki mają być kaloryczne, zdrowe, łatwe do zjedzenia i szybkie
- preferuj produkty kaloryczne, ale jakościowe: oliwa, awokado, jajka, mięso, ryby, ryż, makaron, kasze, orzechy, masło orzechowe 100%, tortille, hummus
- acne-aware:
  - ograniczaj dużo cukru i mocno przetworzone jedzenie
  - mleko krowie oznacz jako potencjalnie ryzykowne
  - jogurt i ser nie są automatycznie zakazane
  - preferuj posiłki o niższym lub średnim ładunku glikemicznym
  - aplikacja nie daje porad medycznych, tylko praktyczne sugestie

## Zasady timingu
- rano przed szkołą: większy posiłek 700-1000 kcal
- w szkole: łatwe jedzenie 400-700 kcal
- 1-2h przed siłownią: węgle + białko, mniej tłuszczu i błonnika
- 30-60 min przed siłownią: mała szybka przekąska
- po siłowni: duży posiłek 700-1100 kcal, węgle + białko
- przed snem: łatwe dobicie kalorii 300-800 kcal

## AI
- wszystkie endpointy AI mają zwracać strict JSON
- AI ma proponować, ale użytkownik zawsze zatwierdza przed zapisaniem posiłku
- zdjęcie posiłku ma dawać zakres kcal min/max, nie jedną pewną wartość
- chatbot ma odpowiadać krótko, konkretnie i praktycznie

## Design
- mobile-first
- dashboard z dużymi liczbami
- szybkie przyciski
- karty
- ciemny theme
- minimalny, premium, fitness/coach vibe
