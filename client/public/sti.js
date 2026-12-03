// Kopieret fra age-of-stjaer @ e178633
// Spillets adresse ender altid på /. Coolify fjerner /spil/tog, før værten ser adressen, så værten kan ikke se, om der
// stod en skråstreg til sidst. Derfor sender siden selv /spil/tog videre til /spil/tog/ (før noget andet hentes).
(function () {
  var sti = '/spil/tog';
  if (location.pathname === sti) location.replace(sti + '/' + location.search + location.hash);
})();
