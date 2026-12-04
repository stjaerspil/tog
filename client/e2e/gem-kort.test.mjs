// Gem kortet, mine kort og send til Borgmesteren: tre punkter i den fælles burgermenu (ui/kortmappe.ts).
// Portalen er falsk (e2e/falsk-portal.mjs), men svarer som den rigtige (docs/portal-api.md).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { byg, fingre, launch, open, screenshot } from './helpers.mjs';
import { BARN, falskPortal, MARTIN } from './falsk-portal.mjs';

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** Spillet ligger under /spil/tog/ på portalens domæne (værten startes med PathBase=/spil/tog). */
const STI = '/spil/tog/';

const klar = (page) => page.waitForFunction(() => document.body.dataset.spil === '1' && window.tog?.spil(), null, { timeout: 30000 });
const mappe = (page) => page.evaluate(() => window.tog.mappe());
const sporNu = async (page) => (await page.evaluate(() => window.tog.spil())).spor.length;
const ternPaaSiden = (page, sti) => page.evaluate((sti) => sti.map(([k, r]) => window.tog.tern(k, r)).map((p) => [p.x, p.y]), sti);

async function start(size, portal) {
  const s = await open(browser, size, STI, portal.installer);
  await klar(s.page);
  await s.page.waitForSelector('.st-top[data-klar]', { timeout: 15000 });
  return { ...s, f: await fingre(s.page) };
}

async function midtPaa(page, sel) {
  const l = page.locator(sel).first();
  await l.waitFor({ state: 'visible', timeout: 10000 });
  // På en telefon på langs ruller burgermenuen.
  await l.scrollIntoViewIfNeeded();
  const b = await l.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}

/** Et punkt i burgermenuen. */
async function menu(page, f, id) {
  await f.tryk(...(await midtPaa(page, '.st-top [data-testid="menu"]')));
  await f.tryk(...(await midtPaa(page, `.st-panel [data-testid="punkt-${id}"]`)));
  // Mappen er klar, når den har hentet status på de sendte kort fra portalen.
  if (id === 'mine-kort') await page.waitForSelector('.mappe[data-klar]', { timeout: 10000 });
}

/** Et punkt, der genindlæser siden (login eller et andet kort). */
async function medGenindlaesning(page, goer) {
  await Promise.all([page.waitForEvent('load', { timeout: 30000 }), goer()]);
  await klar(page);
}

const vent = (page, ms = 300) => page.waitForTimeout(ms);

async function storeKnapper(page) {
  for (const k of await page.locator('.mappe button:visible').all()) {
    const b = await k.boundingBox();
    assert.ok(b.width >= 64 && b.height >= 64, `${await k.getAttribute('data-knap')}: ${b.width} x ${b.height}`);
  }
  assert.equal((await page.locator('.mappe').innerText()).replace(/[\s\p{Extended_Pictographic}️⃣]/gu, ''), '', 'ingen tekst i mappen');
}

