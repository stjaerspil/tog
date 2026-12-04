/**
 * Tegner dyrene som rigtige 3D-figurer til billeder (bruges af tools/tegn-dyr.mjs, ikke af spillet).
 *
 * En figur er en bunke bløde former (ellipsoider og runde kegler), der smelter sammen. For hvert punkt i billedet
 * sendes en stråle ind i figuren fra spillets kameravinkel (30° oppefra, et tern er 64 x 32), og punktet får lys fra
 * solen (øverst til højre, som resten af spillet), himlen og græsset, bløde skygger, pels og glans i øjnene.
 *
 * Mål: x er frem, y er til venstre, z er op. Et tern er TERN enheder bredt, og en enhed er ét punkt i spillets verden.
 * Farver er lineære (0-1). Ingen pakker, kun node.
 */

export const TERN = 64 / Math.SQRT2;

// ---------- farver og støj ----------

const tilLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fraLin = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** '#rrggbb' til lineær farve. */
export function farve(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [tilLin(((n >> 16) & 255) / 255), tilLin(((n >> 8) & 255) / 255), tilLin((n & 255) / 255)];
}

export const bland = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const trin = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Blød støj i rummet, 0-1. */
export function stoej(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let fx = x - xi;
  let fy = y - yi;
  let fz = z - zi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), fx), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), fx), fy),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), fx), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), fx), fy),
    fz,
  );
}

/** Støj i flere lag (skyer). */
export function skyer(x, y, z, lag = 3) {
  let s = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < lag; i++) {
    s += a * stoej(x, y, z);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
    z = z * 2.03 + 3.1;
  }
  return s / n;
}

/** Afstand til nærmeste celle-midte (skæl, uld). 0 i midten af en celle, op mod 1 i kanten. */
export function celler(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let bedst = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const cx = xi + i + hash(xi + i, yi + j, zi + k);
        const cy = yi + j + hash(yi + j, zi + k, xi + i + 17);
        const cz = zi + k + hash(zi + k, xi + i + 5, yi + j + 31);
        const d = (cx - x) ** 2 + (cy - y) ** 2 + (cz - z) ** 2;
        if (d < bedst) bedst = d;
      }
  return Math.sqrt(bedst);
}

// ---------- byg en figur ----------

const drejZ = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const drejY = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const drejX = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const gange = (a, b) => {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
};
const paa = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
const ENHED = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const GRAD = Math.PI / 180;

/**
 * Bygger en figur af former. `el` er en ellipsoide, `rk` en rund kegle mellem to punkter. `k` er, hvor blødt formen
 * smelter sammen med resten. `gruppe` drejer alt indeni om et punkt (hovedet om halsen).
 * Et materiale er { farve (eller en funktion af stedet), glans 0-1, pels 0-1 }.
 */
export class Figur {
  constructor() {
    this.former = [];
    this.m = ENHED;
    this.t = [0, 0, 0];
    /** Flytter overfladen lidt (uld, skæl): (x, y, z, d) => d. */
    this.forskyd = null;
  }

  punkt(p) {
    const q = paa(this.m, p);
    return [q[0] + this.t[0], q[1] + this.t[1], q[2] + this.t[2]];
  }

  /** Drej alt i `tegn` om punktet `om`: `drej` grader om lodret (mod venstre), `nik` grader ned. */
  gruppe(om, drej, nik, tegn) {
    const [m0, t0] = [this.m, this.t];
    const o = this.punkt(om);
    this.m = gange(m0, gange(drejZ(drej * GRAD), drejY(nik * GRAD)));
    const o2 = paa(this.m, om);
    this.t = [o[0] - o2[0], o[1] - o2[1], o[2] - o2[2]];
    tegn();
    this.m = m0;
    this.t = t0;
  }

