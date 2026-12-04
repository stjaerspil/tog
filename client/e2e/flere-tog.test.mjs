import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot, trykPaaKnap, trykPaaTern } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

async function spillet(size) {
  const s = await open(browser, size, '/');
  await s.page.waitForSelector('body[data-spil="1"]', { timeout: 20000 });
  return s;
}

const tilstand = (page) => page.evaluate(() => window.tog.spil());
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

/** Den mindste afstand mellem vognene på to forskellige tog. */
function mindsteAfstand(alle) {
  let m = Infinity;
  for (let i = 0; i < alle.length; i++)
    for (let j = i + 1; j < alle.length; j++)
      for (const p of alle[i].punkter) for (const q of alle[j].punkter) m = Math.min(m, Math.hypot(p.x - q.x, p.y - q.y));
  return m;
}

describe('togkataloget og flere tog', () => {
  it('vælg tog og vogne i kataloget, sæt flere tog på samme rundbane, og de støder aldrig sammen', async () => {
    const { context, page, errors } = await spillet('ipad');
    try {
      await page.evaluate(() => window.tog.kig(25, 22.5));
      await byg(page, await ternPaaSiden(page, [[21, 19], [29, 19], [29, 26], [21, 26], [21, 19]]));
      const f = await fingre(page);

      // Tog-knappen viser kataloget.
      await trykPaaKnap(page, f, 'tog');
      let s = await tilstand(page);
      assert.equal(s.katalog.synlig, true, 'kataloget ses');
      for (const navn of ['tog-damp', 'tog-cirkus', 'tog-hurtig', 'flere', 'faerre']) {
        const b = await page.locator(`[data-knap="${navn}"]`).boundingBox();
        assert.ok(b && b.width >= 64 && b.height >= 64, `${navn} er mindst 64 punkter`);
      }

      // Damplokomotivet med fire vogne.
      await trykPaaKnap(page, f, 'tog-damp');
      await trykPaaKnap(page, f, 'flere');
      await trykPaaKnap(page, f, 'flere');
      s = await tilstand(page);
      assert.deepEqual([s.katalog.type, s.katalog.vogne], ['damp', 4]);
      await screenshot(page, 'katalog-ipad');
      await trykPaaTern(page, f, 25, 19);
      s = await tilstand(page);
      assert.equal(s.alleTog.length, 1);
      assert.deepEqual([s.alleTog[0].type, s.alleTog[0].vogne, s.alleTog[0].punkter.length], ['damp', 4, 5]);

      // Et hurtigtog med to vogne på den anden side af ringen.
      await trykPaaKnap(page, f, 'tog-hurtig');
      await trykPaaKnap(page, f, 'faerre');
      await trykPaaKnap(page, f, 'faerre');
      await trykPaaTern(page, f, 29, 23);
      // Og et cirkustog. Oven i et andet tog kan det ikke sættes.
      await trykPaaKnap(page, f, 'tog-cirkus');
      await trykPaaTern(page, f, 21, 22);
      s = await tilstand(page);
      assert.deepEqual(
        s.alleTog.map((t) => [t.type, t.vogne]),
        [['damp', 4], ['hurtig', 2], ['cirkus', 2]],
      );
      const foer = s.alleTog.length;
      const [p] = s.alleTog[0].punkter;
      const v = await page.evaluate(([x, y]) => window.tog.sted(x, y), [p.x, p.y]);
      await trykPaaKnap(page, f, 'tog'); // kataloget væk
      await trykPaaKnap(page, f, 'tog');
      await f.tryk(v.x, v.y - 10);
      await page.waitForTimeout(200);
      assert.equal((await tilstand(page)).alleTog.length, foer, 'et tryk på et tog fløjter (og sætter ikke et nyt)');
      await f.tryk(v.x, v.y - 10); // kør igen
      await page.waitForTimeout(200);

      // Tiden går: togene kører rundt og venter på hinanden.
      let ventede = false;
      for (let t = 0; t < 30; t += 0.5) {
        await page.evaluate(() => window.tog.spol(0.5));
        s = await tilstand(page);
        assert.equal(s.alleTog.length, 3, 'ingen tog er løftet af');
        const d = mindsteAfstand(s.alleTog);
        assert.ok(d > 0.5, `togene støder ikke sammen (${d.toFixed(2)})`);
        if (d < 1.3) ventede = true;
      }
      assert.ok(ventede, 'et tog kom helt hen bag et andet og ventede');
      await trykPaaKnap(page, f, 'tog'); // kataloget væk til billedet
      await screenshot(page, 'flere-tog-ipad');

      // Viskelæderet: et tryk på et tog løfter det af, sporet bliver.
      await trykPaaKnap(page, f, 'visk');
      s = await tilstand(page);
      const spor = s.spor.length;
      const m = s.alleTog[2].punkter[1];
      const w = await page.evaluate(([x, y]) => window.tog.sted(x, y), [m.x, m.y]);
      await f.tryk(w.x, w.y - 10);
      await page.waitForTimeout(300);
      s = await tilstand(page);
      assert.equal(s.alleTog.length, 2, 'toget er løftet af');
      assert.equal(s.spor.length, spor, 'sporet er der endnu');

      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('kataloget passer på en telefon', async () => {
    const { context, page, errors } = await spillet('telefon');
    try {
      const f = await fingre(page);
      await trykPaaKnap(page, f, 'tog');
      const vp = page.viewportSize();
      for (const navn of ['tog-damp', 'tog-tank', 'flere', 'faerre', 'tog']) {
        const b = await page.locator(`[data-knap="${navn}"]`).boundingBox();
        assert.ok(b && b.width >= 64 && b.height >= 64, `${navn} er mindst 64 punkter`);
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height, `${navn} er på skærmen`);
      }
      await screenshot(page, 'katalog-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
