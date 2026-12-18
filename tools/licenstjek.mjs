// Kopieret fra age-of-stjaer @ 5732eca
// Licenstjek: alt, spillet bruger, skal være gratis og open source.
//   node tools/licenstjek.mjs             tjekker repoet (kør efter npm ci i client/ og dotnet restore)
//   node tools/licenstjek.mjs --self-test tjekker at tjekket selv fanger fejl
// Der tjekkes fem ting:
//   1. npm-pakker i client/ (alle, også dem der følger med andre) har en tilladt licens.
//   2. NuGet-pakker i alle packages.lock.json har en tilladt licens (læses fra pakkens .nuspec).
//   3. Filer i en vendor/-mappe står i TREDJEPART.json med en tilladt licens.
//   4. Klientens HTML henter kun scripts, stylesheets og billeder fra spillet selv eller fra portalen.
//   5. Dockerfile bygger kun på kendte, frie images.
//   6. Hver lydfil i client/musik står i docs/lyd.md på en linje med licensen CC0 eller Stable Audio
//      (vores egen musik, Martin 8/12-2026).
// Bygget over tools/licenstjek.mjs i stjaerspil/mini-games.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'CC0-1.0', 'Unlicense', 'MPL-2.0', 'OFL-1.1', 'CC-BY-4.0', 'Zlib', 'BlueOak-1.0.0', 'Python-2.0']);
export const IMAGES = {
  node: 'MIT',
  'mcr.microsoft.com/dotnet/sdk': 'MIT',
  'mcr.microsoft.com/dotnet/aspnet': 'MIT',
};
export const PORTAL = 'https://stjaerspillet.dk';
const SKIP = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', 'screenshots', 'design']);