  /** Ellipsoide med midte c og radier r. `drej` er [om x, om y, om z] i grader. */
  el(c, r, mat, { k = 1.5, drej = [0, 0, 0] } = {}) {
    const lokal = gange(drejZ(drej[2] * GRAD), gange(drejY(drej[1] * GRAD), drejX(drej[0] * GRAD)));
    const m = gange(this.m, lokal);
    // Fra figurens rum til ellipsoidens eget: den omvendte drejning (transponeret).
    const inv = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
    const cc = this.punkt(c);
    this.former.push({ type: 0, c: cc, r, inv, k, mat: materiale(mat), R: Math.max(r[0], r[1], r[2]) });
    return this;
  }

  /** Rund kegle fra a (radius r1) til b (radius r2). */
  rk(a, b, r1, r2, mat, { k = 1.5 } = {}) {
    const A = this.punkt(a);
    const B = this.punkt(b);
    const ba = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const l2 = ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2;
    const rr = r1 - r2;
    this.former.push({
      type: 1,
      a: A,
      ba,
      l2,
      rr,
      a2: l2 - rr * rr,
      il2: 1 / l2,
      r1,
      r2,
      k,
      mat: materiale(mat),
      c: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2],
      R: Math.sqrt(l2) / 2 + Math.max(r1, r2),
    });
    return this;
  }

  /** Det samme i begge sider: `tegn(s)` kaldes med s = 1 (venstre) og -1 (højre). */
  par(tegn) {
    tegn(1);
    tegn(-1);
    return this;
  }

  faerdig() {
    let lo = [1e9, 1e9, 1e9];
    let hi = [-1e9, -1e9, -1e9];
    for (const f of this.former) {
      f.cx = f.c[0];
      f.cy = f.c[1];
      f.cz = f.c[2];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], f.c[i] - f.R);
        hi[i] = Math.max(hi[i], f.c[i] + f.R);
      }
    }
    this.midte = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    this.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1;
    return this;
  }
}

function materiale(m) {
  if (Array.isArray(m) || typeof m === 'function') m = { farve: m };
  return { glans: 0.08, pels: 0.5, ...m };
}

// ---------- afstand til figuren ----------

function formAfstand(f, x, y, z) {
  if (f.type === 0) {
    const px = x - f.cx;
    const py = y - f.cy;
    const pz = z - f.cz;
    const i = f.inv;
    const qx = (i[0] * px + i[1] * py + i[2] * pz) / f.r[0];
    const qy = (i[3] * px + i[4] * py + i[5] * pz) / f.r[1];
    const qz = (i[6] * px + i[7] * py + i[8] * pz) / f.r[2];
    const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    if (k0 < 1e-6) return -Math.min(f.r[0], f.r[1], f.r[2]);
    const k1 = Math.sqrt((qx / f.r[0]) ** 2 + (qy / f.r[1]) ** 2 + (qz / f.r[2]) ** 2);
    return (k0 * (k0 - 1)) / k1;
  }
  const pax = x - f.a[0];
  const pay = y - f.a[1];
  const paz = z - f.a[2];
  const b = f.ba;
  const yy = pax * b[0] + pay * b[1] + paz * b[2];
  const zz = yy - f.l2;
  const vx = pax * f.l2 - b[0] * yy;
  const vy = pay * f.l2 - b[1] * yy;
  const vz = paz * f.l2 - b[2] * yy;
  const x2 = vx * vx + vy * vy + vz * vz;
  const y2 = yy * yy * f.l2;
  const z2 = zz * zz * f.l2;
  const k = Math.sign(f.rr) * f.rr * f.rr * x2;
  if (Math.sign(zz) * f.a2 * z2 > k) return Math.sqrt(x2 + z2) * f.il2 - f.r2;
  if (Math.sign(yy) * f.a2 * y2 < k) return Math.sqrt(x2 + y2) * f.il2 - f.r1;
  return (Math.sqrt(x2 * f.a2 * f.il2) + yy * f.rr) * f.il2 - f.r1;
}

