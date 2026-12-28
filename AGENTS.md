<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Smjernice za dizajn sučelja

### Zaobljenja i oblici

1. Prilagodi polumjer zaobljenja veličini komponente.
2. Zaobljenje unutarnjeg elementa uskladi s vanjskim zaobljenjem i razmakom između njihovih rubova.
3. Oblik kapsule koristi selektivno. Nemoj tako oblikovati sve gumbe i oznake.
4. Za komponente iste vrste i veličine koristi jednaka zaobljenja.

### Razmaci i prazni prostori

5. Prednost daj razmacima od 4, 8, 12, 16, 24, 32 i 48 px.
6. Koristi manje razmake unutar grupe nego između grupa.
7. Ostavi dovoljno prostora između teksta i rubova kartice.
8. Izbjegavaj velike praznine koje ne pomažu grupiranju ili čitljivosti sadržaja.

### Poravnanje i raspored

9. Precizno poravnaj naslove, glavni tekst, ikone i gumbe.
10. Ujednači veličinu i debljinu poteza ikona te razmake između slova na istoj razini teksta.
11. Uvlakama jasno razlikuj razine izbornika.
12. Raspored i veličinu kartica prilagodi sadržaju. Nemoj sav sadržaj smještati u kartice iste veličine.

### Tipografija i hijerarhija informacija

13. Svakom području daj jasno vizualno središte.
14. Podebljaj samo ono što treba istaknuti.
15. Pomoćni tekst neka bude manje istaknut, ali i dalje jasan i čitljiv.
16. Istakni ključne brojke i dosljedno ih poravnaj kako bi se lako uspoređivale.

### Boje i ukrasi

17. Izbjegavaj plavo-ljubičaste gradijente i svjetleće efekte kao zadani stil.
18. Nemoj svakoj ikoni dodavati obojenu pozadinu.
19. Smanji ugnježđivanje kartica i ponavljanje obruba.
20. Koristi blage, prirodne sjene i izbjegavaj teške sjene.
21. Stanja razlikuj i tekstom, ikonom ili oblikom. Boja ne smije biti jedini pokazatelj stanja.

### Prepoznatljivost proizvoda

22. Izbjegavaj šablonske početne stranice koje izgledaju jednako bez obzira na proizvod.
23. Prilagodi stil namjeni proizvoda i zadacima korisnika.
24. Koristi stvarni sadržaj. Ne izmišljaj podatke ni funkcionalnosti.
25. Održavaj dosljedan vizualni identitet, izbor fontova i način interakcije.

### Obvezna vizualna provjera prije predaje

- [ ] Otvori aplikaciju u pregledniku. Snimi i pregledaj stvarne prikaze sučelja na računalu, tabletu i mobitelu.
- [ ] Na svakoj veličini zaslona provjeri svih 25 smjernica. Posebno provjeri zaobljenja, razmake, poravnanje, vizualna središta, ukrase, gustoću informacija, boje, prilagodbu rasporeda i prepoznatljivost proizvoda.
- [ ] Svaki pronađeni problem ispravi, ponovno snimi zahvaćene prikaze i pregledaj nove snimke. Ponovi provjeru dok se ne uvjeriš da je problem riješen.

Sama provjera koda nije dovoljna za predaju. Ako ne možeš pregledati neki prikaz, navedi što je ostalo neprovjereno i nemoj proglasiti posao dovršenim.
