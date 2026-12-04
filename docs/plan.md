# Tog: plan for byggeriet

Status: **godkendt af Martin 2. december 2026.** Spillet hedder **Tog**. Martins afgørelser står samlet i afsnit 12 og går forud for resten af teksten, hvor de to er uenige.

## 1. Kort fortalt

Et dansk børnespil i browseren, hvor man bygger togbaner som med legetøjstog af træ. Man tegner sporet med fingeren på et kort, sporene finder selv sammen, og man sætter tog på skinnerne. Senere bygger man baner fra by til by, tjener guld og køber flere tog.

Spillet bygges på det, der allerede virker i Age Of Stjær: ternkortet, terrænet og landskaberne, det isometriske kamera med træk og knib, tegnestilen, touch-styringen, lyd og tale, profiler, editoren og delingen gennem portalen. Det nye er sporet og togene.

## 2. Faste rammer

Som i Age Of Stjær, med nyt navn og ny adresse.

| Emne | Værdi |
|---|---|
| Navn | Tog |
| Repo | `stjaerspil/tog` (oprettet af Martin 2. december 2026, offentligt) |
| Adresse | https://tog.stjaerspillet.dk, spilnavn `tog` i portalen |
| Hosting | En lille .NET 10-app (minimal APIs) på Coolify, der leverer klienten. Deploy ved merge til `main`. Appen `tog.stjaerspillet.dk` er oprettet i Coolify (projekt Stjaer Spillet, production) |
| Data | I portalen (baner) og i localStorage pr. profil (fremskridt). Ingen egen database |
| Målgruppe | Børn på 7-8 år, som ikke kan læse. Gerne også mindre søskende |
| Enheder | iPad i liggende format først. Skal også virke på telefon og med mus på PC |
| Pris | 100 % gratis. Kun gratis og open source pakker |
| Uden login | Hele spillet kan spilles. Login kræves kun for at dele baner |
| Reklamer, køb, sporing, chat | Ingen af delene |

## 3. Sådan spilles det

### Fase 1: tegn et spor, kør et tog

- Man trykker på spor-knappen (et billede af en skinne) og trækker med én finger hen over kortet. Hvor fingeren går, kommer der spor.
- Sporene finder selv sammen. Går fingeren lige ud, bliver det lige spor. Drejer den, bliver det et sving. Slutter man ved enden af et andet spor, eller trækker man hen over det, kobles de sammen. Slutter man der, hvor man startede, bliver det en rundbane.
- To fingre flytter og zoomer kortet, også mens spor-knappen er valgt, ligesom når man trækker mure i Age Of Stjær.
- Et viskelæder fjerner spor, hvor fingeren går.
- Tog-knappen sætter toget på det spor, man trykker på. Der er ét tog: et lokomotiv med to vogne.
- Toget kører af sig selv og følger sporet gennem sving og rundt i rundbaner. Kommer det til en ende, holder det et øjeblik og kører tilbage.
- Tryk på toget får det til at fløjte og stoppe. Tryk igen, så kører det.
- Ingen tekst, kun billeder og lyd.

### Senere (forslag)

- Byer og stationer på kortet. Toget samler passagerer eller varer op og kører dem til en anden by. Barnet tjener guld.
- For guldet køber man flere tog og vogne: damptog, godstog, hurtigtog, og sjove tog som dinosaurtoget og kattetoget.
- Flere tog på samme bane, der venter på hinanden i stedet for at støde sammen.
- Sporskifter, krydsninger, broer over vand og tunneler gennem bjerge.
- Baner med en opgave, for eksempel "forbind de to byer", med stjerner som i Age Of Stjær, og en fri sandkasse.

## 4. Det, der genbruges fra Age Of Stjær

Jeg har læst koden i `stjaerspil/age-of-stjaer`. Det meste af det, der ikke handler om borge og kamp, kan bruges som det er.