/** Afstanden fra et punkt til figurens overflade (negativ indeni). */
export function afstand(fig, x, y, z) {
  let d = 1e9;
  const former = fig.former;
  for (let n = 0; n < former.length; n++) {
    const f = former[n];
    // Former langt væk kan ikke ændre svaret.
    const graense = d + f.k + f.R;
    if (graense < 1e8) {
      const dx = x - f.cx;
      const dy = y - f.cy;
      const dz = z - f.cz;
      if (dx * dx + dy * dy + dz * dz > graense * graense) continue;
    }
    const di = formAfstand(f, x, y, z);
    if (f.k <= 0) {
      if (di < d) d = di;
      continue;
    }
    const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (d - di)) / f.k));
    d = d + (di - d) * h - f.k * h * (1 - h);
  }
  if (fig.forskyd && d < 4) d = fig.forskyd(x, y, z, d);
  return d;
}

/** Materialet i et punkt på overfladen: formernes farver blandet, som formerne smelter sammen. */
function materialeVed(fig, x, y, z, ud) {
  let d = 1e9;
  let r = 0;
  let g = 0;
  let b = 0;
  let glans = 0;
  let pels = 0;
  for (const f of fig.former) {
    const di = formAfstand(f, x, y, z);
    const k = Math.max(f.k, 0.05);
    const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (d - di)) / k));
    if (h > 0) {
      const c = typeof f.mat.farve === 'function' ? f.mat.farve(x, y, z) : f.mat.farve;
      // Farven skifter over et kortere stykke end formen, så pletter og næser ikke flyder ud.
      const hf = trin(0.25, 0.75, h);
      r += (c[0] - r) * hf;
      g += (c[1] - g) * hf;
      b += (c[2] - b) * hf;
      glans += (f.mat.glans - glans) * hf;
      pels += (f.mat.pels - pels) * hf;
    }
    d = d + (di - d) * h - k * h * (1 - h);
  }
  ud.r = r;
  ud.g = g;
  ud.b = b;
  ud.glans = glans;
  ud.pels = pels;
}

// ---------- kamera og lys ----------

const SIN = 0.5;
const COS = Math.sqrt(0.75);
const R2 = Math.SQRT1_2;
/** Kameraet i verden: til højre på skærmen, op på skærmen og ind i billedet. */
const HOEJRE = [R2, -R2, 0];
const OP = [-SIN * R2, -SIN * R2, COS];
const IND = [-COS * R2, -COS * R2, -SIN];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sum = (a, fa, b, fb, c, fc) => [a[0] * fa + b[0] * fb + c[0] * fc, a[1] * fa + b[1] * fb + c[1] * fc, a[2] * fa + b[2] * fb + c[2] * fc];
/** Mod solen: øverst til højre og lidt mod os. */
export const SOL = norm(sum(HOEJRE, 0.5, OP, 0.78, IND, -0.45));

const SOLFARVE = [1.22, 1.14, 1.0];
const HIMMEL = [0.5, 0.62, 0.82];
const GRAES = [0.3, 0.42, 0.16];

/** Drej en retning i verden ind i figurens rum, når figuren vender `vinkel` (0 er mod +x på kortet). */
const iFigur = (v, vinkel) => {
  const c = Math.cos(-vinkel);
  const s = Math.sin(-vinkel);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
};

function skygge(fig, x, y, z, l, laengst) {
  let lys = 1;
  let t = 0.6;
  for (let i = 0; i < 90 && t < laengst; i++) {
    const h = afstand(fig, x + l[0] * t, y + l[1] * t, z + l[2] * t);
    if (h < 0.02) return 0;
    lys = Math.min(lys, (7 * h) / t);
    t += Math.min(2.5, Math.max(0.22, h * 0.9));
  }
  return lys * lys * (3 - 2 * lys);
}

/**
 * Tegn figuren set fra spillets kamera. Figuren vender `vinkel` på kortet. Billedet er w x h punkter med figurens
 * fod (0, 0, 0) i (ax, ay), `skala` punkter pr. enhed, og `fin` x `fin` stråler pr. punkt.
 * Svaret er RGBA (0-255, ikke ganget med alfa).
 */
