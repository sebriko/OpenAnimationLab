/**
 * draw-tool.js – Zeichnen auf der Bühne (v5.0.0)
 *
 * Eine Zeichenleiste über der Vorschau (standardmäßig sichtbar; der Knopf
 * „Zeichnen“ unten rechts blendet sie aus und ein). Was man mit der Maus
 * zeichnet, steht danach als Code im Editor – der Code bleibt das Original,
 * die Zeichnung ist nur eine zweite Art, ihn zu schreiben. Nach jeder Form
 * läuft der Code neu (▶).
 *
 * Ohne gewähltes Werkzeug bleibt die Animation bedienbar wie immer.
 * Auswählen (Pfeil): Objekt anklicken → Rahmen mit Griffen. Ziehen verschiebt,
 * Griffe ändern die Größe (Rechteck, Kreis, Ellipse) bzw. Punkte (Linie, Pfeil,
 * Linienzug). Doppelklick: Text direkt ändern, sonst Formular (wie das grüne „i“).
 * Nur feste Zahlen im Code lassen sich ziehen; berechnete bleiben, wie sie sind.
 *
 * Seit 5.8.0 auch Objekte ohne eigenen Namen (in Funktionen, Schleifen, mit
 * berechneten Werten): Das Lab merkt sich beim Erzeugen die Code-Zeile. Klick =
 * Rahmen und Schild „Zeile …“ (springt in den Code), Doppelklick = Formular,
 * wenn die Zeile eins hergibt. Verschieben bleibt festen Zahlen vorbehalten.
 *
 * Ohne Neustart: Neue Formen und Änderungen gehen direkt an die laufende Bühne
 * (Objekt erzeugen bzw. x, setWidth, setPoints …) und nur die Zahlen in den Code.
 * Kein Ladekreis, die Animation läuft weiter. ▶ führt wie immer alles neu aus.
 * Zeichnen: Rechteck, Kreis, Ellipse, Linie, Pfeil, Linienzug, Text; in Klappmenüs
 * „Mehr“ (Vieleck, Bogen, Feder, Bemaßung, Diagramm, Formel), „Bedienelemente“
 * (Knopf, Start/Pause, Regler, Häkchen, Option, Zahlenfeld, Auswahlliste) und „Bild“.
 * Raster: Punkte rasten auf 10 px ein (Alt-Taste: frei).
 * Umschalt: Quadrat, Kreis, Winkel in 15°-Schritten. Esc: Werkzeug ab.
 *
 * Platz: Die Leiste liegt über der Vorschau, die Vorschau rückt um ihre Höhe
 * nach unten (body.draw-bar, CSS-Variable --draw-band) – die Bühne wird dabei
 * vom Board selbst neu eingepasst. Kern und Exporte bleiben unverändert.
 *
 * Erzeugte Klassen: Rectangle, Circle, Ellipse, Line, Arrow, LinePath, Text –
 * nur Konstruktor, x, y, setBorder und setFillColor, in SVG.js und PixiJS gleich.
 *
 * @license MIT
 * @author Sebastian Rikowski
 */

