/**
 * a11y-check.js – Barrierecheck: Farbsehschwäche-Filter (v4.6.0) und Schriftgröße (v4.7.0)
 *
 * Knopf „Barrierecheck ▼“ in der unteren Leiste rechts. Das Menü zeigt die
 * Vorschau so, wie Menschen mit Rot-, Grün- oder Blau-Schwäche sie sehen.
 * Der Filter wirkt nur auf die Vorschau im Lab (#canvas-container, mit allen
 * Grafiken, Komponenten und 3D-Bildern) – nie auf Code, Screenshot oder Export.
 * Er bleibt beim erneuten Ausführen an und ist nach dem Neuladen wieder aus.
 *
 * Filter: Machado, Oliveira & Fernandes (2009), Stärke 1,0 – dieselben Matrizen
 * wie in Chrome DevTools „Emulate vision deficiencies“. Gerechnet in linearem
 * RGB (feColorMatrix, color-interpolation-filters="linearRGB").
 *
 * Schriftgröße prüfen (v4.7.0): Eintrag im selben Menü öffnet ein Fenster.
 * Eingabe: Abstand der hintersten Person und Bildschirmgröße. Ausgabe: empfohlene
 * Schriftgröße in Board-Pixeln (= fontSize im Code) und alle Texte der Vorschau
 * mit Ampel; zu kleine werden in der Vorschau umrandet (nur Hinweis, nie im
 * Export). Grundlage DIN EN ISO 9241-303: Zeichenhöhe (Großbuchstabe) mindestens
 * 16 Bogenminuten, bevorzugt 20–22 – gerechnet mit 22. Sehbehinderung: Faktor 1,4
 * (DIN 1450 / DBSV, Visus 0,5). Großbuchstabe Arial = 0,716 × Schriftgröße.
 * Annahme: Die Animation läuft im Vollbild (16:9-Bild, Board eingepasst).
 *
 * @license MIT
 * @author Sebastian Rikowski
 */