describe('send kortet til Borgmesteren', () => {
  it('et barn uden login sender sit kort: login, og kortet venter hos Borgmesteren, som kan spille det', async () => {
    const portal = falskPortal();
    const { context, page, errors, f } = await start('ipad', portal);
    try {
      await byg(page, await ternPaaSiden(page, [[20, 22], [26, 22]]));
      assert.equal(await sporNu(page), 7);
      assert.equal(await page.locator('.st-panel [data-testid="punkt-send-kort"]').count(), 1, 'send ligger i burgermenuen');
      assert.equal(await page.locator('.vaerktoej [data-knap*="kort"]').count(), 0, 'ikke i værktøjslinjen');

      // Send uden login: portalens login, tilbage til spillet, og kortet sendes af sig selv.
      await medGenindlaesning(page, () => menu(page, f, 'send-kort'));
      await page.waitForFunction(() => window.tog.mappe().sidste === 'sendt', null, { timeout: 20000 });
      assert.equal(portal.logIndKald, 1);
      assert.deepEqual(portal.tilbage, [STI], 'login sender barnet tilbage til spillets sti');
      assert.deepEqual([...new Set(portal.spilnavne)], ['tog'], 'portalen får spillets navn med i hvert kald');
      assert.equal(portal.indhold.length, 1, 'kortet er sendt til portalen');
      const i = portal.indhold[0];
      assert.equal(i.type, 'kort');
      assert.equal(i.status, 'pending');
      assert.equal(i.title, 'Enhjørnings kort: 7 spor');
      assert.equal(i.data.version, 1);
      assert.equal(i.data.dele.spor.tern.length, 7);
      assert.ok(i.preview.startsWith('data:image/png;base64,'));
      assert.ok(Buffer.from(i.preview.split(',')[1], 'base64').length < 200 * 1024, 'billedet er under 200 KB');
      assert.ok(JSON.stringify(i.data).length < 1024 * 1024, 'kortet er under 1 MB');
      // Gæstens kort er nu barnets kort, og det ligger i mappen.
      assert.equal(await sporNu(page), 7);
      assert.equal((await mappe(page)).mine, 1);
      await page.locator('.kort-hilsen').waitFor({ state: 'visible', timeout: 5000 });
      await screenshot(page, 'send-hilsen-ipad');

      // Samme kort sendes ikke to gange.
      await vent(page, 2800);
      await menu(page, f, 'send-kort');
      await page.waitForFunction(() => window.tog.mappe().sidste === 'alleredeSendt', null, { timeout: 10000 });
      assert.equal(portal.indhold.length, 1);

      // I mappen har kortet et timeglas, og når Borgmesteren har godkendt det, et flueben.
      await menu(page, f, 'mine-kort');
      await page.waitForSelector('.mappe-maerke[data-status="pending"]', { timeout: 10000 });
      await storeKnapper(page);
      await screenshot(page, 'mine-kort-sendt-ipad');
      await f.tryk(...(await midtPaa(page, '[data-knap="luk-mappe"]')));
      portal.godkend(i.id);
      await menu(page, f, 'mine-kort');
      await page.waitForSelector('.mappe-maerke[data-status="approved"]', { timeout: 10000 });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }

    // Borgmesteren (Martin som admin) ser de indsendte kort i mappen og kan spille på dem.
    portal.spiller = MARTIN;
    portal.admin = true;
    const m = await start('ipad', portal);
    try {
      assert.equal(await sporNu(m.page), 0);
      await menu(m.page, m.f, 'mine-kort');
      await m.page.waitForSelector('.mappe-gitter[data-mappe="indsendte"] .mappe-kort', { timeout: 10000 });
      assert.equal(await m.page.locator('.mappe-gitter[data-mappe="indsendte"] .mappe-hvem').innerText(), BARN.avatarEmoji);
      await m.page.waitForFunction(() => [...document.querySelectorAll('.mappe-gitter[data-mappe="indsendte"] img')].every((i) => i.complete && i.naturalWidth > 0));
      await storeKnapper(m.page);
      await screenshot(m.page, 'borgmester-indsendte-ipad');
      await medGenindlaesning(m.page, async () => m.f.tryk(...(await midtPaa(m.page, '[data-knap="hent-indsendt"]'))));
      assert.equal(await sporNu(m.page), 7, 'barnets kort er nu på Martins skærm');
      await screenshot(m.page, 'borgmester-spiller-kortet-ipad');
      assert.deepEqual(m.errors, []);
    } finally {
      await m.context.close();
    }
  });
});

describe('mine kort', () => {
  for (const size of ['ipad', 'telefon']) {
    it(`et barn med login gemmer, får et tomt kort, henter det gemte igen og smider det ud (${size})`, async () => {
      const portal = falskPortal({ spiller: BARN });
      const { context, page, errors, f } = await start(size, portal);
      try {
        await byg(page, await ternPaaSiden(page, [[20, 22], [26, 22]]));
        await menu(page, f, 'gem-kort');
        await page.waitForFunction(() => window.tog.mappe().sidste === 'gemt', null, { timeout: 10000 });
        assert.equal((await mappe(page)).mine, 1);
        assert.equal(portal.indhold.length, 0, 'gem sender intet til portalen');
        await screenshot(page, `gemt-hilsen-${size}`);
        // Samme kort to gange giver ikke to kort.
        await vent(page, 2800);
        await menu(page, f, 'gem-kort');
        await vent(page);
        assert.equal((await mappe(page)).mine, 1);

        // Plusset: et tomt kort. Det gemte ligger stadig i mappen.
        await menu(page, f, 'mine-kort');
        await page.waitForSelector('.mappe [data-kort]', { timeout: 10000 });
        await storeKnapper(page);
        await screenshot(page, `mine-kort-${size}`);
        await medGenindlaesning(page, async () => f.tryk(...(await midtPaa(page, '[data-knap="nyt-kort"]'))));
        assert.equal(await sporNu(page), 0);
        assert.equal((await mappe(page)).mine, 1);

        // Et tryk på kortet: det spilles på igen.
        await menu(page, f, 'mine-kort');
        await medGenindlaesning(page, async () => f.tryk(...(await midtPaa(page, '[data-knap="hent-kort"]'))));
        assert.equal(await sporNu(page), 7);
        assert.equal((await mappe(page)).mine, 1, 'det tomme kort blev ikke gemt');

        // Skraldespanden: første tryk gør den rød, andet tryk (inden for fem sekunder) smider kortet ud.
        await menu(page, f, 'mine-kort');
        const slet = await midtPaa(page, '[data-knap="slet-kort"]');
        await f.tryk(...slet);
        await page.waitForSelector('[data-knap="slet-kort"][data-klar="1"]', { timeout: 5000 });
        assert.equal((await mappe(page)).mine, 1);
        await f.tryk(...slet);
        await page.waitForFunction(() => window.tog.mappe().mine === 0, null, { timeout: 10000 });
        assert.equal(await sporNu(page), 7, 'kortet, der spilles på, er der stadig');
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  }
});
