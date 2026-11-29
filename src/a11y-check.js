/**
 * a11y-check.js – Barrierecheck: Vorschau mit Farbsehschwäche-Filtern (v4.6.0)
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

    document.querySelectorAll("#cvd-menu .cvd-option").forEach((opt) => {
      const m = MODES.find((x) => x.code === opt.dataset.cvd);
      opt.querySelector(".cvd-option-name").textContent = t(m.key, m.key);
      const hint = opt.querySelector(".cvd-option-hint");
      if (hint) hint.textContent = t(m.hint, "");
      opt.setAttribute("aria-checked", m.code === _mode ? "true" : "false");
      opt.classList.toggle("active", m.code === _mode);
    });
    const note = document.querySelector("#cvd-menu .cvd-note");
    if (note) note.textContent = t("cvd_note", "");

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

  function _init() {
    _createFilters();
    _createUI();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", _init);
  } else {
    _init();
  }
  document.addEventListener("languageChanged", _updateUI);
})();
