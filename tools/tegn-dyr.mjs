#!/usr/bin/env node
/**
 * Tegner dyrenes billedark til client/public/dyr/ ud fra 3D-figurerne i tools/dyr/modeller.mjs.
 *
 *   node tools/tegn-dyr.mjs              tegner alle dyr (tager 10-20 minutter)
 *   node tools/tegn-dyr.mjs ko gris      kun de nævnte (målene for resten bliver stående)
 *   node tools/tegn-dyr.mjs --kladde ko  hurtig kladde som PNG i tools/dyr/ud/ (til at se på, mens man former)
 *
 * For hvert dyr skrives:
 *   <art>.webp          48 rammer: 16 retninger med hovedet til højre, så 16 lige frem, så 16 til venstre
 *   <art>-skygge.webp   16 rammer: skyggen på jorden i de 16 retninger (halv størrelse)
 *   ikon-<art>.webp     billedet til kataloget
 * Arkenes sider er potenser af 2, så grafikkortet kan lave mindre kopier (mipmaps), og de ikke flimrer langt ude.
 * Målene skrives i client/src/render/dyrMaal.json. Billederne ligger i repoet, så hverken spillet eller CI skal
 * tegne dem. WebP-filerne laves af den Chromium, browsertesten bruger (playwright i client/), ingen nye pakker.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { MODELLER, STR } from './dyr/modeller.mjs';
import { png } from './dyr/png.mjs';
import { tegnFigur, tegnSkygge } from './dyr/render.mjs';

const HER = dirname(fileURLToPath(import.meta.url));
const UD = join(HER, '..', 'client', 'public', 'dyr');
const MAAL = join(HER, '..', 'client', 'src', 'render', 'dyrMaal.json');

/** Antal retninger kroppen tegnes i, og hvor langt hovedet drejer (grader) i de tre grupper af rammer. */
const RETNINGER = 16;
const HOVED = [-55, 0, 55];
/**
 * Højst så mange punkter i billedet pr. punkt i spillets verden. Spillet viser 2 ved almindelig zoom på en skærm med
 * retina og 4 helt tæt på. 3 holder arkene små nok til, at en iPad kan have alle dyr fremme på én gang.
 */
const MAKS_SKALA = 3;
/** Et ark er højst 2048 x 2048. De største dinosaurer tegnes derfor lidt grovere end de små dyr. */
const MAKS_SIDE = 2048;
const MAKS_AREAL = 2048 * 2048;
const IKON = 192;


