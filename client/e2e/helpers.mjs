// Kopieret fra age-of-stjaer @ 5732eca
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Adressen på en kørende vært (docker run -p 8080:8080 ...). */
export const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:8080';

/** iPad i liggende format (først) og en telefon med touch, og en PC med mus. */
export const SIZES = {
  ipad: { ...devices['iPad (gen 7) landscape'] },
  telefon: { ...devices['iPhone 13 landscape'] },
  pc: { ...devices['Desktop Chrome'] },
};

export async function launch() {
  // PW_CHROMIUM peger på en lokal Chromium, hvis Playwrights egen ikke er installeret.
  return chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
}

/**
 * Åbn siden og saml konsolfejl og CSP-brud. Portalen svarer ikke på en lokal adresse, og det er i orden.
 * Som standard kun prøvekortet fra fase 2 (uden banevalg), som kameraets tests bruger. Spillets tests giver selv en sti.
 */
export async function open(browser, size, sti = '/?kort=proeve', foer = async () => {}) {
  const context = await browser.newContext(SIZES[size]);
  // Portalen findes ikke på testens vært. Afvis kaldene med det samme, så siden ikke venter på dem (load-hændelsen
  // venter på portalens script), og testene ikke afhænger af, om portalen kan nås fra CI.
  // Portalen ligger på samme domæne som spillet og hentes med sti fra roden (/sdk/stjaer.js, /api/v1/...).
  await context.route((u) => u.origin === new URL(BASE_URL).origin && /^\/(sdk|api)\//.test(u.pathname), (r) => r.abort());
  // Under /spil/tog/ hentes den fælles top fra /spil/shared/ (mini-games på portalens domæne). Her svarer spillets egen kopi.
  await context.route((u) => u.origin === new URL(BASE_URL).origin && u.pathname.startsWith('/spil/shared/'), (r) => {
    const fil = new URL(r.request().url()).pathname.slice('/spil/shared/'.length);
    if (!/^stjaer-[a-z]+\.(js|css)$/.test(fil)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ path: fileURLToPath(new URL(`../public/shared/${fil}`, import.meta.url)) });
  });
  // En test kan lytte med på det, siden henter, før den åbnes.
  await foer(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // Portalens SDK og /api/v1/mig afviser localhost. Det er forventet og ikke en fejl i spillet.
    if (/Failed to load resource/.test(text)) return;
    errors.push(text);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP-brud: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  await page.goto(BASE_URL + sti);
  return { context, page, errors };
}

export async function screenshot(page, name) {
  const dir = process.env.SCREENSHOT_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

/**
 * Rigtige berøringer med flere fingre gennem Chrome DevTools (Playwright kan selv kun lave et enkelt tryk).
 * Punkter er i CSS-pixel på siden.
 */
export async function fingre(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, punkter) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkter.map(([x, y], id) => ({ x, y, id })) });
  return {
    /** Bevæg fingrene fra `fra` til `til` i `skridt` små ryk, som en rigtig finger (ca. 60 billeder i sekundet). */
    async bevaeg(fra, til, skridt = 12) {
      await send('touchStart', fra);
      for (let i = 1; i <= skridt; i++) {
        const t = i / skridt;
        await send('touchMove', fra.map(([x, y], k) => [x + (til[k][0] - x) * t, y + (til[k][1] - y) * t]));
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(150); // hold stille, så kortet ikke glider videre
      await send('touchEnd', []);
    },
    async tryk(x, y) {
      await send('touchStart', [[x, y]]);
      await page.waitForTimeout(40);
      await send('touchEnd', []);
    },
  };
}

export async function status(page) {
  return page.evaluate(() => window.tog.status());
}

/** Spillets tilstand (se window.tog i main.ts). */
export const spilNu = (page) => page.evaluate(() => window.tog.spil());

/** Et tern og en knap som punkter på siden, og et tryk med en finger på dem. */
export const ternPunkt = (page, kol, raek) => page.evaluate(([k, r]) => window.tog.tern(k, r), [kol, raek]);
/** Knapperne, der ligger i en skuffe i værktøjslinjen (ui/vaerktoejslinje.ts), og knappen, der åbner skuffen. */
const SKUFFE = {
  spor: 'byg',
  vej: 'byg',
  station: 'byg',
  skov: 'landskab',
  vand: 'landskab',
  bjerg: 'landskab',
  graes: 'landskab',
  'pensel-1': 'landskab',
  'pensel-2': 'landskab',
  'pensel-3': 'landskab',
};
export async function trykPaaKnap(page, f, navn) {
  // CI-maskinen kan være meget langsom, så vent på knappen i stedet for at kræve den med det samme
  const knap = page.locator(`[data-knap="${navn}"]`);
  // Ligger knappen i en lukket skuffe, åbnes skuffen først.
  if (SKUFFE[navn] && !(await knap.isVisible())) await trykPaaKnap(page, f, SKUFFE[navn]);
  await knap.waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  const b = await knap.boundingBox();
  if (!b) throw new Error(`knappen ${navn} kan ikke ses`);
  await f.tryk(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(200);
}
export async function trykPaaTern(page, f, kol, raek) {
  const p = await ternPunkt(page, kol, raek);
  await f.tryk(p.x, p.y);
  await page.waitForTimeout(200);
}

/**
 * Træk én finger gennem punkterne (CSS-pixel på siden) i ryk, og slip. Spillet finder selv alle tern mellem to
 * ryk (ternPaaVejen), så ryk på 40 punkter er nok, og testen bliver hurtigere på en maskine uden grafikkort.
 */
export async function stroeg(page, punkter, pxPrRyk = 40) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
  await send('touchStart', punkter[0]);
  for (let i = 1; i < punkter.length; i++) {
    const [ax, ay] = punkter[i - 1];
    const [bx, by] = punkter[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / pxPrRyk));
    for (let j = 1; j <= n; j++) {
      await send('touchMove', [ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n]);
      await page.waitForTimeout(8);
    }
  }
  await page.waitForTimeout(60);
  await send('touchEnd', null);
  await page.waitForTimeout(100);
}

/**
 * Læg spor som rigtige streger: hvert stykke mellem to punkter (CSS-pixel på siden) er én streg med fingeren, og
 * hammeren bygger den. Næste streg starter, hvor den forrige sluttede, så et hjørne bliver et sving.
 */
export async function byg(page, punkter) {
  const f = await fingre(page);
  for (let i = 1; i < punkter.length; i++) {
    await stroeg(page, [punkter[i - 1], punkter[i]]);
    await trykPaaKnap(page, f, 'hammer');
  }
}
