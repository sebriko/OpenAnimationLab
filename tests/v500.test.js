// Test v5.0.0 – Zeichnen auf der Bühne: erzeugter Code
// Aufruf: node tests/v500.test.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "../src/draw-tool.js"), "utf8");
let passed = 0, failed = 0;
const ok = (c, msg) => { if (c) passed++; else { failed++; console.log("FEHLER: " + msg); } };
const eq = (a, b, msg) => ok(a === b, msg + "\n  erwartet: " + b + "\n  erhalten: " + a);

let code = "";
let lang = "de";
const ctx = {
  document: { readyState: "loading", addEventListener() {} }, // Oberfläche nicht bauen
  editor: { getValue: () => code },
  getTranslation: (k, f) => f,
};
ctx.window = ctx;
ctx.window.i18n = { getCurrentLanguage: () => lang };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const dt = ctx.drawTool;
const st = dt._state;
const gen = (kind, g) => dt._codeFor(kind, g).join("\n");

// 1. Rechteck mit Füllung und Rand: Rand per setBorder (wirkt in SVG.js und PixiJS)
eq(gen("rect", { x: 100, y: 80, w: 200, h: 120 }),
  "let rechteck1 = new Rectangle(200, 120, 0x9FC5E8);\nrechteck1.setBorder(0x444444, 2);\nrechteck1.x = 100;\nrechteck1.y = 80;",
  "Rechteck");

// 2. Fortlaufende Namen: nächste freie Nummer aus dem Code
code = "let kreis1 = new Circle(5);\nlet kreis7 = new Circle(5);";
eq(dt._codeFor("circle", { x: 1, y: 2, r: 30 })[0], "let kreis8 = new Circle(30, 0x9FC5E8);", "Kreis-Nummer");
code = "";

// 3. Ohne Füllung / ohne Rand
st.fill = null;
eq(dt._codeFor("ellipse", { x: 0, y: 0, rx: 80, ry: 40 })[0], "let ellipse1 = new Ellipse(80, 40, null);", "Ellipse ohne Füllung");
st.fill = 0xffd966; st.line = null;
eq(gen("rect", { x: 1, y: 2, w: 3, h: 4 }), "let rechteck1 = new Rectangle(3, 4, 0xFFD966);\nrechteck1.x = 1;\nrechteck1.y = 2;", "Rechteck ohne Rand");

// 4. Linie und Pfeil nehmen ohne Linienfarbe die Füllfarbe; Spitze wächst ab 3 px
eq(gen("line", { x1: 0, y1: 0, x2: 10, y2: 20 }), "let linie1 = new Line(0, 0, 10, 20, 0xFFD966, 2);", "Linie ohne Linienfarbe");
st.line = 0x2e75b6; st.thick = 6;
eq(gen("arrow", { x1: 0, y1: 0, x2: 100, y2: 0 }), "let pfeil1 = new Arrow(0, 0, 100, 0, 0x2E75B6, 6, 30, 18);", "dicker Pfeil");
st.thick = 2;
eq(gen("arrow", { x1: 0, y1: 0, x2: 100, y2: 0 }), "let pfeil1 = new Arrow(0, 0, 100, 0, 0x2E75B6, 2);", "Pfeil Standardspitze");

// 5. Linienzug offen und geschlossen (letzter Punkt = erster, dann setFillColor)
eq(gen("path", { points: [[1, 2], [3, 4]], closed: false }), "let form1 = new LinePath([[1, 2], [3, 4]], 0x2E75B6, 2);", "offener Linienzug");
eq(gen("path", { points: [[0, 0], [10, 0], [5, 9]], closed: true }),
  "let form1 = new LinePath([[0, 0], [10, 0], [5, 9], [0, 0]], 0x2E75B6, 2);\nform1.setFillColor(0xFFD966);", "Fläche");
st.line = null;
eq(dt._codeFor("path", { points: [[0, 0], [10, 0], [5, 9]], closed: true })[0],
  "let form1 = new LinePath([[0, 0], [10, 0], [5, 9], [0, 0]], 0xFFD966, 0);", "Fläche ohne Rand");
st.line = 0x444444;

// 6. Text: Anführungszeichen ohne Backslash (das OAL verdoppelt Backslashes)
eq(dt._codeFor("text", { text: "Hallo", x: 0, y: 0 })[0], 'let text1 = new Text("Hallo", "Arial", 24, 0x444444);', "Text");
eq(dt._codeFor("text", { text: 'Sag "Hi"', x: 0, y: 0 })[0], "let text1 = new Text('Sag \"Hi\"', \"Arial\", 24, 0x444444);", "Text mit \"");
ok(!/\\/.test(dt._codeFor("text", { text: "a\"b'c", x: 0, y: 0 })[0]), "Text mit beiden Anführungszeichen ohne Backslash");

// 7. Englische Oberfläche: englische Namen
lang = "en";
eq(dt._codeFor("rect", { x: 0, y: 0, w: 5, h: 5 })[0], "let rect1 = new Rectangle(5, 5, 0xFFD966);", "EN rect");
eq(dt._codeFor("path", { points: [[0, 0], [1, 1]] })[0].slice(0, 10), "let shape1", "EN shape");
eq(dt._codeFor("text", { text: "Hi", x: 0, y: 0 })[0].slice(0, 10), "let label1", "EN label");

// 8. Erzeugter Code ist gültiges JavaScript
lang = "de";
const all = ["rect", "circle", "ellipse", "line", "arrow", "path", "text"].map((k) =>
  gen(k, { x: 1, y: 2, w: 3, h: 4, r: 5, rx: 6, ry: 7, x1: 0, y1: 0, x2: 9, y2: 9, points: [[0, 0], [5, 5], [9, 0]], closed: true, text: "x" })).join("\n");