| Del i Age Of Stjær | Hvad det er | Bruges sådan |
|---|---|---|
| `core/kort.ts`, `core/terraen.ts` | Ternkortet og terrænets regler | Kopieres. Reglerne får "kan der ligge spor her" i stedet for "kan man bygge her" |
| `core/bane.ts`, `core/validering.ts` | Baner i Tiled-format, indlæsning og fejlkoder | Kopieres. Objektlaget får byer og stationer i stedet for borge. Valideringen skrives om |
| `render/iso.ts`, `render/kamera.ts`, `render/dybde.ts` | Isometrien, kameraet med træk, knib og glid, og dybdesortering | Kopieres uændret |
| `render/KortScene.ts`, `render/tegninger.ts`, `render/billedark.ts` | Kortet tegnet i bidder, billedark af vektortegninger | Kopieres. Sporet tegnes som et nyt lag flad pynt oven på jorden |
| `content/landskaber/` | Seks landskaber med al grafik | Kopieres. Skoven først, resten følger med gratis |
| `ui/styring.ts`, `ui/spil.ts` | Tryk, træk og to-finger-styring, linjen, der følger fingeren, når mure trækkes | Mønstret og linjekoden genbruges til at tegne spor. Kamp og valg af figurer kommer ikke med |
| `ui/lydspiller.ts`, `ui/lydvalg.ts`, `ui/lyde.ts` | Lydeffekter og dansk tale | Kopieres. Nye ord og lyde til tog |
| `ui/hud.ts`, `ui/start.ts`, `ui/album.ts` | Knapper, startskærm og album | Kopieres og tilpasses (album over tog i stedet for figurer) |
| `core/profil.ts`, `core/fremskridt.ts`, `core/album.ts` | Profiler, stjerner og album i localStorage | Kopieres, med nøgler `tog:<profil>:...` |
| `core/editor.ts`, `editor/`, `render/EditorLag.ts`, `render/forhaand.ts`, `core/egnebaner.ts` | Baneeditoren, egne baner og forhåndsbilleder | Kopieres i fase 8 og udvides med spor, byer og stationer |
| `portal.ts` og `client/public/shared/` | Portalens SDK, topbjælke og lyde | Kopieres. `shared/` hentes stadig fra `stjaerspil/mini-games` |
| `src/AgeOfStjaer.Web`, `tests/`, `Dockerfile`, CI, `tools/licenstjek.mjs`, `client/e2e/helpers.mjs` | Værten med CSP og `/healthz`, tests, byg og licenstjek | Kopieres og omdøbes |
| `design/tegnekode/` | Python-koden, der tegner al grafik i den godkendte stil | Kopieres. Skinner, tog, stationer og byer tegnes med samme farver og kontur |

Kommer ikke med: `core/verden.ts` (kamp, ressourcer, figurer), `core/sti.ts` (stifinding, som tog ikke har brug for), bygninger, figurer, evner, banetyperne og spillerbotten.

### Kopi, fælles pakke eller samme repo

Jeg anbefaler **en kopi** i et nyt repo, hvor hver kopieret fil har en linje øverst om, hvor den kommer fra (`// Kopieret fra age-of-stjaer @ <commit>`). Grunde:

- Age Of Stjær er lige blevet færdig og bliver stadig rettet efter børnenes test. En fælles pakke ville betyde, at hver rettelse i kameraet skal testes i to spil, før den kan merges.
- Kortet, kameraet og visningen af kortet er omkring 1.000 linjer, så en kopi er billig at holde.
- Ingen ændringer i Age Of Stjær er nødvendige for at komme i gang.

Alternativerne:

- **Fælles pakke** (fx `stjaerspil/stjaer-kort` med kort, kamera, isometri og billedark): kan give mening senere, når begge spil har ligget stille et stykke tid, eller hvis et tredje spil kommer til.
- **Samme repo som Age Of Stjær** (et nyt spil ved siden af): det billigste i dag, men de to spil filtrer sig sammen, og en fejl i det ene kan stoppe deploy af det andet. Det anbefaler jeg ikke.

## 5. Sporet og toget, teknisk

Logikken ligger uden grafik i `client/src/core/`, som i Age Of Stjær, så den kan testes uden browser.

### Sporet (`core/spor.ts`)