export function tegnFigur(fig, { vinkel, skala, w, h, ax, ay, fin = 2 }) {
  const ud = new Uint8ClampedArray(w * h * 4);
  const hoejre = iFigur(HOEJRE, vinkel);
  const op = iFigur(OP, vinkel);
  const ind = iFigur(IND, vinkel);
  const sol = iFigur(SOL, vinkel);
  const halv = norm([sol[0] - ind[0], sol[1] - ind[1], sol[2] - ind[2]]);
  const mat = { r: 0, g: 0, b: 0, glans: 0, pels: 0 };
  const m = fig.midte;
  // Figurens midte på skærmen og i dybden.
  const mx = m[0] * hoejre[0] + m[1] * hoejre[1] + m[2] * hoejre[2];
  const my = m[0] * op[0] + m[1] * op[1] + m[2] * op[2];
  const mt = m[0] * ind[0] + m[1] * ind[1] + m[2] * ind[2];
  const R = fig.radius;
  const e = 0.03;
  const sejhed = fig.forskyd ? 0.6 : 0.85;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let j = 0; j < fin; j++) {
        for (let i = 0; i < fin; i++) {
          const sx = (px + (i + 0.5) / fin - ax) / skala;
          const sy = -(py + (j + 0.5) / fin - ay) / skala;
          const afs2 = (sx - mx) ** 2 + (sy - my) ** 2;
          if (afs2 > R * R) continue;
          const dyb = Math.sqrt(R * R - afs2);
          let t = mt - dyb;
          const slut = mt + dyb;
          const ox = hoejre[0] * sx + op[0] * sy;
          const oy = hoejre[1] * sx + op[1] * sy;
          const oz = hoejre[2] * sx + op[2] * sy;
          let ramt = false;
          for (let n = 0; n < 160 && t < slut; n++) {
            const d = afstand(fig, ox + ind[0] * t, oy + ind[1] * t, oz + ind[2] * t);
            if (d < 0.015) {
              ramt = true;
              break;
            }
            t += d * sejhed;
          }
          if (!ramt) continue;
          const x = ox + ind[0] * t;
          const y = oy + ind[1] * t;
          const z = oz + ind[2] * t;
          if (z < 0) continue;
          // Overfladens retning.
          let nx = afstand(fig, x + e, y, z) - afstand(fig, x - e, y, z);
          let ny = afstand(fig, x, y + e, z) - afstand(fig, x, y - e, z);
          let nz = afstand(fig, x, y, z + e) - afstand(fig, x, y, z - e);
          let l = Math.hypot(nx, ny, nz) || 1;
          nx /= l;
          ny /= l;
          nz /= l;
          materialeVed(fig, x, y, z, mat);
          // Pels: små hår giver ujævn farve og en overflade, der ikke er helt glat.
          if (mat.pels > 0) {
            const f = 1.9;
            const a = stoej(x * f, y * f, z * f) - 0.5;
            const b = stoej(x * f + 31.3, y * f + 7.1, z * f + 13.7) - 0.5;
            const c = stoej(x * f * 0.45 + 3, y * f * 0.45 + 9, z * f * 0.45 + 5) - 0.5;
            const p = mat.pels;
            nx += a * 0.5 * p;
            ny += b * 0.5 * p;
            nz += (a - b) * 0.25 * p;
            l = Math.hypot(nx, ny, nz);
            nx /= l;
            ny /= l;
            nz /= l;
            const lysn = 1 + (a * 0.22 + c * 0.2) * p;
            mat.r *= lysn;
            mat.g *= lysn;
            mat.b *= lysn;
          }
          // Hvor meget af himlen punktet kan se (mørkt under maven og mellem benene, og nede ved jorden).
          let aaben = 1;
          for (let q = 1; q <= 5; q++) {
            const hq = 0.5 * q * q * 0.36 + 0.2;
            const qz = z + nz * hq;
            const dq = Math.min(afstand(fig, x + nx * hq, y + ny * hq, qz), qz + 0.4);
            aaben -= (Math.max(0, hq - dq) / hq) * 0.19;
          }
          aaben = Math.max(0.12, aaben);
          const nl = nx * sol[0] + ny * sol[1] + nz * sol[2];
          const sk = nl > -0.25 ? skygge(fig, x + nx * 0.12, y + ny * 0.12, z + nz * 0.12, sol, 70) : 0;
          // Blødt sollys, der når lidt om på skyggesiden (pels og hud slipper lys igennem).
          const dif = Math.max(0, (nl + 0.28) / 1.28) * (0.25 + 0.75 * sk) * (nl > 0 ? 1 : 0.6);
          const himmel = 0.5 + 0.5 * nz;
          const nv = -(nx * ind[0] + ny * ind[1] + nz * ind[2]);
          const kant = (1 - Math.max(0, nv)) ** 3;
          const nh = Math.max(0, nx * halv[0] + ny * halv[1] + nz * halv[2]);
          const glimt = mat.glans * (nh ** (12 + mat.glans * 180)) * sk * (0.4 + mat.glans * 2.2) + kant * 0.1 * aaben * (0.4 + mat.pels);
          const lysr = SOLFARVE[0] * dif + (GRAES[0] + (HIMMEL[0] - GRAES[0]) * himmel) * aaben * 0.62;
          const lysg = SOLFARVE[1] * dif + (GRAES[1] + (HIMMEL[1] - GRAES[1]) * himmel) * aaben * 0.62;
          const lysb = SOLFARVE[2] * dif + (GRAES[2] + (HIMMEL[2] - GRAES[2]) * himmel) * aaben * 0.62;
          sr += mat.r * lysr + glimt;
          sg += mat.g * lysg + glimt;
          sb += mat.b * lysb + glimt * 1.05;
          sa += 1;
        }
      }
      if (sa === 0) continue;
      const o = (py * w + px) * 4;
      // Lidt blødere top, så hvide dyr ikke brænder ud.
      const tone = (v) => fraLin(1 - Math.exp(-1.25 * (v / sa))) * 255 * 1.02;
      ud[o] = tone(sr);
      ud[o + 1] = tone(sg);
      ud[o + 2] = tone(sb);
      ud[o + 3] = (sa / (fin * fin)) * 255;
    }
  }
  return ud;
}