try { new vm.Script(all); passed++; } catch (e) { failed++; console.log("FEHLER: Syntax " + e.message); }


// 9. Formular: feste Werte aus Zeilen unter dem Konstruktor (Form.js)
{
  const fsrc = fs.readFileSync(path.join(__dirname, "../src/core/Form.js"), "utf8");
  const a = fsrc.indexOf("const CODE_LINE_LITERAL");
  const b = fsrc.indexOf("// ===== MAIN FORM CLASS =====");
  ok(a > 0 && b > a, "Form.js-Hilfen nicht gefunden");
  const fctx = {};
  vm.createContext(fctx);
  vm.runInContext(fsrc.slice(a, b) + "\nthis.find = findLiteralCodeLines; this.build = buildLiteralCodeLine;", fctx);
  const src2 = [
    "let kreis1 = new Circle(60, 0x9FC5E8);",
    "kreis1.setBorder(0x444444, 2);",
    "kreis1.x = 500;",
    "kreis1.y = breite / 2;", // berechnet – nicht im Formular
    "  kreis1.x = 7;", // eingerückt – nicht im Formular
    "kreis1.visible = false; // aus",
    "kreis1.addPoint(1, 2);", // keine set…-Methode
    "kreis10.x = 3;", // anderer Name
    "kreis1.x = 510;", // letzte Zuweisung gilt
  ].join("\n");
  const found = fctx.find(src2, "kreis1", ["x", "y", "visible"], ["setBorder", "addPoint"]);
  eq(found.map((f) => f.key + ":" + f.args.join("|")).join(" "), "setBorder:0x444444|2 visible:false x:510", "Zeilen erkannt");
  const vis = found.find((f) => f.key === "visible");
  eq(fctx.build("kreis1", vis, ["true"]), "kreis1.visible = true; // aus", "Kommentar bleibt");
  eq(fctx.build("kreis1", found[0], ["0xC0392B", "4"]), "kreis1.setBorder(0xC0392B, 4);", "Methode neu");
  eq(fctx.find('t.setText("a, b");', "t", [], ["setText"])[0].args[0], '"a, b"', "Text mit Komma");
}


// 10. Ziehen: Argumente trennen und neue Geometrie
eq(JSON.stringify(dt._splitArgs('[[1, 2], [3, 4]], 0x444444, 2')), '["[[1, 2], [3, 4]]","0x444444","2"]', "Argumente mit Liste");
eq(JSON.stringify(dt._splitArgs('"a, b", "Arial", 24')), '["\\"a, b\\"","\\"Arial\\"","24"]', "Argumente mit Text");
{
  const g0 = { kind: "rect", x: 100, y: 100, w: 200, h: 100, size: true };
  eq(JSON.stringify(dt._dragGeometry(g0, null, [0, 0], 30, -10)), JSON.stringify({ kind: "rect", x: 130, y: 90, w: 200, h: 100, size: true }), "Rechteck verschieben");
  const g = dt._dragGeometry(g0, "nw", [50, 60], 0, 0);
  eq([g.x, g.y, g.w, g.h].join(","), "50,60,250,140", "Rechteck: Ecke oben links ziehen, unten rechts bleibt");
  const p0 = { kind: "path", pts: [[0, 0], [10, 0], [5, 9], [0, 0]] };
  eq(JSON.stringify(dt._dragGeometry(p0, "p0", [2, 3], 0, 0).pts), "[[2,3],[10,0],[5,9],[2,3]]", "Fläche: erster Punkt zieht den Schlusspunkt mit");
  eq(dt._dragGeometry({ kind: "circle", x: 0, y: 0, r: 5, size: true }, "r", [30, 40], 0, 0).r, 50, "Kreis-Radius");
}


// 11. Weitere Objekte: gültiger Code, Timer zum Start-Knopf, Optionen in einer Gruppe
{
  lang = "de";
  code = "";
  const kinds = ["polygon", "arc", "spring", "dimension", "plot", "formula", "button", "play", "slider", "checkbox", "radio", "stepper", "dropdown"];
  const g = { x: 10, y: 20, r: 30, w: 100, h: 50, x1: 0, y1: 0, x2: 50, y2: 0 };
  const all = kinds.map((k) => dt._codeFor(k, g).join("\n")).join("\n");
  try { new vm.Script(all); passed++; } catch (e) { failed++; console.log("FEHLER: Syntax weitere Objekte " + e.message); }
  const play = dt._codeFor("play", g);
  eq(play[0], "let timer1 = new Timer();", "Start-Knopf bringt seinen Timer mit");
  ok(play.some((l) => l.startsWith("let start1 = new PlayButton(timer1,")), "PlayButton nutzt den Timer");
  code = 'let option1 = new RadioButton("gruppe1", true, 24, "Option 1");';
  eq(dt._codeFor("radio", g)[0], 'let option2 = new RadioButton("gruppe1", false, 24, "Option 2");', "zweite Option nicht angewählt");
  code = "";
  eq(dt._codeFor("plot", g)[0], "let diagramm1 = new Plot(10, 20, 100, 50, 0, 10, 0, 10);", "Diagramm");
  eq(dt._codeFor("svg", { src: '<svg width="1"/>', scale: 0.5, x: 0, y: 0 }).join(" | "), 'let grafik1 = new SimpleSVG(`<svg width="1"/>`); | grafik1.x = 0; | grafik1.y = 0; | grafik1.setScale(0.5, 0.5);', "SVG-Bild mit Maßstab");
  lang = "en";
  eq(dt._codeFor("button", g)[0], 'let button1 = new Button("Start", 140, 44);', "EN button");
}

console.log(`v5.0.0 Zeichnen: ${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