- Hvert tern kan have spor, som forbinder to af ternets fire sider (nord, øst, syd, vest). Det giver seks stykker: to lige og fire sving. Et tern med kun én forbindelse er en ende med en stopklods.
- Fingerens vej laves om til en kæde af nabotern (samme linjekode som når mure trækkes, så et hurtigt træk ikke springer tern over). For hvert skridt fra tern A til tern B forbindes A og B.
- I fase 1 har et tern højst to forbindelser (ingen sporskifter). Har ternet allerede to, og kommer fingeren ind fra en tredje side, vinder det nye træk: den gamle forbindelse, som ikke er en del af trækket, tages af, og sporet bøjer om. Det er den regel, der får sporene til at "finde sammen" uden at noget går i stykker.
- Slippes fingeren lige ved siden af en løs ende, kobles de to ender sammen.
- Spor kan kun ligge på græs i fase 1. Går fingeren over vand, skov eller bjerg, stopper sporet dér, og der lyder et lille "nej". Broer og tunneler kommer i fase 5.
- Et træk på skrå bliver til en trappe af sving. Det er sådan Brio også ser ud, men det skal prøves på en rigtig iPad (se afsnit 9).
- Sporet gemmes som rene data (tern og forbindelser), så det kan gemmes i localStorage og senere i en bane.

### Toget (`core/tog.ts`)

- Toget har en plads på sporet: et tern, den side det kom ind ad, og hvor langt det er nået gennem ternet (0 til 1). Et sving er en kvart cirkel, et lige stykke en lige linje.
- Tiden går i faste trin som i Age Of Stjær, og visningen glider mellem trinene, så toget kører blødt.
- Vognene følger efter lokomotivet på samme spor med en fast afstand.
- Ved en ende holder toget og kører tilbage. Fjernes sporet under toget, løftes toget af med et lille puf og kan sættes på igen med tog-knappen.

### Grafik

- Skinner tegnes i den godkendte stil: seks stykker og fire ender pr. landskab, som flade tegninger på jorden.
- Tog og vogne tegnes i 16 retninger, så de drejer pænt i svingene på det skrå kort. Det er det største stykke ny tegning i fase 1.
- Udseendet (træskinner som Brio eller rigtige skinner) er punkt 5 i afsnit 11.

## 6. Mappestruktur

Som i Age Of Stjær:

```
client/src/core       spor, tog, kort og regler uden grafik
client/src/content    landskaber, tog, vogne, byer (en mappe pr. ting, findes automatisk)
client/src/render     isometrisk visning, sporlag og tog
client/src/ui         touch-styring, knapper, lyd
client/src/editor     baneeditoren (fra fase 8)
client/levels         indbyggede baner i Tiled-format (fra fase 6)
client/e2e            browsertests med touch i iPad- og telefonstørrelse
src/Tog.Web     .NET 10-værten
tests                 værtens integrationstests
design                tegnekode
tools                 licenstjek
docs                  planen og opskrifterne
```

## 7. Arbejdsgang

Som i Age Of Stjær: små PR'er med acceptkrav først, tests uden browser, browsertest med touch i iPad-størrelse og skærmbilleder, licenstjek, review af en frisk agent, merge når CI er grøn, automatisk deploy og et tjek på det rigtige site. PR'er merges uden at vente på Martin.

Martin prøver på en rigtig iPad efter fase 1 (at tegne spor med fingeren er det sværeste at lave om på senere) og efter fase 3.

## 8. Faser

Hver fase er en eller flere PR'er og ender med noget, der kan prøves på det rigtige site.