/** "MIT", "(MIT OR Apache-2.0)", "MIT AND ISC": OR kræver én tilladt, AND kræver alle. */
export function licenseOk(expr) {
  if (typeof expr !== 'string' || !expr.trim()) return false;
  const clean = expr.replace(/[()]/g, ' ').trim();
  return clean.split(/\s+OR\s+/i).some((alt) => alt.split(/\s+AND\s+/i).every((id) => ALLOWED.has(id.trim())));
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

export function checkNpm(dir) {
  const errors = [];
  const lock = join(dir, 'package-lock.json');
  if (!existsSync(lock)) return existsSync(join(dir, 'package.json')) ? [`${dir}: package-lock.json mangler`] : [];
  const packages = JSON.parse(readFileSync(lock, 'utf8')).packages ?? {};
  for (const [path, info] of Object.entries(packages)) {
    if (!path) continue; // selve spillet
    let license = info.license;
    const pj = join(dir, path, 'package.json');
    if (!license && existsSync(pj)) license = JSON.parse(readFileSync(pj, 'utf8')).license;
    if (!licenseOk(license)) errors.push(`npm-pakke ${path.replace(/^.*node_modules\//, '')}: licens "${license ?? 'ukendt'}" er ikke på listen`);
  }
  return errors;
}

/** Licensen fra en .nuspec: <license type="expression">MIT</license>. Ældre pakker har kun en licenseUrl. */
export function nuspecLicense(xml) {
  return xml.match(/<license\s+type="expression"\s*>([^<]+)<\/license>/)?.[1].trim();
}

export function checkNuget(lockFiles, packagesDir) {
  const errors = [];
  const seen = new Set();
  for (const file of lockFiles) {
    const lock = JSON.parse(readFileSync(file, 'utf8'));
    for (const deps of Object.values(lock.dependencies ?? {})) {
      for (const [name, info] of Object.entries(deps)) {
        if (info.type === 'Project') continue;
        const id = `${name.toLowerCase()}/${info.resolved}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const nuspec = join(packagesDir, id, `${name.toLowerCase()}.nuspec`);
        if (!existsSync(nuspec)) {
          errors.push(`NuGet-pakke ${name} ${info.resolved}: ikke hentet (kør dotnet restore først)`);
          continue;
        }
        const license = nuspecLicense(readFileSync(nuspec, 'utf8'));
        if (!licenseOk(license)) errors.push(`NuGet-pakke ${name} ${info.resolved}: licens "${license ?? 'ukendt'}" er ikke på listen`);
      }
    }
  }
  return errors;
}

export function checkVendor(root, files) {
  const errors = [];
  const manifest = join(root, 'TREDJEPART.json');
  const listed = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : [];
  const byPath = new Map(listed.map((e) => [e.path, e]));
  for (const e of listed) {
    if (!licenseOk(e.license)) errors.push(`TREDJEPART.json: ${e.path} har licensen "${e.license}", som ikke er på listen`);
    if (!e.name || !e.source) errors.push(`TREDJEPART.json: ${e.path} mangler name eller source`);
    if (!existsSync(join(root, e.path))) errors.push(`TREDJEPART.json: ${e.path} findes ikke`);
  }
  for (const file of files) {
    const rel = relative(root, file).split(sep).join('/');
    if (rel.split('/').includes('vendor') && !byPath.has(rel)) errors.push(`${rel}: ligger i vendor/ men står ikke i TREDJEPART.json`);
  }
  return errors;
}

export function checkHtml(rel, html) {
  const errors = [];
  for (const m of html.matchAll(/<(script|link|img|audio|video|source|iframe|object|embed)\b[^>]*?\b(?:src|href|data)\s*=\s*["']?([^"'\s>]+)/gi)) {
    const url = m[2];
    if (/^(https?:)?\/\//i.test(url) && !(url === PORTAL || url.startsWith(PORTAL + '/'))) errors.push(`${rel}: henter ${url} udefra (kun ${PORTAL} er tilladt)`);
  }
  return errors;
}

export function checkDockerfile(rel, text) {
  const errors = [];
  const stages = new Set([...text.matchAll(/^\s*FROM\s+.*\s+AS\s+(\S+)/gim)].map((m) => m[1].toLowerCase()));
  for (const m of text.matchAll(/^\s*FROM\s+(?:--\S+\s+)*(\S+)/gim)) {
    const image = m[1].split('@')[0].replace(/:[^/]+$/, '').replace(/^docker\.io\/(library\/)?/, '');
    if (stages.has(image.toLowerCase())) continue;
    if (!IMAGES[image] || !licenseOk(IMAGES[image])) errors.push(`${rel}: image ${image} er ikke på listen over frie images`);
  }
  return errors;
}

/** Licenser, en fil i client/musik må have: CC0 eller musik, vi selv har lavet med Stable Audio (Martin 8/12-2026). */
export const MUSIK_LICENS = /\bCC0\b|\bStable Audio\b/;

/** Lydfilerne (navne) mod docs/lyd.md: hver fil skal stå i en tabellinje med CC0 eller Stable Audio. */
export function checkMusik(filer, doc) {
  const linjer = doc.split('\n').filter((l) => l.startsWith('|'));
  return filer
    .filter((f) => !linjer.some((l) => l.includes('`' + f + '`') && MUSIK_LICENS.test(l)))
    .map((f) => `client/musik/${f}: står ikke i docs/lyd.md med licensen CC0 eller Stable Audio`);
}

export function checkRepo(root, packagesDir) {
  const files = walk(root);
  const rel = (f) => relative(root, f).split(sep).join('/');
  const errors = [
    ...checkNpm(join(root, 'client')),
    ...checkNuget(files.filter((f) => f.endsWith('packages.lock.json')), packagesDir),
    ...checkVendor(root, files),
  ];
  const musik = join(root, 'client', 'musik');
  if (existsSync(musik)) {
    const docSti = join(root, 'docs', 'lyd.md');
    errors.push(...checkMusik(readdirSync(musik), existsSync(docSti) ? readFileSync(docSti, 'utf8') : ''));
  }
  for (const file of files) {
    const r = rel(file);
    if (r.startsWith('client/') && /\.html?$/i.test(r)) errors.push(...checkHtml(r, readFileSync(file, 'utf8')));
    if (/(^|\/)Dockerfile$/.test(r)) errors.push(...checkDockerfile(r, readFileSync(file, 'utf8')));
  }
  return errors;
}

function selfTest() {
  const must = (ok, what) => {
    if (!ok) {
      console.error('Selvtest fejlede: ' + what);
      process.exit(1);
    }
  };
  must(licenseOk('MIT') && licenseOk('(MIT OR GPL-3.0)') && licenseOk('MIT AND ISC'), 'tilladte licenser');
  must(!licenseOk('GPL-3.0') && !licenseOk('MIT AND GPL-3.0') && !licenseOk(undefined) && !licenseOk('UNLICENSED'), 'forbudte licenser');
  must(nuspecLicense('<license type="expression">Apache-2.0</license>') === 'Apache-2.0', 'licens fra nuspec');
  must(nuspecLicense('<licenseUrl>https://example.com/eula</licenseUrl>') === undefined, 'nuspec uden licensudtryk');
  must(checkHtml('a.html', '<script src="https://cdn.example.com/x.js"></script>').length === 1, 'fremmed script');
  must(checkHtml('a.html', '<script src="//cdn.example.com/x.js"></script>').length === 1, 'fremmed script uden protokol');
  must(checkHtml('a.html', '<script src="https://stjaerspillet.dk.evil.example/x.js"></script>').length === 1, 'domæne der ligner portalen');
  must(checkHtml('a.html', '<script src="https://stjaerspillet.dk/sdk/stjaer.js"></script><script src="/src/main.ts"></script>').length === 0, 'portalens script og egne filer');
  must(checkDockerfile('Dockerfile', 'FROM ubuntu:24.04').length === 1, 'ukendt image');
  must(checkDockerfile('Dockerfile', 'FROM node:22-alpine AS client\nFROM mcr.microsoft.com/dotnet/aspnet:10.0\nCOPY --from=client /a /b').length === 0, 'kendte images');
  must(checkDockerfile('Dockerfile', 'FROM node:22 AS a\nFROM a').length === 0, 'byggetrin som image');
  must(checkMusik(['a.mp3'], '| `a.mp3` | Titel | CC0 |').length === 0, 'musik med CC0');
  must(checkMusik(['a.mp3', 'b.mp3'], '| `a.mp3` | Titel | CC0 |\n| `b.mp3` | Titel | CC-BY 4.0 |').length === 1, 'musik uden CC0');
  must(checkMusik(['c.mp3'], 'c.mp3 er CC0').length === 1, 'musik uden tabellinje');
  must(checkMusik(['d.mp3'], '| `d.mp3` | Titel | Stable Audio (egen) |').length === 0, 'musik fra Stable Audio');
  console.log('Selvtest ok');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--self-test')) selfTest();
  else {
    const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
    const packagesDir = process.env.NUGET_PACKAGES ?? join(homedir(), '.nuget', 'packages');
    const errors = checkRepo(root, packagesDir);
    errors.forEach((e) => console.error('✗ ' + e));
    if (errors.length) process.exit(1);
    console.log('Licenstjek ok');
  }
}
