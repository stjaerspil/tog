/**
 * Tog: et kort i skoven, hvor børn tegner togbaner med fingeren og kører tog på dem.
 * Opbygningen er som i Age Of Stjær: Phaser tegner kortet (render/), logikken ligger uden grafik i core/.
 */
import Phaser from 'phaser';
import './style.css';
import { NO_PLAYER, startTop, type Mig } from './portal';
import { KortScene, type KortStatus } from './render/KortScene';
import { alleVektorer, hentBilleder } from './render/billedark';
import { SKALA } from './render/tegninger';
import { tileToScreen } from './render/iso';
import { lavTogkort } from './core/kort';
import { browserStore } from './core/profil';
import { punkt } from './core/tog';
import type { TogType } from './core/togtyper';
import { bilPunkt } from './core/trafik';
import { Spil } from './ui/spil';
import { lydspiller } from './ui/lydspiller';
import { musik } from './ui/musik';
import { Lydlandskab } from './ui/lydbillede';
import { KortMappe } from './ui/kortmappe';
import { mineKort } from './core/kortmappe';
import { TOGKORT_BYER } from './core/byer';
import type { Lydkilde } from './core/lydbillede';

// Safari må ikke zoome hele siden (knib eller dobbelttryk) eller vise sin egen menu. Kortet zoomer selv.
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
// Ingen berøring må rulle eller skubbe siden. Kun burgermenuen og mappen med kort må rulle, hvis de er for lange
// (fx på en telefon på langs).
document.addEventListener('touchmove', (e) => (e.target as Element | null)?.closest?.('.mappe-panel, .st-panel') || e.preventDefault(), { passive: false });

/** Er burgermenuen åben? */
let menuAaben = false;

const lager = browserStore();
/** Hvem spiller (svaret fra portalen). */
let migNu: Mig = NO_PLAYER;
/** Gem kortet, mine kort og send til Borgmesteren (punkter i burgermenuen). */
const mappe = new KortMappe(lager, () => ({ kort: scene().kort, byer: TOGKORT_BYER }));

/** Hvem spiller? Sporet gemmes pr. profil. Uden svar fra portalen spilles der som gæst. */
/** Svaret på, hvem der spiller: med det samme, eller senere, hvis den fælles top kom frem efter ventetiden. */
function migKendt(mig: Mig): void {
  migNu = mig;
  document.body.dataset.player = mig.player?.id ?? '';
  // Musikken er et punkt i burgermenuen, under lyden.
  musik.lavPunkt();
  // Gem, mine kort og send til Borgmesteren ligger under musikken.
  mappe.start(mig);
  // Svarede portalen først efter ventetiden, startes spillet igen med profilens eget spor.
  if (spil && spil.spiller !== (mig.player?.id ?? null)) startSpil();
}
const migKlar = startTop([], migKendt).then(migKendt);
// Toget holder stille, mens burgermenuen er åben.
window.addEventListener('stjaer:menu', (e) => {
  menuAaben = !!(e as CustomEvent<{ aaben?: boolean }>).detail?.aaben;
  if (spil) spil.pause = menuAaben;
});

/** Vent højst et par sekunder på portalen, så sporet hentes fra den rigtige profil. */
const venterPaaMig = () => Promise.race([migKlar, new Promise<void>((ok) => window.setTimeout(ok, 4000))]);

/** ?kort=proeve viser kun kortet med markøren (kameraets browsertests). */
const params = new URLSearchParams(location.search);
const kunKort = params.get('kort') === 'proeve';

/** Lærredet tegnes i skærmens rigtige opløsning (retina), men højst 2x, så en iPad ikke skal tegne for mange pixel. */
const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
const parent = document.getElementById('game')!;
const stoerrelse = () => ({
  w: Math.max(1, Math.round(parent.clientWidth * dpr)),
  h: Math.max(1, Math.round(parent.clientHeight * dpr)),
});
const start = stoerrelse();

