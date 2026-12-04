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

Spillet spiller tre stykker efter hinanden, børnemarchen først (Martins valg 4/12-2026) (`client/musik/`). Lytteprøver af flere stykker ligger i projektets
filer (`tog-lyd/proeve/`), så Martin kan vælge andre.
Alle kan bruges under licensen **CC0** (public domain): fri brug, også i et offentligt repo, ingen krav om kreditering.
`node tools/licenstjek.mjs` tjekker, at hver fil i `client/musik/` står i tabellen her med CC0.

| Fil | Original titel | Komponist (OpenGameArt-bruger) | Licens | Kilde |
|---|---|---|---|---|
| `boernemarch.mp3` | Children's March Theme | cleytonkauffman | CC0 | https://opengameart.org/content/childrens-march-theme |
| `regnbuetog.mp3` | The Rainbow Train | Spring Spring | CC0 (blandt flere) | https://opengameart.org/content/the-rainbow-train |
| `byen.mp3` | Town Theme RPG | cynicmusic | CC0 | https://opengameart.org/content/town-theme-rpg |

Filerne er lagt på -27 LUFS og gemt som MP3, 64 kb/s stereo:

```sh
ffmpeg -i original -af loudnorm=I=-27:TP=-3:LRA=11 -ar 44100 -ac 2 -b:a 64k client/musik/<navn>.mp3
```

- Rækkefølgen står i `SPILLELISTE` i `client/src/core/musik.ts`, styrken i `MUSIK_STYRKE` samme sted.
- Punktet 🎵 i burgermenuen slår kun musikken fra. Valget gemmes pr. profil (`stjaer:tog:<profil>:musik`).
  Højttaleren slår al lyd fra, også musikken.
- Musikken starter ved første tryk (iPad) og holder pause, når appen ikke ses.
- Nye stykker: kun CC0, og skriv dem i tabellen her.
