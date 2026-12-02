/**
 * Tog: et kort i skoven, hvor børn tegner togbaner med fingeren og kører tog på dem.
 * Opbygningen er som i Age Of Stjær: Phaser tegner kortet (render/), logikken ligger uden grafik i core/.
 */
import Phaser from 'phaser';
import './style.css';
import { startTopBar } from './portal';
import { KortScene, type KortStatus } from './render/KortScene';
import { alleVektorer, hentBilleder } from './render/billedark';
import { SKALA } from './render/tegninger';
import { tileToScreen } from './render/iso';
import { lavTogkort } from './core/kort';

// Safari må ikke zoome hele siden (knib eller dobbelttryk) eller vise sin egen menu. Kortet zoomer selv.
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
// Ingen berøring må rulle eller skubbe siden.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

/** Hvem spiller? Sporet gemmes pr. profil. Uden svar fra portalen spilles der som gæst. */
const migKlar = startTopBar(document.getElementById('top')!).then((mig) => {
  document.body.dataset.player = mig.player?.id ?? '';
});
void migKlar;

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

game.events.once('tog-ready', () => {
  document.body.dataset.ready = '1';
});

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
};