(function () {
  "use strict";

  const MODES = [
    { code: "none", key: "cvd_none", hint: "" },
    { code: "protan", key: "cvd_protan", hint: "cvd_protan_hint" },
    { code: "deutan", key: "cvd_deutan", hint: "cvd_deutan_hint" },
    { code: "tritan", key: "cvd_tritan", hint: "cvd_tritan_hint" },
  ];

  const MATRICES = {
    protan: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
    deutan: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
    tritan: [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039],
    ],
  };

  let _mode = "none";

  function t(key, fallback) {
    return typeof getTranslation === "function"
      ? getTranslation(key, fallback)
      : fallback;
  }

  // ── SVG-Filter einmal ins Dokument ────────────────────────────────────
  function _createFilters() {
    if (document.getElementById("cvd-filters")) return;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("id", "cvd-filters");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    const defs = document.createElementNS(NS, "defs");
    Object.keys(MATRICES).forEach((code) => {
      const m = MATRICES[code];
      const filter = document.createElementNS(NS, "filter");
      filter.setAttribute("id", "cvd-" + code);
      filter.setAttribute("color-interpolation-filters", "linearRGB");
      const fe = document.createElementNS(NS, "feColorMatrix");
      fe.setAttribute("type", "matrix");
      fe.setAttribute(
        "values",
        m.map((row) => row.join(" ") + " 0 0").join(" ") + " 0 0 0 1 0",
      );
      filter.appendChild(fe);
      defs.appendChild(filter);
    });
    svg.appendChild(defs);
    document.body.appendChild(svg);
  }

  // ── Modus setzen ──────────────────────────────────────────────────────
  window.setColorVisionMode = function (code) {
    if (!MODES.some((m) => m.code === code)) code = "none";
    _mode = code;
    if (code === "none") document.body.removeAttribute("data-cvd");
    else document.body.setAttribute("data-cvd", code);
    _updateUI();
  };

  window.getColorVisionMode = function () {
    return _mode;
  };

  // ── Oberfläche ────────────────────────────────────────────────────────
  function _createUI() {
    const right = document.querySelector("#right-actions > div");
    if (!right || document.getElementById("cvd-check")) return;

    const wrap = document.createElement("div");
    wrap.className = "cvd-check";
    wrap.id = "cvd-check";

    const button = document.createElement("button");
    button.className = "regular-button show-button cvd-button";
    button.id = "cvd-button";
    button.type = "button";
    button.setAttribute("aria-haspopup", "true");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("data-i18n-title", "cvd_tooltip");
    button.innerHTML =
      '<span class="material-icons" aria-hidden="true">visibility</span>' +
      '<span class="cvd-button-label"></span>' +
      '<span class="cvd-arrow" aria-hidden="true">▼</span>';
    wrap.appendChild(button);

    const menu = document.createElement("div");
    menu.className = "cvd-menu";
    menu.id = "cvd-menu";
    menu.setAttribute("role", "menu");
    MODES.forEach((m) => {
      const opt = document.createElement("button");
      opt.type = "button";
      opt.className = "cvd-option";
      opt.dataset.cvd = m.code;
      opt.setAttribute("role", "menuitemradio");
      opt.innerHTML =
        '<span class="cvd-swatch cvd-swatch-' +
        m.code +
        '" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
        '<span class="cvd-option-text"><span class="cvd-option-name"></span>' +
        (m.hint ? '<span class="cvd-option-hint"></span>' : "") +
        "</span>";
      opt.addEventListener("click", () => {
        window.setColorVisionMode(m.code);
        _hideMenu();
        button.focus();
      });
      menu.appendChild(opt);
    });
    const note = document.createElement("div");
    note.className = "cvd-note";
    menu.appendChild(note);
    const sep = document.createElement("div");
    sep.className = "cvd-sep";
    sep.setAttribute("role", "separator");
    menu.appendChild(sep);
    const fsOpt = document.createElement("button");
    fsOpt.type = "button";
    fsOpt.className = "cvd-option cvd-tool";
    fsOpt.id = "fs-open";
    fsOpt.setAttribute("role", "menuitem");
    fsOpt.innerHTML =
      '<span class="material-icons cvd-tool-icon" aria-hidden="true">format_size</span>' +
      '<span class="cvd-option-text"><span class="cvd-option-name"></span>' +
      '<span class="cvd-option-hint"></span></span>';
    fsOpt.addEventListener("click", () => {
      _hideMenu();
      _fsOpen();
    });
    menu.appendChild(fsOpt);

    wrap.appendChild(menu);

    button.addEventListener("click", (e) => {
      e.stopPropagation();
      if (menu.classList.contains("show")) _hideMenu();
      else _showMenu();
    });
    document.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) _hideMenu();
    });
    wrap.addEventListener("keydown", (e) => {
      const opts = Array.from(menu.querySelectorAll(".cvd-option"));
      const i = opts.indexOf(document.activeElement);
      if (e.key === "Escape" && menu.classList.contains("show")) {
        e.preventDefault();
        _hideMenu();
        button.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!menu.classList.contains("show")) _showMenu();
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        const next = i < 0 ? 0 : (i + step + opts.length) % opts.length;
        opts[next].focus();
      }
    });

    right.insertBefore(wrap, right.firstChild);

    // Hinweis in der Vorschau, solange ein Filter an ist (selbst ungefiltert)
    const preview = document.getElementById("preview");
    if (preview && !document.getElementById("cvd-badge")) {
      const badge = document.createElement("div");
      badge.className = "cvd-badge";
      badge.id = "cvd-badge";
      badge.setAttribute("role", "status");
      badge.innerHTML =
        '<span class="material-icons" aria-hidden="true">visibility</span>' +
        '<span class="cvd-badge-text"></span>' +
        '<button type="button" class="cvd-badge-off"><span class="material-icons" aria-hidden="true">close</span></button>';
      badge
        .querySelector(".cvd-badge-off")
        .addEventListener("click", () => window.setColorVisionMode("none"));
      preview.appendChild(badge);
    }

    _updateUI();
  }

  function _showMenu() {
    const menu = document.getElementById("cvd-menu");
    const button = document.getElementById("cvd-button");
    if (!menu || !button) return;
    menu.classList.add("show");
    button.classList.add("active");
    button.setAttribute("aria-expanded", "true");
    const current = menu.querySelector('.cvd-option[aria-checked="true"]');
    if (current) current.focus();
  }

  function _hideMenu() {
    const menu = document.getElementById("cvd-menu");
    const button = document.getElementById("cvd-button");
    if (!menu || !button || !menu.classList.contains("show")) return;
    menu.classList.remove("show");
    button.classList.remove("active");
    button.setAttribute("aria-expanded", "false");
  }

  function _updateUI() {
    const button = document.getElementById("cvd-button");
    if (!button) return;
    const current = MODES.find((m) => m.code === _mode);
    const on = _mode !== "none";

    button.querySelector(".cvd-button-label").textContent = on
      ? t(current.key + "_short", current.key)
      : t("cvd_button", "Barrierecheck");
    button.classList.toggle("cvd-on", on);
    button.title = t("cvd_tooltip", "");
    button.setAttribute(
      "aria-label",
      t("cvd_button", "Barrierecheck") +
        (on ? ": " + t(current.key, current.key) : ""),
    );

    document.querySelectorAll("#cvd-menu .cvd-option[data-cvd]").forEach((opt) => {
      const m = MODES.find((x) => x.code === opt.dataset.cvd);
      opt.querySelector(".cvd-option-name").textContent = t(m.key, m.key);
      const hint = opt.querySelector(".cvd-option-hint");
      if (hint) hint.textContent = t(m.hint, "");
      opt.setAttribute("aria-checked", m.code === _mode ? "true" : "false");
      opt.classList.toggle("active", m.code === _mode);
    });
    const note = document.querySelector("#cvd-menu .cvd-note");
    if (note) note.textContent = t("cvd_note", "");
    const fsOpt = document.getElementById("fs-open");
    if (fsOpt) {
      fsOpt.querySelector(".cvd-option-name").textContent = t("fs_menu", "Schriftgröße prüfen …");
      fsOpt.querySelector(".cvd-option-hint").textContent = t("fs_menu_hint", "");
    }

    const badge = document.getElementById("cvd-badge");
    if (badge) {
      badge.classList.toggle("show", on);
      badge.querySelector(".cvd-badge-text").textContent = on
        ? t("cvd_badge", "Simulation") + ": " + t(current.key, current.key)
        : "";
      const off = badge.querySelector(".cvd-badge-off");
      off.title = t("cvd_off", "Filter aus");
      off.setAttribute("aria-label", off.title);
    }
  }

  // ══ Schriftgröße prüfen (v4.7.0) ══════════════════════════════════════
  // Normwerte: DIN EN ISO 9241-303 – Zeichenhöhe (Großbuchstabe) mindestens
  // 16′, bevorzugt 20–22′. Wir empfehlen 22′ (oberes Ende = auch für ältere
  // Augen und schwächeren Kontrast). Sehbehinderung: × 1,4 (DIN 1450 / DBSV).
  const FS = {
    ARC_MIN: 16,
    ARC_REC: 22,
    LOW_VISION: 1.4,
    CAP: 0.716, // Großbuchstabenhöhe Arial / Schriftgröße (1467/2048)
    SCREENS: [
      { id: "laptop", diag: 15.6 },
      { id: "monitor", diag: 24 },
      { id: "d55", diag: 55 },
      { id: "d65", diag: 65 },
      { id: "d75", diag: 75 },
      { id: "d86", diag: 86 },
      { id: "beamer", diag: 0 },
    ],
  };
  const _fs = { distance: 8, screen: "d75", beamerWidth: 2.5, lowVision: false, marks: true };
  let _fsTimer = null;
  let _fsLastSig = "";

  function _lang() {
    return window.i18n && window.i18n.getCurrentLanguage
      ? window.i18n.getCurrentLanguage()
      : "de";
  }
  function _num(x, d) {
    return Number(x).toLocaleString(_lang() === "de" ? "de-DE" : "en-GB", {
      minimumFractionDigits: d || 0,
      maximumFractionDigits: d || 0,
    });
  }

  function _fsLoad() {
    try {
      const v = JSON.parse(localStorage.getItem("oal-fontcheck") || "null");
      if (v && typeof v === "object") Object.assign(_fs, v);
    } catch (e) {}
  }
  function _fsSave() {
    try {
      localStorage.setItem("oal-fontcheck", JSON.stringify(_fs));
    } catch (e) {}
  }

  // Bildgröße in Metern (Breite, Höhe) – Bildschirme 16:9
  function _fsImage() {
    const sc = FS.SCREENS.find((x) => x.id === _fs.screen) || FS.SCREENS[4];
    if (sc.id === "beamer") {
      const w = Math.max(0.2, +_fs.beamerWidth || 2.5);
      return { w: w, h: (w * 9) / 16 };
    }
    const d = sc.diag * 0.0254;
    const h = (d * 9) / Math.sqrt(16 * 16 + 9 * 9);
    return { w: (h * 16) / 9, h: h };
  }

  // Schriftgröße in Board-Pixeln für einen Sehwinkel (Bogenminuten)
  window.fontSizeForDistance = function (distanceM, arcMin, boardW, boardH, image) {
    const capM = 2 * distanceM * Math.tan((arcMin / 60) * (Math.PI / 180) / 2);
    const shownH = Math.min(image.h, (image.w * boardH) / boardW);
    return (capM * (boardH / shownH)) / FS.CAP;
  };
  // Größter Abstand (m), bei dem fontSize noch den Sehwinkel erreicht
  window.distanceForFontSize = function (fontSize, arcMin, boardW, boardH, image) {
    const shownH = Math.min(image.h, (image.w * boardH) / boardW);
    const capM = (fontSize * FS.CAP * shownH) / boardH;
    return capM / (2 * Math.tan((arcMin / 60) * (Math.PI / 180) / 2));
  };

  // ── Alle sichtbaren Texte der Vorschau mit Schriftgröße in Board-Pixeln ──
  window.collectPreviewFonts = function () {
    const B = typeof Board !== "undefined" && typeof INSTANCE_KEY !== "undefined"
      ? Board[INSTANCE_KEY] : null;
    const cont = document.getElementById("canvas-container");
    if (!B || !cont || !B.width || !B.height || cont.style.display === "none") return null;
    const s = B.scaleValue || 1;
    const items = [];
    // Ein Eintrag je Textelement: Hoch-/Tiefstellungen, fett, kursiv und
    // farbige Teile gehören zum Text darum herum und zählen mit dessen Größe.
    const INLINE = /^(tspan|sub|sup|b|i|em|strong|span|font|u|small)$/i;
    const units = new Map(); // Element -> seine Textknoten
    const walker = document.createTreeWalker(cont, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      let el = n.parentElement;
      if (!el || el.closest("style,script,defs,title,desc,mjx-container,mjx-assistive-mml,iframe")) continue;
      if (el instanceof SVGElement) el = el.closest("text") || el;
      else while (INLINE.test(el.tagName) && el.parentElement && el.parentElement !== cont) el = el.parentElement;
      if (!units.has(el)) units.set(el, []);
      units.get(el).push(n);
    }
    units.forEach((nodes, el) => {
      const txt = el.textContent.replace(/\s+/g, " ").trim();
      if (!txt) return;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      for (let a = el; a && a !== cont; a = a.parentElement) {
        if (+getComputedStyle(a).opacity === 0) return;
      }
      const size = parseFloat(cs.fontSize);
      if (!size) return;
      let scale = 1;
      if (el instanceof SVGElement && el.getScreenCTM) {
        const m = el.getScreenCTM();
        if (m) scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
      } else {
        if (!el.offsetHeight) return;
        scale = el.getBoundingClientRect().height / el.offsetHeight;
      }
      // Rahmen = Fläche der Textknoten (nicht des ganzen Bedienelements)
      let l = Infinity, tp = Infinity, rt = -Infinity, bt = -Infinity;
      nodes.forEach((tn) => {
        const range = document.createRange();
        range.selectNodeContents(tn);
        const r = range.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return;
        l = Math.min(l, r.left); tp = Math.min(tp, r.top);
        rt = Math.max(rt, r.right); bt = Math.max(bt, r.bottom);
      });
      if (l === Infinity) return;
      items.push({ text: txt, size: (size * scale) / s, rect: { left: l, top: tp, width: rt - l, height: bt - tp } });
    });
    // PixiJS: Beschriftungen auf der Zeichenfläche
    const app = window.app;
    if (app && app.stage && app.screen) {
      const canvas = app.canvas || app.view;
      const cr = canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      const st = app.stage.scale.x || 1;
      const fx = cr && app.screen.width ? cr.width / app.screen.width : 1;
      const fy = cr && app.screen.height ? cr.height / app.screen.height : 1;
      const visit = (o) => {
        if (!o || o.visible === false || o.alpha === 0) return;
        if (typeof o.text === "string" && o.style && o.style.fontSize && o.text.trim()) {
          const wt = o.worldTransform;
          const sc = wt ? Math.hypot(wt.a, wt.b) : 1;
          let rect = null;
          try {
            const b = o.getBounds();
            if (cr) rect = { left: cr.left + b.x * fx, top: cr.top + b.y * fy, width: b.width * fx, height: b.height * fy };
          } catch (e) {}
          items.push({ text: o.text.replace(/\s+/g, " ").trim(), size: (parseFloat(o.style.fontSize) * sc) / st, rect: rect });
        }
        (o.children || []).forEach(visit);
      };
      visit(app.stage);
    }
    items.forEach((i) => (i.size = Math.round(i.size * 10) / 10));
    return { boardW: B.width, boardH: B.height, items: items };
  };

  // ── Fenster ──────────────────────────────────────────────────────────
  function _fsCreate() {
    if (document.getElementById("fs-panel")) return;
    _fsLoad();
    const p = document.createElement("div");
    p.className = "fs-panel";
    p.id = "fs-panel";
    p.setAttribute("role", "dialog");
    p.setAttribute("aria-labelledby", "fs-title");
    const opts = FS.SCREENS.map((x) => '<option value="' + x.id + '"></option>').join("");
    p.innerHTML =
      '<div class="fs-head"><span class="material-icons" aria-hidden="true">format_size</span>' +
      '<h2 id="fs-title"></h2>' +
      '<button type="button" class="fs-close"><span class="material-icons" aria-hidden="true">close</span></button></div>' +
      '<div class="fs-body">' +
      '<label class="fs-row"><span class="fs-label" data-fs="fs_distance"></span>' +
      '<span class="fs-input"><input type="number" id="fs-distance" min="0.5" max="100" step="0.5"> <span data-fs="fs_unit_m"></span></span></label>' +
      '<label class="fs-row"><span class="fs-label" data-fs="fs_screen"></span>' +
      '<select id="fs-screen">' + opts + "</select></label>" +
      '<label class="fs-row fs-beamer"><span class="fs-label" data-fs="fs_beamer_width"></span>' +
      '<span class="fs-input"><input type="number" id="fs-beamer" min="0.3" max="20" step="0.1"> <span data-fs="fs_unit_m"></span></span></label>' +
      '<label class="fs-check"><input type="checkbox" id="fs-lowvision"> <span data-fs="fs_lowvision"></span></label>' +
      '<div class="fs-result" aria-live="polite"></div>' +
      '<label class="fs-check fs-marks-row"><input type="checkbox" id="fs-mark-toggle"> <span data-fs="fs_marks"></span></label>' +
      '<div class="fs-list" role="list"></div>' +
      '<p class="fs-basis"></p>' +
      "</div>";
    document.body.appendChild(p);

    const dist = p.querySelector("#fs-distance");
    const scr = p.querySelector("#fs-screen");
    const beam = p.querySelector("#fs-beamer");
    const low = p.querySelector("#fs-lowvision");
    const marks = p.querySelector("#fs-mark-toggle");
    dist.value = _fs.distance;
    scr.value = _fs.screen;
    beam.value = _fs.beamerWidth;
    low.checked = !!_fs.lowVision;
    marks.checked = _fs.marks !== false;
    const changed = () => {
      const d = parseFloat(String(dist.value).replace(",", "."));
      if (d > 0) _fs.distance = d;
      _fs.screen = scr.value;
      const w = parseFloat(String(beam.value).replace(",", "."));
      if (w > 0) _fs.beamerWidth = w;
      _fs.lowVision = low.checked;
      _fs.marks = marks.checked;
      _fsSave();
      _fsLastSig = "";
      _fsRun();
    };
    [dist, beam].forEach((i) => i.addEventListener("input", changed));
    [scr, low, marks].forEach((i) => i.addEventListener("change", changed));
    p.querySelector(".fs-close").addEventListener("click", _fsClose);
    p.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        _fsClose();
      }
    });
    _fsTexts();
  }

  function _fsTexts() {
    const p = document.getElementById("fs-panel");
    if (!p) return;
    p.querySelector("#fs-title").textContent = t("fs_title", "Schriftgröße prüfen");
    const close = p.querySelector(".fs-close");
    close.title = t("fs_close", "Schließen");
    close.setAttribute("aria-label", close.title);
    p.querySelectorAll("[data-fs]").forEach((el) => (el.textContent = t(el.dataset.fs, "")));
    p.querySelectorAll("#fs-screen option").forEach((o) => (o.textContent = t("fs_screen_" + o.value, o.value)));
    p.querySelector(".fs-basis").textContent = t("fs_basis", "");
    _fsLastSig = "";
    _fsRun();
  }

  // Fenster möglichst neben die Vorschau (über den Code), damit die Rahmen
  // sichtbar bleiben; sonst unten rechts
  function _fsPlace() {
    const p = document.getElementById("fs-panel");
    const preview = document.getElementById("preview");
    if (!p || !preview) return;
    const r = preview.getBoundingClientRect();
    const w = p.offsetWidth || 380;
    if (r.left >= w + 24 && !preview.classList.contains("fullscreen-preview")) {
      p.style.right = window.innerWidth - r.left + 12 + "px";
    } else {
      p.style.right = "";
    }
  }

  function _fsOpen() {
    _fsCreate();
    const p = document.getElementById("fs-panel");
    p.classList.add("show");
    _fsPlace();
    _fsLastSig = "";
    _fsRun();
    clearInterval(_fsTimer);
    _fsTimer = setInterval(_fsRun, 1000); // Animationen bewegen Texte
    p.querySelector("#fs-distance").focus();
  }
  window.openFontSizeCheck = _fsOpen;

  function _fsClose() {
    const p = document.getElementById("fs-panel");
    if (p) p.classList.remove("show");
    clearInterval(_fsTimer);
    _fsTimer = null;
    _fsMarks([]);
    const b = document.getElementById("cvd-button");
    if (b) b.focus();
  }

  function _fsStatus(size, minPx, recPx) {
    return size + 0.05 >= recPx ? "ok" : size + 0.05 >= minPx ? "tight" : "small";
  }

  function _fsRun() {
    const p = document.getElementById("fs-panel");
    if (!p || !p.classList.contains("show")) return;
    _fsPlace();
    p.querySelector(".fs-beamer").style.display = _fs.screen === "beamer" ? "" : "none";
    const res = p.querySelector(".fs-result");
    const list = p.querySelector(".fs-list");
    const data = window.collectPreviewFonts();
    const lv = _fs.lowVision ? FS.LOW_VISION : 1;
    const img = _fsImage();
    const bw = data ? data.boardW : 1280;
    const bh = data ? data.boardH : 720;
    const recPx = Math.ceil(window.fontSizeForDistance(_fs.distance, FS.ARC_REC * lv, bw, bh, img));
    const minPx = Math.ceil(window.fontSizeForDistance(_fs.distance, FS.ARC_MIN * lv, bw, bh, img));
    const capMm = Math.round(2 * _fs.distance * Math.tan(((FS.ARC_REC * lv) / 60) * (Math.PI / 180) / 2) * 1000);

    // Texte zusammenfassen (gleicher Text, gleiche Größe)
    const groups = [];
    (data ? data.items : []).forEach((i) => {
      const key = i.text + "|" + i.size;
      let g = groups.find((x) => x.key === key);
      if (!g) groups.push((g = { key: key, text: i.text, size: i.size, rects: [] }));
      if (i.rect) g.rects.push(i.rect);
    });
    groups.sort((a, b) => a.size - b.size || a.text.localeCompare(b.text));
    groups.forEach((g) => (g.status = _fsStatus(g.size, minPx, recPx)));

    _fsMarks(_fs.marks ? groups.filter((g) => g.status !== "ok") : []);

    const sig = [recPx, minPx, bw, bh, _lang(), groups.map((g) => g.key + g.status).join(";")].join("/");
    if (sig === _fsLastSig) return;
    _fsLastSig = sig;

    const small = groups.filter((g) => g.status === "small").length;
    const tight = groups.filter((g) => g.status === "tight").length;
    const fill = (k, o) => t(k, k).replace(/\{(\w+)\}/g, (m, x) => (x in o ? o[x] : m));

    let html =
      '<div class="fs-rec"><span class="fs-rec-label">' + t("fs_rec", "Empfohlene Schriftgröße") + "</span>" +
      '<span class="fs-rec-value">' + fill("fs_rec_value", { px: recPx }) + "</span></div>" +
      '<div class="fs-rec-sub">' + fill("fs_rec_sub", { min: minPx, mm: capMm }) + "</div>";
    if (!data) {
      html += '<div class="fs-summary">' + t("fs_no_board", "") + "</div>";
    } else if (!groups.length) {
      html += '<div class="fs-summary">' + t("fs_no_text", "") + "</div>";
    } else {
      const smallest = groups[0].size;
      const dOk = window.distanceForFontSize(smallest, FS.ARC_REC * lv, bw, bh, img);
      const dMin = window.distanceForFontSize(smallest, FS.ARC_MIN * lv, bw, bh, img);
      let verdict;
      if (small) verdict = '<span class="fs-dot small"></span>' + fill(small === 1 ? "fs_small_1" : "fs_small_n", { n: small });
      else if (tight) verdict = '<span class="fs-dot tight"></span>' + fill(tight === 1 ? "fs_tight_1" : "fs_tight_n", { n: tight });
      else verdict = '<span class="fs-dot ok"></span>' + t("fs_all_ok", "");
      html +=
        '<div class="fs-summary"><div class="fs-verdict">' + verdict + "</div>" +
        '<div class="fs-reach">' +
        fill("fs_reach", { px: _num(smallest, smallest % 1 ? 1 : 0), ok: _num(dOk, 1), min: _num(dMin, 1) }) +
        "</div>" +
        (small + tight ? '<div class="fs-tip">' + t("fs_tip", "") + "</div>" : "") +
        "</div>";
    }
    res.innerHTML = html;
    p.querySelector(".fs-marks-row").style.display = small + tight ? "" : "none";

    list.innerHTML = "";
    groups.forEach((g) => {
      const row = document.createElement("div");
      row.className = "fs-item " + g.status;
      row.setAttribute("role", "listitem");
      const short = g.text.length > 38 ? g.text.slice(0, 37) + "…" : g.text;
      row.innerHTML =
        '<span class="fs-dot ' + g.status + '" aria-hidden="true"></span>' +
        '<span class="fs-size"></span><span class="fs-text"></span>' +
        '<span class="fs-state"></span>';
      row.querySelector(".fs-size").textContent = _num(g.size, g.size % 1 ? 1 : 0) + " px";
      row.querySelector(".fs-text").textContent = short;
      row.querySelector(".fs-text").title = g.text;
      row.querySelector(".fs-state").textContent = t("fs_state_" + g.status, "");
      list.appendChild(row);
    });
    list.style.display = groups.length ? "" : "none";
  }

  // Rahmen um zu kleine Texte in der Vorschau (außerhalb von #canvas-container:
  // kein Farbfilter, nicht im Screenshot, nie im Export)
  function _fsMarks(groups) {
    const preview = document.getElementById("preview");
    let layer = document.getElementById("fs-marks");
    if (!groups.length) {
      if (layer) layer.innerHTML = "";
      return;
    }
    if (!preview) return;
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "fs-marks";
      layer.className = "fs-marks";
      layer.setAttribute("aria-hidden", "true");
      preview.appendChild(layer);
    }
    const pr = preview.getBoundingClientRect();
    let html = "";
    groups.forEach((g) =>
      g.rects.forEach((r) => {
        html +=
          '<div class="fs-mark ' + g.status + '" style="left:' + (r.left - pr.left - 3).toFixed(1) +
          "px;top:" + (r.top - pr.top - 3).toFixed(1) + "px;width:" + (r.width + 6).toFixed(1) +
          "px;height:" + (r.height + 6).toFixed(1) + 'px"></div>';
      }),
    );
    layer.innerHTML = html;
  }

  function _init() {
    _createFilters();
    _createUI();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", _init);
  } else {
    _init();
  }
  document.addEventListener("languageChanged", () => {
    _updateUI();
    _fsTexts();
  });
})();