| # | Fase | Færdig, når |
|---|---|---|
| 1 | **Tegn spor og kør ét tog** (Martins fase). Repo, vært, CI og deploy kopieret fra Age Of Stjær og skåret ned. Et kort i skoven, mest græs. Spor tegnes med fingeren og finder selv sammen, viskelæder, ét tog med to vogne, der kører på sporet. Ingen sporskifter, byer eller køb. Sporet bliver liggende, hvis siden genindlæses | Et barn kan tegne en rundbane med fingeren på en rigtig iPad, og toget kører rundt i den uden at hoppe eller køre af sporet |
| 2 | **Byer og stationer.** Byer på kortet, stationer der bygges ved sporet, passagerer eller varer, der venter og bliver kørt til en anden by | Et tog kan køre passagerer fra en by til en anden, og man kan se og høre, at de kommer frem |
| 3 | **Guld og køb af tog.** Guld for hver levering, en butik med billeder og priser i tal, flere slags tog og vogne | Et barn kan tjene guld og købe et nyt tog uden hjælp |
| 4 | **Flere tog på sporet.** Tog, der venter på hinanden, og et blødt puf i stedet for sammenstød | Fem tog kan køre på samme bane i ti minutter uden at sidde fast |
| 5 | **Sporskifter, krydsninger, broer og tunneler.** Sporskifter skiftes ved tryk, broer over vand, tunneler gennem bjerge | Et barn kan bygge en bane med et sporskifte og en bro, og toget følger det valgte spor |
| 6 | **Baner.** Indbyggede baner med opgaver, stjerner, en guidet første bane med en pegende hånd, sandkasse, FORTSÆT | Mindst 6 baner på tværs af landskaberne, og et barn kan spille første bane uden hjælp |
| 7 | **Finpudsning.** Togets lyde (tøf-tøf, fløjte, klokke), dansk tale, album over tog, hjemmeskærm, balance | Martin og børnene synes, det er sjovt |
| 8 | **Baneeditor.** Editoren fra Age Of Stjær: mal landskab, placér byer, prøv banen, gem lokalt | Et barn kan tegne en bane og spille den på samme iPad |
| 9 | **Fælles baner.** Gem og hent baner i portalen med godkendelse, som i Age Of Stjær. Testes live | Et barn gemmer en bane, Martin godkender, og alle kan spille den |

Fase 1 deles i omkring fem PR'er: fundament og deploy, sporets logik med tests, at tegne spor med fingeren, toget, og til sidst tegningerne af skinner og tog i den endelige stil.

Fase 2 og 3 kan bytte plads, hvis børnene hellere vil købe tog end køre passagerer.

## 9. Risici

- **At tegne spor på et skråt kort med en lille finger.** Fingeren dækker det tern, man tegner på, og et træk på skrå bliver til mange sving. Derfor er det det første, der bygges, og det første, Martin prøver på en rigtig iPad. Kan det ikke mærkes rigtigt, rettes reglerne i fase 1, før der bygges videre.
- **Tog i sving på det skrå kort.** Kræver tegninger i 16 retninger og glidende visning. Det er kendt arbejde, men det største stykke ny grafik.
- **To spil, der ligner hinanden.** Fejl, der rettes i Age Of Stjærs kamera eller kort, skal også rettes i kopien. Den fælles oprindelse står øverst i hver kopieret fil, så det er let at finde.

## 10. Det gør Martin

- Godkender denne plan, eller retter i den.
- Beder portalen om stedet på kortet bag Brugsen (afsnit 12).
- Prøver på en rigtig iPad efter fase 1 og fase 3, gerne sammen med børnene.

## 11. Åbne punkter

Punkt 1 til 4 er afgjort (se afsnit 12).

1. **Navn.** Afgjort: Tog.
2. **Nyt repo.** Afgjort 2. december 2026: Martin har oprettet `stjaerspil/tog` (offentligt), og det er føjet til projektet. De genbrugte dele kopieres dertil (afsnit 4).
3. **Subdomæne.** Afgjort: `tog.stjaerspillet.dk` (spilnavn `tog`). Appen er oprettet i Coolify.
4. **Sted på portalens kort.** Afgjort: bag Brugsen, med en ring, der ligner en lille togbane.

Kan vente til senere:

5. **Udseende på sporet** (før sidste PR i fase 1). Træskinner i lyse farver som Brio, eller rigtige skinner med sveller? Jeg anbefaler Brio-udseendet, fordi børnene kender det, og fordi det passer til den flade, tydelige stil.
6. **Toget ved en ende** (fase 1). Mit forslag er, at det holder og kører tilbage. Alternativet er, at det bare holder, til man trykker på det.
7. **Kortets størrelse** (fase 1). Jeg foreslår 48 x 48 tern, halvt så stort som Age Of Stjær, så en bane fra by til by ikke bliver for lang for en lille finger. Større kort kan komme med editoren.
8. **Passagerer eller varer** (fase 2). Folk og dyr, der står på perronen og skal med, eller kasser, træ og mælk? Jeg foreslår begge dele, folk først.
9. **Hvilke tog kan købes** (fase 3). Lad gerne børnene vælge de første, som med bygningerne i Age Of Stjær.

