/**
 * Dyrene som 3D-figurer (se render.mjs). x er frem, y er til venstre, z er op, og jorden er z = 0.
 * Hver funktion får `drej`: hvor mange grader hovedet er drejet mod venstre (dyrene ser efter toget).
 */
import { bland, celler, farve, Figur, skyer, stoej, trin } from './render.mjs';

const SORT = farve('#1c1a19');
const OEJE = { farve: farve('#0c0a09'), glans: 1, pels: 0 };
const HVIDT = { farve: farve('#f6f3ec'), glans: 0.5, pels: 0 };
const KLOV = { farve: farve('#2a2522'), glans: 0.35, pels: 0 };
const HORN = { farve: farve('#e9dfc6'), glans: 0.3, pels: 0 };

/** Et blankt øje med en lille hvid kant bagved, så blikket kan ses på afstand. */
function oeje(f, p, r, s, hvid = 0.25) {
  if (hvid > 0) f.el([p[0] - r * 0.15, p[1] - s * r * 0.25, p[2]], [r * (1 + hvid), r * (1 + hvid), r * (1 + hvid)], HVIDT, { k: 0.15 });
  f.el([p[0] + r * 0.2, p[1] + s * r * 0.2, p[2]], [r, r, r], OEJE, { k: 0.05 });
}

/** Et ben i tre stykker: fra kroppen over knæet til foden, med en klov eller pote. */
function ben(f, top, knae, fod, r, mat, fodMat, { k = 1.6, fodR = r[2] * 1.25 } = {}) {
  f.rk(top, knae, r[0], r[1], mat, { k });
  f.rk(knae, fod, r[1], r[2], mat, { k: 0.8 });
  f.rk([fod[0], fod[1], fodR * 0.8], [fod[0] + fodR * 0.7, fod[1], fodR * 0.7], fodR, fodR * 0.85, fodMat, { k: 0.4 });
}


/** Hud med skæl: mørkere streger mellem skællene. */
const skael = (c, x, y, z, f = 0.75, styrke = 0.3) => {
  const m = 1 - styrke * trin(0.42, 0.6, celler(x * f, y * f, z * f));
  return [c[0] * m, c[1] * m, c[2] * m];
};

/**
 * Hvor store dyrene er i spillet: punkter i spillets verden pr. enhed i figuren. Dyrene er større end i
 * virkeligheden ved siden af toget, og de små mest, så børnene kan se dem og ramme dem med en finger.
 */
export const STR = {
  ko: 1.35,
  gris: 1.4,
  faar: 1.4,
  hest: 1.3,
  ged: 1.4,
  hoene: 1.6,
  and: 1.6,
  kanin: 1.6,
  hund: 1.45,
  trex: 1.15,
  triceratops: 1.15,
  langhals: 1.1,
  stegosaurus: 1.15,
};