(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const GRID = 10; // Einrasten in px (Board-Koordinaten)
  const GRID_LINES = 50; // sichtbare Hilfslinien
  const CLOSE_DIST = 12; // Bildschirm-px: Klick auf den ersten Punkt schließt
  const TEXT_SIZE = 24;
  const NONE = null;
  const STORE_KEY = "oal-draw-bar";

  // Gedämpfte Farben (Hausstil), dazu „keine“ und eine eigene Farbe
  const PALETTE = [
    0x444444, 0x999999, 0xd6d6d2, 0xffffff,
    0xc0392b, 0xe06666, 0xf6b26b, 0xffd966,
    0x93c47d, 0x17a03a, 0x9fc5e8, 0x2e75b6,
  ];

  const TOOLS = [
    { id: "select", icon: '<path d="M6 3l12 9-5.5 1.2L15 19l-2.4 1.1-2.6-5.8L6 18z" fill="currentColor" stroke="none"/>' },
    { id: "rect", icon: '<rect x="4" y="6" width="16" height="12" rx="1"/>' },
    { id: "circle", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>' },
    { id: "ellipse", icon: '<ellipse cx="12" cy="12" rx="9" ry="6"/>' },
    { id: "line", icon: '<line x1="5" y1="19" x2="19" y2="5"/>' },
    { id: "arrow", icon: '<line x1="5" y1="19" x2="18" y2="6"/><polyline points="10,5 18,5 18,13" fill="none"/>' },
    { id: "path", icon: '<polyline points="4,18 9,7 14,14 20,5" fill="none"/><circle cx="4" cy="18" r="1.6" fill="currentColor"/><circle cx="9" cy="7" r="1.6" fill="currentColor"/><circle cx="14" cy="14" r="1.6" fill="currentColor"/><circle cx="20" cy="5" r="1.6" fill="currentColor"/>' },
    { id: "text", icon: '<path d="M6 6h12M12 6v13M9 19h6"/>' },
  ];

  // Weitere Objekte in drei Klappmenüs (mode: wie gezeichnet wird)
  //   rect = aufziehen · circle = von der Mitte aus · line = von Punkt zu Punkt
  //   click = an der Stelle einsetzen · file = Datei wählen, Bild in die Mitte
  const GROUPS = [
    {
      id: "more",
      icon: '<path d="M5 19l7-14 7 14z"/><circle cx="18" cy="7" r="2.5"/>',
      items: [
        { id: "polygon", cls: "Polygon", mode: "circle", icon: '<path d="M12 3l8 6-3 10H7L4 9z"/>' },
        { id: "arc", cls: "Arc", mode: "circle", icon: '<path d="M5 15a8 8 0 0 1 14 0"/><path d="M19 15l-3-1M19 15l1-3"/>' },
        { id: "spring", cls: "Spring", mode: "line", icon: '<path d="M4 12h2l2-5 3 10 3-10 3 10 2-5h1"/>' },
        { id: "dimension", cls: "LengthLabel", mode: "line", icon: '<path d="M4 17h16M4 14v6M20 14v6M7 17l-2 0M17 17h2"/><path d="M9 10h6" stroke-dasharray="2 2"/>' },
        { id: "plot", cls: "Plot", mode: "rect", icon: '<path d="M4 4v16h16"/><path d="M7 16c3-8 6-8 11-10"/>' },
        { id: "formula", cls: "MathForm", mode: "click", icon: '<path d="M6 6h12l-6 6 6 6H6"/>' },
      ],
    },
    {
      id: "gui",
      icon: '<rect x="3" y="7" width="18" height="10" rx="3"/><circle cx="15" cy="12" r="3" fill="currentColor"/>',
      items: [
        { id: "button", cls: "Button", mode: "click", icon: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M8 12h8"/>' },
        { id: "play", cls: "PlayButton", mode: "click", icon: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>' },
        { id: "slider", cls: "ButtonSlider", mode: "click", icon: '<path d="M3 12h18"/><rect x="11" y="7" width="5" height="10" rx="1" fill="currentColor"/>' },
        { id: "checkbox", cls: "Checkbox", mode: "click", icon: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>' },
        { id: "radio", cls: "RadioButton", mode: "click", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>' },
        { id: "stepper", cls: "NumericStepper", mode: "click", icon: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M6 12h3M16 10.5v3M14.5 12h3"/>' },
        { id: "dropdown", cls: "Dropdown", mode: "click", icon: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M14 11l2 2 2-2"/>' },
        { id: "input", cls: "TextInput", mode: "click", icon: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4M6 10h2M6 14h2"/>' },
      ],
    },
    {
      id: "image",
      icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M3 17l5-5 4 4 3-3 6 6"/>',
      items: [
        { id: "png", cls: "SimplePNG", mode: "file", accept: "image/png,image/jpeg,image/gif,image/webp", icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 17l5-5 4 4 3-3 6 6"/>' },
        { id: "svg", cls: "SimpleSVG", mode: "file", accept: ".svg,image/svg+xml", icon: '<path d="M4 18c4-10 12-10 16 0"/><circle cx="4" cy="18" r="1.6" fill="currentColor"/><circle cx="20" cy="18" r="1.6" fill="currentColor"/><path d="M12 4v6"/>' },
      ],
    },
  ];
  const ITEM = {};
  GROUPS.forEach((g) => g.items.forEach((it) => (ITEM[it.id] = Object.assign({ group: g.id }, it))));

  // Wie wird mit dem Werkzeug gezeichnet?
  function toolMode(id) {
    if (ITEM[id]) return ITEM[id].mode;
    return { rect: "rect", circle: "circle", ellipse: "ellipse", line: "line", arrow: "line", path: "path", text: "text" }[id] || null;
  }

  // Namen der Objekte im Code – je Sprache der Oberfläche
  const BASE_NAMES = {
    de: {
      rect: "rechteck", circle: "kreis", ellipse: "ellipse", line: "linie", arrow: "pfeil", path: "form", text: "text",
      polygon: "vieleck", arc: "bogen", spring: "feder", dimension: "mass", plot: "diagramm", formula: "formel",
      button: "knopf", play: "start", slider: "regler", checkbox: "haken", radio: "option", stepper: "zahl", dropdown: "auswahl", input: "eingabe",
      png: "bild", svg: "grafik", timer: "timer",
    },
    en: {
      rect: "rect", circle: "circle", ellipse: "ellipse", line: "line", arrow: "arrow", path: "shape", text: "label",
      polygon: "polygon", arc: "arc", spring: "spring", dimension: "dimension", plot: "plot", formula: "formula",
      button: "button", play: "play", slider: "slider", checkbox: "checkbox", radio: "option", stepper: "stepper", dropdown: "dropdown", input: "input",
      png: "image", svg: "graphic", timer: "timer",
    },
  };

  // Vorgaben für neue Bedienelemente – je Sprache
  const GUI_TEXT = {
    de: {
      button: "Start", checkbox: "Anzeigen", radioGroup: "gruppe1", radio: "Option", dropdown: '["Stahl", "Aluminium", "Kupfer"]',
      onClick: "// Was soll beim Klicken passieren?", onChange: "// e.value ist der neue Wert", onUpdate: "// läuft ständig, solange der Timer läuft – hier bewegen",
    },
    en: {
      button: "Start", checkbox: "Show", radioGroup: "group1", radio: "Option", dropdown: '["Steel", "Aluminium", "Copper"]',
      onClick: "// What should happen on click?", onChange: "// e.value is the new value", onUpdate: "// runs all the time while the timer runs – move things here",
    },
  };

  const state = {
    bar: true, // Leiste sichtbar
    tool: "select", // Standard: Auswählen (5.3.0); null = kein Werkzeug, die Animation ist bedienbar
    fill: 0x9fc5e8,
    line: 0x444444,
    thick: 2,
    grid: true,
    drag: null, // { x0, y0, x1, y1, shift, pointerId }
    path: null, // [[x, y], …]
    hover: null, // [x, y] beim Linienzug
    textInput: null,
    lastClick: null, // Doppelklick beim Linienzug
    selected: null, // ausgewähltes Objekt (Auswahl-Werkzeug)
    edit: null, // { model, geo } des ausgewählten Objekts
  };

  try {
    if (localStorage.getItem(STORE_KEY) === "off") state.bar = false;
  } catch (e) {
    // ohne Speicher: Leiste sichtbar
  }
  if (!state.bar) state.tool = null;

  let overlay, svg, gridLayer, liveLayer, toolbar, toggleBtn, popover, hoverFrame, selFrame, handleLayer;
  let markTimer = null;
  let lastMark = null;

  // ── Hilfen ────────────────────────────────────────────────────────────
  function t(key, fallback) {
    return typeof getTranslation === "function" ? getTranslation(key, fallback) : fallback;
  }

  function uiLang() {
    const l = window.i18n && window.i18n.getCurrentLanguage ? window.i18n.getCurrentLanguage() : "de";
    return l === "en" ? "en" : "de";
  }

  function hex(c) {
    return "0x" + c.toString(16).toUpperCase().padStart(6, "0");
  }

  function css(c) {
    return "#" + c.toString(16).padStart(6, "0");
  }

  function board() {
    return typeof window.getBoardInstance === "function" ? window.getBoardInstance() : null;
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function drawing() {
    return state.tool && state.tool !== "select";
  }

  // ── Code erzeugen ─────────────────────────────────────────────────────
  function uniqueName(kind) {
    const base = BASE_NAMES[uiLang()][kind];
    const code = window.editor ? editor.getValue() : "";
    const re = new RegExp("\\b" + base + "(\\d+)\\b", "g");
    let max = 0;
    let m;
    while ((m = re.exec(code))) max = Math.max(max, parseInt(m[1], 10));
    return base + (max + 1);
  }

  function quote(s) {
    // Backslashes verdoppelt das OAL vor dem Ausführen – darum keine Escapes:
    // passende Anführungszeichen wählen.
    if (s.indexOf('"') < 0) return '"' + s + '"';
    if (s.indexOf("'") < 0) return "'" + s + "'";
    return '"' + s.replace(/"/g, "”") + '"';
  }

  // Füllfarbe für den Konstruktor, Rand per setBorder – der Rand im Konstruktor
  // (lineColor, lineThickness) wirkt nur in SVG.js, nicht in PixiJS.
  function fillArg() {
    return state.fill === NONE ? "null" : hex(state.fill);
  }

  function border(n) {
    return state.line === NONE ? [] : [`${n}.setBorder(${hex(state.line)}, ${state.thick});`];
  }

  function strokeColor() {
    // Linien, Pfeile und Text brauchen immer eine Farbe
    if (state.line !== NONE) return state.line;
    if (state.fill !== NONE) return state.fill;
    return 0x444444;
  }

  function codeFor(kind, g) {
    const n = uniqueName(kind);
    switch (kind) {
      case "rect":
        return [`let ${n} = new Rectangle(${g.w}, ${g.h}, ${fillArg()});`, ...border(n), `${n}.x = ${g.x};`, `${n}.y = ${g.y};`];
      case "circle":
        return [`let ${n} = new Circle(${g.r}, ${fillArg()});`, ...border(n), `${n}.x = ${g.x};`, `${n}.y = ${g.y};`];
      case "ellipse":
        return [`let ${n} = new Ellipse(${g.rx}, ${g.ry}, ${fillArg()});`, ...border(n), `${n}.x = ${g.x};`, `${n}.y = ${g.y};`];
      case "line":
        return [`let ${n} = new Line(${g.x1}, ${g.y1}, ${g.x2}, ${g.y2}, ${hex(strokeColor())}, ${state.thick});`];
      case "arrow": {
        // Spitze wächst mit der Linienstärke (Standard 10 × 6 bei 2 px)
        const head = state.thick > 2 ? `, ${state.thick * 5}, ${state.thick * 3}` : "";
        return [`let ${n} = new Arrow(${g.x1}, ${g.y1}, ${g.x2}, ${g.y2}, ${hex(strokeColor())}, ${state.thick}${head});`];
      }
      case "path": {
        const pts = g.points.slice();
        if (g.closed) pts.push(pts[0]); // LinePath füllt, wenn letzter Punkt = erster
        const list = "[" + pts.map((p) => `[${p[0]}, ${p[1]}]`).join(", ") + "]";
        const lineCol = g.closed && state.line === NONE ? state.fill : strokeColor();
        const thick = g.closed && state.line === NONE ? 0 : state.thick;
        const lines = [`let ${n} = new LinePath(${list}, ${hex(lineCol)}, ${thick});`];
        if (g.closed && state.fill !== NONE) lines.push(`${n}.setFillColor(${hex(state.fill)});`);
        return lines;
      }
      case "text":
        return [
          `let ${n} = new Text(${quote(g.text)}, "Arial", ${TEXT_SIZE}, ${hex(strokeColor())});`,
          `${n}.x = ${g.x};`,
          `${n}.y = ${g.y};`,
        ];
    }
    return codeForMore(kind, g, n);
  }

  function codeForMore(kind, g, n) {
    const T = GUI_TEXT[uiLang()];
    const pos = [`${n}.x = ${g.x};`, `${n}.y = ${g.y};`];
    const change = [`${n}.onChange((e) => {`, `  ${T.onChange}`, `});`];
    switch (kind) {
      case "polygon":
        return [`let ${n} = new Polygon(6, ${g.r}, ${fillArg()});`, ...border(n), ...pos];
      case "arc":
        return [`let ${n} = new Arc(${g.r}, -90, 90, ${hex(strokeColor())}, ${Math.max(2, state.thick)});`, ...pos];
      case "spring":
        return [`let ${n} = new Spring(${g.x1}, ${g.y1}, ${g.x2}, ${g.y2}, 10, 30, ${hex(strokeColor())}, ${state.thick});`];
      case "dimension":
        return [`let ${n} = new LengthLabel(${g.x1}, ${g.y1}, ${g.x2}, ${g.y2}, 30, "<i>l</i>", "Arial", 20, 0x444444, 1, 0x444444);`];
      case "plot":
        return [`let ${n} = new Plot(${g.x}, ${g.y}, ${g.w}, ${g.h}, 0, 10, 0, 10);`];
      case "formula":
        return [`let ${n} = new MathForm("a^2 + b^2 = c^2");`, ...pos];
      case "button":
        return [`let ${n} = new Button("${T.button}", 140, 44);`, ...pos, `${n}.onClick(() => {`, `  ${T.onClick}`, `});`];
      case "play": {
        const tn = uniqueName("timer");
        return [`let ${tn} = new Timer();`, `${tn}.onUpdate(() => {`, `  ${T.onUpdate}`, `});`, `let ${n} = new PlayButton(${tn}, 140, 44);`, ...pos];
      }
      case "slider":
        return [`let ${n} = new ButtonSlider(0, 100, 50, 1, 40, 200);`, ...pos, ...change];
      case "checkbox":
        return [`let ${n} = new Checkbox(false, 24, "${T.checkbox}");`, ...pos, ...change];
      case "radio": {
        // gleiche Gruppe; nur die erste Option ist angewählt
        const code = window.editor ? editor.getValue() : "";
        const first = !new RegExp('new\\s+RadioButton\\s*\\(\\s*"' + T.radioGroup + '"').test(code);
        const nr = (code.match(new RegExp('new\\s+RadioButton\\s*\\(\\s*"' + T.radioGroup + '"', "g")) || []).length + 1;
        return [`let ${n} = new RadioButton("${T.radioGroup}", ${first}, 24, "${T.radio} ${nr}");`, ...pos, ...change];
      }
      case "stepper":
        return [`let ${n} = new NumericStepper(5, 0, 10, 1, 140);`, ...pos, ...change];
      case "dropdown":
        return [`let ${n} = new Dropdown(${T.dropdown}, 200, 40);`, ...pos, ...change];
      case "input":
        return [`let ${n} = new TextInput("", 260);`, ...pos, ...change];
      case "png":
        return [`let ${n} = new SimplePNG("${g.src}");`, ...pos, ...(g.scale !== 1 ? [`${n}.setScale(${g.scale}, ${g.scale});`] : [])];
      case "svg":
        return [`let ${n} = new SimpleSVG(\`${g.src}\`);`, ...pos, ...(g.scale !== 1 ? [`${n}.setScale(${g.scale}, ${g.scale});`] : [])];
    }
    return [];
  }

  // Ist das Formular eines Objekts offen, erst zurück zum Code (ohne Änderung) –
  // sonst stellte das Formular beim Schließen den alten Code wieder her.
  function closeForm() {
    const form = document.querySelector("form");
    if (!form || form.style.display === "none" || !window.editor) return;
    if (editor.getWrapperElement().style.display !== "none") return;
    const back = form.querySelector(".form-back-button");
    if (back) back.click();
  }

  function insertCode(lines) {
    if (!window.editor || !lines.length) return;
    closeForm();
    const doc = editor.getDoc();
    const text = doc.getValue();
    const trailing = (text.match(/\n*$/) || [""])[0].length;
    const lead = text.length === 0 ? "" : "\n".repeat(Math.max(0, 2 - trailing));
    const last = doc.lastLine();
    const end = { line: last, ch: doc.getLine(last).length };
    doc.replaceRange(lead + lines.join("\n") + "\n", end, end, "+drawtool");

    // Neue Zeilen kurz hervorheben und zeigen
    const first = doc.lastLine() - lines.length;
    const from = { line: first, ch: 0 };
    const to = { line: first + lines.length - 1, ch: doc.getLine(first + lines.length - 1).length };
    clearTimeout(markTimer);
    if (lastMark) lastMark.clear();
    const mark = doc.markText(from, to, { className: "draw-new-code" });
    lastMark = mark;
    markTimer = setTimeout(() => {
      mark.clear();
      if (lastMark === mark) lastMark = null;
    }, 2500);
    editor.scrollIntoView({ from, to }, 60);

    if (!runQuick(lines)) runCode();
  }

  // Neue Form gleich auf die laufende Bühne setzen – ohne den ganzen Code neu
  // auszuführen (kein Ladekreis, Animation läuft weiter). Der Code ist derselbe;
  // beim nächsten ▶ entsteht die Form ganz normal. Bei Fehlern: false → runCode().
  function runQuick(lines) {
    const b = board();
    const names = lines.map((l) => (l.match(/^let\s+([A-Za-z_$][\w$]*)\s*=\s*new\s/) || [])[1]).filter(Boolean);
    if (!b || !names.length || typeof replacer !== "function") return false;
    try {
      // wie runCode: einzelne Backslashes verdoppeln, Klassennamen ersetzen
      const src = lines.join("\n").replace(/\\(?!\\)/g, "\\\\");
      const code = replacer(src) + "\n" + names.map((n) => `${n}.instanceName = "${n}";`).join("\n");
      Function(code)();
      // Neue Texte und Bedienelemente bekommen ihre Lage (Maßstab) erst beim Einpassen
      if (typeof b.resizeCanvas === "function") b.resizeCanvas();
      requestRender();
      return true;
    } catch (e) {
      return false;
    }
  }

  function requestRender() {
    const b = board();
    if (b && typeof b.requestRender === "function") b.requestRender();
  }

  // ── Bühne und Koordinaten ─────────────────────────────────────────────
  function stageVisible() {
    const cc = document.getElementById("canvas-container");
    const right = document.getElementById("right-actions");
    const preview = document.getElementById("preview");
    return !!(
      board() &&
      cc &&
      cc.style.display !== "none" &&
      cc.offsetWidth > 0 &&
      right &&
      right.style.display !== "none" &&
      preview &&
      !preview.classList.contains("fullscreen-preview") &&
      preview.style.position !== "fixed"
    );
  }

  let _bandHeight = -1;
  function syncLayout() {
    if (!overlay) return;
    const preview = document.getElementById("preview");
    // Nicht vom Board abhängig: Beim Neu-Ausführen fehlt es kurz – die Vorschau soll dabei nicht springen
    const right = document.getElementById("right-actions");
    const showBar = !!(
      state.bar &&
      preview &&
      !preview.classList.contains("fullscreen-preview") &&
      preview.style.position !== "fixed" && // Vollbild der Vorschau
      right &&
      right.style.display !== "none"
    );
    toolbar.style.display = showBar ? "flex" : "none";
    document.body.classList.toggle("draw-bar", showBar);

    // Leiste über der Vorschau, die Vorschau rückt nach unten
    if (showBar && preview) {
      const h = toolbar.offsetHeight;
      if (h !== _bandHeight) {
        _bandHeight = h;
        document.body.style.setProperty("--draw-band", h + "px");
        const b = board();
        if (b && typeof b.resizeCanvas === "function") b.resizeCanvas();
      }
      toolbar.style.background = getComputedStyle(preview).backgroundColor; // wie die Vorschau (hell/dunkel)
      toolbar.style.left = preview.offsetLeft + "px";
      toolbar.style.width = preview.offsetWidth + "px";
      toolbar.style.top = preview.offsetTop - h + "px";
    } else if (_bandHeight !== -1) {
      _bandHeight = -1;
      document.body.style.removeProperty("--draw-band");
      const b = board();
      if (b && typeof b.resizeCanvas === "function") b.resizeCanvas();
    }
    syncOverlay();
  }

  function syncOverlay() {
    const cc = document.getElementById("canvas-container");
    const b = board();
    if (!state.tool || !stageVisible()) {
      overlay.style.display = "none";
      return;
    }
    overlay.style.display = "block";
    overlay.style.left = cc.offsetLeft + "px";
    overlay.style.top = cc.offsetTop + "px";
    overlay.style.width = cc.offsetWidth + "px";
    overlay.style.height = cc.offsetHeight + "px";
    const vb = `0 0 ${b.width} ${b.height}`;
    if (svg.getAttribute("viewBox") !== vb) svg.setAttribute("viewBox", vb);
    drawGrid();
    refreshFrames();
  }

  // Auswahlrahmen und Griffe folgen der Bühne (Formular, Fenstergröße, Leiste …).
  // Das Board skaliert verzögert (resizeCanvas wartet 16 ms) – darum gleich,
  // im nächsten Bild und nach kurzer Zeit noch einmal.
  let _refreshTimer = null;
  function refreshFrames() {
    if (hoverFrame) hoverFrame.style.display = "none";
    if (!state.selected) return;
    drawSelection();
    requestAnimationFrame(() => {
      if (state.selected) drawSelection();
    });
    clearTimeout(_refreshTimer);
    _refreshTimer = setTimeout(() => {
      if (state.selected) drawSelection();
    }, 120);
  }

  function toBoard(e, snap) {
    const ctm = svg.getScreenCTM();
    if (!ctm) return [0, 0];
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const q = p.matrixTransform(ctm.inverse());
    if (snap && state.grid && !e.altKey) {
      return [Math.round(q.x / GRID) * GRID, Math.round(q.y / GRID) * GRID];
    }
    return [Math.round(q.x), Math.round(q.y)];
  }

  function screenScale() {
    const b = board();
    return b && overlay.offsetWidth ? overlay.offsetWidth / b.width : 1;
  }

  let _gridKey = "";
  function drawGrid() {
    const b = board();
    const key = drawing() && state.grid && b ? b.width + "x" + b.height : "";
    if (key === _gridKey) return;
    _gridKey = key;
    gridLayer.innerHTML = "";
    if (!key) return;
    let d = "";
    for (let x = GRID_LINES; x < b.width; x += GRID_LINES) d += `M${x} 0V${b.height}`;
    for (let y = GRID_LINES; y < b.height; y += GRID_LINES) d += `M0 ${y}H${b.width}`;
    el("path", { d, class: "draw-grid" }, gridLayer);
  }

  // ── Live-Vorschau beim Zeichnen ───────────────────────────────────────
  function styleFill(node) {
    node.setAttribute("fill", state.fill === NONE ? "none" : css(state.fill));
    if (state.line === NONE) node.setAttribute("stroke", "none");
    else {
      node.setAttribute("stroke", css(state.line));
      node.setAttribute("stroke-width", state.thick);
    }
  }

  function styleStroke(node) {
    node.setAttribute("fill", "none");
    node.setAttribute("stroke", css(strokeColor()));
    node.setAttribute("stroke-width", Math.max(1, state.thick));
    node.setAttribute("stroke-linecap", "round");
    node.setAttribute("stroke-linejoin", "round");
  }

  function geometry(d) {
    let { x0, y0, x1, y1, shift } = d;
    switch (toolMode(state.tool)) {
      case "rect": {
        let w = x1 - x0;
        let h = y1 - y0;
        if (shift) {
          const s = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * s;
          h = Math.sign(h || 1) * s;
        }
        return { x: Math.min(x0, x0 + w), y: Math.min(y0, y0 + h), w: Math.abs(w), h: Math.abs(h) };
      }
      case "circle":
        return { x: x0, y: y0, r: Math.round(Math.hypot(x1 - x0, y1 - y0)) };
      case "ellipse": {
        let rx = Math.abs(x1 - x0);
        let ry = Math.abs(y1 - y0);
        if (shift) rx = ry = Math.max(rx, ry);
        return { x: x0, y: y0, rx, ry };
      }
      case "line": {
        if (shift) {
          const len = Math.hypot(x1 - x0, y1 - y0);
          const a = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 12)) * (Math.PI / 12);
          x1 = Math.round(x0 + len * Math.cos(a));
          y1 = Math.round(y0 + len * Math.sin(a));
        }
        return { x1: x0, y1: y0, x2: x1, y2: y1 };
      }
    }
    return null;
  }

  function isEmpty(g) {
    switch (toolMode(state.tool)) {
      case "rect": return g.w < 2 || g.h < 2;
      case "circle": return g.r < 2;
      case "ellipse": return g.rx < 2 || g.ry < 2;
      case "line": return Math.hypot(g.x2 - g.x1, g.y2 - g.y1) < 3;
    }
    return true;
  }

  // Nur geklickt statt gezogen: Diagramm, Vieleck und Bogen in Standardgröße
  function defaultGeometry(g, d) {
    if (state.tool === "plot") return { x: d.x0, y: d.y0, w: 500, h: 300 };
    if (state.tool === "polygon" || state.tool === "arc") return { x: d.x0, y: d.y0, r: 60 };
    return null;
  }

  function renderLive() {
    liveLayer.innerHTML = "";
    const s = 1 / screenScale(); // 1 Bildschirm-px in Board-Einheiten
    if (state.drag) {
      const g = geometry(state.drag);
      const mode = toolMode(state.tool);
      const ghost = !!ITEM[state.tool]; // weitere Objekte: nur Umriss beim Ziehen
      let node;
      if (mode === "rect") {
        node = el("rect", { x: g.x, y: g.y, width: g.w, height: g.h }, liveLayer);
        if (ghost) node.setAttribute("class", "draw-ghost");
        else styleFill(node);
      } else if (mode === "circle") {
        node = el("circle", { cx: g.x, cy: g.y, r: g.r }, liveLayer);
        if (ghost) node.setAttribute("class", "draw-ghost");
        else styleFill(node);
        el("line", { x1: g.x, y1: g.y, x2: state.drag.x1, y2: state.drag.y1, class: "draw-help", "stroke-width": s }, liveLayer);
      } else if (mode === "ellipse") {
        node = el("ellipse", { cx: g.x, cy: g.y, rx: g.rx, ry: g.ry }, liveLayer);
        styleFill(node);
      } else {
        node = el("line", { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2 }, liveLayer);
        styleStroke(node);
        if (state.tool === "arrow") {
          const len = state.thick > 2 ? state.thick * 5 : 10;
          const wid = state.thick > 2 ? state.thick * 3 : 6;
          const a = Math.atan2(g.y2 - g.y1, g.x2 - g.x1);
          const bx = g.x2 - len * Math.cos(a);
          const by = g.y2 - len * Math.sin(a);
          const nx = -Math.sin(a) * wid;
          const ny = Math.cos(a) * wid;
          el("polygon", { points: `${g.x2},${g.y2} ${bx + nx},${by + ny} ${bx - nx},${by - ny}`, fill: css(strokeColor()) }, liveLayer);
        }
      }
    } else if (state.path) {
      const pts = state.path.slice();
      const closing = nearFirst(state.hover);
      if (state.hover) pts.push(closing ? state.path[0] : state.hover);
      const poly = el(closing ? "polygon" : "polyline", { points: pts.map((p) => p.join(",")).join(" ") }, liveLayer);
      if (closing) styleFill(poly);
      else styleStroke(poly);
      state.path.forEach((p, i) => {
        el("circle", { cx: p[0], cy: p[1], r: (i === 0 ? 6 : 4) * s, class: i === 0 ? "draw-point draw-point-first" : "draw-point", "stroke-width": s }, liveLayer);
      });
    }
  }

  function nearFirst(p) {
    if (!state.path || state.path.length < 3 || !p) return false;
    const f = state.path[0];
    return Math.hypot(p[0] - f[0], p[1] - f[1]) * screenScale() < CLOSE_DIST;
  }

  // ── Auswahl: welches Objekt liegt unter dem Zeiger? ──────────────────
  function namedChildren() {
    const b = board();
    return b && b.allChildren ? b.allChildren.filter((o) => o && o.instanceName) : [];
  }

  // ── Herkunft (5.8.0): Objekte ohne eigenen Namen ──────────────────────
  // Beim Erzeugen merkt sich das Lab, in welcher Code-Zeile ein Objekt
  // entstand (bei Hilfsfunktionen auch, von wo sie aufgerufen wurden). So
  // lassen sich auch Teile anklicken, die in Funktionen, Schleifen oder mit
  // berechneten Werten entstehen. Nur im Lab – Exporte bleiben unberührt.
  const ORIGIN_MAX = 30000; // je Lauf – Teilchen, die laufend neu entstehen, nicht ewig
  let originBoard = null;
  let originCount = 0;

  function originLines() {
    const ctx = window.__codeErrorContext;
    if (!ctx || !ctx.lineMap) return null;
    const stack = new Error().stack;
    if (!stack) return null;
    const out = [];
    stack.split("\n").forEach((s) => {
      const m = s.match(/<anonymous>:(\d+):\d+/) || s.match(/eval:(\d+):\d+/);
      if (!m) return;
      const tl = parseInt(m[1], 10) - (ctx.wrapperLineCount || 0);
      if (tl < 1 || tl > ctx.lineMap.length) return;
      const line = ctx.lineMap[tl - 1] + 1;
      if (out[out.length - 1] !== line) out.push(line);
    });
    return out.length ? out : null;
  }

  function hookAddChild(proto) {
    if (!proto || proto.__oalOriginHook || typeof proto.addChild !== "function") return;
    const orig = proto.addChild;
    proto.addChild = function (child) {
      const res = orig.apply(this, arguments);
      try {
        if (child && typeof child === "object" && !child._oalOrigin) {
          if (originBoard !== this) {
            originBoard = this;
            originCount = 0;
          }
          if (originCount < ORIGIN_MAX) {
            const lines = originLines();
            if (lines) {
              child._oalOrigin = lines;
              originCount++;
            }
          }
        }
      } catch (e) {
        // Herkunft ist nur eine Hilfe – nie die Animation stören
      }
      return res;
    };
    proto.__oalOriginHook = true;
  }

  function hookBoards() {
    if (typeof BoardSVG !== "undefined") hookAddChild(BoardSVG.prototype);
    if (typeof Board !== "undefined") hookAddChild(Board.prototype);
    const b = board();
    if (b) hookAddChild(Object.getPrototypeOf(b));
  }
  hookBoards();

  function originOf(o) {
    return o && !o.instanceName && o._oalOrigin ? o._oalOrigin : null;
  }

  // Alles, was sich anklicken lässt – in der Reihenfolge der Bühne
  function pickable() {
    hookBoards();
    const b = board();
    if (!b || !b.allChildren) return [];
    return b.allChildren.filter(
      (o) => o && (o.instanceName || (o._oalOrigin && !(o.constructor && o.constructor.name === "Preloader"))),
    );
  }

  function hitObject(clientX, clientY) {
    const objs = pickable();
    if (!objs.length) return null;
    const prev = overlay.style.pointerEvents;
    overlay.style.pointerEvents = "none";
    let els = [];
    try {
      els = document.elementsFromPoint(clientX, clientY);
    } finally {
      overlay.style.pointerEvents = prev;
    }
    // Bedienelemente und Texte (HTML) liegen oben – oft ohne Mausereignisse,
    // darum über ihren Rahmen; benannte zuerst
    const html = objs.filter((o) => o._element && o._element.getBoundingClientRect && o.visible !== false);
    const inRect = (o) => {
      const r = o._element.getBoundingClientRect();
      return r.width && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    };
    for (let i = html.length - 1; i >= 0; i--) if (html[i].instanceName && inRect(html[i])) return html[i];
    for (let i = html.length - 1; i >= 0; i--) if (!html[i].instanceName && inRect(html[i])) return html[i];
    const cc = document.getElementById("canvas-container");
    const nodeMap = new Map();
    objs.forEach((o) => {
      if (o._element) nodeMap.set(o._element, o); // Text, Button … (HTML)
      if (o._group && o._group.node) nodeMap.set(o._group.node, o); // SVG.js
    });
    let canvas = null;
    for (const e of els) {
      if (cc && !cc.contains(e) && !(e.closest && e.closest("#pixi-ui-overlay"))) continue;
      if (e.tagName === "CANVAS") {
        canvas = e;
        break;
      }
      // Vom getroffenen Element nach außen: Ein benanntes Objekt (z. B. eine
      // Gruppe) hat Vorrang, sonst das innerste ohne Namen
      let n = e;
      let free = null;
      while (n && n !== cc) {
        const o = nodeMap.get(n);
        if (o && o.instanceName) return o;
        if (o && !free) free = o;
        n = n.parentNode;
      }
      if (free) return free;
    }
    if (canvas) return hitPixi(canvas, clientX, clientY, objs);
    // Nichts Sichtbares getroffen (z. B. leere Fläche eines Diagramms):
    // kleinster Rahmen, der den Punkt enthält – benannte zuerst
    return (
      smallestFrame(
        objs.filter((o) => o.instanceName),
        clientX,
        clientY,
      ) ||
      smallestFrame(
        objs.filter((o) => !o.instanceName),
        clientX,
        clientY,
      )
    );
  }

  function smallestFrame(objs, clientX, clientY) {
    let best = null;
    let bestArea = Infinity;
    objs.forEach((o) => {
      if (!o._group || !o._group.node || o.visible === false) return;
      const r = o._group.node.getBoundingClientRect();
      if (!r.width || clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return;
      const a = r.width * r.height;
      if (a < bestArea) {
        bestArea = a;
        best = o;
      }
    });
    return best;
  }

  // PixiJS: Liegt ein Objekt ohne Namen in einem benannten (Gruppe)?
  function namedAncestor(o, objs) {
    if (!o || o.instanceName) return null;
    const named = new Set(objs.filter((c) => c.instanceName));
    for (let p = o.parent; p; p = p.parent) if (named.has(p)) return p;
    return null;
  }

  function hitPixi(canvas, clientX, clientY, objs) {
    const app = window.app;
    if (!app || !app.renderer) return null;
    const r = canvas.getBoundingClientRect();
    const res = app.renderer.resolution || 1;
    const gx = ((clientX - r.left) * (canvas.width / r.width)) / res;
    const gy = ((clientY - r.top) * (canvas.height / r.height)) / res;
    // Rahmen (stimmen auch nach Änderungen während des Ziehens), dann genau
    // über die Grafik (containsPoint) – oberstes Objekt zuerst
    const cands = [];
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      if (o._element || typeof o.getBounds !== "function" || o.visible === false) continue;
      const bd = o.getBounds();
      const x0 = bd.minX !== undefined ? bd.minX : bd.x;
      const y0 = bd.minY !== undefined ? bd.minY : bd.y;
      if (gx >= x0 - 4 && gx <= x0 + bd.width + 4 && gy >= y0 - 4 && gy <= y0 + bd.height + 4) cands.push(o);
    }
    const precise = (n) => {
      try {
        if (typeof n.containsPoint === "function" && n.containsPoint(n.toLocal({ x: gx, y: gy }))) return true;
      } catch (e) {
        // weiter mit den Kindern
      }
      return (n.children || []).some(precise);
    };
    const exact = cands.find(precise);
    if (exact) return namedAncestor(exact, objs) || exact;
    // sonst der kleinste Rahmen (z. B. leere Fläche eines Diagramms) – benannte zuerst
    const named = cands.filter((o) => o.instanceName);
    const pool = named.length ? named : cands;
    let best = null;
    let bestArea = Infinity;
    pool.forEach((o) => {
      const bd = o.getBounds();
      const a = bd.width * bd.height;
      if (a < bestArea) {
        bestArea = a;
        best = o;
      }
    });
    return best;
  }

  // Rahmen eines Objekts in Bildschirm-Koordinaten
  function clientRectOf(o) {
    if (o._element && o._element.getBoundingClientRect) return o._element.getBoundingClientRect();
    if (o._group && o._group.node) return o._group.node.getBoundingClientRect();
    const canvas = document.querySelector("#canvas-container canvas");
    const app = window.app;
    if (canvas && app && typeof o.getBounds === "function") {
      const r = canvas.getBoundingClientRect();
      const res = app.renderer.resolution || 1;
      const sx = r.width / (canvas.width / res);
      const sy = r.height / (canvas.height / res);
      const bd = o.getBounds();
      const x0 = bd.minX !== undefined ? bd.minX : bd.x;
      const y0 = bd.minY !== undefined ? bd.minY : bd.y;
      return { left: r.left + x0 * sx, top: r.top + y0 * sy, width: bd.width * sx, height: bd.height * sy };
    }
    return null;
  }

  function placeFrame(frame, o) {
    const r = o && clientRectOf(o);
    if (!r) {
      frame.style.display = "none";
      return;
    }
    const ov = overlay.getBoundingClientRect();
    frame.style.display = "block";
    frame.style.left = r.left - ov.left - 3 + "px";
    frame.style.top = r.top - ov.top - 3 + "px";
    frame.style.width = r.width + 6 + "px";
    frame.style.height = r.height + 6 + "px";
  }

  function clearFrames() {
    if (hoverFrame) hoverFrame.style.display = "none";
    if (selFrame) selFrame.style.display = "none";
    if (handleLayer) handleLayer.innerHTML = "";
    state.selected = null;
    state.edit = null;
  }

  function findDeclarationLine(name) {
    const re = new RegExp("^\\s*(?:let|const|var)\\s+" + name.replace(/\$/g, "\\$") + "\\s*=\\s*new\\s+");
    const n = editor.lineCount();
    for (let i = 0; i < n; i++) if (re.test(editor.getLine(i))) return i;
    return -1;
  }

  // Formular des Objekts öffnen (Doppelklick oder „i“ am Rahmen)
  function openForm(o, e) {
    if (!o.instanceName) {
      openOriginForm(o, e);
      return;
    }
    const line = findDeclarationLine(o.instanceName);
    if (line < 0 || typeof checkForNewStatement !== "function") {
      flash(t("draw_no_form", "Für dieses Objekt gibt es kein Formular."), e);
      return;
    }
    editor.setCursor({ line, ch: 0 });
    const res = checkForNewStatement();
    if (!res) {
      flash(t("draw_no_form", "Für dieses Objekt gibt es kein Formular."), e);
      return;
    }
    // Die Parameter gleich aufgeklappt zeigen
    const form = document.querySelector("form");
    const first = form && form.querySelector(".parameter-group");
    if (first) {
      first.querySelectorAll(".group-fields, .group-header-icon").forEach((n) => n.classList.remove("collapsed"));
    }
  }

  // Zeile im Code zeigen und kurz grün markieren (Herkunft, 5.8.0).
  // show = false: nur hinscrollen, wenn der Code sichtbar ist (beim Anklicken).
  function markLine(line, show) {
    if (!window.editor || line < 0 || line >= editor.lineCount()) return;
    const wasHidden = !!(show && window.stageView && stageView.isHidden && stageView.isHidden());
    if (wasHidden) stageView.setHidden(false);
    if (show) editor.setCursor({ line, ch: 0 });
    const scroll = () => editor.scrollIntoView({ line, ch: 0 }, 120);
    scroll();
    if (wasHidden) {
      // Der Editor war unsichtbar – erst nach dem Einblenden stimmt das Maß
      setTimeout(() => {
        editor.refresh();
        scroll();
      }, 80);
      setTimeout(scroll, 300);
    }
    const h = editor.addLineClass(line, "background", "draw-origin-mark");
    setTimeout(() => {
      try {
        editor.removeLineClass(h, "background", "draw-origin-mark");
      } catch (e) {
        // Zeile gibt es nicht mehr
      }
    }, 1800);
  }

  // Formular für ein Objekt ohne Namen: die Zeile, in der es entsteht
  function openOriginForm(o, e) {
    const origin = originOf(o);
    if (!origin) {
      flash(t("draw_no_form", "Für dieses Objekt gibt es kein Formular."), e);
      return;
    }
    const n = origin[0];
    markLine(n - 1, true);
    let res = null;
    try {
      if (/\bnew\s+[A-Z]/.test(editor.getLine(n - 1) || "") && typeof checkForNewStatement === "function") {
        res = checkForNewStatement();
      }
    } catch (err) {
      res = null;
    }
    if (!res) {
      flash(t("draw_origin_no_form", "Zeile {n} hat kein Formular – sie ist im Code markiert.").replace("{n}", n), e);
      return;
    }
    const form = document.querySelector("form");
    const first = form && form.querySelector(".parameter-group");
    if (first) {
      first.querySelectorAll(".group-fields, .group-header-icon").forEach((x) => x.classList.remove("collapsed"));
    }
  }

  (function originStyle() {
    const s = document.createElement("style");
    s.textContent =
      ".draw-origin{position:absolute;display:flex;gap:4px;pointer-events:auto;z-index:3}" +
      ".draw-origin button{font:12px/1.2 Arial,sans-serif;padding:3px 7px;border:1px solid #17A03A;" +
      "border-radius:4px;background:#fff;color:#17A03A;cursor:pointer;white-space:nowrap}" +
      ".draw-origin button:hover,.draw-origin button:focus-visible{background:#17A03A;color:#fff}" +
      ".CodeMirror .draw-origin-mark{background:rgba(23,160,58,.2)}";
    document.head.appendChild(s);
  })();

  function flash(text, e) {
    const ov = overlay.getBoundingClientRect();
    const f = document.createElement("div");
    f.className = "draw-flash";
    f.textContent = text;
    f.style.left = (e ? e.clientX - ov.left : ov.width / 2) + 12 + "px";
    f.style.top = (e ? e.clientY - ov.top : 20) + 12 + "px";
    overlay.appendChild(f);
    setTimeout(() => f.remove(), 2200);
  }

  // ── Bearbeiten mit der Maus ───────────────────────────────────────────
  // Grundsatz wie im Formular: Nur feste Zahlen im Code lassen sich ziehen.
  // Während des Ziehens ändert sich das laufende Objekt direkt (setWidth, x …),
  // beim Loslassen nur die Zahl im Code – ohne neu auszuführen.
  const NUM = /^-?\d+(?:\.\d+)?$/;

  function splitArgs(s) {
    const out = [];
    let depth = 0;
    let q = null;
    let cur = "";
    for (const ch of s) {
      if (q) {
        cur += ch;
        if (ch === q) q = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") q = ch;
      else if (ch === "(" || ch === "[" || ch === "{") depth++;
      else if (ch === ")" || ch === "]" || ch === "}") depth--;
      if (ch === "," && depth === 0) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function parsePoints(s) {
    if (!/^\[\s*\[[-\d.,\s\[\]]*\]\s*\]$/.test(s)) return null;
    try {
      const pts = JSON.parse(s);
      return pts.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number")) ? pts : null;
    } catch (e) {
      return null;
    }
  }

  // Was steht für dieses Objekt im Code? (nur einzeilige Erzeugung)
  function readModel(o) {
    const name = o.instanceName;
    const line = findDeclarationLine(name);
    if (line < 0) return null;
    const esc = name.replace(/\$/g, "\\$");
    const m = editor.getLine(line).match(new RegExp("^(\\s*)(let|const|var)\\s+" + esc + "\\s*=\\s*new\\s+(\\w+)\\s*\\((.*)\\)\\s*;?\\s*(//.*)?$"));
    const model = { o, name, line, cls: m ? m[3] : null, args: m ? splitArgs(m[4]) : null, head: m, props: {} };
    // x und y: feste Zahl auf oberster Ebene (letzte gilt) – oder gar nicht gesetzt
    ["x", "y"].forEach((k) => {
      const any = new RegExp("\\b" + esc + "\\." + k + "\\s*=[^=]");
      const lit = new RegExp("^" + esc + "\\." + k + "\\s*=\\s*(-?\\d+(?:\\.\\d+)?)\\s*;?\\s*(//.*)?$");
      let info = { line: -1, value: 0, ok: true, comment: "" };
      for (let i = 0; i < editor.lineCount(); i++) {
        const text = editor.getLine(i);
        if (!any.test(text)) continue;
        const mm = text.match(lit);
        if (mm) info = { line: i, value: parseFloat(mm[1]), ok: true, comment: mm[2] || "" };
        else info = { line: i, ok: false };
      }
      model.props[k] = info;
    });
    // setScale(s, s) – für Bilder
    {
      const any = new RegExp("\\b" + esc + "\\.setScale\\(");
      const lit = new RegExp("^" + esc + "\\.setScale\\(\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)\\s*\\)\\s*;?\\s*(//.*)?$");
      let info = { line: -1, value: 1, ok: true, comment: "" };
      for (let i = 0; i < editor.lineCount(); i++) {
        const text = editor.getLine(i);
        if (!any.test(text)) continue;
        const mm = text.match(lit);
        info = mm && mm[1] === mm[2] ? { line: i, value: parseFloat(mm[1]), ok: true, comment: mm[3] || "" } : { line: i, ok: false };
      }
      model.props.scale = info;
    }
    return model;
  }

  function numArgs(model, idx) {
    if (!model.args) return null;
    const v = idx.map((i) => model.args[i]);
    return v.every((a) => a !== undefined && NUM.test(a)) ? v.map(parseFloat) : null;
  }

  function xy(model) {
    const { x, y } = model.props;
    return x.ok && y.ok ? [x.value, y.value] : null;
  }

  // Geometrie aus dem Code: Lage + Griffe in Board-Koordinaten
  function geometryOf(model) {
    const cls = model.cls;
    const p = xy(model);
    if (cls === "Line" || cls === "Arrow" || cls === "Spring" || cls === "LengthLabel") {
      const a = numArgs(model, [0, 1, 2, 3]);
      return a ? { kind: "line", pts: [[a[0], a[1]], [a[2], a[3]]] } : null;
    }
    if (cls === "Plot") {
      const a = numArgs(model, [0, 1, 2, 3]);
      return a ? { kind: "rect", x: a[0], y: a[1], w: a[2], h: a[3], size: true, inArgs: true } : null;
    }
    if (cls === "LinePath") {
      const pts = model.args && parsePoints(model.args[0]);
      return pts ? { kind: "path", pts } : null;
    }
    if (!p) return null;
    if (cls === "Rectangle") {
      const a = numArgs(model, [0, 1]);
      return { kind: "rect", x: p[0], y: p[1], w: a && a[0], h: a && a[1], size: !!a };
    }
    if (cls === "Circle" || cls === "Arc" || cls === "Polygon") {
      const ri = cls === "Polygon" ? 1 : 0; // Polygon(sides, radius, …)
      const a = numArgs(model, [ri]);
      return { kind: "circle", x: p[0], y: p[1], r: a && a[0], size: !!a, ri };
    }
    if ((cls === "SimplePNG" || cls === "SimpleSVG") && model.props.scale.ok) {
      // natürliche Größe aus dem laufenden Bild
      const sc = model.props.scale.value || 1;
      const r = clientRectOf(model.o);
      const k = screenScale();
      if (r && r.width && k) return { kind: "image", x: p[0], y: p[1], s: sc, w0: r.width / k / sc, h0: r.height / k / sc };
    }
    if (cls === "Ellipse") {
      const a = numArgs(model, [0, 1]);
      return { kind: "ellipse", x: p[0], y: p[1], rx: a && a[0], ry: a && a[1], size: !!a };
    }
    return { kind: "move", x: p[0], y: p[1] }; // Text, Bilder, Bedienelemente …: nur verschieben
  }

  function handlesOf(g) {
    if (!g) return [];
    switch (g.kind) {
      case "rect":
        if (!g.size) return [];
        return [
          { id: "nw", x: g.x, y: g.y, cur: "nwse-resize" },
          { id: "ne", x: g.x + g.w, y: g.y, cur: "nesw-resize" },
          { id: "se", x: g.x + g.w, y: g.y + g.h, cur: "nwse-resize" },
          { id: "sw", x: g.x, y: g.y + g.h, cur: "nesw-resize" },
        ];
      case "circle":
        return g.size ? [{ id: "r", x: g.x + g.r, y: g.y, cur: "ew-resize" }] : [];
      case "ellipse":
        return g.size ? [{ id: "rx", x: g.x + g.rx, y: g.y, cur: "ew-resize" }, { id: "ry", x: g.x, y: g.y + g.ry, cur: "ns-resize" }] : [];
      case "line":
        return g.pts.map((p, i) => ({ id: "p" + i, x: p[0], y: p[1], cur: "move" }));
      case "path": {
        const n = g.pts.length;
        const closed = n > 2 && g.pts[0][0] === g.pts[n - 1][0] && g.pts[0][1] === g.pts[n - 1][1];
        return g.pts.slice(0, closed ? n - 1 : n).map((p, i) => ({ id: "p" + i, x: p[0], y: p[1], cur: "move" }));
      }
      case "image":
        return [{ id: "sc", x: g.x + g.w0 * g.s, y: g.y + g.h0 * g.s, cur: "nwse-resize" }];
    }
    return [];
  }

  function select(o) {
    clearFrames();
    if (!o) return;
    state.selected = o;
    const model = o.instanceName ? readModel(o) : null;
    state.edit = { model, geo: model ? geometryOf(model) : null };
    const origin = originOf(o);
    if (origin) markLine(origin[0] - 1, false);
    drawSelection();
  }

  function drawSelection() {
    handleLayer.innerHTML = "";
    const o = state.selected;
    if (!o) return;
    placeFrame(selFrame, o);
    const ed = state.edit;
    const sc = screenScale();
    if (ed && ed.geo) {
      handlesOf(ed.geo).forEach((h) => {
        const d = document.createElement("div");
        d.className = "draw-handle";
        d.dataset.handle = h.id;
        d.style.left = h.x * sc + "px";
        d.style.top = h.y * sc + "px";
        d.style.cursor = h.cur;
        handleLayer.appendChild(d);
      });
    }
    // „i“ oben rechts am Rahmen: Formular
    const info = document.createElement("button");
    info.type = "button";
    info.className = "draw-info";
    info.textContent = "i";
    info.title = t("draw_open_form", "Formular öffnen");
    // über der rechten oberen Ecke des Rahmens
    info.style.left = parseFloat(selFrame.style.left) + parseFloat(selFrame.style.width) - 18 + "px";
    info.style.top = parseFloat(selFrame.style.top) - 24 + "px";
    info.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      openForm(o, e);
    });
    handleLayer.appendChild(info);
    // Ohne eigenen Namen: Schild mit der Code-Zeile (und von wo aufgerufen)
    const origin = originOf(o);
    if (origin) {
      const tag = document.createElement("div");
      tag.className = "draw-origin";
      const fx = parseFloat(selFrame.style.left);
      const fy = parseFloat(selFrame.style.top);
      const fh = parseFloat(selFrame.style.height);
      const below = fy + fh + 30 < overlay.getBoundingClientRect().height;
      tag.style.left = Math.max(0, fx) + "px";
      tag.style.top = (below ? fy + fh + 4 : Math.max(0, fy - 26)) + "px";
      origin.slice(0, 2).forEach((n, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = (i ? t("draw_origin_called", "aufgerufen in Zeile {n}") : t("draw_origin_line", "Zeile {n}")).replace("{n}", n);
        b.title = t("draw_origin_tooltip", "Dieses Objekt entsteht in Zeile {n} des Codes – dort zeigen").replace("{n}", n);
        b.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          e.preventDefault();
          markLine(n - 1, true);
        });
        tag.appendChild(b);
      });
      handleLayer.appendChild(tag);
    }
  }

  // Neue Geometrie aus dem Ziehen (dx, dy: Verschiebung; h: gezogener Griff, p: Zeigerpunkt)
  function dragGeometry(g0, h, p, dx, dy, shift) {
    const g = JSON.parse(JSON.stringify(g0));
    if (!h) {
      if (g.pts) g.pts = g.pts.map((q) => [q[0] + dx, q[1] + dy]);
      else {
        g.x += dx;
        g.y += dy;
      }
      return g;
    }
    switch (g.kind) {
      case "rect": {
        const fx = h === "nw" || h === "sw" ? g0.x + g0.w : g0.x; // feste Ecke
        const fy = h === "nw" || h === "ne" ? g0.y + g0.h : g0.y;
        let w = Math.abs(p[0] - fx);
        let hh = Math.abs(p[1] - fy);
        if (shift) w = hh = Math.max(w, hh);
        g.x = p[0] < fx ? fx - w : fx;
        g.y = p[1] < fy ? fy - hh : fy;
        g.w = Math.max(1, w);
        g.h = Math.max(1, hh);
        return g;
      }
      case "circle":
        g.r = Math.max(1, Math.round(Math.hypot(p[0] - g.x, p[1] - g.y)));
        return g;
      case "ellipse":
        if (h === "rx") g.rx = Math.max(1, Math.abs(p[0] - g.x));
        else g.ry = Math.max(1, Math.abs(p[1] - g.y));
        if (shift) g.rx = g.ry = Math.max(g.rx, g.ry);
        return g;
      case "image":
        g.s = Math.max(0.05, Math.round(((p[0] - g.x) / g.w0) * 100) / 100);
        return g;
      case "line":
      case "path": {
        const i = parseInt(h.slice(1), 10);
        const n = g.pts.length;
        const closed = g.kind === "path" && n > 2 && g0.pts[0][0] === g0.pts[n - 1][0] && g0.pts[0][1] === g0.pts[n - 1][1];
        g.pts[i] = [p[0], p[1]];
        if (closed && i === 0) g.pts[n - 1] = [p[0], p[1]];
        return g;
      }
    }
    return g;
  }

  // Laufendes Objekt sofort anpassen
  function applyLive(o, cls, g) {
    try {
      if (g.kind === "line") {
        o.setStart(g.pts[0][0], g.pts[0][1]);
        o.setEnd(g.pts[1][0], g.pts[1][1]);
      } else if (g.kind === "path") {
        o.setPoints(g.pts.map((q) => q.slice()));
      } else if (g.inArgs) {
        return false; // Diagramm: Lage und Größe im Konstruktor – nach dem Loslassen neu ausführen
      } else {
        o.x = g.x;
        o.y = g.y;
        if (g.kind === "image") o.setScale(g.s, g.s);
        else if (g.kind === "rect" && g.size) {
          o.setWidth(g.w);
          o.setHeight(g.h);
        } else if (g.kind === "circle" && g.size) o.setRadius(g.r);
        else if (g.kind === "ellipse" && g.size) {
          o.setRadiusX(g.rx);
          o.setRadiusY(g.ry);
        }
      }
      requestRender();
      return true;
    } catch (e) {
      return false;
    }
  }

  // Code anpassen: Zahlen in der Erzeugungszeile, x/y-Zeilen ersetzen oder ergänzen
  function writeModel(model, g) {
    const args = model.args ? model.args.slice() : null;
    if (g.kind === "line") [args[0], args[1], args[2], args[3]] = [g.pts[0][0], g.pts[0][1], g.pts[1][0], g.pts[1][1]].map(String);
    else if (g.kind === "path") args[0] = "[" + g.pts.map((q) => `[${q[0]}, ${q[1]}]`).join(", ") + "]";
    else if (g.kind === "rect" && g.inArgs) [args[0], args[1], args[2], args[3]] = [g.x, g.y, g.w, g.h].map(String);
    else if (g.kind === "rect" && g.size) [args[0], args[1]] = [String(g.w), String(g.h)];
    else if (g.kind === "circle" && g.size) args[g.ri || 0] = String(g.r);
    else if (g.kind === "ellipse" && g.size) [args[0], args[1]] = [String(g.rx), String(g.ry)];

    editor.operation(() => {
      const doc = editor.getDoc();
      const setLine = (i, text) => doc.replaceRange(text, { line: i, ch: 0 }, { line: i, ch: doc.getLine(i).length }, "+drawedit");
      if (args && model.head && args.join(", ") !== model.args.join(", ")) {
        const h = model.head;
        setLine(model.line, `${h[1]}${h[2]} ${model.name} = new ${h[3]}(${args.join(", ")});${h[5] ? " " + h[5] : ""}`);
      }
      if (g.kind === "image" && g.s !== model.props.scale.value) {
        const sc = model.props.scale;
        const text = `${model.name}.setScale(${g.s}, ${g.s});`;
        if (sc.line >= 0) setLine(sc.line, text + (sc.comment ? " " + sc.comment : ""));
        else doc.replaceRange(text + "\n", { line: model.line + 1, ch: 0 }, { line: model.line + 1, ch: 0 }, "+drawedit");
      }
      if (g.x !== undefined && !g.inArgs) {
        // erst y, dann x – eingefügte Zeilen verschieben sonst die Nummern
        const missing = [];
        [["x", g.x], ["y", g.y]].forEach(([k, v]) => {
          const info = model.props[k];
          if (info.line >= 0) {
            if (info.value !== v) setLine(info.line, `${model.name}.${k} = ${v};${info.comment ? " " + info.comment : ""}`);
          } else if (v !== 0) missing.push(`${model.name}.${k} = ${v};`);
        });
        if (missing.length) {
          const at = model.line + 1;
          doc.replaceRange(missing.join("\n") + "\n", { line: at, ch: 0 }, { line: at, ch: 0 }, "+drawedit");
        }
      }
    });
  }

  // ── Text per Doppelklick ändern ───────────────────────────────────────
  function editTextInline(o, model) {
    const raw = model && model.args && model.args[0];
    const lit = raw && raw.match(/^(["'])([^"'\\]*)\1$/);
    if (!lit) {
      openForm(o);
      return;
    }
    const r = clientRectOf(o);
    const ov = overlay.getBoundingClientRect();
    const input = document.createElement("input");
    input.type = "text";
    input.className = "draw-text-input";
    input.value = lit[2];
    input.style.left = r.left - ov.left + "px";
    input.style.top = r.top - ov.top + "px";
    input.style.minWidth = Math.max(140, r.width + 20) + "px";
    input.style.fontSize = Math.max(10, r.height * 0.55) + "px";
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const text = input.value.trim();
      input.remove();
      if (!save || !text || text === lit[2]) return;
      closeForm();
      const m2 = readModel(o);
      if (!m2 || !m2.args) return;
      m2.args[0] = quote(text);
      const h = m2.head;
      const doc = editor.getDoc();
      doc.replaceRange(`${h[1]}${h[2]} ${m2.name} = new ${h[3]}(${m2.args.join(", ")});${h[5] ? " " + h[5] : ""}`, { line: m2.line, ch: 0 }, { line: m2.line, ch: doc.getLine(m2.line).length }, "+drawedit");
      try {
        o.setText(text);
        requestRender();
      } catch (e) {
        runCode();
      }
      setTimeout(() => select(o), 30);
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") finish(true);
      else if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    overlay.appendChild(input);
    setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
  }

  // ── Zeigerereignisse ──────────────────────────────────────────────────
  function onSelectDown(e) {
    const handle = e.target.closest && e.target.closest(".draw-handle");
    let o = state.selected;
    if (!handle) {
      o = hitObject(e.clientX, e.clientY);
      if (o !== state.selected) select(o);
      if (!o) {
        state.lastClick = null;
        return;
      }
    }
    // Doppelklick erst beim Loslassen auswerten (sonst würde Klicken-und-gleich-Ziehen zum Doppelklick)
    const now = Date.now();
    const lc = state.lastClick;
    const dbl = !handle && lc && lc.o === o && now - lc.t < 450 && Math.hypot(e.clientX - lc.x, e.clientY - lc.y) < 6;
    const ed = state.edit;
    svg.setPointerCapture(e.pointerId);
    state.drag = {
      mode: "edit",
      handle: handle ? handle.dataset.handle : null,
      start: toBoard(e, false),
      geo0: ed && ed.geo,
      moved: false,
      dbl,
      o,
      cx: e.clientX,
      cy: e.clientY,
    };
  }

  function onSelectMove(e) {
    const d = state.drag;
    const ed = state.edit;
    const p0 = d.start;
    const raw = toBoard(e, false);
    const snap = state.grid && !e.altKey;
    let dx = raw[0] - p0[0];
    let dy = raw[1] - p0[1];
    if (!d.moved && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 3) return; // Zittern beim Klicken
    if (!d.geo0) {
      if (!d.warned) {
        const origin = originOf(d.o);
        flash(
          origin
            ? t("draw_origin_no_move", "Entsteht im Code in Zeile {n} – hier nicht verschiebbar.").replace("{n}", origin[0])
            : t("draw_no_move", "Lage wird im Code berechnet – hier nicht verschiebbar."),
          e,
        );
      }
      d.warned = true;
      d.moved = true;
      return;
    }
    if (snap) {
      dx = Math.round(dx / GRID) * GRID;
      dy = Math.round(dy / GRID) * GRID;
    }
    if (!d.moved) closeForm(); // offenes Formular würde sonst den alten Code zurückholen
    d.moved = true;
    const p = toBoard(e, true);
    const g = dragGeometry(d.geo0, d.handle, p, dx, dy, e.shiftKey);
    if (!applyLive(state.selected, ed.model.cls, g)) {
      d.needsRun = true;
      ghost(g);
    }
    ed.geo = g;
    drawSelection();
  }

  // Umriss der neuen Lage (für Objekte, die nicht sofort mitgehen)
  function ghost(g) {
    liveLayer.innerHTML = "";
    if (g.kind === "rect") el("rect", { x: g.x, y: g.y, width: g.w, height: g.h, class: "draw-ghost" }, liveLayer);
    else if (g.kind === "circle") el("circle", { cx: g.x, cy: g.y, r: g.r, class: "draw-ghost" }, liveLayer);
    else if (g.kind === "line") el("line", { x1: g.pts[0][0], y1: g.pts[0][1], x2: g.pts[1][0], y2: g.pts[1][1], class: "draw-ghost" }, liveLayer);
  }

  function onSelectUp(e) {
    const d = state.drag;
    state.drag = null;
    liveLayer.innerHTML = "";
    if (!d.moved) {
      if (d.dbl) {
        state.lastClick = null;
        if (typeof HtmlSvgEdu !== "undefined" && d.o instanceof HtmlSvgEdu.Text && d.o.instanceName) editTextInline(d.o, state.edit && state.edit.model);
        else openForm(d.o, e);
      } else if (!d.handle) state.lastClick = { t: Date.now(), x: d.cx, y: d.cy, o: d.o };
      return;
    }
    state.lastClick = null;
    if (!d.geo0) return;
    const ed = state.edit;
    writeModel(ed.model, ed.geo);
    if (d.needsRun) runCode();
    // Modell neu lesen (Zeilen können sich verschoben haben)
    const o = state.selected;
    ed.model = readModel(o);
    ed.geo = ed.model ? geometryOf(ed.model) : null;
    drawSelection();
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    if (state.tool === "select") {
      onSelectDown(e);
      return;
    }
    if (state.textInput) {
      commitText();
      return;
    }
    const p = toBoard(e, true);
    if (state.tool === "text") {
      openTextInput(p);
      return;
    }
    if (toolMode(state.tool) === "click") {
      const lines = codeFor(state.tool, { x: p[0], y: p[1] });
      insertCode(lines);
      selectNew(lines);
      return;
    }
    if (state.tool === "path") {
      // Doppelklick selbst erkennen (preventDefault unterdrückt dblclick)
      const now = Date.now();
      const lc = state.lastClick;
      state.lastClick = { t: now, x: e.clientX, y: e.clientY };
      if (state.path && lc && now - lc.t < 450 && Math.hypot(e.clientX - lc.x, e.clientY - lc.y) < 6) {
        state.lastClick = null;
        finishPath(false);
        return;
      }
      if (nearFirst(p)) {
        finishPath(true);
        return;
      }
      if (!state.path) state.path = [];
      const last = state.path[state.path.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) state.path.push(p);
      state.hover = p;
      renderLive();
      return;
    }
    svg.setPointerCapture(e.pointerId);
    state.drag = { x0: p[0], y0: p[1], x1: p[0], y1: p[1], shift: e.shiftKey, pointerId: e.pointerId };
    renderLive();
  }

  let _hoverPending = false;
  function onPointerMove(e) {
    if (state.tool === "select") {
      if (state.drag) {
        onSelectMove(e);
        return;
      }
      if (_hoverPending) return;
      _hoverPending = true;
      const x = e.clientX;
      const y = e.clientY;
      const onHandle = e.target.closest && e.target.closest(".draw-handle");
      requestAnimationFrame(() => {
        _hoverPending = false;
        const o = onHandle ? null : hitObject(x, y);
        overlay.classList.toggle("draw-cursor-pointer", !!o && o !== state.selected);
        overlay.classList.toggle("draw-cursor-move", !!o && o === state.selected && !!(state.edit && state.edit.geo));
        if (o && o !== state.selected) placeFrame(hoverFrame, o);
        else hoverFrame.style.display = "none";
      });
      return;
    }
    const p = toBoard(e, true);
    if (state.drag) {
      state.drag.x1 = p[0];
      state.drag.y1 = p[1];
      state.drag.shift = e.shiftKey;
      renderLive();
    } else if (state.path) {
      state.hover = p;
      renderLive();
    }
  }

  function onPointerUp(e) {
    if (!state.drag) return;
    if (state.drag.mode === "edit") {
      onSelectUp(e);
      return;
    }
    const d = state.drag;
    let g = geometry(d);
    const kind = state.tool;
    state.drag = null;
    liveLayer.innerHTML = "";
    if (isEmpty(g)) {
      g = defaultGeometry(g, d);
      if (!g) return;
    }
    insertCode(codeFor(kind, g));
  }

  // Nach dem Einsetzen gleich auswählen, damit man es verschieben kann
  function selectNew(lines) {
    const decl = lines.map((l) => (l.match(/^let\s+([A-Za-z_$][\w$]*)\s*=\s*new\s/) || [])[1]).filter(Boolean);
    const name = decl[decl.length - 1];
    selectTool("select");
    setTimeout(() => {
      const o = namedChildren().find((c) => c.instanceName === name);
      if (o) select(o);
    }, 60);
  }

  // ── Bilder: Datei wählen, in die Mitte der Bühne setzen ───────────────
  function chooseImage(kind) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ITEM[kind].accept;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (file) readImage(kind, file);
    });
    input.click();
  }

  function readImage(kind, file) {
    const b = board();
    if (!b) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let src = reader.result;
      if (kind === "svg") {
        if (typeof optimizeSVG === "function") {
          try {
            src = await optimizeSVG(src);
          } catch (e) {
            // ohne Verkleinerung weiter
          }
        }
        // in eine Zeile; Backticks würden die Vorlage im Code beenden
        src = String(src).replace(/<\?xml[^>]*>/, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").replace(/`/g, "'").trim();
      }
      const size = await imageSize(kind === "svg" ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(src) : src);
      // höchstens halb so breit/hoch wie die Bühne
      let scale = 1;
      if (size) scale = Math.min(1, (b.width * 0.5) / size.w, (b.height * 0.5) / size.h);
      scale = Math.round(scale * 100) / 100 || 1;
      const w = size ? size.w * scale : 0;
      const h = size ? size.h * scale : 0;
      const g = { src, scale, x: Math.round((b.width - w) / 2 / GRID) * GRID, y: Math.round((b.height - h) / 2 / GRID) * GRID };
      const lines = codeFor(kind, g);
      insertCode(lines);
      selectNew(lines);
      if (src.length > 1000000) flash(t("draw_big_image", "Großes Bild – der Code wird lang. Kleinere Datei ist besser."));
    };
    if (kind === "svg") reader.readAsText(file);
    else reader.readAsDataURL(file);
  }

  function imageSize(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function finishPath(closed) {
    if (!state.path) return;
    const pts = state.path;
    state.path = null;
    state.hover = null;
    liveLayer.innerHTML = "";
    if (pts.length < 2) return;
    insertCode(codeFor("path", { points: pts, closed: closed && pts.length >= 3 }));
  }

  function cancelCurrent() {
    state.drag = null;
    state.path = null;
    state.hover = null;
    if (state.textInput) {
      state.textInput.remove();
      state.textInput = null;
    }
    if (liveLayer) liveLayer.innerHTML = "";
  }

  // ── Text ──────────────────────────────────────────────────────────────
  function openTextInput(p) {
    const sc = screenScale();
    const input = document.createElement("input");
    input.type = "text";
    input.className = "draw-text-input";
    input.placeholder = t("draw_text_placeholder", "Tippen, dann Enter");
    input.style.left = p[0] * sc + "px";
    input.style.top = p[1] * sc + "px";
    input.style.fontSize = Math.max(10, TEXT_SIZE * sc) + "px";
    input.style.color = css(strokeColor());
    input.dataset.x = p[0];
    input.dataset.y = p[1];
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") commitText();
      else if (e.key === "Escape") cancelCurrent();
    });
    input.addEventListener("blur", () => setTimeout(commitText, 0));
    overlay.appendChild(input);
    state.textInput = input;
    setTimeout(() => input.focus(), 0);
  }

  function commitText() {
    const input = state.textInput;
    if (!input) return;
    state.textInput = null;
    const text = input.value.trim();
    // Der Text beginnt 10 px rechts und unterhalb von (x, y) – so steht er da, wo geklickt wurde
    const x = Number(input.dataset.x) - 10;
    const y = Number(input.dataset.y) - 10;
    input.remove();
    if (!text) return;
    insertCode(codeFor("text", { text, x, y }));
  }

  // ── Tastatur ──────────────────────────────────────────────────────────
  function onKeyDown(e) {
    if (!state.tool) return;
    const a = document.activeElement;
    const typing = a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable || (a.closest && a.closest(".CodeMirror")));
    if (typing) return;
    if (e.key === "Escape") {
      if (popover) closePopover();
      else if (state.drag || state.path) cancelCurrent();
      else if (drawing()) selectTool("select");
      else if (state.selected) clearFrames();
      e.preventDefault();
    } else if (e.key === "Enter" && state.path) {
      finishPath(false);
      e.preventDefault();
    } else if (e.key === "Backspace" && state.path) {
      state.path.pop();
      if (!state.path.length) state.path = null;
      renderLive();
      e.preventDefault();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z") && !e.shiftKey) {
      undo();
      e.preventDefault();
    }
  }

  function undo() {
    cancelCurrent();
    if (!window.editor || editor.historySize().undo === 0) return;
    editor.undo();
    if (typeof updateUndoRedoButtons === "function") updateUndoRedoButtons();
    runCode();
  }

  // ── Oberfläche ────────────────────────────────────────────────────────
  function swatchStyle(c) {
    return c === NONE ? "" : "background:" + css(c);
  }

  function button(cls, html, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "draw-btn " + cls;
    b.innerHTML = html;
    b.addEventListener("click", onClick);
    return b;
  }

  function buildUI() {
    const preview = document.getElementById("preview");
    const right = document.querySelector("#right-actions > div");
    if (!preview || !right || document.getElementById("draw-toggle")) return;

    // Knopf unten rechts: Leiste ein/aus
    toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.id = "draw-toggle";
    toggleBtn.className = "regular-button show-button draw-toggle";
    toggleBtn.innerHTML = '<span class="material-icons" aria-hidden="true">edit</span><span class="draw-toggle-label"></span>';
    toggleBtn.addEventListener("click", () => setBar(!state.bar));
    const shot = document.getElementById("screenshotButton");
    right.insertBefore(toggleBtn, shot || right.firstChild);

    // Zeichenfläche über der Bühne (nur bei gewähltem Werkzeug)
    overlay = document.createElement("div");
    overlay.id = "draw-overlay";
    overlay.className = "draw-overlay";
    svg = el("svg", { class: "draw-svg", preserveAspectRatio: "none" });
    gridLayer = el("g", {}, svg);
    liveLayer = el("g", {}, svg);
    overlay.appendChild(svg);
    hoverFrame = document.createElement("div");
    hoverFrame.className = "draw-frame draw-frame-hover";
    selFrame = document.createElement("div");
    selFrame.className = "draw-frame draw-frame-selected";
    handleLayer = document.createElement("div");
    handleLayer.className = "draw-handles";
    overlay.appendChild(hoverFrame);
    overlay.appendChild(selFrame);
    overlay.appendChild(handleLayer);
    handleLayer.addEventListener("pointerdown", onPointerDown);
    preview.appendChild(overlay);
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", cancelCurrent);
    svg.addEventListener("pointerleave", () => {
      if (hoverFrame) hoverFrame.style.display = "none";
      if (state.path) {
        state.hover = null;
        renderLive();
      }
    });
    svg.addEventListener("contextmenu", (e) => e.preventDefault());

    // Leiste über der Vorschau
    toolbar = document.createElement("div");
    toolbar.id = "draw-toolbar";
    toolbar.className = "draw-toolbar";
    toolbar.setAttribute("role", "toolbar");
    const inner = document.createElement("div");
    inner.className = "draw-toolbar-inner";
    toolbar.appendChild(inner);

    const tools = document.createElement("div");
    tools.className = "draw-group";
    TOOLS.forEach((tool) => {
      const b = button("draw-tool", '<svg viewBox="0 0 24 24" aria-hidden="true">' + tool.icon + "</svg>", () =>
        selectTool(state.tool !== tool.id ? tool.id : tool.id === "select" ? null : "select"),
      );
      b.dataset.tool = tool.id;
      tools.appendChild(b);
      if (tool.id === "select") {
        const sep = document.createElement("span");
        sep.className = "draw-sep";
        tools.appendChild(sep);
      }
    });
    inner.appendChild(tools);

    // Klappmenüs: weitere Formen · Bedienelemente · Bilder
    const groups = document.createElement("div");
    groups.className = "draw-group";
    GROUPS.forEach((grp) => {
      const b = button(
        "draw-menu",
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + grp.icon + '</svg><span class="draw-menu-label"></span><span class="draw-caret" aria-hidden="true">▾</span>',
        (e) => {
          e.stopPropagation();
          if (popover && popover.dataset.group === grp.id) closePopover();
          else openGroupPopover(b, grp);
        },
      );
      b.dataset.group = grp.id;
      b.setAttribute("aria-haspopup", "true");
      groups.appendChild(b);
    });
    inner.appendChild(groups);

    const colors = document.createElement("div");
    colors.className = "draw-group";
    colors.appendChild(colorButton("fill"));
    colors.appendChild(colorButton("line"));
    const thick = button("draw-thick", "", (e) => {
      e.stopPropagation();
      openThickPopover(thick);
    });
    colors.appendChild(thick);
    inner.appendChild(colors);

    const extra = document.createElement("div");
    extra.className = "draw-group";
    extra.appendChild(
      button("draw-grid-btn", '<span class="material-icons" aria-hidden="true">grid_on</span>', () => {
        state.grid = !state.grid;
        _gridKey = "?";
        drawGrid();
        updateUI();
      }),
    );
    extra.appendChild(button("draw-undo", '<span class="material-icons" aria-hidden="true">undo</span>', undo));
    extra.appendChild(button("draw-close", '<span class="material-icons" aria-hidden="true">close</span>', () => setBar(false)));
    inner.appendChild(extra);

    const container = preview.parentElement;
    container.appendChild(toolbar);

    // Bühne folgt: Größe, Lage, neue Läufe
    const cc = document.getElementById("canvas-container");
    if (cc) {
      new MutationObserver(syncLayout).observe(cc, { attributes: true, attributeFilter: ["style"] });
      // Ladekreis ein-/ausblenden ist kein neuer Lauf (sonst ginge die Auswahl verloren)
      const onlyPreloader = (list) =>
        list.every((m) =>
          [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 1 && /preloader/.test(n.className || "")),
        );
      new MutationObserver((list) => {
        if (!onlyPreloader(list)) clearFrames(); // neuer Lauf: alte Objekte gibt es nicht mehr
        setTimeout(syncLayout, 0);
      }).observe(cc, { childList: true });
    }
    new MutationObserver(syncLayout).observe(preview, { attributes: true, attributeFilter: ["class", "style"] });
    const right2 = document.getElementById("right-actions");
    if (right2) new MutationObserver(syncLayout).observe(right2, { attributes: true, attributeFilter: ["style"] });
    if (window.ResizeObserver) {
      new ResizeObserver(syncLayout).observe(preview);
      new ResizeObserver(syncLayout).observe(toolbar);
    }
    new MutationObserver(() => setTimeout(syncLayout, 50)).observe(document.body, { attributes: true, attributeFilter: ["data-theme"] });
    window.addEventListener("resize", syncLayout);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", (e) => {
      if (popover && !popover.contains(e.target)) closePopover();
    });
    document.addEventListener("languageChanged", updateUI);

    updateUI();
    syncLayout();
  }

  function colorButton(which) {
    const b = button("draw-color", '<span class="draw-swatch"></span><span class="draw-color-label"></span>', (e) => {
      e.stopPropagation();
      openColorPopover(b, which);
    });
    b.dataset.which = which;
    return b;
  }

  function openPopover(anchor) {
    closePopover();
    popover = document.createElement("div");
    popover.className = "draw-popover";
    popover.addEventListener("click", (e) => e.stopPropagation());
    toolbar.appendChild(popover);
    const r = anchor.getBoundingClientRect();
    const tr = toolbar.getBoundingClientRect();
    popover.style.left = Math.max(4, Math.min(r.left - tr.left, tr.width - 220)) + "px";
    popover.style.top = r.bottom - tr.top + 4 + "px";
    return popover;
  }

  function closePopover() {
    if (popover) popover.remove();
    popover = null;
  }

  function openColorPopover(anchor, which) {
    const p = openPopover(anchor);
    const grid = document.createElement("div");
    grid.className = "draw-palette";
    const choices = PALETTE.slice();
    choices.push(NONE);
    choices.forEach((c) => {
      const s = document.createElement("button");
      s.type = "button";
      s.className = "draw-pal" + (c === NONE ? " draw-pal-none" : "") + (state[which] === c ? " selected-color" : "");
      s.style.cssText = swatchStyle(c);
      s.title = c === NONE ? t("draw_none", "keine") : hex(c);
      s.addEventListener("click", () => {
        if (c === NONE && (which === "fill" ? state.line : state.fill) === NONE) return; // eins von beiden bleibt
        state[which] = c;
        closePopover();
        updateUI();
      });
      grid.appendChild(s);
    });
    // Eigene Farbe
    const own = document.createElement("label");
    own.className = "draw-pal draw-pal-own";
    own.title = t("draw_own_color", "Eigene Farbe");
    own.innerHTML = '<span class="material-icons" aria-hidden="true">colorize</span>';
    const input = document.createElement("input");
    input.type = "color";
    input.value = css(state[which] === NONE ? 0x444444 : state[which]);
    input.addEventListener("change", () => {
      state[which] = parseInt(input.value.slice(1), 16);
      closePopover();
      updateUI();
    });
    own.appendChild(input);
    grid.appendChild(own);
    p.appendChild(grid);
  }

  function openGroupPopover(anchor, grp) {
    const p = openPopover(anchor);
    p.dataset.group = grp.id;
    p.classList.add("draw-menu-list");
    p.setAttribute("role", "menu");
    grp.items.forEach((it) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "draw-menu-item" + (state.tool === it.id ? " draw-active" : "");
      b.setAttribute("role", "menuitem");
      b.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + it.icon + "</svg>" +
        '<span class="draw-menu-name"></span><span class="draw-menu-cls"></span>';
      b.querySelector(".draw-menu-name").textContent = t("draw_item_" + it.id, it.id);
      b.querySelector(".draw-menu-cls").textContent = it.cls;
      b.title = t("draw_hint_" + it.mode, "");
      b.addEventListener("click", () => {
        closePopover();
        if (it.mode === "file") {
          selectTool("select");
          if (ensureBoard()) chooseImage(it.id);
          return;
        }
        selectTool(it.id);
      });
      p.appendChild(b);
    });
  }

  function openThickPopover(anchor) {
    const p = openPopover(anchor);
    [1, 2, 3, 4, 6, 8].forEach((w) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "draw-thick-opt" + (state.thick === w ? " selected-thick" : "");
      b.innerHTML = `<span class="draw-thick-line" style="height:${w}px"></span><span>${w} px</span>`;
      b.addEventListener("click", () => {
        state.thick = w;
        closePopover();
        updateUI();
      });
      p.appendChild(b);
    });
  }

  function selectTool(id) {
    cancelCurrent();
    closePopover();
    clearFrames();
    state.tool = id || null;
    if (drawing()) {
      closeForm();
      ensureBoard();
    }
    updateUI();
    syncOverlay();
  }

  function updateUI() {
    if (!toggleBtn) return;
    toggleBtn.querySelector(".draw-toggle-label").textContent = t("draw_button", "Zeichnen");
    toggleBtn.title = t(state.bar ? "draw_tooltip_hide" : "draw_tooltip", "");
    toggleBtn.classList.toggle("draw-on", state.bar);
    toggleBtn.setAttribute("aria-pressed", String(state.bar));

    toolbar.querySelectorAll(".draw-tool").forEach((b) => {
      const on = b.dataset.tool === state.tool;
      b.classList.toggle("draw-active", on);
      b.setAttribute("aria-pressed", String(on));
      b.title = t("draw_tool_" + b.dataset.tool, b.dataset.tool) + " – " + t("draw_hint_" + b.dataset.tool, "");
      b.setAttribute("aria-label", t("draw_tool_" + b.dataset.tool, b.dataset.tool));
    });
    toolbar.querySelectorAll(".draw-menu").forEach((b) => {
      const on = !!(ITEM[state.tool] && ITEM[state.tool].group === b.dataset.group);
      b.classList.toggle("draw-active", on);
      b.title = t("draw_group_" + b.dataset.group, b.dataset.group) + (on ? ": " + t("draw_item_" + state.tool, state.tool) : "");
      b.setAttribute("aria-label", b.title);
      b.querySelector(".draw-menu-label").textContent = t("draw_group_" + b.dataset.group + "_short", "");
    });
    toolbar.querySelectorAll(".draw-color").forEach((b) => {
      const which = b.dataset.which;
      const c = state[which];
      const sw = b.querySelector(".draw-swatch");
      sw.style.cssText = swatchStyle(c);
      sw.classList.toggle("draw-swatch-none", c === NONE);
      b.querySelector(".draw-color-label").textContent = t("draw_" + which, which);
      b.title = t("draw_" + which + "_tooltip", "");
    });
    const th = toolbar.querySelector(".draw-thick");
    th.innerHTML = `<span class="draw-thick-line" style="height:${state.thick}px"></span><span>${state.thick} px</span>`;
    th.title = t("draw_thickness", "Linienstärke");
    const grid = toolbar.querySelector(".draw-grid-btn");
    grid.classList.toggle("draw-active", state.grid);
    grid.setAttribute("aria-pressed", String(state.grid));
    grid.title = t("draw_grid", "Raster");
    toolbar.querySelector(".draw-undo").title = t("draw_undo", "Rückgängig");
    toolbar.querySelector(".draw-close").title = t("draw_close", "Leiste ausblenden");
    overlay.classList.toggle("draw-cursor-text", state.tool === "text");
    overlay.classList.toggle("draw-cursor-select", state.tool === "select");
    overlay.classList.toggle("draw-drawing", !!drawing());
  }

  function setBar(on) {
    state.bar = !!on;
    try {
      localStorage.setItem(STORE_KEY, on ? "on" : "off");
    } catch (e) {
      // ohne Speicher
    }
    selectTool(on ? "select" : null);
    syncLayout();
  }

  // Ohne Board gibt es keine Bühne: Board-Zeile ergänzen und ausführen
  function ensureBoard() {
    if (board()) return true;
    if (!window.editor) return false;
    const code = editor.getValue();
    if (!/new\s+Board\s*\(/.test(code)) {
      // nach Kommentarzeilen am Anfang (z. B. „// Created with Open Animation Lab“)
      let line = 0;
      while (line < editor.lineCount() && /^\s*(\/\/.*)?$/.test(editor.getLine(line)) && editor.getLine(line).trim()) line++;
      const head = "let board = new Board(1280, 720);\n";
      editor.replaceRange(line > 0 ? "\n" + head : head, { line, ch: 0 });
    }
    runCode();
    return false;
  }

  window.drawTool = {
    setBar,
    isBarOn: () => state.bar,
    selectTool,
    _state: state,
    _codeFor: codeFor, // für tests/v500.test.js
    _hitObject: (x, y) => hitObject(x, y),
    _originOf: originOf, // 5.8.0
    _splitArgs: splitArgs,
    _dragGeometry: dragGeometry,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildUI);
  else buildUI();
})();
