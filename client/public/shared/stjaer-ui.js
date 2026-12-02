// Stjær Spillet: fælles topbjælke til minispillene.
//   StjaerUI.start(document.getElementById("top")).then(function (mig) { ... });
// Tegner: hjem til kortet, lyd til/fra og enten spillerens figur (tryk = skift spiller) eller en log ind-knap.
// Spillet virker også uden login og hvis portalen ikke svarer: så er mig = { loggedIn: false, player: null }.
(function (global) {
  "use strict";
  var PORTAL = (global.Stjaer && global.Stjaer.portal) || "https://stjaerspillet.dk";

  function el(tag, cls, label, text) {
    var e = document.createElement(tag);
    e.className = cls;
    if (label) { e.setAttribute("aria-label", label); e.title = label; }
    if (text) { var s = document.createElement("span"); s.setAttribute("aria-hidden", "true"); s.textContent = text; e.appendChild(s); }
    return e;
  }

  function soundButton() {
    var b = el("button", "sj-btn", "Lyd", "");
    b.type = "button";
    b.setAttribute("data-testid", "sound");
    var icon = b.firstChild || b.appendChild(document.createElement("span"));
    icon.setAttribute("aria-hidden", "true");
    function show() {
      var on = !global.StjaerLyd || !global.StjaerLyd.erSlukket();
      icon.textContent = on ? "🔊" : "🔇";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    b.addEventListener("click", function () { if (global.StjaerLyd) global.StjaerLyd.sluk(!global.StjaerLyd.erSlukket()); show(); });
    show();
    return b;
  }

  function playerButton(mig) {
    var b;
    if (mig.loggedIn && mig.player) {
      b = el("button", "sj-btn", "Skift spiller", "");
      var a = el("span", "sj-avatar", null, null); a.textContent = mig.player.avatarEmoji; a.setAttribute("aria-hidden", "true");
      b.appendChild(a);
      if (mig.player.name) { var n = el("span", "sj-name", null, null); n.textContent = mig.player.name; b.appendChild(n); }
      b.setAttribute("data-testid", "player");
      b.addEventListener("click", function () { global.Stjaer.skiftSpiller(); });
    } else {
      b = el("button", "sj-btn", "Log ind", "🔑");
      b.setAttribute("data-testid", "login");
      b.addEventListener("click", function () {
        if (!global.Stjaer) { global.location.href = PORTAL + "/"; return; }
        if (mig.loggedIn) global.Stjaer.skiftSpiller(); else global.Stjaer.logInd();
      });
    }
    b.type = "button";
    return b;
  }

  function start(top) {
    var home = el("a", "sj-btn", "Til kortet", "🏠");
    home.href = PORTAL + "/";
    home.setAttribute("data-testid", "home");
    var left = el("div", "sj-group"), right = el("div", "sj-group");
    left.appendChild(home);
    right.appendChild(soundButton());
    top.textContent = "";
    top.appendChild(left); top.appendChild(right);

    var none = { loggedIn: false, player: null, roles: [] };
    var ask = global.Stjaer ? global.Stjaer.mig().catch(function () { return none; }) : Promise.resolve(none);
    return ask.then(function (mig) {
      right.appendChild(playerButton(mig));
      return mig;
    });
  }

  global.StjaerUI = { start: start };
})(window);
