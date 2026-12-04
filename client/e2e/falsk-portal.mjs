// Kopieret fra age-of-stjaer @ 850eb31
// En falsk udgave af portalen (stjaerspillet.dk, samme domæne som spillet) til browsertestene af kort til Borgmesteren.
// Den svarer som portalens API (docs/portal-api.md): SDK'en, /mig, indholdslageret med godkendelse, billeder og login.
// Alt ligger i hukommelsen i testen, så testene ikke afhænger af den rigtige portal.
import { randomUUID } from 'node:crypto';

import { BASE_URL } from './helpers.mjs';

/** Portalen ligger på samme domæne som spillet (https://stjaerspillet.dk), og spillet under /spil/tog/. */
const PORTAL = new URL(BASE_URL).origin;
const PORTALENS_STIER = /^\/(sdk\/stjaer\.js$|api\/v1\/|log-ind$|profil\/vaelg$)/;

// Portalens SDK, som den ser ud (https://stjaerspillet.dk/sdk/stjaer.js, 3/12-2026), forkortet til det, spillet bruger.
const SDK = `(function (global) {
  "use strict";
  var script = document.currentScript;
  var portal = script && script.src ? new URL(script.src).origin : global.location.origin;
  var sameOrigin = portal === global.location.origin;
  var match = sameOrigin ? /^\\/spil\\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\\/|$)/.exec(global.location.pathname) : null;
  var spil = match ? match[1] : null;
  function api(path, options) {
    var init = Object.assign({ credentials: "include" }, options || {});
    init.headers = Object.assign({ Accept: "application/json" }, spil ? { "X-Stjaer-Spil": spil } : {}, init.headers);
    if (init.body !== undefined && typeof init.body !== "string") {
      init.body = JSON.stringify(init.body);
      init.headers = Object.assign({ "Content-Type": "application/json" }, init.headers);
    }
    return fetch(portal + "/api/v1" + path, init).then(function (r) {
      if (r.status === 204) return null;
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) { var e = new Error(body.fejl || ("Portalen svarede " + r.status)); e.status = r.status; throw e; }
        return body;
      });
    });
  }
  function go(path) {
    var here = global.location;
    var back = sameOrigin ? here.pathname + here.search + here.hash : here.href;
    here.href = portal + path + "?tilbage=" + encodeURIComponent(back);
  }
  global.Stjaer = {
    portal: portal, spil: spil, api: api,
    mig: function () { return api("/mig"); },
    logInd: function () { go("/log-ind"); },
    skiftSpiller: function () { go("/profil/vaelg"); },
    hent: function (type) { return api("/indhold" + (type ? "?type=" + encodeURIComponent(type) : "")); },
    hentEn: function (id) { return api("/indhold/" + id); },
    gem: function (type, title, data, preview) { return api("/indhold", { method: "POST", body: { type: type, title: title, data: data, preview: preview || null } }); },
  };
})(window);`;

export const BARN = { id: '0193f0d2-7c1e-7a55-9d0a-3f0e8b6c2a11', avatar: 'unicorn', avatarEmoji: '🦄', avatarName: 'Enhjørning', name: null, isAdult: false };
export const MARTIN = { id: '0193f0d2-7c1e-7a55-9d0a-3f0e8b6c2a99', avatar: 'owl', avatarEmoji: '🦉', avatarName: 'Ugle', name: 'Martin', isAdult: true };