export const MODELLER = {
  ko(drej) {
    const f = new Figur();
    const hvid = farve('#f3efe6');
    // Sorte pletter på hvid bund.
    const plet = (x, y, z) => {
      const n = skyer(x * 0.12 + 4.2, y * 0.12 + 1.3, z * 0.12 + 7.7, 2);
      return bland(hvid, SORT, trin(0.5, 0.55, n));
    };
    const krop = { farve: plet, pels: 0.55 };
    const lyseroed = { farve: farve('#eda2a8'), pels: 0.1, glans: 0.25 };
    f.el([0, 0, 15], [12.5, 6.6, 6.6], krop);
    f.el([7.5, 0, 15], [6.5, 6.2, 7], krop, { k: 3 });
    f.el([-8, 0, 15.6], [6.2, 6.3, 6.4], krop, { k: 3 });
    f.el([-1, 0, 11.5], [8, 6, 4.5], krop, { k: 3 });
    f.par((s) => {
      ben(f, [8.6, s * 3.7, 12], [8.9, s * 3.8, 6.2], [8.6, s * 3.8, 1.4], [2.7, 1.5, 1.25], krop, KLOV);
      ben(f, [-9, s * 3.9, 13], [-10.4, s * 4, 6.8], [-9.6, s * 4, 1.4], [3.4, 1.6, 1.25], krop, KLOV);
    });
    f.el([-4.5, 0, 8.2], [3.2, 2.9, 2.3], lyseroed, { k: 1 });
    f.rk([-13.6, 0, 18], [-15.6, 0, 9], 0.75, 0.45, { farve: hvid }, { k: 1 });
    f.el([-15.7, 0, 7.2], [1, 1, 1.9], { farve: SORT, pels: 1 }, { k: 0.6 });
    f.rk([10.5, 0, 17], [15.5, 0, 20], 4.6, 3.3, krop, { k: 2.5 });
    f.gruppe([12.5, 0, 18], drej, 0, () => {
      f.el([17.6, 0, 21.2], [3.8, 3.5, 3.6], krop, { k: 1.5 });
      f.rk([19, 0, 20.4], [22.6, 0, 18], 3.1, 2.6, { farve: hvid }, { k: 1.5 });
      f.el([23.6, 0, 17.5], [1.8, 2.6, 1.9], lyseroed, { k: 0.8 });
      f.par((s) => {
        f.el([25, s * 1, 18], [0.45, 0.5, 0.4], { farve: farve('#8c4a50'), pels: 0 }, { k: 0.2 });
        oeje(f, [19.9, s * 3, 22.4], 0.85, s);
        f.el([16.4, s * 5, 22.6], [1.1, 2.6, 1.5], { farve: SORT, pels: 0.6 }, { k: 0.6, drej: [s * -20, 0, s * 15] });
        f.rk([16.6, s * 2.3, 24], [17, s * 4.2, 26.6], 0.8, 0.3, HORN, { k: 0.4 });
      });
    });
    return f.faerdig();
  },

  gris(drej) {
    const f = new Figur();
    const c = farve('#f2a9b0');
    const hud = { farve: (x, y, z) => bland(c, farve('#d98890'), 0.5 * skyer(x * 0.2, y * 0.2, z * 0.2, 2)), pels: 0.25, glans: 0.18 };
    const moerk = { farve: farve('#d27f8a'), pels: 0.15, glans: 0.2 };
    f.el([-1, 0, 10], [11.5, 6.6, 6.4], hud);
    f.el([-6.5, 0, 10.6], [6, 6.4, 6.4], hud, { k: 3 });
    f.par((s) => {
      ben(f, [6, s * 3.6, 7.5], [6.3, s * 3.7, 4], [6.1, s * 3.7, 1.3], [2.5, 1.6, 1.3], hud, { farve: farve('#7a4a4c'), pels: 0, glans: 0.3 });
      ben(f, [-8, s * 3.8, 8], [-9, s * 3.9, 4.2], [-8.4, s * 3.9, 1.3], [3, 1.7, 1.3], hud, { farve: farve('#7a4a4c'), pels: 0, glans: 0.3 });
    });
    // Krølle på halen.
    let p = [-12, 0, 12];
    for (let i = 1; i <= 7; i++) {
      const a = i * 1.15;
      const q = [-12.6 - i * 0.28, Math.sin(a) * 1.1, 13.2 + Math.cos(a) * 1.1];
      f.rk(p, q, 0.55, 0.5 - i * 0.03, moerk, { k: 0.3 });
      p = q;
    }
    f.gruppe([7, 0, 10.5], drej, 0, () => {
      f.el([11.5, 0, 11.6], [5.2, 5, 5], hud, { k: 2.5 });
      f.rk([14.5, 0, 11], [17.8, 0, 10.6], 2.8, 2.5, hud, { k: 1.2 });
      f.el([18.9, 0, 10.6], [0.9, 2.5, 2.1], moerk, { k: 0.5 });
      f.par((s) => {
        f.el([19.75, s * 0.9, 10.8], [0.3, 0.5, 0.65], { farve: farve('#8a4852'), pels: 0 }, { k: 0.15 });
        oeje(f, [15.2, s * 3.5, 13.8], 0.75, s);
        f.el([12, s * 3.6, 16.6], [2.6, 2.1, 0.8], moerk, { k: 0.8, drej: [s * -35, 35, s * 25] });
      });
    });
    return f.faerdig();
  },

  faar(drej) {
    const f = new Figur();
    const uld = { farve: (x, y, z) => bland(farve('#f4efe2'), farve('#cfc5ad'), trin(0.25, 0.75, celler(x * 0.42, y * 0.42, z * 0.42))), pels: 0.9, glans: 0 };
    const ansigt = { farve: farve('#2f2a28'), pels: 0.35 };
    f.el([-1, 0, 13], [11.5, 7.4, 7.2], uld);
    f.el([5.5, 0, 13.6], [6, 6.6, 7], uld, { k: 3 });
    f.el([-7.5, 0, 13.4], [6, 6.8, 6.8], uld, { k: 3 });
    f.el([-12.6, 0, 13.5], [2, 2, 2.4], uld, { k: 1.5 });
    f.par((s) => {
      ben(f, [6.5, s * 3.4, 8], [6.7, s * 3.4, 4.5], [6.5, s * 3.4, 1.2], [1.7, 1.15, 1.05], ansigt, KLOV);
      ben(f, [-7.5, s * 3.6, 8], [-8.3, s * 3.6, 4.6], [-7.8, s * 3.6, 1.2], [1.8, 1.2, 1.05], ansigt, KLOV);
    });
    f.gruppe([8, 0, 14.5], drej, 0, () => {
      f.rk([9, 0, 15], [12, 0, 16.5], 3.6, 3, uld, { k: 1.5 });
      f.el([13.2, 0, 16.6], [3.5, 2.9, 3.1], ansigt, { k: 1 });
      f.rk([14.5, 0, 16], [17, 0, 14.6], 2.3, 1.8, ansigt, { k: 1 });
      f.el([11.4, 0, 19.3], [2.8, 3, 2.1], uld, { k: 1 });
      f.par((s) => {
        oeje(f, [15, s * 2.5, 17.5], 0.7, s, 0.4);
        f.el([12, s * 4, 17.2], [1, 2.4, 1.2], ansigt, { k: 0.5, drej: [s * 20, 0, s * 20] });
        f.el([18.3, s * 0.6, 14.4], [0.3, 0.35, 0.3], { farve: farve('#0c0a09'), pels: 0 }, { k: 0.1 });
      });
    });
    // Uldtotter på krop og pande, ikke på ansigt og ben.
    f.forskyd = (x, y, z, d) => {
      const v = trin(6.5, 9.5, z) * (1 - trin(11, 14, Math.hypot(x - 0, y * 0.4, z - 13) + (x > 9 ? 4 : 0)));
      if (v <= 0) return d;
      return d - v * (0.62 - celler(x * 0.42, y * 0.42, z * 0.42)) * 1.5;
    };
    return f.faerdig();
  },

  hest(drej) {
    const f = new Figur();
    const brun = farve('#9c5a2b');
    const pels = { farve: (x, y, z) => bland(brun, farve('#6e3b1a'), 0.6 * skyer(x * 0.12, y * 0.12, z * 0.12, 2)), pels: 0.4, glans: 0.22 };
    const man = { farve: farve('#23160e'), pels: 1, glans: 0.15 };
    // Hvide sokker.
    const benfarve = { farve: (x, y, z) => bland(farve('#f1ece2'), brun, trin(4.5, 6.5, z)), pels: 0.4, glans: 0.15 };
    f.el([0, 0, 21.5], [12.5, 5.7, 6], pels);
    f.el([8, 0, 22], [6, 5.5, 6.8], pels, { k: 3 });
    f.el([-8.5, 0, 22.5], [6.6, 5.7, 6.5], pels, { k: 3 });
    f.par((s) => {
      ben(f, [8.6, s * 3.2, 18.5], [9.1, s * 3.2, 10], [8.7, s * 3.2, 1.7], [2.7, 1.45, 1.15], benfarve, KLOV, { fodR: 1.6 });
      ben(f, [-9.6, s * 3.4, 19.5], [-11.8, s * 3.5, 10.5], [-10.2, s * 3.5, 1.7], [3.8, 1.55, 1.15], benfarve, KLOV, { fodR: 1.6 });
    });
    f.rk([-14, 0, 24.5], [-16.6, 0, 20], 1.3, 1.8, man, { k: 1 });
    f.rk([-16.6, 0, 20], [-16.2, 0, 8], 1.8, 0.7, man, { k: 1 });
    f.gruppe([10, 0, 24], drej * 0.5, 0, () => {
      f.rk([9.5, 0, 24.5], [15, 0, 32.5], 4.7, 3, pels, { k: 3 });
      f.rk([7.6, 0, 28.5], [13.4, 0, 36.6], 1.4, 1.3, man, { k: 0.6 });
      f.gruppe([15, 0, 32.5], drej * 0.5, 0, () => {
        f.el([16, 0, 34], [3.4, 2.7, 3.1], pels, { k: 1.5 });
        f.rk([17.4, 0, 33.4], [22.6, 0, 28.6], 2.6, 2, pels, { k: 1.5 });
        f.el([23.4, 0, 27.8], [1.7, 1.9, 1.7], { farve: farve('#4a2b18'), pels: 0.2 }, { k: 1 });
        f.el([19.4, 0, 33.3], [1.5, 0.9, 1.3], { farve: farve('#f1ece2'), pels: 0.4 }, { k: 0.5, drej: [0, 40, 0] });
        f.el([16.4, 0, 37], [1.8, 1.3, 1.1], man, { k: 0.6 });
        f.par((s) => {
          f.el([24.5, s * 0.9, 28], [0.4, 0.4, 0.5], { farve: farve('#140c08'), pels: 0 }, { k: 0.15 });
          oeje(f, [18.4, s * 2.35, 34], 0.8, s, 0.15);
          f.rk([14.8, s * 1.6, 36.4], [15.2, s * 2.1, 39.6], 0.95, 0.3, pels, { k: 0.5 });
        });
      });
    });
    return f.faerdig();
  },

  ged(drej) {
    const f = new Figur();
    const pels = {
      farve: (x, y, z) => bland(farve('#efe7d7'), farve('#a98359'), trin(0.52, 0.6, skyer(x * 0.13 + 9, y * 0.13 + 2, z * 0.13 + 4, 2))),
      pels: 0.8,
    };
    const horn = { farve: farve('#8d8173'), pels: 0, glans: 0.25 };
    f.el([0, 0, 13.5], [9.6, 4.9, 5.2], pels);
    f.el([5.5, 0, 13.8], [4.6, 4.6, 5.4], pels, { k: 2.5 });
    f.el([-6, 0, 13.8], [4.8, 4.8, 5.2], pels, { k: 2.5 });
    f.par((s) => {
      ben(f, [6, s * 2.7, 11], [6.2, s * 2.7, 5.8], [6, s * 2.7, 1.2], [1.9, 1.1, 0.95], pels, KLOV);
      ben(f, [-6.8, s * 2.9, 11.5], [-7.9, s * 2.9, 6], [-7.2, s * 2.9, 1.2], [2.5, 1.2, 0.95], pels, KLOV);
    });
    f.rk([-9.4, 0, 16.5], [-11, 0, 19], 1, 0.6, pels, { k: 0.8 });
    f.gruppe([7, 0, 15.5], drej * 0.5, 0, () => {
      f.rk([7.5, 0, 16], [11, 0, 21], 3.1, 2.4, pels, { k: 2 });
      f.gruppe([11, 0, 21], drej * 0.5, 0, () => {
        f.el([12.4, 0, 22.4], [2.9, 2.5, 2.6], pels, { k: 1.2 });
        f.rk([13.6, 0, 21.8], [16.2, 0, 20.2], 2, 1.5, pels, { k: 1 });
        f.el([17.2, 0, 20.2], [0.8, 0.9, 0.7], { farve: farve('#3a2c28'), pels: 0, glans: 0.4 }, { k: 0.3 });
        f.rk([14.8, 0, 18.8], [14.6, 0, 15.4], 0.85, 0.2, pels, { k: 0.5 });
        f.par((s) => {
          oeje(f, [14, s * 2.1, 23], 0.62, s);
          f.el([10.8, s * 3.5, 22.4], [0.9, 2.2, 1.1], pels, { k: 0.5, drej: [s * 15, 0, s * 25] });
          f.rk([11.8, s * 1.2, 24.6], [10, s * 1.9, 28.2], 0.75, 0.5, horn, { k: 0.4 });
          f.rk([10, s * 1.9, 28.2], [7.6, s * 2.5, 29], 0.5, 0.15, horn, { k: 0.3 });
        });
      });
    });
    return f.faerdig();
  },

  hoene(drej) {
    const f = new Figur();
    const fjer = (a, b) => ({
      farve: (x, y, z) => bland(a, b, trin(0.3, 0.6, celler(x * 0.9, y * 0.9, z * 0.9))),
      pels: 0.7,
      glans: 0.1,
    });
    const brun = fjer(farve('#b8552a'), farve('#7c3214'));
    const hale = fjer(farve('#3a2a22'), farve('#1b1512'));
    const roed = { farve: farve('#d6332b'), pels: 0, glans: 0.3 };
    const gul = { farve: farve('#e7a92a'), pels: 0, glans: 0.3 };
    f.el([0, 0, 7], [5.2, 3.9, 4.2], brun);
    f.el([2.8, 0, 6.6], [3.6, 3.5, 3.9], brun, { k: 2 });
    f.el([-4.6, 0, 10.4], [2.4, 1.7, 3.8], hale, { k: 1.5, drej: [0, 28, 0] });
    f.par((s) => {
      f.el([-0.8, s * 3.5, 7.4], [3.7, 1, 2.6], fjer(farve('#9a4420'), farve('#5e2610')), { k: 0.6, drej: [0, 12, 0] });
      f.rk([0.6, s * 1.6, 4], [0.6, s * 1.6, 0.6], 0.5, 0.42, gul, { k: 0.4 });
      for (const v of [-0.5, 0, 0.5]) f.rk([0.6, s * 1.6, 0.4], [2.6, s * 1.6 + v * 1.8, 0.3], 0.4, 0.22, gul, { k: 0.2 });
    });
    f.gruppe([3, 0, 9], drej, 0, () => {
      f.rk([3.2, 0, 9], [4.6, 0, 12.4], 2.3, 1.6, brun, { k: 1.5 });
      f.el([5.1, 0, 13.6], [1.9, 1.65, 1.75], brun, { k: 0.8 });
      f.rk([6.6, 0, 13.4], [8.5, 0, 12.9], 0.75, 0.15, gul, { k: 0.3 });
      for (const [x, h] of [[4, 1], [5, 1.3], [6, 0.9]]) f.el([x, 0, 15.3 + h * 0.3], [0.65, 0.35, 0.9 * h], roed, { k: 0.4 });
      f.el([6.3, 0, 11.7], [0.5, 0.55, 1], roed, { k: 0.3 });
      f.par((s) => oeje(f, [5.9, s * 1.4, 14], 0.4, s, 0.3));
    });
    return f.faerdig();
  },

  and(drej) {
    const f = new Figur();
    const graa = { farve: (x, y, z) => bland(farve('#c9bfb2'), farve('#8f8172'), trin(0.3, 0.6, celler(x * 0.8, y * 0.8, z * 0.8))), pels: 0.6 };
    const bryst = { farve: farve('#6e3d2a'), pels: 0.6 };
    const groen = { farve: farve('#1d6a3c'), pels: 0.3, glans: 0.5 };
    const orange = { farve: farve('#ea8a1c'), pels: 0, glans: 0.3 };
    f.el([-0.5, 0, 5.4], [6.4, 3.9, 3.6], graa);
    f.el([3, 0, 5.6], [3.6, 3.4, 3.6], bryst, { k: 1.5 });
    f.el([-6, 0, 6.6], [2.4, 1.8, 1.4], { farve: farve('#f3efe6'), pels: 0.6 }, { k: 1, drej: [0, 25, 0] });
    f.el([-5, 0, 7.4], [1.4, 1.3, 1], { farve: SORT, pels: 0.6 }, { k: 0.6 });
    f.par((s) => {
      f.el([-1, s * 3.5, 6.2], [4.2, 0.9, 2.2], { farve: farve('#7c6f62'), pels: 0.6 }, { k: 0.5 });
      f.el([-2.4, s * 4.1, 5.6], [1.5, 0.4, 0.8], { farve: farve('#2f5fb5'), pels: 0.2, glans: 0.4 }, { k: 0.3 });
      f.rk([0.4, s * 1.7, 2.6], [0.6, s * 1.7, 0.6], 0.55, 0.45, orange, { k: 0.4 });
      f.el([1.7, s * 1.8, 0.4], [1.7, 1.3, 0.35], orange, { k: 0.3 });
    });
    f.gruppe([3.6, 0, 7], drej, 0, () => {
      f.rk([4, 0, 7], [5.5, 0, 10.6], 1.9, 1.5, groen, { k: 1 });
      f.el([4.4, 0, 8], [1.95, 1.95, 0.5], { farve: farve('#f3efe6'), pels: 0.4 }, { k: 0.3, drej: [0, -22, 0] });
      f.el([6, 0, 11.6], [2.1, 1.75, 1.75], groen, { k: 0.8 });
      f.el([8.7, 0, 11], [2, 1.15, 0.5], { farve: farve('#e3b324'), pels: 0, glans: 0.35 }, { k: 0.5 });
      f.par((s) => oeje(f, [6.9, s * 1.45, 12.2], 0.42, s, 0));
    });
    return f.faerdig();
  },

  kanin(drej) {
    const f = new Figur();
    const c = farve('#b79f84');
    const pels = { farve: (x, y, z) => bland(bland(farve('#efe6d8'), c, trin(2, 5, z)), farve('#8c7459'), 0.5 * skyer(x * 0.3, y * 0.3, z * 0.3, 2)), pels: 1 };
    const lys = { farve: farve('#efe6d8'), pels: 1 };
    f.el([-1, 0, 5.4], [5.6, 4.1, 4.7], pels);
    f.el([2.6, 0, 6], [3.1, 3.1, 4.2], pels, { k: 2 });
    f.el([-6.4, 0, 4.8], [1.7, 1.7, 1.7], lys, { k: 0.8 });
    f.par((s) => {
      f.el([-2.4, s * 2.8, 3.8], [3.7, 2, 3.3], pels, { k: 1.2 });
      f.rk([-2.4, s * 3.2, 1], [2.2, s * 3.4, 0.9], 1.15, 0.95, pels, { k: 0.6 });
      f.rk([3.6, s * 1.5, 4.4], [4.4, s * 1.5, 1], 1.15, 0.95, pels, { k: 0.8 });
    });
    f.gruppe([3, 0, 8], drej, 0, () => {
      f.el([5, 0, 10.4], [3, 2.7, 2.7], pels, { k: 1.5 });
      f.el([7.2, 0, 9.5], [1.5, 1.7, 1.25], lys, { k: 0.8 });
      f.el([8.5, 0, 9.9], [0.4, 0.5, 0.35], { farve: farve('#d98a92'), pels: 0, glans: 0.3 }, { k: 0.2 });
      f.par((s) => {
        oeje(f, [6.1, s * 2.3, 11.1], 0.62, s, 0);
        f.rk([3.9, s * 1.2, 12.4], [2.6, s * 2, 19], 1.05, 0.8, pels, { k: 0.6 });
        f.rk([4.3, s * 1.35, 13.4], [3.2, s * 2.05, 18.2], 0.55, 0.4, { farve: farve('#e0a9a6'), pels: 0.2 }, { k: 0.2 });
      });
    });
    return f.faerdig();
  },

  hund(drej) {
    const f = new Figur();
    const gul = farve('#d59c56');
    const pels = { farve: (x, y, z) => bland(bland(farve('#f0d9b0'), gul, trin(6, 10, z)), farve('#b57a38'), 0.6 * skyer(x * 0.2, y * 0.2, z * 0.2, 2)), pels: 0.9 };
    const oere = { farve: farve('#9a6530'), pels: 0.9 };
    f.el([0, 0, 11], [9, 4.3, 4.4], pels);
    f.el([5.4, 0, 11.3], [4.6, 4.3, 5], pels, { k: 2.5 });
    f.el([-6, 0, 11.4], [4.4, 4.2, 4.4], pels, { k: 2.5 });
    f.par((s) => {
      ben(f, [5.8, s * 2.6, 9.5], [6, s * 2.6, 4.8], [5.8, s * 2.6, 1.3], [2, 1.25, 1.15], pels, pels, { fodR: 1.5 });
      ben(f, [-7, s * 2.8, 10], [-8.6, s * 2.9, 5.2], [-7.4, s * 2.9, 1.3], [2.7, 1.3, 1.15], pels, pels, { fodR: 1.5 });
    });
    f.rk([-9, 0, 13], [-12, 0, 16.5], 1.2, 0.9, pels, { k: 1 });
    f.rk([-12, 0, 16.5], [-13, 0, 19.4], 0.9, 0.5, pels, { k: 0.5 });
    f.gruppe([7, 0, 13], drej * 0.5, 0, () => {
      f.rk([7, 0, 13], [10.5, 0, 17], 3.3, 2.7, pels, { k: 2 });
      f.gruppe([10.5, 0, 17], drej * 0.5, 0, () => {
        f.el([11.8, 0, 18.2], [3.2, 3, 2.9], pels, { k: 1.2 });
        f.rk([13.6, 0, 17.6], [17, 0, 16.6], 2.1, 1.6, { farve: farve('#efd6ac'), pels: 0.8 }, { k: 1.2 });
        f.el([18, 0, 17], [0.95, 1.05, 0.85], { farve: farve('#15110f'), pels: 0, glans: 0.7 }, { k: 0.3 });
        f.el([16.4, 0, 15], [1.1, 0.8, 0.45], { farve: farve('#e2707c'), pels: 0, glans: 0.4 }, { k: 0.3, drej: [0, 25, 0] });
        f.par((s) => {
          oeje(f, [13.7, s * 2.15, 19.2], 0.65, s, 0.15);
          f.el([10.9, s * 3.2, 17.4], [1.4, 0.8, 2.7], oere, { k: 0.6, drej: [s * 12, 10, 0] });
        });
      });
    });
    return f.faerdig();
  },

  trex(drej) {
    const f = new Figur();
    const groen = farve('#5f8f3c');
    const hud = {
      farve: (x, y, z) => {
        // Lys bug, mørke striber over ryggen.
        const stribe = trin(0.55, 0.75, Math.sin(x * 0.55 + stoej(x * 0.2, y * 0.2, z * 0.2) * 3) * 0.5 + 0.5) * trin(20, 30, z + Math.abs(y) * 0.3);
        const c = bland(bland(farve('#d9cf9a'), groen, trin(15, 23, z + Math.abs(y) * 1.2)), farve('#2f5226'), stribe * 0.75);
        return skael(c, x, y, z);
      },
      pels: 0.3,
      glans: 0.25,
    };
    const klo = { farve: farve('#2b2a26'), pels: 0, glans: 0.4 };
    const tand = { farve: farve('#f4f0e2'), pels: 0, glans: 0.5 };
    f.el([0, 0, 25], [12.5, 6.6, 8], hud, { drej: [0, -14, 0] });
    f.el([-5, 0, 23.5], [8, 6.6, 7.4], hud, { k: 3 });
    f.rk([-8, 0, 24], [-21, 0, 22], 6.4, 4, hud, { k: 3 });
    f.rk([-21, 0, 22], [-31, 2, 21.5], 4, 2.2, hud, { k: 2 });
    f.rk([-31, 2, 21.5], [-40, 5.5, 22.5], 2.2, 0.7, hud, { k: 1 });
    f.par((s) => {
      f.el([-2, s * 5.6, 20], [5.6, 3.3, 8], hud, { k: 2, drej: [0, 12, 0] });
      f.rk([-1, s * 5.9, 14.5], [-5.4, s * 5.9, 7.5], 2.8, 1.7, hud, { k: 1.5 });
      f.rk([-5.4, s * 5.9, 7.5], [-2.6, s * 5.9, 2], 1.7, 1.6, hud, { k: 0.8 });
      for (const v of [-1, 0, 1]) {
        f.rk([-2.6, s * 5.9, 1.6], [3, s * 5.9 + v * 2, 1.2], 1.7, 1.1, hud, { k: 0.5 });
        f.rk([3.4, s * 5.9 + v * 2.1, 1.1], [5, s * 5.9 + v * 2.4, 0.5], 0.8, 0.2, klo, { k: 0.2 });
      }
      f.rk([9, s * 4.6, 25], [12, s * 4.9, 21.5], 1.4, 1, hud, { k: 1 });
      f.rk([12, s * 4.9, 21.5], [14.2, s * 4.7, 22.6], 1, 0.7, hud, { k: 0.4 });
      f.rk([14.4, s * 4.7, 22.6], [15.4, s * 4.5, 22], 0.5, 0.12, klo, { k: 0.15 });
    });
    f.gruppe([8, 0, 29], drej * 0.45, 0, () => {
      f.rk([8, 0, 29], [13, 0, 35], 5.6, 4.7, hud, { k: 3 });
      f.gruppe([13, 0, 35], drej * 0.55, 0, () => {
        f.el([17, 0, 37], [6, 4.5, 4.6], hud, { k: 2 });
        f.rk([19, 0, 37.2], [26.5, 0, 35.8], 4, 3.2, hud, { k: 1.5 });
        f.rk([15.5, 0, 33.6], [25, 0, 32], 2.7, 1.9, hud, { k: 0.8 });
        f.par((s) => {
          f.el([19.2, s * 3.4, 40.2], [2.2, 1.2, 1], hud, { k: 0.8 });
          f.el([19.8, s * 3.75, 38.9], [0.95, 0.95, 0.95], { farve: farve('#f0c22c'), pels: 0, glans: 0.9 }, { k: 0.1 });
          f.el([20.25, s * 4.25, 38.9], [0.55, 0.5, 0.75], OEJE, { k: 0.05 });
          f.el([28.6, s * 1.4, 37.4], [0.5, 0.45, 0.4], { farve: farve('#1f2a16'), pels: 0 }, { k: 0.2 });
          for (let i = 0; i < 6; i++) f.rk([19.5 + i * 1.7, s * (3.3 - i * 0.22), 34.3 - i * 0.2], [19.6 + i * 1.7, s * (3.4 - i * 0.22), 32.9 - i * 0.2], 0.5, 0.1, tand, { k: 0.1 });
        });
      });
    });
    return f.faerdig();
  },

  triceratops(drej) {
    const f = new Figur();
    const c = farve('#c7813f');
    const hud = {
      farve: (x, y, z) => skael(bland(bland(farve('#ecd6a4'), c, trin(6, 13, z + Math.abs(y) * 0.5)), farve('#8a4e22'), 0.7 * skyer(x * 0.1, y * 0.1, z * 0.1, 2)), x, y, z),
      pels: 0.3,
      glans: 0.2,
    };
    const krave = {
      farve: (x, y, z) => skael(bland(farve('#e2a23c'), farve('#b5482a'), trin(0.45, 0.6, skyer(x * 0.3, y * 0.3, z * 0.3, 2))), x, y, z, 0.6, 0.2),
      pels: 0.3,
      glans: 0.2,
    };
    const klo = { farve: farve('#3a322b'), pels: 0, glans: 0.4 };
    f.el([-1, 0, 14], [15, 8.2, 8.6], hud);
    f.el([-8, 0, 14.5], [8, 8, 8.4], hud, { k: 3 });
    f.rk([-13, 0, 14], [-27, 0, 7], 6.2, 1.2, hud, { k: 3 });
    f.par((s) => {
      for (const [x, top] of [[8.5, 11], [-10, 12]]) {
        f.rk([x, s * 5, top], [x + 0.4, s * 5.2, 3], 3.6, 2.8, hud, { k: 2 });
        f.el([x + 0.8, s * 5.2, 1.8], [3.3, 3, 1.9], hud, { k: 0.8 });
        for (const v of [-1, 0, 1]) f.el([x + 3.6, s * 5.2 + v * 1.7, 0.9], [0.8, 0.7, 0.8], klo, { k: 0.2 });
      }
    });
    f.gruppe([11, 0, 14.5], drej * 0.8, 0, () => {
      f.rk([11, 0, 15], [16, 0, 15.5], 6.6, 5.6, hud, { k: 2.5 });
      f.el([14, 0, 21], [2.2, 10, 9], krave, { k: 1.5, drej: [0, -28, 0] });
      f.el([19, 0, 15], [6, 5, 5.4], hud, { k: 2 });
      f.rk([21.5, 0, 14], [27, 0, 11.4], 4, 2.3, hud, { k: 1.5 });
      f.rk([27, 0, 11.6], [28.8, 0, 9.6], 1.8, 0.8, { farve: farve('#5a4a36'), pels: 0, glans: 0.35 }, { k: 0.8 });
      f.rk([25, 0, 14.4], [26.6, 0, 18.6], 1.3, 0.3, HORN, { k: 0.5 });
      f.par((s) => {
        f.rk([19.8, s * 3, 19], [27.5, s * 4.2, 26], 1.6, 0.3, HORN, { k: 0.6 });
        oeje(f, [21.8, s * 4.3, 16.4], 0.85, s, 0.2);
        f.el([27.6, s * 1.3, 12.8], [0.45, 0.4, 0.35], { farve: farve('#3a2414'), pels: 0 }, { k: 0.2 });
      });
    });
    return f.faerdig();
  },

  langhals(drej) {
    const f = new Figur();
    const c = farve('#6d8fb8');
    const hud = {
      farve: (x, y, z) => {
        const ryg = trin(0.5, 0.62, skyer(x * 0.16, y * 0.16, z * 0.16, 2)) * trin(24, 30, z + Math.abs(y) * 0.2);
        return skael(bland(bland(farve('#dfe3d2'), c, trin(6, 18, z + Math.abs(y) * 1.1)), farve('#3d5f8f'), ryg * 0.7), x, y, z, 0.6, 0.22);
      },
      pels: 0.3,
      glans: 0.2,
    };
    const klo = { farve: farve('#3a3a40'), pels: 0, glans: 0.4 };
    f.el([0, 0, 25], [15.5, 9, 10], hud);
    f.el([-8, 0, 24], [9, 8.6, 9], hud, { k: 3 });
    f.rk([-13, 0, 24], [-28, -1, 17], 6.6, 3.2, hud, { k: 3 });
    f.rk([-28, -1, 17], [-39, -4, 11], 3.2, 1.7, hud, { k: 2 });
    f.rk([-39, -4, 11], [-48, -9, 8], 1.7, 0.6, hud, { k: 1 });
    f.par((s) => {
      for (const [x, top] of [[9, 20], [-10, 19]]) {
        f.rk([x, s * 5.6, top], [x, s * 5.8, 3.5], 4.2, 3, hud, { k: 2.5 });
        f.el([x + 0.6, s * 5.8, 2], [3.5, 3.2, 2.1], hud, { k: 0.8 });
        for (const v of [-1, 0, 1]) f.el([x + 3.7, s * 5.8 + v * 1.8, 0.9], [0.8, 0.75, 0.8], klo, { k: 0.2 });
      }
    });
    f.gruppe([11, 0, 28], drej * 0.35, 0, () => {
      f.rk([11, 0, 29], [19, 0, 43], 6.2, 3.7, hud, { k: 3.5 });
      f.gruppe([19, 0, 43], drej * 0.35, 0, () => {
        f.rk([19, 0, 43], [24, 0, 57], 3.7, 2.5, hud, { k: 1.5 });
        f.gruppe([24, 0, 57], drej * 0.3, 0, () => {
          f.el([26, 0, 59], [3.7, 2.6, 2.4], hud, { k: 1.2 });
          f.rk([27.5, 0, 58.8], [30.8, 0, 58], 2.1, 1.8, hud, { k: 1 });
          f.par((s) => {
            oeje(f, [27.4, s * 2.2, 60], 0.7, s, 0.2);
            f.el([32, s * 0.8, 58.9], [0.35, 0.35, 0.3], { farve: farve('#22324a'), pels: 0 }, { k: 0.15 });
          });
        });
      });
    });
    return f.faerdig();
  },

  stegosaurus(drej) {
    const f = new Figur();
    const c = farve('#7f9a48');
    const hud = {
      farve: (x, y, z) => skael(bland(bland(farve('#e3dca6'), c, trin(6, 14, z + Math.abs(y) * 0.6)), farve('#4f6a2a'), 0.7 * skyer(x * 0.12, y * 0.12, z * 0.12, 2)), x, y, z),
      pels: 0.3,
      glans: 0.2,
    };
    const plade = { farve: (x, y, z) => skael(bland(farve('#b9442a'), farve('#f0a03a'), trin(20, 32, z)), x, y, z, 0.6, 0.2), pels: 0.2, glans: 0.25 };
    const klo = { farve: farve('#3a372b'), pels: 0, glans: 0.4 };
    f.el([-1, 0, 14.5], [14, 7.2, 9.4], hud);
    f.el([-6, 0, 16], [9, 7, 9], hud, { k: 3 });
    f.rk([-13, 0, 15], [-29, 0, 10], 5.8, 1.6, hud, { k: 3 });
    f.par((s) => {
      for (const [x, top, r] of [[8.5, 10, 3], [-9, 13, 3.8]]) {
        f.rk([x, s * 4.6, top], [x + 0.3, s * 4.8, 3], r, 2.4, hud, { k: 2 });
        f.el([x + 0.8, s * 4.8, 1.7], [2.9, 2.6, 1.8], hud, { k: 0.8 });
        for (const v of [-1, 0, 1]) f.el([x + 3.3, s * 4.8 + v * 1.5, 0.8], [0.7, 0.6, 0.7], klo, { k: 0.2 });
      }
      for (const x of [-25.5, -28]) f.rk([x, s * 0.9, 10.5], [x - 2.2, s * 4.6, 14.6], 0.7, 0.12, HORN, { k: 0.4 });
    });
    // Plader i to rækker ned ad ryggen, størst på midten.
    for (let i = 0; i < 10; i++) {
      const x = 10 - i * 3.9;
      const st = 0.55 + 0.75 * Math.sin(((i + 0.6) / 10.4) * Math.PI);
      const ryg = i < 6 ? 22.6 - (x + 6) ** 2 * 0.022 : 20 + (x + 12) * 0.62;
      const s = i % 2 ? 1 : -1;
      f.el([x, s * 1.3, ryg + 2.6 * st], [2.5 * st, 0.55, 4 * st], plade, { k: 0.5, drej: [s * -10, 0, 0] });
    }
    f.gruppe([10, 0, 12], drej * 0.8, 0, () => {
      f.rk([10, 0, 12.5], [18, 0, 9], 4.4, 2.5, hud, { k: 2.5 });
      f.el([20, 0, 8.6], [3.3, 2.1, 2.1], hud, { k: 1.2 });
      f.rk([22, 0, 8.2], [24, 0, 7.6], 1.5, 1, { farve: farve('#5c5a36'), pels: 0, glans: 0.3 }, { k: 0.8 });
      f.par((s) => {
        oeje(f, [20.8, s * 1.8, 9.6], 0.6, s, 0.2);
      });
    });
    return f.faerdig();
  },
};