if (!isMainThread) {
  parentPort.on('message', (o) => {
    const fig = MODELLER[o.art](o.drej);
    const rgba = o.skygge ? tegnSkygge(fig, o) : tegnFigur(fig, o);
    parentPort.postMessage({ id: o.id, rgba }, [rgba.buffer]);
  });
} else {
  const arg = process.argv.slice(2);
  const kladde = arg.includes('--kladde');
  const arter = arg.filter((a) => !a.startsWith('--'));
  for (const a of arter) if (!MODELLER[a]) throw new Error(`Ukendt dyr: ${a}`);
  const valgte = arter.length ? arter : Object.keys(MODELLER);
  const start = Date.now();

  // Arbejdere tegner rammerne ved siden af hinanden.
  const arbejdere = Array.from({ length: availableParallelism() }, () => new Worker(new URL(import.meta.url)));
  const venter = new Map();
  let naeste = 0;
  const koe = [];
  const ledige = [...arbejdere];
  const giv = () => {
    while (ledige.length && koe.length) {
      const a = ledige.pop();
      a.postMessage(koe.shift());
    }
  };
  for (const a of arbejdere) {
    a.on('message', (m) => {
      venter.get(m.id)(m.rgba);
      venter.delete(m.id);
      ledige.push(a);
      giv();
    });
    a.on('error', (e) => {
      throw e;
    });
  }
  const tegn = (o) =>
    new Promise((svar) => {
      const id = naeste++;
      venter.set(id, svar);
      koe.push({ ...o, id });
      giv();
    });

  /** Feltet med noget i (alfa over 2) i et billede: [x0, y0, x1, y1] eller null. */
  const felt = (p, w, h) => {
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (p[(y * w + x) * 4 + 3] > 2) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    return x1 < 0 ? null : [x0, y0, x1, y1];
  };

  /**
   * Find det felt (i enheder om foden), der rummer dyret i alle retninger, med en hurtig, grov tegning.
   * Svaret er [venstre, op, højre, ned] målt fra foden.
   */
  async function omrids(art, skygge) {
    const s = 1.5;
    const side = 400;
    const maal = { skala: s, w: side, h: side, ax: side / 2, ay: side * 0.7, fin: 1 };
    const billeder = await Promise.all(
      (skygge ? [0] : HOVED).flatMap((drej) =>
        [...Array(RETNINGER).keys()].map((r) => tegn({ art, drej, skygge, vinkel: (r / RETNINGER) * Math.PI * 2, ...maal })),
      ),
    );
    const f = [1e9, 1e9, -1e9, -1e9];
    for (const p of billeder) {
      const b = felt(p, side, side);
      if (!b) continue;
      if (b[0] === 0 || b[1] === 0 || b[2] === side - 1 || b[3] === side - 1) throw new Error(`${art} er større end lærredet`);
      f[0] = Math.min(f[0], b[0]);
      f[1] = Math.min(f[1], b[1]);
      f[2] = Math.max(f[2], b[2] + 1);
      f[3] = Math.max(f[3], b[3] + 1);
    }
    // En enhed luft om, så kanten ikke klippes.
    return [maal.ax - f[0] + 1.5, maal.ay - f[1] + 1.5, f[2] - maal.ax + 1.5, f[3] - maal.ay + 1.5].map((v) => v / s);
  }

  /** Saml rammer i et ark med `kol` kolonner og siderne W x H. */
  function saml(rammer, w, h, kol, W, H) {
    const ark = new Uint8ClampedArray(W * H * 4);
    rammer.forEach((p, i) => {
      const x = (i % kol) * w;
      const y = Math.floor(i / kol) * h;
      for (let r = 0; r < h; r++) ark.set(p.subarray(r * w * 4, (r + 1) * w * 4), ((y + r) * W + x) * 4);
    });
    return { ark, W, H };
  }

  /**
   * Den største skala (højst `maks`), hvor `antal` rammer på bw x bh enheder kan ligge i et ark med sider, der er
   * potenser af 2 (højst MAKS_SIDE). Hellere et halvt så stort ark end de sidste 15 % skarphed.
   */
  function opstilling(antal, bw, bh, maks) {
    const passer = (s, areal) => {
      const w = Math.floor(bw * s);
      const h = Math.floor(bh * s);
      for (let W = MAKS_SIDE; W >= 64; W /= 2) {
        const H = areal / W;
        if (H > MAKS_SIDE || H < 32) continue;
        const kol = Math.floor(W / w);
        if (kol >= 1 && Math.ceil(antal / kol) * h <= H) return { skala: s, w, h, kol, W, H };
      }
      return null;
    };
    for (let areal = 2 ** 14; areal <= MAKS_SIDE * MAKS_SIDE; areal *= 2) {
      const sidste = areal >= MAKS_AREAL;
      for (let s = maks; s >= (sidste ? 0.5 : maks * 0.85) - 1e-9; s -= 0.05) {
        const o = passer(Math.round(s * 20) / 20, areal);
        if (o) return o;
      }
      if (sidste) break;
    }
    throw new Error('Rammerne kan ikke være i et ark');
  }

  async function arkAf(art, skygge, maksSkala, fin) {
    // Figurens enheder gange STR er punkter i spillets verden.
    const [l, o, r, n] = (await omrids(art, skygge)).map((v) => v * STR[art]);
    const antal = (skygge ? 1 : HOVED.length) * RETNINGER;
    const { skala, w, h, kol, W, H } = opstilling(antal, l + r, o + n, maksSkala);
    const maal = { skala, w, h, ax: Math.round(l * skala), ay: Math.round(o * skala), kol };
    const rammer = await Promise.all(
      (skygge ? [0] : HOVED).flatMap((drej) =>
        [...Array(RETNINGER).keys()].map((ret) => tegn({ art, drej, skygge, vinkel: (ret / RETNINGER) * Math.PI * 2, fin, ...maal, skala: skala * STR[art] })),
      ),
    );
    return { maal, ...saml(rammer, w, h, kol, W, H) };
  }

  /** Dyret set skråt forfra, klippet til og sat midt i et kvadrat. */
  async function ikonAf(art) {
    const s = 6;
    const side = 190 * s;
    const p = await tegn({ art, drej: -25, vinkel: (1.5 / RETNINGER) * Math.PI * 2, skala: s, w: side, h: side, ax: side / 2, ay: side * 0.7, fin: 2 });
    const [x0, y0, x1, y1] = felt(p, side, side);
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const k = Math.max(w, h);
    const ud = new Uint8ClampedArray(k * k * 4);
    const dx = Math.floor((k - w) / 2);
    const dy = Math.floor((k - h) / 2);
    for (let y = 0; y < h; y++) ud.set(p.subarray(((y + y0) * side + x0) * 4, ((y + y0) * side + x0 + w) * 4), ((y + dy) * k + dx) * 4);
    return { ark: ud, W: k, H: k };
  }

  if (kladde) {
    mkdirSync(join(HER, 'dyr', 'ud'), { recursive: true });
    for (const art of valgte) {
      const s = 4;
      const side = 150 * s;
      const rammer = await Promise.all(
        [[0, 1], [0, 3], [-55, 6], [55, 10], [0, 13]].map(([drej, r]) =>
          tegn({ art, drej, vinkel: (r / RETNINGER) * Math.PI * 2, skala: s, w: side, h: side, ax: side / 2, ay: side * 0.75, fin: 1 }),
        ),
      );
      const { ark, W, H } = saml(rammer, side, side, 5, side * 5, side);
      writeFileSync(join(HER, 'dyr', 'ud', `${art}.png`), png(ark, W, H));
      console.log(art);
    }
    for (const a of arbejdere) a.terminate();
  } else {
    const fin = arg.includes('--hurtig') ? 2 : 3;
    const { chromium } = createRequire(join(HER, '..', 'client', 'package.json'))('playwright');
    // PW_CHROMIUM peger på en lokal Chromium, hvis Playwrights egen ikke er installeret (som i browsertesten).
    const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
    const side = await browser.newPage();
    /** PNG til WebP (og en mindre størrelse, hvis `til` er sat) i browseren. */
    const webp = async (b, til, kvalitet) => {
      const data = await side.evaluate(
        async ({ src, til, kvalitet }) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = til ?? img.width;
          c.height = til ?? img.height;
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL('image/webp', kvalitet);
        },
        { src: `data:image/png;base64,${b.toString('base64')}`, til, kvalitet },
      );
      return Buffer.from(data.split(',')[1], 'base64');
    };
    mkdirSync(UD, { recursive: true });
    const maal = existsSync(MAAL) ? JSON.parse(readFileSync(MAAL, 'utf8')) : {};
    for (const art of valgte) {
      const [figur, skygge, ikon] = await Promise.all([arkAf(art, false, MAKS_SKALA, fin), arkAf(art, true, MAKS_SKALA / 2, 1), ikonAf(art)]);
      const filer = [
        [`${art}.webp`, await webp(png(figur.ark, figur.W, figur.H), null, 0.9)],
        [`${art}-skygge.webp`, await webp(png(skygge.ark, skygge.W, skygge.H), null, 0.8)],
        [`ikon-${art}.webp`, await webp(png(ikon.ark, ikon.W, ikon.H), IKON, 0.92)],
      ];
      for (const [navn, data] of filer) writeFileSync(join(UD, navn), data);
      maal[art] = { ...figur.maal, skygge: skygge.maal };
      console.log(`${art}: ${figur.W} x ${figur.H} + ${skygge.W} x ${skygge.H} i skala ${figur.maal.skala}, ${filer.map(([, d]) => `${(d.length / 1024).toFixed(0)} KB`).join(' + ')}`);
    }
    await browser.close();
    for (const a of arbejdere) a.terminate();
    // Samme rækkefølge hver gang, så filen kun ændrer sig, når målene gør.
    const ordnet = Object.fromEntries(Object.keys(MODELLER).filter((a) => maal[a]).map((a) => [a, maal[a]]));
    writeFileSync(MAAL, JSON.stringify(ordnet, null, 2) + '\n');
  }
  console.log(`${((Date.now() - start) / 1000).toFixed(0)} s`);
}
