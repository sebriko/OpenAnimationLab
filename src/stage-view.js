/**
 * stage-view.js – Ansicht „Nur Bühne“ (v5.0.0)
 *
 * Knopf „Code zeigen / Code ausblenden“ unten links (neben den Meldungen).
 * Ausgeblendet ist nur die Bühne zu sehen – kein Vollbild, Leisten bleiben.
 *
 * Start: Das Lab öffnet immer mit ausgeblendetem Code. Ohne Code in der Adresse
 * steht die Vorlage „Kreis (Circle)“ auf der Bühne (blauer Kreis), statt der
 * Vorlagen-Galerie. Mit ?file=… oder ?t=… läuft der verlinkte Code, ebenfalls
 * ohne Code-Ansicht. Ausnahme: geteilter Code (#…) wird nicht ausgeführt
 * (Sicherheit) – dort bleibt der Code sichtbar.
 *
 * Der Code kommt von selbst wieder, wenn links etwas zu tun ist: Vorlagen-
 * Galerie (neuer Tab) oder Formular eines Objekts.
 *
 * @license MIT
 * @author Sebastian Rikowski
 */

(function () {
  "use strict";

  const START_TEMPLATE = "circle.png"; // „Kreis (Circle)“
  const START_FALLBACK =
    "// Created with Open Animation Lab\n\nlet board = new Board(1280, 720);\n\n" +
    "let myCircle = new Circle(250, 0x33ccff);\nmyCircle.x = 640;\nmyCircle.y = 360;\nmyCircle.setBorder(0x333333, 1);";

  const params = new URLSearchParams(window.location.search);
  const sharedHash = /^#./.test(window.location.hash || "");
  const hasStartCode = params.has("file") || params.has("t") || sharedHash;

  let hidden = !sharedHash; // geteilter Code: Code zeigen, er läuft nicht von selbst
  let button = null;

  function t(key, fallback) {
    return typeof getTranslation === "function" ? getTranslation(key, fallback) : fallback;
  }

  function relayout() {
    // Board, Zeichenleiste und Splitter hören auf „resize“
    window.dispatchEvent(new Event("resize"));
    const b = typeof window.getBoardInstance === "function" ? window.getBoardInstance() : null;
    if (b && typeof b.resizeCanvas === "function") b.resizeCanvas();
  }

  function apply() {
    document.body.classList.toggle("code-hidden", hidden);
    updateButton();
    requestAnimationFrame(() => {
      relayout();
      if (!hidden) {
        if (typeof resizeEditor === "function") resizeEditor();
        if (window.editor && window.editor.refresh) window.editor.refresh();
      }
    });
    setTimeout(relayout, 250);
  }

  function setHidden(h) {
    if (hidden === !!h) return;
    hidden = !!h;
    apply();
  }

  function updateButton() {
    if (!button) return;
    button.querySelector(".stage-view-label").textContent = hidden ? t("code_show", "Code zeigen") : t("code_hide", "Code ausblenden");
    button.querySelector(".material-icons").textContent = hidden ? "code" : "code_off";
    button.title = hidden ? t("code_show_tooltip", "") : t("code_hide_tooltip", "");
    button.setAttribute("aria-pressed", String(!hidden));
    button.classList.toggle("stage-view-hidden", hidden);
  }

  function buildButton() {
    const left = document.getElementById("left-actions");
    if (!left || document.getElementById("stage-view-btn")) return;
    button = document.createElement("button");
    button.type = "button";
    button.id = "stage-view-btn";
    button.className = "regular-button show-button stage-view-btn";
    button.innerHTML = '<span class="material-icons" aria-hidden="true">code</span><span class="stage-view-label"></span>';
    button.addEventListener("click", () => setHidden(!hidden));
    left.appendChild(button); // rechts neben den Meldungen
    updateButton();
  }

  // Links ist etwas zu tun (Galerie, Formular) → Code-Bereich zeigen
  function watchEditorArea() {
    const area = document.getElementById("editorArea");
    if (!area) return;
    const check = () => {
      if (!hidden || !ready) return;
      const gallery = document.getElementById("preview-table");
      const form = document.querySelector("form");
      const galleryOn = gallery && gallery.style.display !== "none" && area.contains(gallery);
      const formOn = form && area.contains(form) && form.style.display && form.style.display !== "none";
      if (galleryOn || formOn) setHidden(false);
    };
    new MutationObserver(check).observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    watchEditorArea.check = check;
  }

  // Beim Start erscheint kurz die Galerie, bis der Code geladen ist – erst danach
  // darf sie den Code-Bereich öffnen (oder nach 8 s, falls nichts kam).
  let ready = false;
  function waitUntilLoaded() {
    const t0 = Date.now();
    const tick = () => {
      const activeTab = document.querySelector(".tab.active");
      const tabName = activeTab ? activeTab.getAttribute("data-tab") : null;
      const loaded = tabName && typeof tabContents !== "undefined" && tabContents[tabName] && tabContents[tabName].trim();
      if (loaded || Date.now() - t0 > 8000) {
        ready = true;
        if (watchEditorArea.check) watchEditorArea.check();
      } else setTimeout(tick, 200);
    };
    tick();
  }

  // Ohne Code in der Adresse: Vorlage „Kreis“ statt Galerie
  async function loadStartTemplate() {
    if (hasStartCode || typeof loadTemplateCode !== "function") return;
    try {
      if (typeof templatesLoadedPromise !== "undefined" && templatesLoadedPromise) await templatesLoadedPromise;
    } catch (e) {
      // ohne Vorlagen: Ersatz-Code
    }
    const activeTab = document.querySelector(".tab.active");
    const tabName = activeTab ? activeTab.getAttribute("data-tab") : null;
    if (!tabName) return;
    // Nur wenn der Tab noch leer ist (Galerie)
    if (typeof tabContents !== "undefined" && tabContents[tabName] && tabContents[tabName].trim()) return;
    let code = START_FALLBACK;
    if (typeof findTemplateByImageName === "function") {
      const tpl = findTemplateByImageName(START_TEMPLATE);
      if (tpl && tpl.code) code = tpl.code;
    }
    const full = code.trim() + "\n";
    window.__oalStartCode = full; // unverändert → kein „Seite verlassen?“
    hidden = true;
    loadTemplateCode(tabName, code);
    if (typeof tabObjects !== "undefined" && tabObjects[tabName]) tabObjects[tabName].showPreview = false;
    ["left-actions", "right-actions"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = "flex";
    });
    apply();
  }

  function init() {
    buildButton();
    apply();
    watchEditorArea();
    document.addEventListener("languageChanged", updateButton);
    window.addEventListener("preloaderComplete", () => {
      requestAnimationFrame(() =>
        requestAnimationFrame(async () => {
          await loadStartTemplate();
          setTimeout(waitUntilLoaded, 300);
        }),
      );
    });
  }

  // Vor dem ersten Zeichnen schon ausblenden – kein Aufblitzen des Codes
  if (document.body) document.body.classList.toggle("code-hidden", hidden);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.stageView = { setHidden, isHidden: () => hidden };
})();
