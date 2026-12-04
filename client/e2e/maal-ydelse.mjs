/**
 * Mål, hvor jævnt spillet kører med et stort kort: mange spor, veje og 8 lange tog.
 * Ikke en test, men et måleværktøj: `BASE_URL=... node e2e/maal-ydelse.mjs`.
 *
 * - Bygger 9 rundbaner af spor og 9 af vej, der krydser dem, og sætter 8 tog med 8 vogne.
 * - Gør CPU'en 4 gange langsommere (som en ældre iPad) og måler i 10 sekunder:
 *   tid pr. billede, de længste billeder, og hvor mange lyde og lydknuder der laves i sekundet.
 */
import { fingre, launch, open } from './helpers.mjs';

const NEDSAT = Number(process.env.CPU ?? 4);

/** Rundbaner af spor og veje, forskudt, så vejene krydser sporet. */
const MIDTER = [[11, 11], [11, 25], [11, 37], [25, 11], [25, 25], [25, 37], [37, 11], [37, 25], [37, 37]];

const browser = await launch();
const { page, errors } = await open(browser, 'ipad', '/');
await page.waitForSelector('body[data-spil="1"]', { timeout: 30000 });
const f = await fingre(page);

const bygget = await page.evaluate(
  ({ MIDTER, ringe }) => {
    let ok = 0;
    for (const [net, dk, dr, b, h] of ringe)
      for (const [k, r] of MIDTER) {
        const sti = [[k + dk, r + dr], [k + dk + b, r + dr], [k + dk + b, r + dr + h], [k + dk, r + dr + h], [k + dk, r + dr]];
        for (let i = 1; i < sti.length; i++) if (window.tog.bygStreg(net, sti[i - 1], sti[i])) ok++;
      }
    return ok;
  },
  { MIDTER, ringe: [['spor', -4, -3, 8, 6], ['vej', -1, -5, 6, 9]] },
);
console.log(`${bygget} streger bygget`);

// 8 tog med 8 vogne, et på hver rundbane.
let tog = 0;
for (const [k, r] of MIDTER) {
  if (tog >= Number(process.env.TOG ?? 8)) break;
  const typer = ['damp', 'cirkus', 'gods', 'hurtig', 'el', 'toemmer', 'tank', 'trae'];
  if (await page.evaluate(([k, r, t]) => window.tog.nytTog(k, r, t, 8), [k - 4, r, typer[tog]])) tog++;
}
const s = await page.evaluate(() => window.tog.spil());
console.log(`spor ${s.spor.length} tern, vej ${s.vej.length} tern, ${s.alleTog.length} tog, ${s.overkoersler.length} overkørsler, ${s.koeretoejer.length} køretøjer`);

// Lyden skal være vækket (et tryk), så lydknuderne laves.
const knap = await page.locator('[data-knap="liv"]').boundingBox();
await f.tryk(knap.x + knap.width / 2, knap.y + knap.height / 2);
await f.tryk(knap.x + knap.width / 2, knap.y + knap.height / 2);

const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
if (NEDSAT > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: NEDSAT });
const metrik = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

for (const zoom of [1.5, 0.7]) {
  await page.evaluate((z) => {
    window.tog.zoom(z);
    window.tog.kig(24, 24);
  }, zoom);
  await page.waitForTimeout(2000);
  const a = await metrik();
  const l0 = await page.evaluate(() => window.tog.lyde().length);
  const SEK = 10;
  const ms = [];
  for (let i = 0; i < SEK * 4; i++) {
    await page.waitForTimeout(250);
    ms.push(await page.evaluate(() => window.tog.status().msPrBillede));
  }
  const b = await metrik();
  const l1 = await page.evaluate(() => window.tog.lyde().length);
  const m = {
    // Hvor stor en del af hovedtråden, der går med JavaScript og med alt (JS, stil, tegning).
    js: `${(((b.ScriptDuration - a.ScriptDuration) / SEK) * 100).toFixed(0)} %`,
    alt: `${(((b.TaskDuration - a.TaskDuration) / SEK) * 100).toFixed(0)} %`,
    msPrBillede: +(ms.reduce((x, y) => x + y, 0) / ms.length).toFixed(1),
    billederPrSek: +((b.Frames - a.Frames) / SEK).toFixed(1),
    lydePrSek: Math.min(300, l1 - l0) / SEK,
  };
  console.log(`zoom ${zoom} (CPU /${NEDSAT}):`, JSON.stringify(m));
}
if (errors.length) console.log('fejl:', errors);
await browser.close();