/** Opret en falsk portal. `spiller` er den, der er logget ind (null: ingen), og `logIndSom` den, login giver. */
export function falskPortal({ spiller = null, admin = false, logIndSom = BARN } = {}) {
  const p = {
    spiller,
    admin,
    /** Alt indhold: { id, type, title, status, ejer, data, preview, createdAt } */
    indhold: [],
    /** De kald, spillet har lavet (metode og sti). */
    kald: [],
    /** Spilnavnet i headeren X-Stjaer-Spil på hvert API-kald. */
    spilnavne: [],
    /** Adresserne, login skal sende spilleren tilbage til. */
    tilbage: [],
    logIndKald: 0,
  };

  const synlig = (i) => p.admin || i.status === 'approved' || (p.spiller && i.ejer === p.spiller.id);
  const ud = (i, medData) => ({
    id: i.id,
    type: i.type,
    title: i.title,
    status: i.status,
    mine: !!p.spiller && i.ejer === p.spiller.id,
    creator: { avatar: i.skaber.avatar, avatarEmoji: i.skaber.avatarEmoji, name: null },
    createdAt: i.createdAt,
    updatedAt: i.createdAt,
    previewUrl: i.preview ? `/api/v1/indhold/${i.id}/billede` : null,
    data: medData ? i.data : null,
    reviewNote: null,
  });

  /** Læg noget i portalen direkte (fx et andet barns indsendte kort). */
  p.laeg = (bane) => {
    const i = { id: randomUUID(), type: 'kort', title: 'Kort', status: 'approved', ejer: 'en-anden', skaber: { avatar: 'fox', avatarEmoji: '🦊' }, data: null, preview: null, createdAt: new Date().toISOString(), ...bane };
    p.indhold.unshift(i);
    return i;
  };
  /** Martin godkender i portalen. */
  p.godkend = (id) => {
    const i = p.indhold.find((x) => x.id === id);
    if (i) i.status = 'approved';
  };

  p.installer = async (context) => {
    await context.route((u) => u.origin === PORTAL && PORTALENS_STIER.test(u.pathname), async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const origin = req.headers()['origin'];
      const cors = origin ? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'Origin' } : {};
      const json = (status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(body) });
      const sti = url.pathname;
      if (sti === '/sdk/stjaer.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: SDK });
      if (sti === '/log-ind' || sti === '/profil/vaelg') {
        // Barnet logger ind med SMS-kode og vælger sin figur; portalen sender det tilbage til spillet.
        p.logIndKald++;
        p.spiller = logIndSom;
        p.tilbage.push(url.searchParams.get('tilbage'));
        return route.fulfill({ status: 302, headers: { location: url.searchParams.get('tilbage') } });
      }
      if (req.method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'access-control-allow-headers': 'Content-Type,Accept' } });
      }
      p.kald.push(`${req.method()} ${sti}`);
      if (!/\/billede$/.test(sti)) p.spilnavne.push(req.headers()['x-stjaer-spil'] ?? null);
      if (sti === '/api/v1/mig') return json(200, { loggedIn: !!p.spiller, player: p.spiller, roles: p.admin ? ['admin'] : [] });
      const billede = sti.match(/^\/api\/v1\/indhold\/([0-9a-f-]+)\/billede$/);
      if (billede) {
        const i = p.indhold.find((x) => x.id === billede[1]);
        if (!i || !synlig(i) || !i.preview) return route.fulfill({ status: 404, body: '' });
        const [hoved, b64] = i.preview.split(',');
        return route.fulfill({ status: 200, contentType: hoved.slice(5, hoved.indexOf(';')), body: Buffer.from(b64, 'base64') });
      }
      const en = sti.match(/^\/api\/v1\/indhold\/([0-9a-f-]+)$/);
      if (en && req.method() === 'GET') {
        const i = p.indhold.find((x) => x.id === en[1]);
        return i && synlig(i) ? json(200, ud(i, true)) : json(404, { fejl: 'Findes ikke.' });
      }
      if (sti === '/api/v1/indhold' && req.method() === 'GET') {
        const type = url.searchParams.get('type');
        return json(200, { items: p.indhold.filter((i) => (!type || i.type === type) && synlig(i)).slice(0, 100).map((i) => ud(i, false)) });
      }
      if (sti === '/api/v1/indhold' && req.method() === 'POST') {
        if (!p.spiller) return json(401, { fejl: 'Log ind og vælg en spiller først.' });
        const body = JSON.parse(req.postData() ?? '{}');
        const i = p.laeg({ type: body.type, title: body.title, status: 'pending', ejer: p.spiller.id, skaber: p.spiller, data: body.data, preview: body.preview });
        return json(201, ud(i, true));
      }
      return json(404, { fejl: 'Findes ikke.' });
    });
  };
  return p;
}
