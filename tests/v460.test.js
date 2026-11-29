// Test v4.6.0 – Barrierecheck: Filtermatrizen und Texte DE/EN
// Aufruf: node tests/v460.test.js
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../src/a11y-check.js"), "utf8");
const i18n = fs.readFileSync(path.join(__dirname, "../src/i18n.js"), "utf8");
let passed = 0, failed = 0;
const ok = (c, msg) => { if (c) passed++; else { failed++; console.log("FEHLER: " + msg); } };

// 1. Matrizen nach Machado, Oliveira & Fernandes (2009), Stärke 1,0
const m = eval("(" + src.match(/const MATRICES = (\{[\s\S]*?\n  \});/)[1] + ")");
const REF = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
for (const k of Object.keys(REF)) {
  ok(JSON.stringify(m[k].flat()) === JSON.stringify(REF[k]), k + ": Matrix weicht ab");
  // Weiß bleibt (fast) weiß: Zeilensummen ≈ 1
  m[k].forEach((row, i) => ok(Math.abs(row[0] + row[1] + row[2] - 1) < 1e-5, k + " Zeile " + i + ": Summe ≠ 1"));
}
ok(/color-interpolation-filters", "linearRGB"/.test(src), "Filter muss in linearem RGB rechnen");

// 2. Jeder benutzte Text hat DE und EN
const keys = new Set();
(src.match(/(?:key|hint): "(cvd_[a-z_]+)"/g) || []).forEach((s) => keys.add(s.match(/"(.+)"/)[1]));
(src.match(/t\("(cvd_[a-z_]+)"/g) || []).forEach((s) => keys.add(s.match(/"(.+)"/)[1]));
["cvd_protan", "cvd_deutan", "cvd_tritan"].forEach((k) => keys.add(k + "_short"));
for (const k of keys) {
  const re = new RegExp(k + ": \\{[^}]*en: \"[^\"]+\"[^}]*de: \"[^\"]+\"", "s");
  ok(re.test(i18n), "Text fehlt oder unvollständig: " + k);
}
ok(keys.size >= 14, "zu wenige Texte gefunden (" + keys.size + ")");

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
