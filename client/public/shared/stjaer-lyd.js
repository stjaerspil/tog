// Stjær Spillet: fælles lyde, lavet i browseren (Web Audio). Ingen lydfiler, så intet at hente og ingen licenser.
//   StjaerLyd.klokke(392);  StjaerLyd.rigtigt();  StjaerLyd.forkert();  StjaerLyd.tryk();  StjaerLyd.plop();
//   StjaerLyd.sluk(true/false);  StjaerLyd.erSlukket();
(function (global) {
  "use strict";
  var KEY = "stjaer:lyd-slukket", ctx = null, muted = false;
  try { muted = global.localStorage.getItem(KEY) === "1"; } catch (e) { /* privat vindue */ }

  function audio() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  // iOS giver først lyd efter et tryk: væk lyden ved første berøring.
  ["pointerdown", "keydown"].forEach(function (ev) {
    global.addEventListener(ev, function once() { audio(); global.removeEventListener(ev, once, true); }, true);
  });

  function tone(freq, start, dur, type, gain) {
    var c = audio();
    if (!c || muted) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // En klokke er grundtonen plus nogle skæve overtoner, der dør hurtigere ud.
  var PARTIALS = [[0.5, 0.22, 1.6], [1, 0.5, 1.4], [1.19, 0.18, 1.0], [1.5, 0.14, 0.8], [2, 0.2, 0.7], [2.51, 0.08, 0.45], [3.01, 0.05, 0.3]];
  function klokke(freq, start) {
    PARTIALS.forEach(function (p) { tone(freq * p[0], start || 0, p[2], "sine", p[1] * 0.5); });
  }

  global.StjaerLyd = {
    klokke: klokke,
    plop: function () {
      var c = audio();
      if (!c || muted) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = "sine"; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.18);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.25);
    },
    tryk: function () { tone(660, 0, 0.08, "triangle", 0.15); },
    rigtigt: function () { tone(784, 0, 0.14, "triangle", 0.2); tone(1047, 0.11, 0.22, "triangle", 0.2); },
    forkert: function () { tone(220, 0, 0.22, "triangle", 0.2); tone(185, 0.16, 0.32, "triangle", 0.2); },
    sluk: function (on) { muted = !!on; try { global.localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) { /* ok */ } },
    erSlukket: function () { return muted; }
  };
})(window);
