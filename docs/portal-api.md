# Portalens API for spil (til AI-kodeagenter)

> Kopi af portalens spec pr. 30. november 2026, kopieret fra stjaerspil/age-of-stjaer. Siden da er ændret: `data` må fylde 1 MB og hele requesten 1,5 MB, og SMS-login er åbent for alle (`SmsOnlyToAdmins` er false). Tog har spilnavnet `tog` i portalen (https://tog.stjaerspillet.dk).

Denne fil beskriver præcist, hvad portalen `https://stjaerspillet.dk` tilbyder et spil i dag.
Den er skrevet til en AI-agent, der bygger et spil på et subdomæne, fx Borgvogterne på `https://borg.stjaerspillet.dk`.
Alt herunder findes i koden (`src/Stjaerspil.Portal.Web/Api/GameApi.cs`, `ContentApi.cs`, `wwwroot/sdk/stjaer.js`),
medmindre det står under "Findes IKKE endnu".

## Kort overblik

| Behov | Findes? | Hvordan |
| --- | --- | --- |
| Hvem spiller (profil-id, figur, evt. navn) | Ja | `GET /api/v1/mig` / `Stjaer.mig()` |
| Log ind / skift spiller | Ja | Redirect til portalen: `Stjaer.logInd()`, `Stjaer.skiftSpiller()` |
| Gem, hent, ret og slet baner (eller andet spillerskabt indhold) | Ja | `/api/v1/indhold` / `Stjaer.gem/hent/hentEn/ret/slet` |
| Forhåndsbillede til en bane | Ja | `preview` som data-URL, hentes via `previewUrl` |
| Godkendelseskø (admin godkender før andre ser det) | Ja | Automatisk. Spillet kan ikke omgå den |
| Score, highscore, point, trofæer | **Nej** | Ikke implementeret. Se "Findes IKKE endnu" |
| Privat gemt spiltilstand (savegame, fremskridt) | **Nej** | Ikke implementeret. Brug `localStorage` |
| Log ud fra spillet | **Nej** | Kun på portalen |

Grundregler:

- Spillet er statisk: ingen egen database, intet eget login, ingen hemmeligheder eller API-nøgler.
- Alle kald går fra browseren til `https://stjaerspillet.dk/api/v1/...` med `credentials: "include"`.
- Portalen afgør, hvilket spil der kalder, ud fra `Origin`-headeren. Spillets navn er subdomænet:
  `https://borg.stjaerspillet.dk` er spillet `borg`. Et spil kan kun se og ændre sit eget indhold.
- JSON-felter er camelCase. Tider er ISO 8601 i UTC. Id'er er GUID'er.
- Svar har `Cache-Control: no-store`.

## SDK'en

Portalen serverer en lille hjælper. Der er ingen npm-pakke og intet build-trin.

```html
<script src="https://stjaerspillet.dk/sdk/stjaer.js"></script>
<script src="game.js"></script>
```

Den lægger `window.Stjaer` på siden. Portalens adresse udledes af scriptets egen `src`.

| Funktion | HTTP-kald | Returnerer |
| --- | --- | --- |
| `Stjaer.mig()` | `GET /mig` | `Promise<Mig>` |
| `Stjaer.logInd()` | redirect til `/log-ind?tilbage=<nuværende side>` | intet (siden forlades) |
| `Stjaer.skiftSpiller()` | redirect til `/profil/vaelg?tilbage=<nuværende side>` | intet (siden forlades) |
| `Stjaer.hent(type?)` | `GET /indhold[?type=...]` | `Promise<{ items: Indhold[] }>` uden `data` |
| `Stjaer.hentEn(id)` | `GET /indhold/{id}` | `Promise<Indhold>` med `data` |
| `Stjaer.gem(type, title, data, preview?)` | `POST /indhold` | `Promise<Indhold>` (status `pending`) |
| `Stjaer.ret(id, title, data, preview?)` | `PUT /indhold/{id}` | `Promise<Indhold>` (status `pending` igen) |
| `Stjaer.slet(id)` | `DELETE /indhold/{id}` | `Promise<null>` |
| `Stjaer.api(path, options)` | vilkårligt kald under `/api/v1` | `Promise<any>` |
| `Stjaer.portal` | | `"https://stjaerspillet.dk"` |

Ved fejl (HTTP-status uden for 2xx) afviser promiset med en `Error`, hvor `message` er portalens danske
fejltekst (feltet `fejl`), og `error.status` er HTTP-statuskoden. Netværksfejl giver browserens egen `TypeError`.

I `stjaerspil/mini-games` findes desuden `shared/stjaer-ui.js` (topbjælke med hjem, lyd og figur/log ind) og
`shared/stjaer-lyd.js` (lyde). De er kun UI og lyd oven på `Stjaer`; de tilføjer ingen API-funktioner.

## Login og session

- Login sker kun på portalen med SMS-kode til en voksens mobilnummer. Spillet ser aldrig nummeret eller koden.
- Portalen sætter cookien `stj_login` på `.stjaerspillet.dk` (HttpOnly, Secure, SameSite=Lax, 180 dage).
  Den gælder derfor portalen og alle spil. Spillet kan ikke læse den fra JavaScript, og skal ikke.
- Den valgte spiller (profil) ligger i cookien `stj_profil` på samme domæne og huskes også 180 dage.
  Er der ikke valgt nogen, bruges den voksnes egen profil.
- En konto er én voksen med egen profil og 0 eller flere børneprofiler. Indhold ejes af profilen.
- I portalens standardopsætning er `Login:SmsOnlyToAdmins` slået til: kun admin-numre får faktisk en login-SMS,
  indtil SMS-login åbnes for alle. Spillet skal derfor virke fuldt ud uden login.

Sådan sender du spilleren til login og tilbage igen:

```js
Stjaer.logInd();        // https://stjaerspillet.dk/log-ind?tilbage=<denne side>
Stjaer.skiftSpiller();  // https://stjaerspillet.dk/profil/vaelg?tilbage=<denne side>
```

`tilbage` skal være en adresse på `https://<navn>.stjaerspillet.dk` (højst 1000 tegn), ellers ignoreres den.
Siden genindlæses, når spilleren kommer tilbage, så gem igangværende arbejde i `localStorage` før redirect.

## Hvem spiller: `GET /api/v1/mig`

Kræver ikke login. Svarer altid 200.

```js
const mig = await Stjaer.mig();
```

```json
{
  "loggedIn": true,
  "player": {
    "id": "0193f0d2-7c1e-7a55-9d0a-3f0e8b6c2a11",
    "avatar": "unicorn",
    "avatarEmoji": "🦄",
    "avatarName": "Enhjørning",
    "name": null,
    "isAdult": false
  },
  "roles": [],
  "links": {
    "portal": "https://stjaerspillet.dk",
    "login": "https://stjaerspillet.dk/log-ind",
    "choosePlayer": "https://stjaerspillet.dk/profil/vaelg"
  }
}
```

| Tilstand | `loggedIn` | `player` |
| --- | --- | --- |
| Ikke logget ind | `false` | `null` |
| Logget ind, men ingen profil oprettet endnu (eller den valgte profil er slettet) | `true` | `null` |
| Logget ind med aktiv profil | `true` | objekt |

- `player.id`: profilens faste id. Brug det som nøgle, når spillet husker noget lokalt om spilleren.
- `player.avatar`: en af `fox`, `bear`, `cat`, `dog`, `rabbit`, `frog`, `owl`, `lion`, `panda`, `unicorn`, `dragon`, `robot`.
  `avatarEmoji` og `avatarName` (dansk) følger med, så spillet ikke behøver en tabel.
- `player.name`: fornavnet, men kun hvis den voksne har tilladt, at navnet vises. Ellers `null`. Vis så figuren.
- `player.isAdult`: `true` når det er den voksnes egen profil.
- `roles`: `["admin"]` kun når en admin spiller som sin egen voksenprofil. Ellers tom.

Typisk opstart:

```js
const mig = await Stjaer.mig().catch(() => ({ loggedIn: false, player: null, roles: [] }));
if (mig.player) {
  visSpiller(mig.player.avatarEmoji, mig.player.name ?? mig.player.avatarName);
} else {
  // Spillet skal kunne spilles uden login. Vis en log ind-knap med et ikon, ikke kun tekst.
  loginKnap.onclick = () => (mig.loggedIn ? Stjaer.skiftSpiller() : Stjaer.logInd());
}
```

## Indholdslageret: `/api/v1/indhold`

Her gemmer spillet det, spillerne laver, og som andre skal kunne se: typisk baner.
Portalen forstår ikke indholdet. `data` er spillets egen JSON og kommer uændret tilbage.

### Objektet `Indhold`

```json
{
  "id": "0193f0d2-9a44-7b10-8c3e-52a1d0f7e6b9",
  "type": "bane",
  "title": "Min første borg",
  "status": "pending",
  "mine": true,
  "creator": { "avatar": "fox", "avatarEmoji": "🦊", "name": null },
  "createdAt": "2026-11-30T19:20:11.123+00:00",
  "updatedAt": "2026-11-30T19:20:11.123+00:00",
  "previewUrl": "https://stjaerspillet.dk/api/v1/indhold/0193f0d2-9a44-7b10-8c3e-52a1d0f7e6b9/billede",
  "data": { "version": 1, "felter": [] },
  "reviewNote": null
}
```

- `status`: `pending` (venter på admin), `approved` (alle kan se det), `rejected` (afvist), `hidden` (skjult af admin).
- `mine`: `true` hvis den aktive profil har lavet det.
- `creator`: figur og evt. navn. Der er bevidst intet profil-id. `null` hvis skaberens konto er slettet
  (godkendt indhold bliver liggende uden skaber). På andres indhold er `name` det navn, admin så ved godkendelsen.
- `previewUrl`: `null` hvis der ikke er noget billede.
- `data`: kun med i svar på ét element (`hentEn`, `gem`, `ret`). I lister er den `null`.
- `reviewNote`: admins korte besked ved afvisning. Kun synlig for skaberen selv.

### Synlighed (håndhæves af portalen)

| Hvem spørger | Ser |
| --- | --- |
| Ikke logget ind | Kun `approved` |
| Logget ind spiller | `approved` fra alle + alt den aktive profil selv har lavet, uanset status |
| Admin (som voksenprofil) | Alt |

Søskende på samme konto ser ikke hinandens ventende ting i spillet. Den voksne kan se og slette børnenes ting på Min side på portalen.

### Hent liste: `GET /api/v1/indhold?type=bane`

Kræver ikke login. `type` er valgfri. Giver højst de 100 nyeste, nyeste først. Der er ingen paginering,
søgning eller sortering. Listen indeholder ikke `data`.

```js
const { items } = await Stjaer.hent("bane");
const andres = items.filter(b => !b.mine);                       // alle godkendte fra andre
const mineVentende = items.filter(b => b.mine && b.status === "pending");
```

### Hent én: `GET /api/v1/indhold/{id}`

Kræver ikke login for godkendt indhold. Giver 404, hvis den ikke findes, ikke er synlig, eller hører til et andet spil.

```js
const bane = await Stjaer.hentEn(id);
startBane(bane.data);
```

### Hent billede: `GET /api/v1/indhold/{id}/billede`

Svarer med selve billedet (PNG, JPEG eller WebP). Kræver ingen `Origin`, så `previewUrl` kan sættes direkte i `<img src>`.
Synligheden tjekkes stadig, og cookien sendes med, så spillerens egne ventende billeder også vises.

### Gem ny: `POST /api/v1/indhold`

Kræver login og en aktiv profil. Svarer 201 med det gemte element. Status er altid `pending`, og admin får en SMS.

```js
const ny = await Stjaer.gem(
  "bane",                          // type: spillets eget ord
  "Min første borg",               // title
  { version: 1, felter: [...] },   // data: vilkårlig JSON
  canvas.toDataURL("image/webp", 0.8)  // preview: valgfri
);
```

Body som rå HTTP:

```json
{ "type": "bane", "title": "Min første borg", "data": { "version": 1 }, "preview": "data:image/png;base64,iVBORw0..." }
```

Grænser og validering:

| Felt | Regel |
| --- | --- |
| `type` | Påkrævet. Små bogstaver, tal og bindestreg (`^[a-z0-9]([a-z0-9-]*[a-z0-9])?$`), højst 32 tegn |
| `title` | Påkrævet. 1 til 60 tegn efter trim, ingen kontroltegn |
| `data` | Påkrævet, må ikke være `null`. Højst 256 KB som UTF-8 JSON-tekst |
| `preview` | Valgfri. Data-URL med base64: `image/png`, `image/jpeg` eller `image/webp`. Højst 200 KB afkodet. Indholdet tjekkes |
| Hele requesten | Højst 600 KB |
| Antal | Højst 30 nye pr. profil pr. døgn (ellers 429) |

Der er intet loft over, hvor mange ting der må vente på godkendelse.

### Ret: `PUT /api/v1/indhold/{id}`

Kun eget indhold (samme profil, samme spil). Body er `{ title, data, preview }`. `type` kan ikke ændres.

```js
await Stjaer.ret(bane.id, "Ny titel", nyData, nytBillede);
```

Vigtigt:

- Enhver rettelse sætter status tilbage til `pending`. En godkendt bane forsvinder altså for andre, indtil admin har godkendt den igen.
- Hele elementet erstattes. Sender du ikke `preview`, fjernes det gamle billede.
- Rettelser har også et døgnloft (60 pr. profil). Overskrides det, svarer portalen 400 med en dansk tekst (ikke 429).
- Gem derfor ikke automatisk ved hver ændring. Gem kun, når spilleren trykker "færdig".

### Slet: `DELETE /api/v1/indhold/{id}`

Kun eget indhold. Svarer 204. `Stjaer.slet(id)` giver `null`.

## Fejl og statuskoder

Fejl fra API'et er JSON: `{ "fejl": "dansk tekst" }`. Teksten er skrevet til brugeren, men børnene kan ikke læse, så vis også et ikon.

| Status | Hvornår | Body |
| --- | --- | --- |
| 400 | `/indhold` kaldt uden gyldig spil-`Origin` (fx åbnet direkte i browseren, eller fra `localhost`) | `{ fejl }` |
| 400 | Ugyldig `type`, `title`, `data` eller `preview`; eller døgnloftet for rettelser er nået | `{ fejl }` |
| 401 | `POST`, `PUT` eller `DELETE` uden login eller uden aktiv profil | `{ fejl: "Log ind og vælg en spiller først." }` |
| 403 | Skrivende kald fra ukendt `Origin`, eller body der ikke er `application/json` | tom |
| 404 | Findes ikke, er ikke synligt, hører til et andet spil, eller er ikke dit (ved ret/slet) | `{ fejl }` |
| 413 | Request over 600 KB | ikke nødvendigvis JSON |
| 429 | Over 30 nye pr. profil pr. døgn | `{ fejl }` |

Læsekald (`GET`) giver aldrig 401. Uden login får man bare det offentlige udsnit.

```js
try {
  await Stjaer.gem("bane", titel, data, billede);
} catch (e) {
  if (e.status === 401) Stjaer.logInd();          // husk at gemme kladden i localStorage først
  else if (e.status === 429) visIkon("prøv-i-morgen");
  else visFejl(e.message);
}
```

## CORS og sikkerhed

- Tilladte oprindelser: `https://<navn>.stjaerspillet.dk`, ét niveau, standardport, ikke `www`.
  `<navn>` er små bogstaver, tal og bindestreg. Alt andet (også `localhost` og `http://`) afvises i produktion.
- `Access-Control-Allow-Credentials: true`. Brug altid `credentials: "include"` (SDK'en gør det).
- Tilladte metoder: `GET`, `POST`, `PUT`, `DELETE`. Tilladte request-headers: `Content-Type` og `Accept`.
  Send ingen egne headers (fx `Authorization` eller `X-...`), ellers fejler preflight.
- Skrivende kald skal have `Content-Type: application/json`.
- Spillets egen Content-Security-Policy skal tillade portalen:
  `script-src 'self' https://stjaerspillet.dk; connect-src https://stjaerspillet.dk; img-src 'self' data: https://stjaerspillet.dk`.
- Login-cookien sendes også til spillets egen server (samme overdomæne). Spillets server må ikke logge cookies eller request-headers.
- Lokal udvikling: produktionsportalen accepterer ikke `localhost`. Byg spillet, så det virker uden portalen
  (`Stjaer.mig()` fejler, spillet fortsætter uden spiller), eller kør portalen lokalt med `Portal__AllowInsecureGameOrigins=true`
  og spillet på et subdomæne af portalens `GameDomain`. `https://test.stjaerspillet.dk` (kilden i `games/test`) viser hele flowet live.

## Findes IKKE endnu

Disse ting har portalen ingen endpoints til i dag. Kald dem ikke, og opfind ikke adresser til dem.

- **Score, highscore og ranglister.** Ingen endpoints, ingen tabeller.
- **Point og trofæer på tværs af spil.** Planlagt som en senere fælles funktion i portalen, men ikke designet eller bygget.
- **Privat gemt spiltilstand** (fremskridt, oplåste baner, indstillinger pr. spiller). Ikke bygget.
- **Bedømmelse, likes eller antal spilninger** på baner. Ikke bygget.
- **Paginering, søgning og sortering** i indholdslisten. Kun de 100 nyeste.
- **Log ud via API.** Sker kun på portalen.
- **Server til server-kald, API-nøgler og webhooks.** Findes ikke. Alt går gennem spillerens browser.

Hvad spillet gør i stedet, indtil det findes:

```js
// Score og fremskridt: gem lokalt på enheden, pr. profil.
const noegle = `borg:${mig.player?.id ?? "gaest"}:fremskridt`;
localStorage.setItem(noegle, JSON.stringify({ bedsteScore: 1200, klaredeBaner: ["a", "b"] }));
```

Brug ikke indholdslageret til score eller fremskridt. Hvert `gem` og `ret` lander i admins godkendelseskø,
udløser en SMS til admin og tæller i døgnloftet. Saml i stedet score-koden bag én lille funktion i spillet,
så den kan skiftes til et portal-endpoint, når det kommer.

## Tjekliste for et nyt spil

1. Spillet ligger på `https://<navn>.stjaerspillet.dk` og indlæser `https://stjaerspillet.dk/sdk/stjaer.js`.
2. Kald `Stjaer.mig()` ved start, og tål at den fejler eller giver `player: null`.
3. Spillet kan spilles uden login. Login kræves kun for at gemme baner.
4. Giv `data` et `version`-felt, så formatet kan ændres senere. Hold `data` under 256 KB og billedet under 200 KB.
5. Vis spillerens egne baner med status (venter, godkendt, afvist) som ikoner, og andres godkendte baner med skaberens figur.
6. Gem kladder i `localStorage`, og send først til portalen, når spilleren er færdig.
7. Vis figur og ikoner frem for tekst. Spillerne er 7 til 8 år og kan ikke nødvendigvis læse.
