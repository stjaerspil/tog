// Røgtesten: kører ved hver PR og hvert push til main og skal være grøn, før en PR merges (få minutter).
// Den prøver kun det vigtigste: spillet starter under /spil/tog/ med den fælles top og log ind i menuen, et spor
// bygges med fingeren og hammeren, og toget kører rundt. Hele browsertesten (e2e/*.test.mjs) kører om natten og kan
// startes i hånden (se ci.yml).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { BASE_URL, byg, fingre, launch, open, screenshot, spilNu, trykPaaKnap } from '../helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** Spillet ligger under /spil/tog/ på portalens domæne (værten startes med PathBase=/spil/tog). */
const STI = '/spil/tog/';
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);
/** Hjørnerne på en rundbane rundt om rektanglet (20, 20) - (27, 25), tilbage til start. */
const RING = [[20, 20], [27, 20], [27, 25], [20, 25], [20, 20]];

async function spillet(size) {
  const s = await open(browser, size, STI);
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 30000 });
  await s.page.waitForSelector('.st-top[data-klar]', { timeout: 15000 });
  return { ...s, f: await fingre(s.page) };
}

describe('røgtest', () => {
  it('spillet starter under /spil/tog/, og burgermenuen har log ind', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      assert.equal((await page.request.get(BASE_URL + '/healthz')).status(), 200);
      const csp = (await page.request.get(BASE_URL + STI)).headers()['content-security-policy'];
      assert.match(csp, /script-src 'self';/);
      assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
      assert.equal(await page.locator('.st-top > a, .st-top > details > summary').count(), 2, 'tilbage-pil og burgermenu');
      for (const k of await page.locator('[data-knap]:visible').all()) {
        const b = await k.boundingBox();
        assert.ok(b.width >= 63.5 && b.height >= 63.5, `${await k.getAttribute('data-knap')}: ${b.width} x ${b.height}`);
      }
      const menu = await page.locator('.st-top [data-testid="menu"]').boundingBox();
      await f.tryk(menu.x + menu.width / 2, menu.y + menu.height / 2);
      await page.waitForSelector('.st-panel', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('.st-panel [data-testid="login"]').count(), 1, 'log ind ligger i menuen');
      await screenshot(page, 'roeg-menu-ipad');
      await f.tryk(40, page.viewportSize().height / 2);
      await page.waitForSelector('.st-panel', { state: 'hidden', timeout: 5000 });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('en rundbane bygges med fingeren og hammeren, og toget kører rundt på den', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await byg(page, await ternPaaSiden(page, RING));
      assert.equal((await spilNu(page)).spor.length, 24, 'rundbanen har 24 tern');
      await trykPaaKnap(page, f, 'tog');
      const [p] = await ternPaaSiden(page, [[23, 25]]);
      await f.tryk(p[0], p[1]);
      await page.waitForTimeout(300);
      const foer = (await spilNu(page)).tog;
      assert.ok(foer, 'toget står på sporet');
      await page.evaluate(() => window.tog.spol(3));
      const efter = (await spilNu(page)).tog;
      assert.ok(efter && !efter.holder, 'toget kører stadig');
      const [a, b] = [foer.vogne[0], efter.vogne[0]];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1, `toget er kørt: ${a.x},${a.y} -> ${b.x},${b.y}`);
      await screenshot(page, 'roeg-tog-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('stationer ved to byer, og toget kører passagerer fra den ene til den anden', async () => {
    const { context, page, errors, f } = await spillet('ipad');
    try {
      await page.evaluate(() => {
        window.tog.zoom(1);
        window.tog.kig(24, 16);
      });
      await page.waitForTimeout(200);
      // Et lige spor forbi den røde by (16-17, 13-14) og den blå by (32-33, 18-19).
      await byg(page, await ternPaaSiden(page, [[14, 16], [33, 16]]));
      await trykPaaKnap(page, f, 'station');
      for (const [k, r] of [[17, 16], [32, 16]]) {
        const [p] = await ternPaaSiden(page, [[k, r]]);
        await f.tryk(p[0], p[1]);
        await page.waitForTimeout(200);
      }
      const pas = () => page.evaluate(() => window.tog.passagerer());
      assert.equal((await pas()).stationer.length, 2, 'to stationer');
      assert.ok(await page.evaluate(() => window.tog.saetTog(24, 16)));
      for (let n = 0; n < 80 && (await pas()).leveret === 0; n++) await page.evaluate(() => window.tog.spol(0.5));
      assert.ok((await pas()).leveret > 0, 'passagerer er kommet frem');
      assert.ok((await page.evaluate(() => window.tog.lyde())).includes('frem'));
      await page.waitForTimeout(150);
      await screenshot(page, 'roeg-stationer-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('spillet kan ses på en telefon', async () => {
    const { context, page, errors } = await spillet('telefon');
    try {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'ingen vandret rulning');
      await screenshot(page, 'roeg-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
  it('kommer den fælles top for sent (langsom iPad), tegnes tilbage-pilen og menuens punkter alligevel', async () => {
    // Toppen svarer længe efter spillets ventetid (3 sekunder, og spillet kan være optaget af at tegne).
    // Den sidst lagte rute vinder over helpers' egen.
    const langsomTop = (context) =>
      context.route(
        (u) => u.pathname === '/spil/shared/stjaer-top.js',
        async (r) => {
          await new Promise((ok) => setTimeout(ok, 9000));
          await r.fulfill({ path: fileURLToPath(new URL('../../public/shared/stjaer-top.js', import.meta.url)) });
        },
      );
    const { context, page, errors } = await open(browser, 'ipad', STI, langsomTop);
    try {
      await page.waitForSelector('body[data-spil="1"]', { timeout: 30000 });
      await page.waitForSelector('.st-top[data-klar] [data-testid="home"]', { state: 'visible', timeout: 20000 });
      assert.equal(await page.locator('.st-top').count(), 1, 'toppen tegnes kun én gang');
      assert.equal(await page.locator('.st-top [data-testid="home"]').getAttribute('href'), '/');
      const pil = await page.locator('.st-top [data-testid="home"]').boundingBox();
      const midt = { x: pil.x + pil.width / 2, y: pil.y + pil.height / 2 };
      assert.ok(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.st-top'), midt), 'pilen ligger øverst og kan trykkes');
      for (const id of ['punkt-musik', 'punkt-gem-kort', 'punkt-mine-kort', 'punkt-send-kort'])
        assert.equal(await page.locator(`.st-panel [data-testid="${id}"]`).count(), 1, `${id} ligger i menuen én gang`);
      await screenshot(page, 'roeg-langsom-top-ipad');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