## 12. Martins afgørelser (2. december 2026)

Går forud for teksten ovenfor, hvor de to er uenige.

- Planen er godkendt.
- Navn: **Tog**.
- Repo: `stjaerspil/tog` (offentligt, så GitHub Actions er gratis). De genbrugte dele kopieres fra Age Of Stjær.
- Adresse: https://tog.stjaerspillet.dk, spilnavn `tog` i portalen.
- Sted på portalens kort: **bag Brugsen**, med en ring, der ligner en lille togbane. Martin beder selv portalen om ændringen.
- Martin har givet lov til at bygge, merge og deploye uden hans indblanding.
- Fase 1 er kun: børn tegner spor med fingeren, sporene finder selv sammen, ingen sporskifter, og ét tog kan køre på skinnerne.
- Punkt 5 til 9 i afsnit 11 følger mine anbefalinger, til Martin siger andet.
- 2/12: Martin har valgt, at fase 5 (sporskifter, krydsninger, broer og tunneler) bygges før byer og stationer. Sporskifter tegnes (et spor trukket ud fra siden af et andet), et tryk på skiftet eller håndtaget skifter vej, og en pil viser vejen. Et spor lige over et andet bliver en krydsning. Over vand bliver sporet en bro og i et bjerg en tunnel, af sig selv. Skifter og krydsninger kun på græs. Signaler, overkørsler og drejeskive er ikke med.
- 3/12: Martin har valgt, at spor lægges som lige streger i stedet for frihånd: fra trykpunktet til fingeren vises et spøgelsesspor (grønt, rødt fra første forhindring), og en hammer bygger det. Uden hammeren forsvinder stregen. Sving, sporskifter og krydsninger opstår, når en ny streg starter (eller ender) på et spor. Broer og tunneler kommer stadig af sig selv. Viskelæderet er stadig frihånd. Skrå spor (i stedet for trapper af sving) er næste skridt.
- 3/12: Martin vil have skrå spor i stedet for trapper af sving. Sporet har nu otte sider pr. tern (fire lige og fire hjørner). Skrå spor er vandrette og lodrette på skærmen. Sving på 45 og 90 grader, Y-skifter og skrå krydsninger. Ikke på skrå i bjerge (tunnelåbninger er i bjergets sider). To skrå spor må ikke krydse i et hjørne. Gamle gemte spor læses om.
- 4/12: Martin vil have veje. De tegnes som spor (egen vej-knap, streg og hammer), men en ny streg fra en vej giver et vejkryds eller en sidevej i stedet for et sporskifte. Biler, traktorer, busser og lastbiler kører selv på vejene (i højre side, vælger selv vej i kryds, vender ved en ende, holder tilbage for den foran). Hvor en vej går lige på tværs af et spor, er der en jernbaneoverkørsel med bomme: lysene blinker, klokken ringer, bommene går ned, og bilerne venter, når toget kommer. Det går forud for "overkørsler er ikke med" ovenfor. Et tryk på et køretøj dytter. Viskelæderet fjerner både spor og vej. Veje kun på græs (ingen vejbroer endnu).
- 4/12: Martin har sat byer og stationer (fase 2) i gang. Byggeriet: tre byer (rød, blå og gul, 2 x 2 tern med huse) i kanten af engen. Station-knappen viser felterne ved byerne, og et tryk på et lige spor tæt ved en by bygger byens station (én pr. by). Ved byer med station kommer folk og dyr med en ballon i farven på den by, de skal til. Toget holder ved stationerne, passagererne stiger af og på, og de, der er kommet frem, går ind i byen med et hjerte og en fanfare. Ingen spor gennem byerne.
- 4/12: **Martin: "Indtil videre skal togspillet ikke være et spil med missioner, penge osv. Det skal være ren sandkasse hvor man bygger uden mål."** Tog er indtil videre en ren sandkasse: byer, stationer og passagerer er legetøj, uden opgaver, point, stjerner eller guld. Fase 3 (guld og køb) og opgaverne og stjernerne i fase 6 er sat i bero, til Martin siger andet.
- 4/12: Martin vil have dyr, både, færger og en landingsbane, der giver liv til kortet. Dyrene er et katalog med landbrugsdyr og dinosaurer, som barnet trækker ud på kortet (liv-knappen). Dyret bliver på sit felt, går lidt rundt, siger sin lyd en gang imellem, og kører et tog forbi, drejer det hovedet efter det. Flere dyr må stå på samme felt. Både sejler rundt på søen. Ren sandkasse uden mål.
- 4/12: Martin vil have dyrene (som lokomotiverne) meget mere detaljerede, tæt på fotorealistiske. Dyrene er nu 3D-figurer med pels, skæl, lys og skygge (`tools/dyr/modeller.mjs`), som `node tools/tegn-dyr.mjs` tegner på forhånd til billedark i `client/public/dyr/`: 16 retninger, hovedet i tre stillinger og skyggen for sig. Spillet viser bare den rigtige ramme (`render/dyrRammer.ts`, `render/LivLag.ts`) og henter et dyrs ark, første gang dyret bruges. Lyset kommer øverst fra højre som i resten af spillet. Bådene er stadig kasser.
- 4/12: Martin vil have flere tog på samme bane, der venter på hinanden, og et togkatalog med mange togtyper og antal vogne (damplokomotiv, gerne cirkustog, ikke kattetog). Tog-knappen viser kataloget til højre: otte tog (damp, trætog, hurtigtog, eltog, cirkustog, godstog, tømmertog, tanktog) og minus/plus for 0 til 8 vogne. Højst 8 tog ad gangen, det ældste forsvinder. Et tog venter bag et andet; mødes to næse mod næse, vender begge; venter et tog over 3 sekunder, vender det. Med viskelæderet løfter et tryk et tog af sporet.
- 4/12: Tog er indtil videre ren sandkasse: ingen mål, missioner, point eller penge.
- 4/12: Landingsbane i liv-kataloget: et tryk på græsset lægger en bane (6 tern), og to fly skiftes til at starte, flyve en runde og lande. Et tryk på en lige bro gør den til en færge: toget venter ved kajen, færgen henter det og sejler det over, og et tryk mere gør den til en bro igen.
- 4/12: Ingen varemærker i spillet: tog-typen hedder `trae` (trætog), tegnet som et legetøjstog af lyst træ med grønt lokomotiv.
- 4/12: Martin vil have, at et barn med login kan gemme sit kort og sende det til Borgmesteren (Martin som admin). Gem, mine kort og send ligger i burgermenuen (docs/kort-til-borgmesteren.md). Indsendte kort godkendes i portalens admin. Præmien er ikke afklaret, så der er ingen præmielogik.
- 4/12: Martin vil kunne male landskabet og have en værktøjslinje, der er lettere at overskue. Landskab-knappen maler skov, sø, bjerg eller græs (der fjerner dem) med en pensel på 1 x 1, 2 x 2 eller 3 x 3 tern (`core/landskab.ts`, lagernøgle `landskab`). Der males ikke under spor, vej, byer, landingsbaner eller dyr, der ikke kan stå på det nye. Bjerge, skov og sø er tegnet igen (`render/landskabTegning.ts`): bjerge i tre højder, højest midt i en stor bjerggruppe, to eller tre træer pr. skovtern, dybt vand, siv og åkander. Veje må gå gennem bjerge (tunnel) og over vand (lige igennem): en bro på højst 4 tern er en vippebro med to vipper, der går op for bådene, mens bilerne venter; længere broer er højbroer på stenbuer, som bådene sejler under (`core/broer.ts`). Spor og vej deler aldrig en bro eller tunnel. Værktøjslinjen har fem knapper: byg (skuffe med spor, vej og station), landskab (skuffe med malingerne og penslerne), tog, liv og viskelæderet for sig (`ui/vaerktoejslinje.ts`).
