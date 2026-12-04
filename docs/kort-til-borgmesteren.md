# Gem kortet og send det til Borgmesteren

Tre punkter i den fælles burgermenu (ikke i værktøjslinjen). Kode: `client/src/ui/kortmappe.ts`, logik uden browser:
`client/src/core/kortmappe.ts`, billedet af kortet: `client/src/render/forhaand.ts`. Browsertest med en falsk portal:
`client/e2e/gem-kort.test.mjs`.

| Punkt | Hvad sker der |
|---|---|
| 💾 Gem kortet | Kortet lægges i mappen "Mine kort" med et lille billede. Samme kort gemmes kun én gang. Højst 12 kort |
| 🗂️ Mine kort | Billeder af de gemte kort. Tryk på et kort: man spiller på det (det nuværende gemmes først). Plus: et tomt kort. Skraldespand: to tryk smider kortet ud. Sendte kort har ⏳ (venter), ✅ (godkendt) eller ❌ (afvist) |
| 🎩 Send til Borgmesteren | Kortet sendes til portalen (type `kort`) og venter i admin. Barnet ser kort, pil og hat. Samme kort sendes kun én gang |

Alle tre kræver login. Uden login går barnet til portalens login, og bagefter sker det, barnet trykkede på, af sig selv.
Gæstens kort bliver barnets kort (barnets gamle kort lægges i mappen først).

## Sådan ser Martin kortene

- Godkend eller afvis i portalens admin (https://stjaerspillet.dk/admin). Titlen er fx "Enhjørnings kort: 84 spor, 20 vej, 5 dyr", og billedet er hele kortet set ovenfra.
- Vil du se kortet i spillet: åbn Tog som din voksenprofil (admin), burgermenuen, Mine kort. Under hatten ligger alle indsendte kort med barnets figur. Et tryk spiller på kortet (dit eget kort gemmes først i din mappe).
- Præmien er ikke afklaret. Der er ingen præmielogik i spillet.

## Teknik

- Et kort er alle spillerens nøgler `stjaer:tog:<profil>:<navn>` undtagen `musik`, `togkatalog`, `mine-kort` og `kort-*`. Nye dele af kortet (fx malet landskab) kommer altså med af sig selv. Spillet læser og tjekker hver del igen, når kortet hentes (siden genindlæses).
- Mappen ligger i `localStorage` pr. profil (`mine-kort` og `kort-<id>`), fordi portalen ikke har privat gemt tilstand. Den følger derfor ikke med til en anden iPad.
- Data til portalen: `{ "version": 1, "dele": { "spor": ..., "vej": ..., ... } }`, billedet en PNG på ca. 480 x 240 (langt under 200 KB).
- Handlingen før login huskes i `stjaer:tog:efter-login` i et kvarter.

## Ønske til portalen (ikke nødvendigt nu)

Skal "Mine kort" følge barnet på tværs af enheder, mangler portalen privat gemt tilstand pr. profil og spil, fx:

- `GET /api/v1/gemt` giver `{ items: [{ navn, updatedAt, stoerrelse }] }` for den aktive profil i det kaldende spil.
- `GET /api/v1/gemt/{navn}` giver `{ navn, data, updatedAt }` (404 hvis det ikke findes).
- `PUT /api/v1/gemt/{navn}` med `{ data }` gemmer (overskriver). `DELETE /api/v1/gemt/{navn}` sletter.
- Kræver login og aktiv profil (401 ellers). Ingen godkendelse og ingen SMS. `navn` som `type` (`^[a-z0-9-]{1,32}$`), `data` højst 1 MB, højst 50 navne pr. profil pr. spil. Kun profilen selv kan se sit eget.
- I SDK'en: `Stjaer.gemtListe()`, `Stjaer.hentGemt(navn)`, `Stjaer.gemGemt(navn, data)`, `Stjaer.sletGemt(navn)`.