/** Figurens skygge på jorden (sort med alfa), samme mål som tegnFigur. */
export function tegnSkygge(fig, { vinkel, skala, w, h, ax, ay }) {
  const ud = new Uint8ClampedArray(w * h * 4);
  const hoejre = iFigur(HOEJRE, vinkel);
  const op = iFigur(OP, vinkel);
  const ind = iFigur(IND, vinkel);
  const sol = iFigur(SOL, vinkel);
  const m = fig.midte;
  const R = fig.radius;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const sx = (px + 0.5 - ax) / skala;
      const sy = -(py + 0.5 - ay) / skala;
      // Hvor strålen rammer jorden (z = 0).
      const oz = hoejre[2] * sx + op[2] * sy;
      const t = -oz / ind[2];
      const x = hoejre[0] * sx + op[0] * sy + ind[0] * t;
      const y = hoejre[1] * sx + op[1] * sy + ind[1] * t;
      // Langt fra figuren er der ingen skygge.
      const til = Math.hypot(x - m[0], y - m[1]);
      if (til > R * 2.2) continue;
      const sk = skygge(fig, x, y, 0.05, sol, R * 2.4);
      // Tæt under figuren er der også mørkt uden sol.
      let taet = 0;
      for (let q = 1; q <= 4; q++) {
        const hq = q * 1.3;
        taet += Math.max(0, hq - afstand(fig, x, y, hq)) / hq;
      }
      taet = Math.min(1, taet / 2.2);
      const a = Math.min(0.6, (1 - sk) * 0.36 + taet * 0.3);
      if (a < 0.004) continue;
      const o = (py * w + px) * 4;
      ud[o] = 18;
      ud[o + 1] = 40;
      ud[o + 2] = 22;
      ud[o + 3] = a * 255;
    }
  }
  return ud;
}
