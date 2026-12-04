# Tog

Et dansk børnespil i browseren, hvor man tegner togbaner med fingeren og kører tog på dem, som med legetøjstog af træ.
For børn på 7-8 år, som ikke kan læse. Bygget på kort, kamera og tegnestil fra
[Age Of Stjær](https://github.com/stjaerspil/age-of-stjaer).

Live: https://tog.stjaerspillet.dk (bag Brugsen på kortet på [stjaerspillet.dk](https://stjaerspillet.dk)).
Planen står i [docs/plan.md](docs/plan.md) og portalens API i [docs/portal-api.md](docs/portal-api.md).

## Opbygning

Som [Age Of Stjær](https://github.com/stjaerspil/age-of-stjaer), hvorfra kort, kamera, tegnestil, vært og CI er kopieret
(hver kopieret fil har en linje øverst om, hvor den kommer fra).

```
client/src/core     spor, tog og kort uden grafik (ingen Phaser eller DOM)
client/src/render   isometrisk visning, kamera, sporlag og tog
client/src/ui       knapper, lyd og musik (se docs/lyd.md)
client/musik        baggrundsmusik (CC0)
client/e2e          browsertests med touch i iPad- og telefonstørrelse
src/Tog.Web         .NET 10-værten (minimal API) med CSP og /healthz
tests               værtens integrationstests
tools               licenstjek og tegn-dyr.mjs, der tegner dyrenes billedark (client/public/dyr/) ud fra 3D-figurer
```

Kør lokalt: `npm ci --prefix client && npm test --prefix client`, `dotnet test`, `node tools/licenstjek.mjs`.
