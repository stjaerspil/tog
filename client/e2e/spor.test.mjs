import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, stroeg, trykPaaKnap } from './helpers.mjs';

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

/** Hjørnerne på en rundbane rundt om rektanglet (20, 20) - (27, 25), tilbage til start. */
const RING = [[20, 20], [27, 20], [27, 25], [20, 25], [20, 20]];

describe('tegn spor med fingeren', () => {
  it('en streg viser et spøgelsesspor, og først hammeren bygger det; uden hammeren forsvinder det', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      const f = await fingre(page);
      // En finger, der går skråt, giver en lige streg: den låses vandret efter, hvor fingeren mest peger.
      await stroeg(page, await ternPaaSiden(page, [[20, 22], [24, 22.8], [26, 23.4]]));
      let s = await tilstand(page);
      assert.equal(s.spor.length, 0, 'intet er bygget endnu');
      assert.deepEqual(s.linje.tern, [[20, 22], [21, 22], [22, 22], [23, 22], [24, 22], [25, 22], [26, 22]]);
      assert.equal(s.linje.ok, 7);
      await page.locator('[data-knap="hammer"]').waitFor({ state: 'visible', timeout: 5000 });
      await screenshot(page, 'streg-ipad-spoegelse');
      // Et tryk et andet sted: stregen forsvinder.
      const [p] = await ternPaaSiden(page, [[22, 26]]);
      await f.tryk(p[0], p[1]);
      await page.waitForTimeout(200);
      s = await tilstand(page);
      assert.equal(s.linje, null);
      assert.equal(s.spor.length, 0);
      assert.ok(await page.locator('[data-knap="hammer"]').isHidden(), 'hammeren er væk');
      // En ny streg, og hammeren bygger den.
      await byg(page, await ternPaaSiden(page, [[20, 22], [26, 22]]));
      s = await tilstand(page);
      assert.equal(s.spor.length, 7);
      assert.equal(s.linje, null);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('plop'));
      await screenshot(page, 'streg-ipad-bygget');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('en streg vandret eller lodret på skærmen bliver et skråt spor, og toget kører på det', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(23, 23));
      // Vandret på skærmen: kol + 1 og raek - 1 for hvert tern.
      await stroeg(page, await ternPaaSiden(page, [[19, 27], [25, 21]]));
      let s = await tilstand(page);
      assert.deepEqual(s.linje.tern.at(-1), [25, 21]);
      assert.equal(s.linje.tern.length, 7);
      await page.locator('[data-knap="hammer"]').waitFor({ state: 'visible', timeout: 5000 });
      await screenshot(page, 'skraa-ipad-spoegelse');
      await trykPaaKnap(page, await fingre(page), 'hammer');
      // Et let sving videre og en skrå gren ud fra midten: et Y-skifte.
      await byg(page, await ternPaaSiden(page, [[25, 21], [29, 21]]));
      await byg(page, await ternPaaSiden(page, [[22, 24], [25, 27]]));
      s = await tilstand(page);
      assert.equal(sider(s.spor, 22, 24), B.NOE | B.SOE | B.SV, 'et Y-skifte');
      assert.equal(sider(s.spor, 25, 21), B.SV | B.OE, 'et let sving');
      assert.equal(s.skifter.length, 1);
      assert.ok(await page.evaluate(() => window.tog.saetTog(20, 26)));
      await page.evaluate(() => window.tog.spol(1.5));
      await page.waitForTimeout(300);
      s = await tilstand(page);
      assert.ok(s.tog, 'toget kører på det skrå spor');
      await screenshot(page, 'skraa-ipad-tog');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('en streg mod skoven er rød fra skoven, og hammeren bygger stykket før', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(37, 24));
      await stroeg(page, await ternPaaSiden(page, [[33, 24], [44, 24]]));
      const s = await tilstand(page);
      assert.equal(s.linje.tern.length, 12);
      assert.equal(s.linje.ok, 7, 'grønt fra (33, 24) til (39, 24)');
      await page.locator('[data-knap="hammer"]').waitFor({ state: 'visible', timeout: 5000 });
      await screenshot(page, 'streg-ipad-skov');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('spor-knappen er valgt, og en rundbane tegnet med én finger finder selv sammen', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      assert.equal((await tilstand(page)).vaerktoej, 'spor');
      await screenshot(page, 'spor-ipad-start');
      await byg(page, await ternPaaSiden(page, RING));
      const s = await tilstand(page);
      assert.equal(s.spor.length, 24, `rundbanen har 24 tern: ${s.spor.length}`);
      // hvert tern har præcis to forbindelser (ingen løse ender)
      for (const [k, r, m] of s.spor) assert.equal(Object.values(B).filter((b) => m & b).length, 2, `${k},${r}`);
      assert.equal(sider(s.spor, 20, 20), B.OE | B.S, 'hjørnet er et sving');
      assert.equal(sider(s.spor, 23, 20), B.OE | B.V, 'lige stykke');
      await screenshot(page, 'spor-ipad-rundbane');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('to spor kobles sammen, når man slipper ved en løs ende, og sporet ligger der efter genindlæsning', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, [[18, 22], [23, 22]]));
      await byg(page, await ternPaaSiden(page, [[24, 26], [24, 22]]));
      const s = await tilstand(page);
      assert.equal(sider(s.spor, 23, 22), B.OE | B.V, 'enden er koblet videre mod øst');
      assert.equal(sider(s.spor, 24, 22), B.S | B.V, 'og svinget ned');
      const foer = s.spor;
      await page.reload();
      await page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
      assert.deepEqual((await tilstand(page)).spor, foer, 'sporet er gemt');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('sporet stopper ved skoven', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      // Skoven til højre på engen begynder ved (40, 24). Træk fra græsset ind i skoven.
      await page.evaluate(() => window.tog.kig(37, 24));
      await byg(page, await ternPaaSiden(page, [[33, 24], [44, 24]]));
      const s = await tilstand(page);
      const xs = s.spor.map((t) => t[0]);
      assert.ok(Math.max(...xs) < 40, `sporet stoppede ved skoven: ${Math.max(...xs)}`);
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('forkert'), 'der lød et nej');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('to fingre flytter kortet, også mens spor-knappen er valgt, og lægger intet spor', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      const f = await fingre(page);
      const før = await page.evaluate(() => window.tog.status());
      await f.bevaeg([[400, 400], [600, 400]], [[300, 350], [500, 350]]);
      const efter = await page.evaluate(() => window.tog.status());
      assert.ok(Math.abs((efter.x - før.x) * før.zoom - 100) < 4, `kortet flyttede sig 100 punkter: ${(efter.x - før.x) * før.zoom}`);
      assert.equal((await tilstand(page)).spor.length, 0);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('viskelæderet fjerner spor, hvor fingeren går', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, [[18, 22], [28, 22]]));
      const f = await fingre(page);
      await trykPaaKnap(page, f, 'visk');
      assert.equal((await tilstand(page)).vaerktoej, 'visk');
      await stroeg(page, await ternPaaSiden(page, [[23, 19], [23, 25]]));
      const s = await tilstand(page);
      assert.equal(s.spor.length, 10);
      assert.equal(sider(s.spor, 23, 22), 0);
      assert.equal(sider(s.spor, 22, 22), B.V, 'en løs ende');
      await screenshot(page, 'spor-ipad-visket');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});