// Skovens tegninger gøres klar, før kortet tegnes første gang.
const billeder = await hentBilleder(alleVektorer(), SKALA);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent,
  width: start.w,
  height: start.h,
  backgroundColor: '#2f7a22',
  banner: false,
  disableContextMenu: true,
  audio: { noAudio: true },
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  // Fingre og mus læses af KortScene direkte fra lærredet (pointer-hændelser med capture).
  input: { mouse: false, touch: false, keyboard: false, gamepad: false },
  render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
  callbacks: {
    preBoot: (g) => {
      g.registry.set('dpr', dpr);
      g.registry.set('billeder', billeder);
      g.registry.set('landskaber', [['skoven']]);
      g.registry.set('landskab', ['skoven']);
      g.registry.set('kort', lavTogkort());
      g.registry.set('visMarkoer', kunKort);
      // Tog starter tættere på end Age Of Stjær: et tern er 96 x 48 punkter, så en lille finger kan ramme det.
      if (!kunKort) g.registry.set('startZoom', 1.5);
    },
  },
  scene: [KortScene],
});

// Billedarkene ligger kun på grafikkortet. Mister browseren grafikkortet, startes spillet forfra.
parent.addEventListener('webglcontextrestored', () => location.reload(), true);

new ResizeObserver(() => {
  const s = stoerrelse();
  if (s.w !== game.scale.width || s.h !== game.scale.height) game.scale.resize(s.w, s.h);
}).observe(parent);

game.events.on('tog-tern', (kol: number, raek: number, terraen: string) => {
  document.body.dataset.tern = `${kol},${raek},${terraen}`;
});

/** Hvor lang tid spillet bruger pr. billede (opdatering og tegning), i millisekunder, som et glidende gennemsnit. */
let trinStart = 0;
let trinTid = -1;
game.events.on(Phaser.Core.Events.PRE_STEP, () => (trinStart = performance.now()));
game.events.on(Phaser.Core.Events.POST_RENDER, () => {
  const t = performance.now() - trinStart;
  trinTid = trinTid < 0 ? t : trinTid * 0.95 + t * 0.05;
});

const scene = () => game.scene.getScene('kort') as KortScene;

let spil: Spil | null = null;

/** Musikken og valget af den følger profilen (gemt pr. spiller). */
musik.start(lager, () => document.body.dataset.player || null);

/** Et fast nummer til hvert tog, så lydbilledet kan følge det. */
const togNr = new WeakMap<object, number>();
let naesteTogNr = 1;

/** Togene, som lydbilledet hører dem: hvor lokomotivet er på skærmen (0-1), og om det kører. */
function lydkilder(): Lydkilde[] {
  if (!spil) return [];
  const s0 = spil;
  const k = scene().kamera;
  const kort = scene().kort;
  return s0.flok.tog.map((t) => {
    if (!togNr.has(t)) togNr.set(t, naesteTogNr++);
    const p = punkt(s0.spor, t.front);
    const w = tileToScreen(p.x, p.y);
    const s = k.tilSkaerm(w.x, w.y);
    const kk = Math.round(p.x);
    const kr = Math.round(p.y);
    const iTunnel = kort.indenfor(kk, kr) && kort.hent(kk, kr) === 'bjerg';
    return { id: togNr.get(t)!, fart: t.koerer && t.holder <= 0 ? t.fart : 0, sx: s.x / k.bredde, sy: s.y / k.hoejde, iTunnel };
  });
}
let lydlandskab: Lydlandskab | null = null;

game.events.once('tog-ready', () => {
  document.body.dataset.ready = '1';
  if (kunKort) return;
  lydlandskab = new Lydlandskab(() => scene().kamera, scene().kort, lydkilder);
  scene().events.on('update', (_t: number, delta: number) => lydlandskab?.tik(spil?.pause ? 0 : Math.min(0.1, delta / 1000)));
  void venterPaaMig().then(startSpil);
});

function startSpil(): void {
  const vaerktoej = spil?.vaerktoej;
  spil?.luk();
  // Kommer barnet fra login efter et tryk på gem eller send, bliver gæstens kort barnets kort først.
  const efterLogin = document.body.dataset.player ? mappe.foerSpil(migNu) : null;
  spil = new Spil(scene(), document.querySelector<HTMLElement>('.stage')!, lager, document.body.dataset.player || null);
  if (vaerktoej !== undefined) spil.vaelg(vaerktoej, false);
  spil.pause = menuAaben;
  document.body.dataset.spil = '1';
  efterLogin?.();
}

/** Et punkt i verden (designets pixel) som et punkt på siden (CSS-pixel). */
function skaerm(wx: number, wy: number): { x: number; y: number } {
  const p = scene().kamera.tilSkaerm(wx, wy);
  const r = game.canvas.getBoundingClientRect();
  return { x: r.left + (p.x * r.width) / game.canvas.width, y: r.top + (p.y * r.height) / game.canvas.height };
}

