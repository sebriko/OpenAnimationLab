// Test v4.9.0 – Formular: eingebettetes Bild wieder als Datei speichern
// Aufruf: node tests/v490.test.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../src/core/Form.js"), "utf8");
let passed = 0, failed = 0;
const ok = (c, msg) => { if (c) passed++; else { failed++; console.log("FEHLER: " + msg); } };

// Nur die neuen Hilfsfunktionen ausschneiden (Form.js braucht sonst ein DOM)
const start = src.indexOf("function readEmbeddedFileSource");
const end = src.indexOf("// Knopf „Als Datei speichern“");
ok(start > 0 && end > start, "Hilfsfunktionen nicht gefunden");
let code = "";
const runCtx = { wrapperLineCount: 0, lineMap: null };
const ctx = {
  window: { __codeErrorContext: runCtx },
  editor: { getValue: () => code },
  Proxy, Reflect,
  atob: (s) => Buffer.from(s, "base64").toString("binary"),
  Blob: class { constructor(parts, opt) { this.parts = parts; this.type = opt.type; } },
  Uint8Array,
};
vm.createContext(ctx);
vm.runInContext(src.slice(start, end), ctx);
const read = (v, k) => { const r = ctx.readEmbeddedFileSources(v, k); return r.sources ? (r.sources.length === 1 ? r.sources[0] : r.sources) : r.reason; };
const build = ctx.buildEmbeddedFile;

const png = "data:image/png;base64,iVBORw0KGgo=";
// 1. Literal im Feld (mit und ohne Anführungszeichen)
ok(read(png, "png") === png, "PNG ohne Anführungszeichen");
ok(read('"' + png + '"', "png") === png, "PNG mit Anführungszeichen");
// 2. Variablenname → Text aus dem Code
code = 'let board = new Board(1280, 720);\nconst bildDaten = "' + png + '";\nlet foto = new SimplePNG(bildDaten);';
ok(read("bildDaten", "png") === png, "Variable mit const");
code = "let grafik;\ngrafik = `<svg viewBox=\"0 0 10 10\"><text>a \\`b\\`</text></svg>`;";
ok(read("grafik", "svg") === '<svg viewBox="0 0 10 10"><text>a `b`</text></svg>', "Variable mit Zuweisung und Backticks");
ok(read("gibtsNicht", "svg") === "run", "unbekannte Variable");
// 3. SVG-Literal im Feld: \` zurückwandeln
ok(read('<svg><text>\\`x\\`</text></svg>', "svg") === "<svg><text>`x`</text></svg>", "Backtick im SVG");
// 4. Leer oder Unsinn → nichts speichern
ok(read("", "png") === "empty" && read('"hallo welt"', "png") === "empty", "leer/Unsinn");
// 4b. Zusammengesetzt (Wagenheber): Bild aus dem letzten Lauf, nach Codezeile
const full1 = '<svg xmlns="http://www.w3.org/2000/svg" width="100"><g/></svg>';
const full2 = '<svg xmlns="http://www.w3.org/2000/svg" width="80"><g/></svg>';
const made = [];
class FakeSVG { constructor(t) { made.push(t); } }
ctx.SvgJSEdu = { SimpleSVG: FakeSVG };
let nextLine = 0;
ctx.extractLineFromStack = () => nextLine;
// Überwachung neu installieren (SvgJSEdu gibt es erst jetzt)
const iife = src.slice(src.indexOf("(function watchEmbeddedImages()"), src.indexOf("})();", src.indexOf("(function watchEmbeddedImages()")) + 5);
vm.runInContext(iife, ctx);
ok(ctx.SvgJSEdu.SimpleSVG !== FakeSVG, "Überwachung nicht installiert");
code = "let board = new Board(1280, 720);\nfunction k(i) {\n  const svg = new SimpleSVG(\n    '<svg width=\"' + i + '\"><g/></svg>');\n  return svg;\n}\nconst a = k(1), b = k(2);\nlet c = new SimpleSVG(gibt);";
nextLine = 3; const o1 = new ctx.SvgJSEdu.SimpleSVG(full1);
nextLine = 3; new ctx.SvgJSEdu.SimpleSVG(full2);
nextLine = 3; new ctx.SvgJSEdu.SimpleSVG(full2);
nextLine = 8; new ctx.SvgJSEdu.SimpleSVG("kein svg");
ok(made.length === 4 && o1 instanceof FakeSVG, "Konstruktor läuft normal");
const expr = "<svg width=\"' + i + '\"><g/></svg>";   // wie das Formular es zeigt
const r1 = ctx.readEmbeddedFileSources(expr, "svg", 3);
ok(r1.sources && r1.sources.length === 2 && r1.sources[0] === full1 && r1.sources[1] === full2, "Zeile 3 → 2 Bilder (doppelte einmal)");
ok(ctx.readEmbeddedFileSources(expr, "svg", 2).sources.length === 2, "Cursor in der new-Zeile");
ok(ctx.readEmbeddedFileSources("gibt", "svg", 7).reason === "run", "andere Zeile ohne Bild → Hinweis");
// neuer Lauf → alte Bilder gelten nicht mehr
ctx.window.__codeErrorContext = { wrapperLineCount: 0, lineMap: null };
ok(ctx.readEmbeddedFileSources(expr, "svg", 3).reason === "run", "nach neuem Lauf ohne Bild → Hinweis");
// 5. Dateien bauen
const f1 = build(png);
ok(f1.extension === "png" && f1.blob.type === "image/png", "PNG-Datei");
ok(Buffer.from(f1.blob.parts[0]).toString("base64") === "iVBORw0KGgo=", "PNG-Bytes unverändert");
ok(build("data:image/jpeg;base64,/9j/").extension === "jpg", "JPEG → .jpg");
ok(build("data:image/svg+xml;base64,PHN2Zz4=").extension === "svg", "SVG als data-URL");
const f2 = build('<svg viewBox="0 0 1 1"><use xlink:href="#a"/></svg>');
ok(f2.extension === "svg" && /xmlns="http:\/\/www.w3.org\/2000\/svg"/.test(f2.blob.parts[0]) && /xmlns:xlink=/.test(f2.blob.parts[0]), "xmlns ergänzt");
const f3 = build('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
ok((f3.blob.parts[0].match(/xmlns=/g) || []).length === 1, "xmlns nicht doppelt");
ok(build(null) === null, "null → nichts");
// 6. Texte DE/EN vorhanden
const i18n = fs.readFileSync(path.join(__dirname, "../src/i18n.js"), "utf8");
for (const k of ["save_as_file", "save_svg_file_hint", "save_image_file_hint", "file_saved", "nothing_to_save", "save_needs_run"]) {
  ok(new RegExp(k + ": \\{\\s*en: \"[^\"]+\",\\s*de: \"[^\"]+\"").test(i18n), "Text fehlt: " + k);
}

console.log(`v490: ${passed} ok, ${failed} Fehler`);
process.exit(failed ? 1 : 0);
