# Lyd og musik

## Lydbilledet

Alle lyde laves i browseren (Web Audio), som i Age Of Stjær: ingen lydfiler og ingen licenser.
Opskrifterne står i `client/src/ui/lyde.ts`, og hvornår de lyder, regnes ud i `client/src/core/lydbillede.ts` (testet uden browser).
`client/src/ui/lydbillede.ts` spiller dem.

- Et damplokomotiv tøffer to gange pr. tern (stærk og svag skiftes: tøf-tøf), og hjulene siger klik-klak ved hver skinnesamling.
- Lyden kommer fra der, hvor toget er: til venstre eller højre, svagere uden for skærmen og når man zoomer ud.
- I en tunnel er toget dæmpet, og det fløjter, når det kører ind. Når toget stopper, siver damp ud.
- Fugle (tre slags, af og til en gøg) synger hvert 3. til 9. sekund, hvor der er græs og skov på skærmen.
- Vinden suser svagt hele tiden, og vand risler, hvor der er vand på skærmen.
- Højttaleren i burgermenuen slår det hele fra. Når appen ikke ses, er der stille.

## Baggrundsmusik

Spillet spiller syv stykker (`client/musik/`) i blandet rækkefølge, og samme stykke spiller aldrig to gange i træk (Martin 18/12-2026: mere variation, så lange
stykker som muligt, som i Bondegården). Kun det stykke, der spiller, hentes.
Tre er **CC0** (public domain) fra OpenGameArt. Fire er vores egen musik, lavet med Stable Audio 3 (ca. 6 min hver) og valgt af Martin 18/12-2026
blandt ti bud (prøverne ligger i projektets filer, `musik/stable-audio/tog/`). Stability AI's vilkår tillader brug i spillet.
`node tools/licenstjek.mjs` tjekker, at hver fil i `client/musik/` står i tabellen her med licensen CC0 eller Stable Audio.

| Fil | Original titel | Komponist (OpenGameArt-bruger) | Licens | Kilde |
|---|---|---|---|---|
| `boernemarch.mp3` | Children's March Theme | cleytonkauffman | CC0 | https://opengameart.org/content/childrens-march-theme |
| `regnbuetog.mp3` | The Rainbow Train | Spring Spring | CC0 (blandt flere) | https://opengameart.org/content/the-rainbow-train |
| `byen.mp3` | Town Theme RPG | cynicmusic | CC0 | https://opengameart.org/content/town-theme-rpg |
| `damptoget.mp3` | Damptoget (ragtime, klaver og klarinet, 6 min) | lavet til spillet med Stable Audio 3 | Stable Audio (egen) | Stability AI's API, 17/12-2026 |
| `urvaerket.mp3` | Urværket (steampunk, tuba og basun, 6 min) | lavet til spillet med Stable Audio 3 | Stable Audio (egen) | Stability AI's API, 18/12-2026 |
| `lokomotivet.mp3` | Lokomotivet (steampunk-orkester, 6 min) | lavet til spillet med Stable Audio 3 | Stable Audio (egen) | Stability AI's API, 18/12-2026 |
| `cirkustoget.mp3` | Cirkustoget (steampunk-swing, violin og harmonika, 6 min) | lavet til spillet med Stable Audio 3 | Stable Audio (egen) | Stability AI's API, 18/12-2026 |

Filerne er lagt på -27 LUFS og gemt som MP3, 64 kb/s stereo:

```sh
ffmpeg -i original -af loudnorm=I=-27:TP=-3:LRA=11 -ar 44100 -ac 2 -b:a 64k client/musik/<navn>.mp3
```

- Stykkerne står i `SPILLELISTE` i `client/src/core/musik.ts`, styrken i `MUSIK_STYRKE` samme sted.
- Punktet 🎵 i burgermenuen slår kun musikken fra. Valget gemmes pr. profil (`stjaer:tog:<profil>:musik`).
  Højttaleren slår al lyd fra, også musikken.
- Musikken starter ved første tryk (iPad) og holder pause, når appen ikke ses.
- Nye stykker: kun CC0 eller vores egen fra Stable Audio, og skriv dem i tabellen her.