/** Til browsertestene og fejlfinding. */
declare global {
  interface Window {
    tog?: {
      status: () => KortStatus & { fps: number; msPrBillede: number };
      zoom: (z: number) => void;
      tern: (kol: number, raek: number) => { x: number; y: number };
      kig: (kol: number, raek: number) => void;
      /** Terrænet på et tern (eller null uden for kortet). */
      terraen: (kol: number, raek: number) => string | null;
      /** Sporet som [kol, raek, sider] og toget, eller null før spillet er i gang. */
      spil: () => {
        vaerktoej: string | null;
        /** Holder tiden stille (burgermenuen er åben)? */
        pause: boolean;
        /** Stregen, der venter på hammeren: ternene og hvor mange af dem, der kan bygges. */
        linje: { tern: [number, number][]; ok: number } | null;
        spor: [number, number, number][];
        tog: { koerer: boolean; holder: boolean; lokoForrest: boolean; vogne: { x: number; y: number; skjult: boolean }[] } | null;
        /** Alle togene, ældste først. */
        alleTog: { type: string; vogne: number; koerer: boolean; punkter: { x: number; y: number }[] }[];
        katalog: { synlig: boolean; type: string; vogne: number };
        /** Sporskifterne: tern, stamme, vejen lige ud (hoved), gren, og om skiftet står mod grenen. */
        skifter: { k: number; r: number; stamme: number; hoved: number; gren: number; modGrenen: boolean }[];
        /** Vejene som [kol, raek, sider] (som sporet). */
        vej: [number, number, number][];
        /** Køretøjerne på vejene: slags, midten i ternenes tal, og om de holder stille. */
        koeretoejer: { slags: string; x: number; y: number; holder: boolean }[];
        /** Landskabets pensel: det, den maler, og størrelsen. */
        maling: string;
        pensel: number;
        /** Vejbroerne: ternene, vippebro eller højbro, og hvor åben en vippebro er. */
        broer: { tern: readonly (readonly [number, number])[]; type: string; aaben: number }[];
        /** Overkørslerne: tern, hvor langt nede bommene er (0 til 1), og om et tog er nær. */
        overkoersler: { k: number; r: number; nede: number; tog: boolean }[];
        /** Dyrene og bådene: art, stedet, hovedets retning, og om de ser på et tog. Og det valgte i kataloget. */
        liv: { art: string; x: number; y: number; hx: number; hy: number; kigger: boolean; hop: boolean }[];
        livValgt: string;
        /** Landingsbanerne og flyene (z er højden i pixel). */
        baner: { k: number; r: number; ret: string }[];
        fly: { x: number; y: number; z: number; iLuften: boolean }[];
        /** Færgerne: rutens tern og færgens midte langs ruten. */
        faerger: { tern: [number, number][]; c: number }[];
        /** Dyr, der vises med deres billede (arket er hentet). */
        livBilleder: number;
      } | null;
      /** Et sted i ternenes tal (fx en vogn) som et punkt på siden. */
      sted: (x: number, y: number) => { x: number; y: number };
      saetTog: (kol: number, raek: number) => boolean;
      /** Byg en lige streg af spor eller vej fra et tern mod et andet (som streg og hammer). */
      bygStreg: (net: 'spor' | 'vej', fra: [number, number], til: [number, number]) => boolean;
      /** Sæt et tog mere fra kataloget på sporet. */
      nytTog: (kol: number, raek: number, type: string, vogne: number) => boolean;
      /** Byerne, stationerne og passagererne (fase 2). */
      passagerer: () => {
        byer: { id: number; farve: string; k: number; r: number }[];
        stationer: { by: number; k: number; r: number }[];
        ventende: Record<number, number[]>;
        iToget: number[];
        leveret: number;
        paaVej: number;
        vedStation: boolean;
      } | null;
      /** Byg en station på ternet (som et tryk med station-knappen). */
      saetStation: (kol: number, raek: number) => boolean;
      /** Mappen med mine kort: det sidste, der skete, og hvor mange kort der er gemt. */
      mappe: () => { sidste: string; mine: number };
      /** Lad tiden gå (sekunder) med det samme. */
      spol: (sekunder: number) => void;
      lyde: () => string[];
      /** Styrken af vind og vand (0-1) lige nu. */
      sus: () => { vind: number; vand: number };
    };
  }
}