describe('ét tog på sporet', () => {
  it('tog-knappen sætter toget på sporet, og det kører rundt i rundbanen uden at køre af', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, RING));
      const f = await fingre(page);
      await trykPaaKnap(page, f, 'tog');
      const [p] = await ternPaaSiden(page, [[23, 25]]);
      await f.tryk(p[0], p[1]);
      await page.waitForTimeout(300);
      let s = await tilstand(page);
      assert.ok(s.tog, 'toget står på sporet');
      assert.equal(s.tog.vogne.length, 3, 'et lokomotiv og to vogne');
      await screenshot(page, 'tog-ipad-sat');
      // Lad toget køre i et stykke tid i spillets egen tid og se, at det følger ringen.
      const set = new Set();
      for (let i = 0; i < 40; i++) {
        await page.evaluate(() => window.tog.spol(0.5));
        s = await tilstand(page);
        assert.ok(s.tog, 'toget er stadig på sporet');
        assert.equal(s.tog.holder, false, 'en rundbane har ingen ende');
        for (const v of s.tog.vogne) {
          // hver vogn ligger på ringens kant (inden for et halvt tern af rektanglet)
          const paaKant = Math.abs(v.x - 20) < 0.51 || Math.abs(v.x - 27) < 0.51 || Math.abs(v.y - 20) < 0.51 || Math.abs(v.y - 25) < 0.51;
          assert.ok(paaKant, `vognen er på sporet: ${v.x.toFixed(2)},${v.y.toFixed(2)}`);
          set.add(`${Math.round(v.x)},${Math.round(v.y)}`);
        }
      }
      assert.ok(set.size >= 22, `toget kom hele vejen rundt: ${set.size} tern`);
      await page.waitForTimeout(500);
      await screenshot(page, 'tog-ipad-koerer');
      const v = (await tilstand(page)).tog.vogne[1];
      await page.evaluate(([x, y]) => {
        window.tog.zoom(2);
        window.tog.kig(x, y);
      }, [v.x, v.y]);
      await page.waitForTimeout(300);
      await screenshot(page, 'tog-ipad-taet-paa');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('et tryk på toget får det til at fløjte og stoppe, og et tryk mere starter det', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, RING));
      assert.ok(await page.evaluate(() => window.tog.saetTog(23, 20)));
      const f = await fingre(page);
      const trykPaaLoko = async () => {
        const v = (await tilstand(page)).tog.vogne[0];
        const p = await page.evaluate(([x, y]) => window.tog.sted(x, y), [v.x, v.y]);
        await f.tryk(p.x, p.y - 8);
        await page.waitForTimeout(150);
      };
      await trykPaaLoko();
      let s = await tilstand(page);
      assert.equal(s.tog.koerer, false, 'toget holder stille');
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('floejt'), 'og fløjter');
      assert.equal(s.spor.length, 24, 'trykket lagde ikke spor');
      const før = s.tog.vogne[0];
      await page.evaluate(() => window.tog.spol(1));
      assert.deepEqual((await tilstand(page)).tog.vogne[0], før);
      await trykPaaLoko();
      s = await tilstand(page);
      assert.equal(s.tog.koerer, true, 'toget kører igen');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('ved en ende holder toget og kører tilbage, og viskes sporet under det væk, løftes det af', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, [[18, 22], [28, 22]]));
      assert.ok(await page.evaluate(() => window.tog.saetTog(23, 22)));
      let vendt = false;
      for (let i = 0; i < 30 && !vendt; i++) {
        await page.evaluate(() => window.tog.spol(0.5));
        const t = (await tilstand(page)).tog;
        for (const v of t.vogne) assert.ok(v.x >= 18 - 1e-6 && v.x <= 28 + 1e-6 && Math.abs(v.y - 22) < 1e-6);
        vendt = !t.lokoForrest;
      }
      assert.ok(vendt, 'toget vendte ved enden og kører tilbage');
      await screenshot(page, 'tog-ipad-ende');
      const f = await fingre(page);
      await trykPaaKnap(page, f, 'visk');
      // Visk hele sporet ud: toget kører, mens fingeren går, så det står et sted på sporet, når fingeren slipper.
      await stroeg(page, await ternPaaSiden(page, [[17, 22], [29, 22]]));
      assert.equal((await tilstand(page)).tog, null, 'toget er løftet af');
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('puf'));
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('virker på telefon', async () => {
    const { context, page, errors } = await spillet('telefon');
    try {
      await page.evaluate(() => window.tog.zoom(0.6));
      await byg(page, await ternPaaSiden(page, RING));
      assert.equal((await tilstand(page)).spor.length, 24);
      assert.ok(await page.evaluate(() => window.tog.saetTog(23, 25)));
      await page.waitForTimeout(800);
      await screenshot(page, 'tog-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
