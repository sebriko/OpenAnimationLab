// Test v4.7.0 – Barrierecheck: Schriftgröße prüfen (Rechnung und Texte DE/EN)
// Aufruf: node tests/v470.test.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../src/a11y-check.js"), "utf8");
const i18nSrc = fs.readFileSync(path.join(__dirname, "../src/i18n.js"), "utf8");
let passed = 0, failed = 0;
const ok = (c, msg) => { if (c) passed++; else { failed++; console.log("FEHLER: " + msg); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. a11y-check.js ohne Browser laden (DOM-Attrappe), nur die Rechenfunktionen nutzen
const win = {};
const ctx = {
  window: win,
  document: { readyState: "loading", addEventListener() {} },
  getTranslation: (k, f) => f,
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
const fz = win.fontSizeForDistance, dz = win.distanceForFontSize;
ok(typeof fz === "function" && typeof dz === "function", "Rechenfunktionen fehlen");

// Bildschirm 75″ 16:9: Höhe = 75 · 0,0254 · 9 / √337 = 0,9341 m
const h75 = (75 * 0.0254 * 9) / Math.sqrt(337);
const img75 = { w: (h75 * 16) / 9, h: h75 };
// Großbuchstabe bei 8 m und 22′: 2 · 8 · tan(11′) = 51,2 mm → 51,2 mm · 720/0,9341 / 0,716 = 55,1 px
ok(near(fz(8, 22, 1280, 720, img75), 55.1, 0.1), "8 m, 75″, 22′ ≠ 55,1 px: " + fz(8, 22, 1280, 720, img75));
ok(near(fz(8, 16, 1280, 720, img75), 40.1, 0.1), "8 m, 75″, 16′ ≠ 40,1 px");
// Beamer 3 m breit, 6 m, 22′ → 22,9 px
ok(near(fz(6, 22, 1280, 720, { w: 3, h: 1.6875 }), 22.9, 0.1), "Beamer 3 m, 6 m ≠ 22,9 px");
// Umkehrung: Abstand für 14 px
ok(near(dz(fz(5, 22, 1280, 720, img75), 22, 1280, 720, img75), 5, 1e-9), "Umkehrung stimmt nicht");
// Doppelter Abstand = doppelte Schrift (kleine Winkel)
ok(near(fz(10, 22, 1280, 720, img75) / fz(5, 22, 1280, 720, img75), 2, 1e-9), "nicht proportional zum Abstand");
// Board 4:3 auf 16:9-Bild: Höhe begrenzt, Board 800×600 → gleiche Bildhöhe
ok(near(fz(8, 22, 800, 600, img75), (55.1 * 600) / 720, 0.1), "Board 4:3 falsch eingepasst");
// Sehr breites Board (2:1) auf 16:9: Breite begrenzt → Board kleiner als Bildhöhe
const wide = fz(8, 22, 1440, 720, img75);
ok(wide > 55.1 * 1.05, "Board 2:1: Breite muss begrenzen (" + wide + ")");

// Normwerte im Code
ok(/ARC_MIN: 16,/.test(src) && /ARC_REC: 22,/.test(src), "Sehwinkel 16′/22′ (ISO 9241-303) fehlen");
ok(/LOW_VISION: 1\.4,/.test(src), "Faktor 1,4 (DIN 1450) fehlt");
ok(/CAP: 0\.716,/.test(src), "Großbuchstabenhöhe Arial fehlt");

// 2. Jeder benutzte Text hat DE und EN
const ictx = { window: {}, document: { addEventListener() {}, documentElement: {} }, localStorage: { getItem: () => null }, navigator: { language: "de" }, location: { search: "" }, URLSearchParams };
let T = null;
try {
  const cls = i18nSrc.slice(0, i18nSrc.indexOf("window.i18n = new I18nManager()"));
  vm.createContext(ictx);
  vm.runInContext(cls + "; this.__T = Object.create(I18nManager.prototype); I18nManager.prototype.loadTranslations.call(this.__T);", ictx);
  T = ictx.__T.translations;
} catch (e) { console.log(e); }
ok(T, "i18n.js nicht lesbar");
const keys = new Set();
(src.match(/t\("(fs_[a-z0-9_]*[a-z0-9])"/g) || []).forEach((s) => keys.add(s.match(/"(.+)"/)[1]));
(src.match(/data-fs="(fs_[a-z0-9_]+)"/g) || []).forEach((s) => keys.add(s.match(/"(.+)"/)[1]));
["laptop", "monitor", "d55", "d65", "d75", "d86", "beamer"].forEach((x) => keys.add("fs_screen_" + x));
["small", "tight", "ok"].forEach((x) => keys.add("fs_state_" + x));
["fs_small_1", "fs_small_n", "fs_tight_1", "fs_tight_n"].forEach((k) => keys.add(k));
for (const k of keys) ok(T && T[k] && T[k].de && T[k].en, "Text fehlt oder unvollständig: " + k);
ok(keys.size >= 29, "zu wenige Texte gefunden (" + keys.size + ")");
// Platzhalter in DE und EN gleich
for (const k of keys) {
  if (!T || !T[k]) continue;
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  ok(ph(T[k].de) === ph(T[k].en), "Platzhalter DE/EN verschieden: " + k);
}
// Die alten Texte (v4.6.0) sind unverändert da
ok(T && T.cvd_note && T.cvd_deutan_hint.de === "die häufigste Form", "cvd-Texte verändert");

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