window.tog = {
  status: () => ({ ...scene().status(), fps: game.loop.actualFps, msPrBillede: trinTid }),
  zoom: (z) => scene().saetZoom(z),
  tern: (kol, raek) => {
    const p = tileToScreen(kol, raek);
    return skaerm(p.x, p.y);
  },
  kig: (k, r) => {
    const p = tileToScreen(k, r);
    scene().kamera.centrer(p.x, p.y);
  },
  spil: () => {
    if (!spil) return null;
    const s = spil.spor;
    const t = spil.tog;
    return {
      vaerktoej: spil.vaerktoej,
      pause: spil.pause,
      linje: spil.linjeNu(),
      spor: s.gem().tern,
      tog: t
        ? {
            koerer: t.koerer,
            holder: t.holder > 0,
            lokoForrest: t.lokoForrest,
            vogne: t.vogne(s).map((v) => {
              const p = punkt(s, v);
              return { ...p, skjult: spil!.vognSkjult(p.x, p.y) };
            }),
          }
        : null,
      alleTog: spil.flok.tog.map((g) => ({
        type: g.type,
        vogne: g.antal - 1,
        koerer: g.koerer,
        punkter: g.vogne(s).map((v) => {
          const p = punkt(s, v);
          return { x: p.x, y: p.y };
        }),
      })),
      katalog: { synlig: spil.katalog.synlig, ...spil.katalog.valg },
      skifter: s
        .gem()
        .tern.filter(([k, r]) => s.erSkifte(k, r))
        .map(([k, r]) => ({ k, r, ...s.skifte(k, r)! })),
      vej: spil.vej.gem().tern,
      koeretoejer: spil.trafik.koeretoejer.map((b) => {
        const p = bilPunkt(spil!.vej, b.p);
        return { slags: b.slags, x: p.x, y: p.y, holder: b.holder };
      }),
      overkoersler: spil.bomme.liste.map(({ k, r, nede, tog }) => ({ k, r, nede, tog })),
      liv: spil.liv.liv.vaesner.map((v) => ({ art: v.art, x: v.x, y: v.y, hx: v.hx, hy: v.hy, kigger: v.kigger, hop: v.hop > 0 })),
      livValgt: spil.liv.valgt,
      baner: spil.liv.baner.map(({ k, r, ret }) => ({ k, r, ret })),
      faerger: spil.faerger.liste.map(({ rute, c }) => ({ tern: rute.tern, c })),
      fly: spil.liv.fly().map(({ x, y, z, iLuften }) => ({ x, y, z, iLuften })),
      livBilleder: spil.liv.billeder,
      maling: spil.maling,
      pensel: spil.pensel,
      broer: spil.broer.liste.map(({ tern, type, aaben }) => ({ tern, type, aaben })),
    };
  },
  terraen: (k, r) => {
    const kort = scene().kort;
    return kort.indenfor(k, r) ? kort.hent(k, r) : null;
  },
  sted: (x, y) => {
    const p = tileToScreen(x, y);
    return skaerm(p.x, p.y);
  },
  saetTog: (k, r) => spil?.saetTog(k, r) ?? false,
  bygStreg: (net, fra, til) => spil?.bygStreg(net, fra, til) ?? false,
  nytTog: (k, r, type, vogne) => spil?.nytTog(k, r, type as TogType, vogne) ?? false,
  passagerer: () => {
    if (!spil) return null;
    const p = spil.passagerer;
    return {
      byer: spil.byer.map((b) => ({ ...b })),
      stationer: p.stationer.map((s) => ({ ...s })),
      ventende: Object.fromEntries(p.stationer.map((s) => [s.by, p.venter(s.by).map((x) => x.til)])),
      iToget: p.iToget.map((x) => x.til),
      leveret: p.leveret,
      paaVej: spil.paaVej,
      vedStation: (spil.tog?.vedStation ?? 0) > 0,
    };
  },
  saetStation: (k, r) => spil?.bygStation(k, r) ?? false,
  mappe: () => ({ sidste: mappe.sidste, mine: mineKort(lager, document.body.dataset.player || null).length }),
  spol: (sek) => {
    for (let t = 0; t < sek; t += 0.05) spil?.tik(0.05);
  },
  lyde: () => [...lydspiller.log],
  sus: () => ({ ...(lydlandskab?.nu ?? { vind: 0, vand: 0 }) }),
};
