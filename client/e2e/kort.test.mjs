// Kopieret fra age-of-stjaer @ 5732eca
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fingre, launch, open, screenshot, status } from './helpers.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** Åbn spillet og vent, til kortet er tegnet. */
async function kort(size) {
  const s = await open(browser, size);
  await s.page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  const box = await s.page.locator('#game canvas').boundingBox();
  return { ...s, midt: [box.x + box.width / 2, box.y + box.height / 2], box };
}

async function sideZoom(page) {
  return page.evaluate(() => window.visualViewport?.scale ?? 1);
}

describe('kortet på iPad med fingre', () => {
  it('er 48 x 48 tern i retina-opløsning og starter midt på kortet', async () => {
    const { context, page, errors } = await kort('ipad');
    try {
      const s = await status(page);
      assert.equal(s.bidder, 9, '48 x 48 tern i 9 bidder på 16 x 16');
      assert.equal(s.zoom, 1);
      await page.evaluate(() => window.tog.zoom(2));
      await page.waitForTimeout(100);
      assert.ok((await status(page)).synligeBidder < s.bidder, 'kun det synlige tegnes, når der er zoomet ind');
      await page.evaluate(() => window.tog.zoom(1));
      const lærred = await page.evaluate(() => {
        const c = document.querySelector('#game canvas');
        return { w: c.width, css: c.getBoundingClientRect().width };
      });
      assert.equal(lærred.w, Math.round(lærred.css * 2), 'lærredet tegnes i dobbelt opløsning på en retina-iPad');
      await screenshot(page, 'kort-ipad-start');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('træk med én finger flytter kortet, og kortet følger fingeren', async () => {
    const { context, page, midt, errors } = await kort('ipad');
    try {
      const f = await fingre(page);
      const før = await status(page);
      await f.bevaeg([[midt[0], midt[1]]], [[midt[0] - 200, midt[1] - 120]]);
      const efter = await status(page);
      assert.equal(efter.zoom, før.zoom, 'zoom er uændret');
      assert.ok(Math.abs(efter.x - før.x - 200) < 3, `kortet flyttede sig 200 punkter til venstre: ${efter.x - før.x}`);
      assert.ok(Math.abs(efter.y - før.y - 120) < 3, `og 120 op: ${efter.y - før.y}`);
      assert.equal(await sideZoom(page), 1);
      assert.equal(await page.evaluate(() => document.body.dataset.tern), undefined, 'et træk er ikke et tryk');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('kortet følger fingeren, også når den glider op under den fælles top', async () => {
    const { context, page, midt, box, errors } = await kort('ipad');
    try {
      const f = await fingre(page);
      const før = await status(page);
      // Toppen ligger oven på kortet, og kun dens to knapper fanger tryk: midt i toppen er det stadig kortet.
      await f.bevaeg([[midt[0], box.y + 135]], [[midt[0], box.y + 5]]);
      const efter = await status(page);
      assert.ok(Math.abs(efter.y - før.y - 130) < 3, `kortet fulgte med hele vejen: ${efter.y - før.y}`);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('knib med to fingre zoomer kortet, ikke siden', async () => {
    const { context, page, midt, errors } = await kort('ipad');
    try {
      const f = await fingre(page);
      const [x, y] = midt;
      await f.bevaeg([[x - 50, y], [x + 50, y]], [[x - 150, y], [x + 150, y]]);
      const ind = await status(page);
      assert.ok(Math.abs(ind.zoom - 2) < 0.05, `zoomet ind til 2: ${ind.zoom}`);
      await screenshot(page, 'kort-ipad-zoom-ind');

      await f.bevaeg([[x - 300, y], [x + 300, y]], [[x - 10, y], [x + 10, y]]);
      const ud = await status(page);
      assert.ok(Math.abs(ud.zoom - ud.minZoom) < 0.001 && ud.minZoom <= 0.2, `zoomet helt ud: ${ud.zoom}`);
      assert.ok(ud.heleKortet, 'hele kortet kan ses, med alle fire hjørner');
      assert.equal(ud.synligeBidder, 9);
      await screenshot(page, 'kort-ipad-zoom-ud');
      assert.equal(await sideZoom(page), 1, 'Safari må ikke zoome siden');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('et tryk markerer ternet, og et dobbelttryk zoomer ikke siden', async () => {
    const { context, page, midt, errors } = await kort('ipad');
    try {
      const f = await fingre(page);
      await f.tryk(midt[0], midt[1]);
      await page.waitForFunction(() => document.body.dataset.tern);
      const [kol, raek] = (await page.evaluate(() => document.body.dataset.tern)).split(',').map(Number);
      // Skærmens midte er midt på kortet (23,5, 23,5), altså i et af de fire midterste tern.
      assert.ok([23, 24].includes(kol) && [23, 24].includes(raek), `trykket ramte ${kol},${raek}`);
      await f.tryk(midt[0], midt[1]);
      await page.waitForTimeout(300);
      assert.equal(await sideZoom(page), 1);
      assert.equal((await status(page)).zoom, 1);
      await screenshot(page, 'kort-ipad-tryk');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  it('kører flydende med hele kortet i syne', async () => {
    const { context, page, midt } = await kort('ipad');
    try {
      await page.evaluate(() => window.tog.zoom(0.01)); // helt ud
      const f = await fingre(page);
      // Frem og tilbage, så hele kortet stadig er i syne bagefter.
      const a = [[midt[0] - 100, midt[1]]];
      const b = [[midt[0] + 100, midt[1] + 50]];
      for (let i = 0; i < 2; i++) {
        await f.bevaeg(a, b, 20);
        await f.bevaeg(b, a, 20);
      }
      const s = await status(page);
      assert.equal(s.synligeBidder, 9);
      assert.ok(s.heleKortet);
      // Testmaskinen tegner uden grafikkort, så billeder pr. sekund siger intet her.
      // Det, der måles, er spillets egen tid pr. billede, som skal være et godt stykke under de 16,7 ms, et billede må tage.
      console.log(`tid pr. billede med alle 2304 tern: ${s.msPrBillede.toFixed(2)} ms (${s.fps.toFixed(0)} fps uden grafikkort)`);
      assert.ok(s.msPrBillede < 12, `for langsom: ${s.msPrBillede} ms pr. billede`);
    } finally {
      await context.close();
    }
  });
});

describe('kortet på PC med mus', () => {
  it('trækker med musen og zoomer med hjulet', async () => {
    const { context, page, midt, errors } = await kort('pc');
    try {
      const før = await status(page);
      await page.mouse.move(midt[0], midt[1]);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) await page.mouse.move(midt[0] + i * 15, midt[1] + i * 5);
      await page.waitForTimeout(150);
      await page.mouse.up();
      const flyttet = await status(page);
      assert.ok(Math.abs(flyttet.x - (før.x - 150)) < 3, `musen trak kortet: ${flyttet.x - før.x}`);

      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(200);
      const zoomet = await status(page);
      assert.ok(zoomet.zoom > 1.2, `hjulet zoomede ind: ${zoomet.zoom}`);
      await page.mouse.click(midt[0], midt[1], { button: 'right' });
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => document.body.dataset.tern), undefined, 'højreklik gør intet');
      await page.mouse.click(midt[0], midt[1]);
      await page.waitForFunction(() => document.body.dataset.tern);
      await screenshot(page, 'kort-pc');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});

describe('kortet på telefon', () => {
  it('kan trækkes', async () => {
    const { context, page, midt, errors } = await kort('telefon');
    try {
      const f = await fingre(page);
      const før = await status(page);
      await f.bevaeg([[midt[0], midt[1]]], [[midt[0] + 100, midt[1]]]);
      assert.ok((await status(page)).x < før.x - 90);
      await screenshot(page, 'kort-telefon');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
