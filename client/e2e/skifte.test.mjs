import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** Åbn spillet og vent, til værktøjerne er klar. */
async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return s;
}

const tilstand = (page) => page.evaluate(() => window.tog.spil());
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);
/** Ternets forbindelser som bits (stammen og stillingen er ikke med). */
const sider = (spor, k, r) => (spor.find((t) => t[0] === k && t[1] === r)?.[2] ?? 0) & 0xff;
/** Bitten for hver side: fire lige sider og fire hjørner. */
const B = { N: 1, NOE: 2, OE: 4, SOE: 8, S: 16, SV: 32, V: 64, NV: 128 };
const lyde = (page) => page.evaluate(() => window.tog.lyde());

/** Spol tiden, til `ok` siger ja om toget, eller tiden er gået. */
async function spolTil(page, ok, sek = 30) {
  for (let t = 0; t < sek; t += 0.5) {
    await page.evaluate(() => window.tog.spol(0.5));
    const tog = (await tilstand(page)).tog;
    assert.ok(tog, 'toget er stadig på sporet');
    if (ok(tog)) return tog;
  }
  return null;
}

describe('sporskifter og krydsninger', () => {
  it('et spor trukket ud fra siden af et andet bliver et sporskifte, og et tryk skifter vej', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(23, 22));
      await byg(page, await ternPaaSiden(page, [[21, 18], [21, 28]]));
      // En ny streg ud mod øst fra midten af sporet, og en streg ned mod syd fra dens ende (et sving).
      await byg(page, await ternPaaSiden(page, [[21, 23], [25, 23], [25, 27]]));
      let s = await tilstand(page);
      assert.equal(sider(s.spor, 21, 23), B.N | B.OE | B.S, 'tre forbindelser');
      assert.equal(s.skifter.length, 1);
      assert.deepEqual(s.skifter[0], { k: 21, r: 23, stamme: 0, hoved: 4, gren: 2, modGrenen: false });
      assert.equal(sider(s.spor, 25, 23), B.S | B.V, 'et sving ved enden af grenen');
      await screenshot(page, 'skifte-ipad-lige-ud');

      // Toget kører lige ud mod nord fra stammen.
      assert.ok(await page.evaluate(() => window.tog.saetTog(21, 26)));
      let tog = await spolTil(page, (t) => t.vogne.some((v) => v.y < 19.5));
      assert.ok(tog, 'toget kørte lige ud til den nordlige ende');
      assert.ok(tog.vogne.every((v) => Math.abs(v.x - 21) < 0.51), 'og blev på det lige spor');

      // Et tryk på sporskiftet: det skifter vej med et klonk.
      const f = await fingre(page);
      const [p] = await ternPaaSiden(page, [[21, 23]]);
      await f.tryk(p[0], p[1]);
      await page.waitForTimeout(200);
      s = await tilstand(page);
      assert.equal(s.skifter[0].modGrenen, true, 'skiftet står mod grenen');
      assert.ok((await lyde(page)).includes('klonk'), 'det sagde klonk');
      assert.equal(sider(s.spor, 21, 23), B.N | B.OE | B.S, 'trykket lagde ikke spor');

      // Nu kører toget ud ad grenen, når det kommer fra stammen igen (efter at have vendt ved enden).
      tog = await spolTil(page, (t) => t.vogne.some((v) => v.x > 24.5 && v.y > 24.5), 60);
      assert.ok(tog, 'toget kørte ud ad grenen');
      await page.evaluate(() => window.tog.zoom(2));
      await page.evaluate(() => window.tog.kig(22.5, 22));
      await page.waitForTimeout(300);
      await screenshot(page, 'skifte-ipad-mod-grenen');
      // Håndtaget er også til at trykke på: det står ved siden af sporet, og et tryk skifter tilbage.
      const h = await page.evaluate(() => window.tog.sted(20.58, 23));
      await f.tryk(h.x, h.y - 20);
      await page.waitForTimeout(200);
      assert.equal((await tilstand(page)).skifter[0].modGrenen, false, 'et tryk på håndtaget skiftede tilbage');
      // Sporskiftet og dets stilling er gemt.
      const foer = (await tilstand(page)).spor;
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.deepEqual((await tilstand(page)).spor, foer, 'sporskiftet er gemt');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('et spor lige tværs over et andet bliver en krydsning, og toget kører lige over', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(23, 23));
      await byg(page, await ternPaaSiden(page, [[23, 18], [23, 28]]));
      await byg(page, await ternPaaSiden(page, [[18, 23], [28, 23]]));
      const s = await tilstand(page);
      assert.equal(sider(s.spor, 23, 23), B.N | B.OE | B.S | B.V, 'fire forbindelser');
      assert.equal(sider(s.spor, 23, 22), B.N | B.S, 'det gamle spor er helt');
      assert.ok(await page.evaluate(() => window.tog.saetTog(20, 23)));
      const tog = await spolTil(page, (t) => t.vogne.some((v) => v.x > 26.5));
      assert.ok(tog, 'toget kørte over krydsningen');
      assert.ok(tog.vogne.every((v) => Math.abs(v.y - 23) < 1e-6), 'lige over');
      await screenshot(page, 'krydsning-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});

describe('broer og tunneler', () => {
  it('et spor over søen bliver en bro', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      // Søen ligger omkring (36, 14).
      await page.evaluate(() => window.tog.kig(36, 14));
      await byg(page, await ternPaaSiden(page, [[30, 14], [42, 14]]));
      const s = await tilstand(page);
      for (let k = 30; k <= 42; k++) assert.ok(sider(s.spor, k, 14), `spor på (${k}, 14)`);
      assert.ok(!(await lyde(page)).includes('forkert'), 'intet nej over vandet');
      assert.ok(await page.evaluate(() => window.tog.saetTog(36, 14)));
      await page.waitForTimeout(400);
      await screenshot(page, 'bro-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('et spor ind i bjerget bliver en tunnel, hvor toget forsvinder og kommer ud igen', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      // Bjergryggen ligger omkring (11, 26).
      await page.evaluate(() => window.tog.kig(11, 26));
      await byg(page, await ternPaaSiden(page, [[4, 26], [18, 26]]));
      const s = await tilstand(page);
      for (let k = 4; k <= 18; k++) assert.ok(sider(s.spor, k, 26), `spor på (${k}, 26)`);
      await screenshot(page, 'tunnel-ipad-spor');
      assert.ok(await page.evaluate(() => window.tog.saetTog(17, 26)));
      const inde = await spolTil(page, (t) => t.vogne.some((v) => v.skjult));
      assert.ok(inde, 'en vogn er inde i tunnelen');
      await page.waitForTimeout(100);
      await screenshot(page, 'tunnel-ipad-ind');
      const ude = await spolTil(page, (t) => t.vogne.every((v) => !v.skjult) && t.vogne.some((v) => v.x < 8.5));
      assert.ok(ude, 'toget kom ud på den anden side');
      await screenshot(page, 'tunnel-ipad-ude');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
