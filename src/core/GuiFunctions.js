/**
 * Shared onclone callback for html2canvas: prepares the cloned document
 * so that GUI elements render correctly.
 *
 * 1) Syncs input/textarea values from the live document (cloneNode
 *    does not copy the value *property*, only the attribute).
 * 2) Simplifies NumericStepper containers: html2canvas 1.4.1 cannot
 *    render display:flex or inline SVGs reliably, so we replace each
 *    stepper with a plain div that shows the current value.
 */
async function prepareClonedDocInputs(clonedDoc) {
  await document.fonts.ready;
  await new Promise((resolve) => setTimeout(resolve, 200));

  const originalOverlay = document.getElementById("pixi-ui-overlay");
  if (!originalOverlay) return;
  const clonedOverlay = clonedDoc.getElementById("pixi-ui-overlay");
  if (!clonedOverlay) return;

  // ── 1) Sync input values ─────────────────────────────────────────
  const originalInputs = originalOverlay.querySelectorAll("input, textarea");
  const clonedInputs = clonedOverlay.querySelectorAll("input, textarea");
  clonedInputs.forEach((clonedInput, index) => {
    const originalInput = originalInputs[index];
    if (originalInput && originalInput.value) {
      clonedInput.setAttribute("value", originalInput.value);
      clonedInput.value = originalInput.value;
    }
  });

  // ── 2) Ensure transparent background for overlay layer ──────────
  // html2canvas renders ancestor backgrounds behind the target element.
  // Since the GUI overlay is composited ON TOP of the PixiJS canvas and
  // Model3D layer, any opaque ancestor background would cover them.
  // → Force all ancestors in the clone to be transparent.
  clonedDoc.documentElement.style.background = "transparent";
  clonedDoc.body.style.background = "transparent";
  const clonedContainer = clonedDoc.getElementById("canvas-container");
  if (clonedContainer) clonedContainer.style.background = "transparent";
  const clonedPreview = clonedDoc.getElementById("preview");
  if (clonedPreview) clonedPreview.style.background = "transparent";

  // Remove Model3D iframes — they are composited as a separate layer
  // and would otherwise show as opaque white rectangles.
  const clonedIframes = [...clonedOverlay.querySelectorAll("iframe")];
  clonedIframes.forEach((iframe) => iframe.parentNode.removeChild(iframe));

  // ── 3) Make NumericStepper html2canvas-safe ─────────────────────
  // html2canvas 1.4.1 can't render display:flex or inline SVGs.
  // We rebuild each stepper as a simple table-like layout with
  // Unicode arrows instead of SVG buttons.
  const originalSteppers = originalOverlay.querySelectorAll(
    ".pixi-numeric-stepper",
  );
  const clonedSteppers = clonedOverlay.querySelectorAll(
    ".pixi-numeric-stepper",
  );

  clonedSteppers.forEach((clonedStepper, index) => {
    const originalStepper = originalSteppers[index];
    if (!originalStepper) return;

    const originalInput = originalStepper.querySelector(".pixi-numeric-input");
    if (!originalInput) return;

    const stepperStyle = window.getComputedStyle(originalStepper);
    const inputStyle = window.getComputedStyle(originalInput);
    const stepperW = parseFloat(stepperStyle.width);
    const stepperH = parseFloat(stepperStyle.height);
    const btnW = Math.max(22, parseFloat(inputStyle.fontSize) * 1.2);

    // Replace stepper contents with html2canvas-safe markup.
    // Keep position:absolute + left/top from _applyPosition() —
    // absolute also establishes a containing block for the children.
    clonedStepper.innerHTML = "";
    clonedStepper.style.display = "block";
    clonedStepper.style.width = stepperW + "px";
    clonedStepper.style.height = stepperH + "px";
    clonedStepper.style.overflow = "hidden";

    // Value area (left part)
    const valueDiv = clonedDoc.createElement("div");
    const valueLH = (stepperH - 2) + "px";   // minus border
    valueDiv.style.cssText =
      "position:absolute;left:0;top:0;" +
      "width:" + (stepperW - btnW) + "px;" +
      "height:" + stepperH + "px;" +
      "border:1px solid #aaaaaa;" +
      "background:" + inputStyle.backgroundColor + ";" +
      "box-sizing:border-box;" +
      "padding:0 " + inputStyle.paddingRight + " 0 " + inputStyle.paddingLeft + ";" +
      "font-family:" + inputStyle.fontFamily + ";" +
      "font-size:" + inputStyle.fontSize + ";" +
      "color:" + inputStyle.color + ";" +
      "line-height:" + valueLH + ";" +
      "white-space:nowrap;overflow:hidden;";
    valueDiv.textContent = originalInput.value;
    clonedStepper.appendChild(valueDiv);

    // Button area (right part) — two stacked arrow buttons
    const btnH = stepperH / 2;
    const btnLH = (btnH - 2) + "px";         // minus border
    const btnBase =
      "position:absolute;right:0;" +
      "width:" + btnW + "px;" +
      "height:" + btnH + "px;" +
      "background:linear-gradient(to bottom,#fafafa,#efefef);" +
      "border:1px solid #aaaaaa;" +
      "box-sizing:border-box;" +
      "text-align:center;" +
      "line-height:" + btnLH + ";" +
      "font-size:" + Math.floor(parseFloat(inputStyle.fontSize) * 0.55) + "px;" +
      "color:#666;";

    const upBtn = clonedDoc.createElement("div");
    upBtn.style.cssText = btnBase + "top:0;border-top-right-radius:4px;";
    // Flatten the triangle to match the original SVG aspect ratio (12×8)
    const arrow = clonedDoc.createElement("span");
    arrow.textContent = "\u25B2";
    arrow.style.cssText = "display:inline-block;transform:scale(1.3) scaleY(0.65);position:relative;top:-1px;";
    upBtn.appendChild(arrow);
    clonedStepper.appendChild(upBtn);

    const downBtn = clonedDoc.createElement("div");
    downBtn.style.cssText = btnBase + "top:" + btnH + "px;border-bottom-right-radius:4px;";
    const arrowDown = clonedDoc.createElement("span");
    arrowDown.textContent = "\u25BC";
    arrowDown.style.cssText = "display:inline-block;transform:scale(1.3) scaleY(0.65);position:relative;top:-1px;";
    downBtn.appendChild(arrowDown);
    clonedStepper.appendChild(downBtn);
  });

}

function saveCode() {
  const activeTab = document.querySelector(".tab.active"); // Aktiven Tab ermitteln
  let tabName = activeTab ? activeTab.textContent.trim() : "untitled"; // Tab-Name oder 'untitled'

  tabName = tabName.slice(0, -1).trim();

  let code = editor.getValue();

  // Eigene 3D-Szenen (new Model3D("local:…"), 4.5.0): Code und Szenen
  // zusammen als ZIP – angemeldet wahlweise Szene online (src/scene3d.js)
  if (window.OAL3D && window.OAL3D.hasLocalScenes(code)) {
    window.OAL3D.saveProject(tabName, code);
    return;
  }

  const blob = new Blob([code], { type: "text/javascript" }); // Blob aus dem Code erstellen
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);

  // Setze den Dateinamen basierend auf dem Tab-Namen
  link.download = `${tabName}.js`; // Der Dateiname entspricht dem Tab-Namen
  link.click(); // Der Download wird ausgelöst
}

/**
 * Ermittelt die Sprache einer Animation für das lang-Attribut des Exports (K-002).
 * Reihenfolge:
 *   1. ausdrückliche Angabe im Code, z. B.  // lang: en
 *   2. Texte und Kommentare im Code (typische deutsche/englische Wörter, Umlaute)
 *   3. aktuelle Oberflächensprache des Tools
 *   4. "de"
 * @param {string} code - JavaScript-Code der Animation
 * @returns {string} zweistelliger Sprachcode, z. B. "de" oder "en"
 */
function detectAnimationLanguage(code) {
  const source = String(code || "");

  // 1. Ausdrückliche Angabe: // lang: en  (auch "language: en")
  const marker = source.match(/^[ \t]*\/\/[ \t]*lang(?:uage)?[ \t]*[:=][ \t]*([a-z]{2})\b/im);
  if (marker) return marker[1].toLowerCase();

  // 2. Nur Texte (Strings) und Kommentare auswerten – keine Bezeichner/Schlüsselwörter
  const pieces =
    source.match(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) || [];
  const text = pieces
    .filter((p) => !/Created with Open Animation Lab|Open Source|MIT License/i.test(p))
    .join(" ")
    .toLowerCase();

  const deWords = ["der", "die", "das", "und", "ist", "nicht", "mit", "für", "auf", "ein", "eine",
    "einen", "den", "dem", "des", "wird", "werden", "sich", "von", "oder", "auch", "zum", "zur",
    "bei", "nach", "über", "wenn", "durch", "beim", "sind", "kann", "abschnitt", "objekte",
    "funktionen", "variablen", "konstanten", "elemente", "punkte", "winkel", "licht", "zeichnen",
    "berechnen", "aktualisieren", "anzeigen", "ausblenden", "erstellen", "geschwindigkeit"];
  const enWords = ["the", "and", "is", "not", "with", "of", "to", "for", "on", "an", "are",
    "this", "that", "from", "by", "be", "can", "when", "through", "will", "which", "if", "section",
    "objects", "functions", "variables", "constants", "elements", "points", "angle", "light", "draw",
    "calculate", "update", "show", "hide", "create", "created", "speed"];
  const words = text.match(/[a-zäöüß]+/g) || [];
  const deSet = new Set(deWords);
  const enSet = new Set(enWords);
  let de = (text.match(/[äöüß]/g) || []).length;
  let en = 0;
  for (const w of words) {
    if (deSet.has(w)) de++;
    else if (enSet.has(w)) en++;
  }
  if (de >= 3 && de >= 2 * en) return "de";
  if (en >= 3 && en >= 2 * de) return "en";

  // 3. Oberflächensprache
  if (typeof window !== "undefined" && window.i18n && typeof window.i18n.getCurrentLanguage === "function") {
    const ui = window.i18n.getCurrentLanguage();
    if (/^[a-z]{2}$/.test(ui)) return ui;
  }

  // 4. Standard
  return "de";
}

// Baut die Export-HTML (gemeinsam für "HTML", "HTML (offline)" und
// "HTML (obfuscated)"). exportTitle = Titel für <title> (E-004, 3.19.24);
// ohne Angabe bleibt es bei "Animation" (byte-identisch zu älteren Exporten).
async function buildExportHtml(exportTitle) {
  // Tab-Name ermitteln (wie bei saveCode)
  const activeTab = document.querySelector(".tab.active");
  let tabName = activeTab ? activeTab.textContent.trim() : "animation";
  tabName = tabName.slice(0, -1).trim(); // Entfernt das "x" am Ende

  let jsCode = editor.getValue();

  // Sprache der Animation für <html lang> (K-002)
  const animationLang = detectAnimationLanguage(jsCode);

  // MathJax (ca. 2 MB) nur einbinden, wenn der Code MathForm verwendet
  // (Ladezeit, 4.5.3). Ohne Tag lädt MathForm es bei Bedarf selbst nach.
  const usesMathJax = /\bMathForm\b/.test(jsCode);

  jsCode = jsCode.replace(/\\(?![\\'"`])/g, "\\\\");

  jsCode = replacer(jsCode);

  // Aktiven Renderer ermitteln (pixi oder svg)
  const renderer =
    typeof getActiveRenderer === "function" ? getActiveRenderer() : "pixi";

  // Renderer-spezifische Script-Tags
  let rendererScripts = "";
  let postLoadCode = "";
  let rendererAlias = "";

  if (renderer === "svg") {
    // SVG.js Renderer
    rendererScripts = `
  <script src="https://www.educational-animation.org/oal/lib/svg.js/3.2.5/svg.min.js"><\/script>
  
    <script src="https://www.educational-animation.org/oal/src/core/SvgJSEdu.js"><\/script>
  
    <script src="https://www.educational-animation.org/oal/src/core/HtmlSvgEdu.js"><\/script>

    <script src="https://www.educational-animation.org/oal/src/core/BoardBase.js"><\/script>

    <script src="https://www.educational-animation.org/oal/src/core/BoardSVG.js"><\/script>`;

    // Board → BoardSVG Alias, damit "new Board(...)" im SVG-Modus funktioniert
    rendererAlias = "const Board = BoardSVG;";

    postLoadCode = `
    // Overlay nach kurzer Zeit entfernen
    let overlayFrameCount = 0;
    function removeOverlay() {
      overlayFrameCount++;
      if (overlayFrameCount > 3) {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) {
          overlay.style.transition = 'opacity 0.2s';
          overlay.style.opacity = '0';
          setTimeout(() => overlay.remove(), 200);
        }
      } else {
        requestAnimationFrame(removeOverlay);
      }
    }
    requestAnimationFrame(removeOverlay);`;
  } else {
    // PixiJS Renderer (Standard)
    rendererScripts = `
  <script src="https://www.educational-animation.org/oal/lib/pixi/8.22.0/pixi.min.js"><\/script>
  
    <script src="https://www.educational-animation.org/oal/src/core/PixiJSEdu.js"><\/script>
  
    <script src="https://www.educational-animation.org/oal/src/core/HtmlSvgEdu.js"><\/script>
  
    <script src="https://www.educational-animation.org/oal/src/core/BoardBase.js"><\/script>

    <script src="https://www.educational-animation.org/oal/src/core/Board.js"><\/script>`;

    rendererAlias = "";

    postLoadCode = `
    // Fix für das schwarze Rechteck beim Laden
    // Versuche nach kurzer Zeit den Hintergrund zu setzen
    setTimeout(() => {
      if (typeof board !== 'undefined' && board.app && board.app.renderer) {
        board.app.renderer.backgroundColor = 0xFFFFFF;
      }
      
      if (typeof board !== 'undefined' && board.app && board.app.stage) {
        // Weißer Hintergrund als erstes Element
        const bg = new PIXI.Graphics();
        bg.beginFill(0xFFFFFF);
        bg.drawRect(0, 0, board.app.screen.width, board.app.screen.height);
        bg.endFill();
        board.app.stage.addChildAt(bg, 0);
      }
    }, 10);
    
    // Overlay nach mehreren Frames entfernen
    let overlayFrameCount = 0;
    function removeOverlay() {
      overlayFrameCount++;
      if (overlayFrameCount > 3) {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) {
          overlay.style.transition = 'opacity 0.2s';
          overlay.style.opacity = '0';
          setTimeout(() => overlay.remove(), 200);
        }
      } else {
        requestAnimationFrame(removeOverlay);
      }
    }
    requestAnimationFrame(removeOverlay);`;
  }

  const htmlTemplate = String.raw`
<!DOCTYPE html>
<html lang="%%LANG%%">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>%%TITLE%%</title>
  
  <style>
#preview {
  width: 100%;
  height: 100vh; 
  overflow: hidden;
  position: relative;
  border: none;
  background-color: #ffffff;
  touch-action: manipulation; /* Doppeltipp zoomt nicht, Zwei-Finger-Zoom bleibt erlaubt (B-010, 3.19.22) */
}

/* Overlay zum Verstecken des schwarzen Rechtecks */
#loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: #ffffff;
  z-index: 9999;
  pointer-events: none;
  transition: opacity 0.2s ease-out;
}

body {
  margin: 0;
  padding: 0;
  overflow: hidden;
  background-color: #ffffff;
}

/* CSS for HTML UI Components */
.pixi-html-ui {
  font-family: Arial, sans-serif;
  color: #555;
  box-sizing: border-box;
}

/* Button styles */
.pixi-button {
  background: linear-gradient(to bottom, #fafafa, #efefef);
  border: 1px solid #aaaaaa;
  border-radius: 10px;
  cursor: pointer;
  text-align: center;
  padding: 8px 10px;
  line-height: 0.7; /* Zeilenhöhe zurücksetzen */
  transition: all 0.2s;
  outline: none;

  user-select: none;
  -webkit-user-select: none; /* Safari */
  -ms-user-select: none; /* IE/Edge */

  display: inline-block; /* Sicherstellen, dass der Button als Inline-Block behandelt wird */
  vertical-align: middle; /* Text vertikal zentrieren */
}

.pixi-button:hover {
  border-color: #228b22;
  background: #ffffff;
}

.pixi-button:active {
  background: #dddddd;
}

.pixi-button.active {
  border-color: #228b22;
  background: #e8f5e8;
}

/* Eingedrückt (gedrückt halten, onPress/onRelease oder setPressed – 4.11.0) */
.pixi-button.pressed {
  border-color: #228b22;
  background: linear-gradient(to bottom, #dcdcdc, #e9e9e9);
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.28);
  transform: translateY(1px);
  transition-duration: 0.05s;
}

/* Änderungen für den NumericStepper mit SVG-Buttons */
.pixi-numeric-stepper {
  display: flex;
  background-color: rgba(255, 255, 255, 0.8);
  border-radius: 4px;
  overflow: hidden;
  height: auto; /* Höhe wird jetzt automatisch angepasst */
}

.pixi-numeric-input {
  flex-grow: 1;
  border: 1px solid #aaaaaa;
  padding: 4px 8px;
  text-align: left;
  color: #333333; /* Schriftfarbe auf dunkelgrau ändern */
  /* Entfernen der Standard-Browser-Stepper-Pfeile */
  -moz-appearance: textfield; /* Firefox */
}

/* Chrome, Safari, Edge, Opera */
.pixi-numeric-input::-webkit-outer-spin-button,
.pixi-numeric-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* Container für die Buttons */
.pixi-stepper-buttons {
  display: flex;
  flex-direction: column; /* Buttons untereinander anordnen */
}

.pixi-stepper-btn {
  background: linear-gradient(to bottom, #fafafa, #efefef);
  border: 1px solid #aaaaaa;
  cursor: pointer;
  text-align: center;
  padding: 0; /* Kein Padding für SVG-Buttons */
  transition: all 0.2s;
  flex: 1; /* Buttons nehmen gleich viel Platz ein */
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 22px; /* Minimale Breite für Buttons */
  color: #666666; /* Farbe für die SVG-Pfeile */
}

.pixi-stepper-increase {
  border-bottom: none; /* Entfernt doppelte Grenzen zwischen den Buttons */
  border-top-right-radius: 4px;
}

.pixi-stepper-decrease {
  border-bottom-right-radius: 4px;
}

.pixi-stepper-btn:hover {
  background-color: #e8e8e8;
  border-color: #228b22;
  color: #228b22; /* Grüne Farbe für die SVG-Pfeile beim Hover */
}

.pixi-stepper-btn:active {
  background-color: #dddddd;
  color: #1a6b1a; /* Dunklere grüne Farbe für die SVG-Pfeile beim Klicken */
}

/* SVG-Styles */
.pixi-stepper-btn svg {
  width: 50%;
  height: 50%;
}

/* Dropdown styles */
.pixi-dropdown {
  border: 1px solid #aaaaaa;
  border-radius: 4px;
  padding: 4px 8px;
  background-color: white;
  cursor: pointer;
  transition: border-color 0.2s;
}

.pixi-dropdown:hover {
  border-color: #228b22;
}

.pixi-dropdown:focus {
  outline: none;
  border-color: #228b22;
  box-shadow: 0 0 0 2px rgba(34, 139, 34, 0.2);
}

/* TextInput styles */
.pixi-text-input {
  border: 1px solid #aaaaaa;
  border-radius: 4px;
  padding: 5px 8px;
  background-color: white;
  transition: border-color 0.2s;
}

.pixi-text-input:hover {
  border-color: #228b22;
}

.pixi-text-input:focus {
  outline: none;
  border-color: #228b22;
  box-shadow: 0 0 0 2px rgba(34, 139, 34, 0.2);
}

/* RadioButton styles */
.pixi-radio-container {
  background-color: rgba(255, 255, 255, 0.8);
  padding: 5px;
  border-radius: 4px;
  display: flex;
  align-items: center;
}

.pixi-radio {
  appearance: none;
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  border: 2px solid #555555;
  border-radius: 50%;
  background-color: white;
  cursor: pointer;
  position: relative;
}

.pixi-radio:checked {
  background-color: white;
}

.pixi-radio:checked::after {
  content: "";
  position: absolute;
  left: 4px;
  top: 4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #228b22;
}

.pixi-radio:hover {
  border-color: #228b22;
}

.pixi-radio-label {
  margin-left: 5px;
  cursor: pointer;
}

/* Toggle Switch styles */
.pixi-toggle-container {
  background-color: rgba(255, 255, 255, 0.8);
  padding: 5px;
  border-radius: 4px;
  display: flex;
  align-items: center;
}

.pixi-toggle-switch {
  position: relative;
  display: inline-block;
  width: 40px;
  height: 20px;
}

.pixi-toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.pixi-toggle-slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #ccc;
  transition: 0.4s;
  border-radius: 10px;
}

.pixi-toggle-slider:before {
  position: absolute;
  content: "";
  height: 16px;
  width: 16px;
  left: 2px;
  bottom: 2px;
  background-color: white;
  transition: 0.4s;
  border-radius: 50%;
}

input:checked + .pixi-toggle-slider {
  background-color: #228b22;
}

input:focus + .pixi-toggle-slider {
  box-shadow: 0 0 1px #228b22;
}

input:checked + .pixi-toggle-slider:before {
  transform: translateX(20px);
}

.pixi-toggle-label {
  margin-left: 10px;
  cursor: pointer;
}

/* Common overlay container */
#pixi-ui-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none; /* Let events pass through to PixiJS canvas by default */
  z-index: 10;
}

/* Component-specific states */
.pixi-html-ui {
  pointer-events: auto; /* Allow UI elements to receive events */
  transform-origin: top left;
}

/* Hinweis "Gerät quer halten" – nur im Hochformat auf schmalen Bildschirmen (F-007, 3.19.21) */
#oal-rotate-hint {
  display: none;
}

@media (orientation: portrait) and (max-width: 700px) {
  #oal-rotate-hint {
    display: block;
    position: fixed;
    top: 6px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10000;
    width: max-content;
    max-width: 90vw;
    pointer-events: none;
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid #cccccc;
    border-radius: 14px;
    padding: 4px 12px;
    font: 14px/1.3 Arial, sans-serif;
    color: #555555;
    text-align: center;
  }
}

  </style>
  
%%MATHJAX_SCRIPT%%
  
  %%RENDERER_SCRIPTS%%
  
  
    <script>
  
     window.exportMode=true;
  
  </script>
  
</head>
<body>

  <div id="oal-rotate-hint" role="note">%%ROTATE_HINT%%</div>

  <div id="preview">
    <div id="loading-overlay"></div>
  </div>
  
 <div id="canvas-container">

  
  </div>
  <script>
    // Created with Open Animation Lab
    
    %%RENDERER_ALIAS%%
    
    %%JSCODE_PLACEHOLDER%%
    
    %%POST_LOAD_CODE%%
  </script>
</body>
</html>`;

  let htmlContent = htmlTemplate
    .replace("%%LANG%%", () => animationLang)
    .replace("%%TITLE%%", () => escapeExportTitle(exportTitle || "Animation"))
    .replace("%%ROTATE_HINT%%", () =>
      animationLang === "de"
        ? "\u21bb Gerät quer halten – dann wird alles größer"
        : "\u21bb Turn your device sideways for a bigger view"
    )
    .replace("%%MATHJAX_SCRIPT%%", () =>
      usesMathJax
        ? '      <script src="https://www.educational-animation.org/oal/lib/mathjax/3.2.2/tex-svg.js" async></script>'
        : ""
    )
    .replace("%%RENDERER_SCRIPTS%%", () => rendererScripts)
    .replace("%%RENDERER_ALIAS%%", () => rendererAlias)
    .replace("%%JSCODE_PLACEHOLDER%%", () => jsCode)
    .replace("%%POST_LOAD_CODE%%", () => postLoadCode);

  return { htmlContent, tabName };
}

// Dateiname des Exports (3.20.2): der eingegebene Titel, sonst wie bisher der
// Tab-Name. Zeichen, die Windows oder macOS in Dateinamen nicht erlauben,
// werden durch Leerzeichen ersetzt.
function exportFileBase(exportTitle, tabName) {
  const fromTitle = String(exportTitle || "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 100)
    .trim();
  return fromTitle || tabName;
}

function downloadExportHtml(htmlContent, fileName) {
  const blob = new Blob([htmlContent], { type: "text/html" });

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ── Veröffentlichen (E-007, 3.20.0) ──
// Jeder Export wird verkürzt (terser) und verschleiert (javascript-obfuscator):
// HTML, HTML (offline), H5P und H5P (offline). Das ist der Standard und wird
// in der Oberfläche nicht eigens genannt (bis 3.19.24 eigener Menüpunkt
// "HTML (obfuscated)", F-011). Verarbeitet wird nur der eingebettete
// Animations-Code; Bibliotheken und Kernskripte bleiben unverändert.
// WICHTIG: Das ist Verschleierung, kein Kopierschutz – der Browser führt den
// Code aus, also lässt er sich mit Aufwand rücklesbar machen.
// Die beiden Bibliotheken (zusammen ca. 2,5 MB) werden nur beim Export
// geladen und nie in eine Animation eingebettet.

function exportUiLang() {
  return window.i18n && typeof window.i18n.getCurrentLanguage === "function"
    ? window.i18n.getCurrentLanguage()
    : "de";
}

function exportAlert(messageDe, messageEn) {
  alert(
    exportUiLang() === "en"
      ? "Export failed: " + messageEn + "."
      : "Export fehlgeschlagen: " + messageDe + "."
  );
}

// Eigene 3D-Szenen (local:…, 4.5.0) und den Offline-Viewer in den Export
// legen – ohne sie gibt es die Szene nirgends. Ohne lokale Szene bleibt die
// HTML unverändert. Rückgabe: HTML oder null (Abbruch).
// offline = true: auch die Blanko-Szene (new Model3D(1280, 720), 4.5.2) bekommt
// den Viewer, damit der Offline-Export ohne Internet läuft.
async function embedLocalScenesInExport(htmlContent, offline) {
  const code = editor.getValue();
  if (!window.OAL3D) return htmlContent;
  const blank = offline === true && window.OAL3D.hasBlankScene(code);
  if (!window.OAL3D.hasLocalScenes(code) && !blank) return htmlContent;
  return window.OAL3D.embedScenes(htmlContent, code, { blank });
}

async function publishCode(exportTitle) {
  const { htmlContent, tabName } = await buildExportHtml(exportTitle);
  let finalHtml = await protectExportHtml(htmlContent);
  if (finalHtml === null) return;
  finalHtml = await embedLocalScenesInExport(finalHtml);
  if (finalHtml === null) return;
  // Dateiname: Titel, sonst Tab-Name (3.20.2)
  downloadExportHtml(finalHtml, `${exportFileBase(exportTitle, tabName)}.html`);
}

// Frühere Bezeichnung (3.19.18–3.19.24) – bleibt für vorhandene Aufrufe und
// Hilfsskripte erhalten; liefert jetzt denselben Export wie publishCode().
async function publishCodeObfuscated(exportTitle) {
  return publishCode(exportTitle);
}

// Offline: alle Skripte vom eigenen Server werden in die Datei eingebettet –
// die Animation läuft danach ohne Internet (F-001, 3.19.17; auch für H5P
// seit 3.20.0). MathJax (ca. 2 MB) nur, wenn der Code MathForm verwendet.
// Rückgabe: HTML mit eingebetteten Skripten oder null bei einem Fehler.
async function embedExportScripts(htmlContent) {
  const usesMath = /\bMathForm\b/.test(editor.getValue());
  const scriptTag =
    /<script src="https:\/\/www\.educational-animation\.org\/oal\/([^"]+)"( async)?><\/script>/g;
  const sources = {};
  try {
    for (const match of htmlContent.matchAll(scriptTag)) {
      const path = match[1];
      if (path in sources) continue;
      if (path.startsWith("lib/mathjax/") && !usesMath) {
        sources[path] = null;
        continue;
      }
      // Relativ zum Open Animation Lab laden (eigener Server)
      const response = await fetch(path, { cache: "no-cache" });
      if (!response.ok) throw new Error(`${path} (${response.status})`);
      sources[path] = await response.text();
    }
  } catch (error) {
    console.error("Offline-Export fehlgeschlagen:", error);
    exportAlert(
      "Ein Skript konnte nicht geladen werden (" + error.message + ")",
      "a script could not be loaded (" + error.message + ")"
    );
    return null;
  }
  return htmlContent.replace(scriptTag, (tag, path) => {
    const code = sources[path];
    if (code === null) return "";
    // "</script" im eingebetteten Code darf das Script-Element nicht beenden
    return (
      "<script>/* " + path + " */\n" +
      code.replace(/<\/script/gi, "<\\/script") +
      "\n<\/script>"
    );
  });
}

async function publishCodeOffline(exportTitle) {
  const { htmlContent, tabName } = await buildExportHtml(exportTitle);
  const protectedHtml = await protectExportHtml(htmlContent);
  if (protectedHtml === null) return;
  let offlineHtml = await embedExportScripts(protectedHtml);
  if (offlineHtml === null) return;
  offlineHtml = await embedLocalScenesInExport(offlineHtml, true);
  if (offlineHtml === null) return;
  downloadExportHtml(
    offlineHtml,
    `${exportFileBase(exportTitle, tabName)} (offline).html`
  );
}

const OBFUSCATION_OPTIONS = {
  seed: 1,
  compact: true,
  simplify: true,
  stringArray: true,
  stringArrayThreshold: 0.75,
  // Keine Kodierung (frueher "base64"): base64 wird bei jedem Stringzugriff
  // neu dekodiert und machte grosse Spiele bis zu 20-mal langsamer beim Start
  // (All Connected?: 7-9 s statt 0,4 s, K-025). Die Strings bleiben trotzdem
  // im verschobenen String-Array versteckt.
  stringArrayEncoding: [],
  renameGlobals: false,
  identifierNamesGenerator: "mangled",
  controlFlowFlattening: false,
  deadCodeInjection: false,
  numbersToExpressions: false,
  transformObjectKeys: false,
  selfDefending: false,
  debugProtection: false,
  unicodeEscapeSequence: false,
};

let _obfuscationLibsPromise = null;
function loadObfuscationLibs() {
  if (_obfuscationLibsPromise) return _obfuscationLibsPromise;
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = () => resolve();
      el.onerror = () => reject(new Error(src));
      document.head.appendChild(el);
    });
  }
  _obfuscationLibsPromise = (async () => {
    if (typeof Terser === "undefined") {
      await loadScript("lib/terser/5.31.6/bundle.min.js");
    }
    if (typeof JavaScriptObfuscator === "undefined") {
      await loadScript("lib/javascript-obfuscator/4.1.1/index.browser.js");
    }
  })().catch((error) => {
    _obfuscationLibsPromise = null; // erneuter Versuch beim naechsten Klick
    throw error;
  });
  return _obfuscationLibsPromise;
}

// Verkürzt und verschleiert den Inline-Block mit dem Animations-Code
// (erkannt am Kommentar "Created with Open Animation Lab").
// Rückgabe: fertige HTML oder null bei einem Fehler (dann kein Export –
// unverschleierter Code wird nie ausgegeben).
async function protectExportHtml(htmlContent) {
  const scriptBlock = /<script>([\s\S]*?)<\/script>/g;
  let target = null;
  let match;
  while ((match = scriptBlock.exec(htmlContent))) {
    if (match[1].includes("Created with Open Animation Lab")) target = match;
  }
  if (!target) {
    console.error("Export: Block mit dem Animations-Code nicht gefunden.");
    exportAlert(
      "Der Animations-Code wurde in der Vorlage nicht gefunden",
      "the animation code was not found in the template"
    );
    return null;
  }

  try {
    await loadObfuscationLibs();
  } catch (error) {
    console.error("Export: Bibliothek nicht geladen:", error);
    exportAlert(
      "Eine benötigte Bibliothek konnte nicht geladen werden (" + error.message + ")",
      "a required library could not be loaded (" + error.message + ")"
    );
    return null;
  }

  let processed;
  try {
    const minified = await Terser.minify(target[1], {
      compress: { passes: 2 },
      mangle: true,
      format: { comments: false },
    });
    if (minified.error) throw minified.error;
    const obfuscated = JavaScriptObfuscator.obfuscate(
      minified.code,
      OBFUSCATION_OPTIONS
    ).getObfuscatedCode();
    // "</script" im Code darf das Script-Element nicht beenden
    processed = obfuscated.replace(/<\/script/gi, "<\\/script");
  } catch (error) {
    console.error("Export: Code nicht verarbeitet:", error);
    const detail = error && error.message ? error.message : String(error);
    exportAlert(
      "Der Code konnte nicht verarbeitet werden (" + detail + ")",
      "the code could not be processed (" + detail + ")"
    );
    return null;
  }

  const protectedInner =
    "\n    // Created with Open Animation Lab\n" +
    exportLicenseComment() +
    processed +
    "\n";
  return htmlContent.replace(
    target[0],
    () => "<script>" + protectedInner + "<\/script>"
  );
}

// ── Titel der exportierten Animation (E-004, 3.19.24) ──
// Vor jedem Export fragt ein kleines Fenster nach dem Titel. Er steht im
// Browser-Tab und in Lesezeichen, Vorlesesoftware sagt ihn an, und
// Suchmaschinen zeigen ihn. Vorschlag: der zuletzt gewählte Titel dieses Tabs,
// sonst der Tab-Name (nicht "Tab 1" usw.). Leer = "Animation" wie bisher.
// Der Code der Animation wird dabei nicht verändert.
const _exportTitles = new WeakMap(); // Tab-Element -> zuletzt gewählter Titel

// ── Lizenzhinweis im Export (3.20.2) ──
// Optionales zweites Feld im Titelfenster. Der Text steht als Kommentarzeile
// direkt unter "// Created with Open Animation Lab" im Code der exportierten
// Datei (Kommentare im Animations-Code selbst entfernt das Verkürzen).
// Leer = keine Zeile (Export byte-identisch zu 3.20.1).
const _exportLicenses = new WeakMap(); // Tab-Element -> zuletzt gewählter Hinweis
let _lastExportLicense = ""; // Vorschlag für neue Tabs
let _currentExportLicense = ""; // gilt nur während eines Exports

function exportLicenseComment() {
  const text = String(_currentExportLicense || "")
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .trim()
    .replace(/<\/script/gi, "<\\/script");
  return text ? "    // " + text + "\n" : "";
}

function escapeExportTitle(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function exportTitleText(key) {
  const en =
    window.i18n &&
    typeof window.i18n.getCurrentLanguage === "function" &&
    window.i18n.getCurrentLanguage() === "en";
  const texts = {
    heading: ["Titel der Animation", "Title of the animation"],
    hint: [
      "Seitentitel der exportierten Datei (<title>): Er steht im Browser-Tab und in Lesezeichen und wird von Vorlesesoftware angesagt. Er ist auch der Dateiname; bleibt das Feld leer, heißt die Datei wie der Tab.",
      "Page title of the exported file (<title>): shown in the browser tab and in bookmarks, and read out by screen readers. It is also used as the file name; if left empty, the file is named after the tab.",
    ],
    licenseLabel: ["Lizenzhinweis (optional)", "Licence notice (optional)"],
    licensePlaceholder: ["z. B. © Ihr Name – CC BY 4.0", "e.g. © Your name – CC BY 4.0"],
    licenseHint: [
      "Steht als Kommentarzeile im Code der exportierten Datei. Leer = keine Zeile.",
      "Added as a comment line to the code of the exported file. Empty = no line.",
    ],
    placeholder: ["z. B. Kurbelgetriebe", "e.g. Crank mechanism"],
    export: ["Exportieren", "Export"],
    cancel: ["Abbrechen", "Cancel"],
  };
  return texts[key][en ? 1 : 0];
}

function askExportTitle() {
  const activeTab = document.querySelector(".tab.active");
  let tabName = activeTab ? activeTab.textContent.trim() : "";
  tabName = tabName.slice(0, -1).trim(); // Entfernt das "x" am Ende
  let suggestion = activeTab ? _exportTitles.get(activeTab) : undefined;
  if (suggestion === undefined) {
    suggestion = /^(tab\s*\d*|untitled|animation)$/i.test(tabName) ? "" : tabName;
  }
  let licenseSuggestion = activeTab ? _exportLicenses.get(activeTab) : undefined;
  if (licenseSuggestion === undefined) licenseSuggestion = _lastExportLicense;

  // Ohne <dialog>-Unterstützung (sehr alte Browser): einfache Abfrage
  if (typeof HTMLDialogElement !== "function") {
    const answer = window.prompt(exportTitleText("heading"), suggestion);
    if (answer === null) return Promise.resolve(null);
    if (activeTab) _exportTitles.set(activeTab, answer.trim());
    return Promise.resolve({ title: answer.trim(), license: licenseSuggestion });
  }

  return new Promise((resolve) => {
    const dark = document.body.getAttribute("data-theme") === "dark";
    const dialog = document.createElement("dialog");
    dialog.className = "export-title-dialog";
    dialog.setAttribute("aria-labelledby", "exportTitleHeading");
    dialog.style.cssText =
      "border:1px solid " + (dark ? "#555" : "#ccc") + ";border-radius:10px;" +
      "padding:20px 24px;width:min(440px,90vw);font-family:Arial,sans-serif;" +
      "background:" + (dark ? "#2b2b2b" : "#fff") + ";color:" + (dark ? "#eee" : "#333") + ";" +
      "box-shadow:0 8px 30px rgba(0,0,0,.25)";
    dialog.innerHTML =
      '<form method="dialog">' +
      '<h3 id="exportTitleHeading" style="margin:0 0 12px;font-size:18px"></h3>' +
      '<input type="text" id="exportTitleInput" maxlength="120" autocomplete="off" ' +
      'style="width:100%;box-sizing:border-box;font-size:16px;padding:8px 10px;border-radius:6px;' +
      "border:1px solid " + (dark ? "#666" : "#aaa") + ";background:" + (dark ? "#1e1e1e" : "#fff") +
      ';color:inherit" aria-describedby="exportTitleHint">' +
      '<p id="exportTitleHint" style="margin:8px 0 16px;font-size:13px;opacity:.75"></p>' +
      '<label for="exportLicenseInput" id="exportLicenseLabel" style="display:block;margin:0 0 6px;font-size:14px;font-weight:bold"></label>' +
      '<input type="text" id="exportLicenseInput" maxlength="200" autocomplete="off" ' +
      'style="width:100%;box-sizing:border-box;font-size:15px;padding:7px 10px;border-radius:6px;' +
      "border:1px solid " + (dark ? "#666" : "#aaa") + ";background:" + (dark ? "#1e1e1e" : "#fff") +
      ';color:inherit" aria-describedby="exportLicenseHint">' +
      '<p id="exportLicenseHint" style="margin:8px 0 16px;font-size:13px;opacity:.75"></p>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end">' +
      '<button type="button" class="regular-button" value="cancel"></button>' +
      '<button type="submit" class="regular-button" value="ok"></button>' +
      "</div></form>";
    dialog.querySelector("h3").textContent = exportTitleText("heading");
    dialog.querySelector("#exportTitleHint").textContent = exportTitleText("hint");
    const input = dialog.querySelector("#exportTitleInput");
    input.value = suggestion;
    input.placeholder = exportTitleText("placeholder");
    input.setAttribute("aria-label", exportTitleText("heading"));
    dialog.querySelector("#exportLicenseLabel").textContent = exportTitleText("licenseLabel");
    dialog.querySelector("#exportLicenseHint").textContent = exportTitleText("licenseHint");
    const licenseInput = dialog.querySelector("#exportLicenseInput");
    licenseInput.value = licenseSuggestion;
    licenseInput.placeholder = exportTitleText("licensePlaceholder");
    const [cancelButton, okButton] = dialog.querySelectorAll("button");
    cancelButton.textContent = exportTitleText("cancel");
    okButton.textContent = exportTitleText("export");

    let result = null;
    cancelButton.addEventListener("click", () => dialog.close());
    dialog.querySelector("form").addEventListener("submit", () => {
      result = { title: input.value.trim(), license: licenseInput.value.trim() };
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (result !== null) {
        if (activeTab) {
          _exportTitles.set(activeTab, result.title);
          _exportLicenses.set(activeTab, result.license);
        }
        _lastExportLicense = result.license;
      }
      resolve(result);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    input.focus();
    input.select();
  });
}

// Aufruf aus den Menüpunkten: erst Titel (und optional Lizenzhinweis)
// abfragen, dann exportieren. Abbrechen = kein Export.
async function exportWithTitle(exportFunction) {
  if (typeof closePublishMenu === "function") closePublishMenu();
  const answer = await askExportTitle();
  if (answer === null) return;
  _currentExportLicense = answer.license;
  try {
    await exportFunction(answer.title);
  } finally {
    _currentExportLicense = "";
  }
}

// ── Publish Dropdown Helpers ──

function togglePublishMenu(event) {
  event.stopPropagation();
  const menu = document.getElementById("publishMenu");
  menu.classList.toggle("open");

  // Close when clicking anywhere else
  if (menu.classList.contains("open")) {
    const close = (e) => {
      if (!menu.contains(e.target)) {
        menu.classList.remove("open");
        document.removeEventListener("click", close);
      }
    };
    // Delay so the current click doesn't immediately close it
    setTimeout(() => document.addEventListener("click", close), 0);
  }
}

function closePublishMenu() {
  document.getElementById("publishMenu").classList.remove("open");
}

// ── H5P Export ──
// H5P lädt die Skripte wie der HTML-Export vom eigenen Server;
// H5P (offline) bettet sie ein (E-007, 3.20.0). Der Animations-Code wird in
// beiden Fällen verkürzt und verschleiert (protectExportHtml).
// 3.25.0 (ZUM-Rückmeldung): Die HTML im Paket ist dieselbe wie beim
// HTML-Export (buildExportHtml, keine eigene Vorlage mehr). Bibliothek
// H5P.OALAnimation 1.1: Sandbox nur "allow-scripts" (ohne allow-same-origin –
// sonst liefe die Animation mit den Rechten der Lernplattform), HTML als
// Base64 (H5P maskiert HTML in Textfeldern beim Speichern), Format 16:9
// statt fester 600 px, iframe mit title, Lizenz aus dem Lizenzhinweis.

const H5P_LIBRARY_VERSION = { major: 1, minor: 1, patch: 0 };

async function publishH5POffline(exportTitle) {
  return publishH5P(exportTitle, { offline: true });
}

// UTF-8-Text → Base64 (btoa allein kann keine Umlaute)
function exportToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Lizenzhinweis → Lizenzangaben in h5p.json. H5P kennt feste Kürzel
// (CC BY, CC BY-SA, …, PD, C, U); alles andere (z. B. MIT) bleibt "U"
// (nicht angegeben), der Hinweis steht dann wörtlich in licenseExtras.
// Ohne Hinweis: "U" statt bisher "C" (alle Rechte vorbehalten).
function h5pLicenseInfo(licenseText) {
  const text = String(licenseText || "").replace(/\s+/g, " ").trim();
  const info = { license: "U" };
  if (!text) return info;
  const cc = text.match(/\bCC[ -]?(BY(?:[ -](?:NC|SA|ND)){0,2})(?:[ -](\d\.\d))?/i);
  const ccCodes = ["BY", "BY-SA", "BY-ND", "BY-NC", "BY-NC-SA", "BY-NC-ND"];
  if (cc) {
    const code = cc[1].toUpperCase().replace(/ /g, "-");
    if (ccCodes.includes(code)) {
      info.license = "CC " + code;
      info.licenseVersion = cc[2] || "4.0";
    }
  } else if (/\b(CC0|public domain|gemeinfrei)\b/i.test(text)) {
    info.license = "PD";
  }
  info.licenseExtras = text.slice(0, 5000);
  const author = text.match(/^©\s*(?:\d{4}\s+)?([^,–—|]+?)(?:\s*[,–—|]|$)/);
  if (author && author[1].trim()) {
    info.authors = [{ name: author[1].trim().slice(0, 255), role: "Author" }];
  }
  return info;
}

async function publishH5P(exportTitle, options = {}) {
  const offline = options.offline === true;
  // Tab-Name ermitteln (wie bei publishCode)
  const activeTab = document.querySelector(".tab.active");
  let tabName = activeTab ? activeTab.textContent.trim() : "animation";
  tabName = tabName.slice(0, -1).trim();
  // Titel für <title> und h5p.json (E-004); ohne Angabe wie bisher der Tab-Name
  const h5pTitle = exportTitle || tabName;
  const animationLang = detectAnimationLanguage(editor.getValue()); // K-002

  // Dieselbe HTML wie beim HTML-Export (3.25.0)
  const built = await buildExportHtml(h5pTitle);
  // Verkürzen/verschleiern, bei Offline zusätzlich Skripte einbetten
  let htmlContent = await protectExportHtml(built.htmlContent);
  if (htmlContent === null) return;
  if (offline) {
    htmlContent = await embedExportScripts(htmlContent);
    if (htmlContent === null) return;
  }
  htmlContent = await embedLocalScenesInExport(htmlContent, offline);
  if (htmlContent === null) return;

  const v = H5P_LIBRARY_VERSION;
  const libDir = `H5P.OALAnimation-${v.major}.${v.minor}`;

  // ── Build H5P ZIP ──
  const zip = new JSZip();

  // h5p.json – package metadata
  zip.file("h5p.json", JSON.stringify(Object.assign({
    title: h5pTitle,
    language: animationLang,
    mainLibrary: "H5P.OALAnimation",
    authors: [],
    embedTypes: ["iframe"],
    preloadedDependencies: [
      { machineName: "H5P.OALAnimation", majorVersion: v.major, minorVersion: v.minor }
    ]
  }, h5pLicenseInfo(_currentExportLicense)), null, 2));

  // content/content.json – die Animation als Base64 (übersteht die
  // HTML-Maskierung von H5P beim Speichern unverändert)
  zip.file("content/content.json", JSON.stringify({
    htmlBase64: exportToBase64(htmlContent)
  }));

  // OALAnimation library
  zip.file(`${libDir}/library.json`, JSON.stringify({
    title: "OAL Animation",
    description: "Displays an Open Animation Lab animation in a sandboxed iframe (16:9).",
    machineName: "H5P.OALAnimation",
    majorVersion: v.major,
    minorVersion: v.minor,
    patchVersion: v.patch,
    runnable: 1,
    license: "MIT",
    author: "Open Animation Lab – educational-animation.org",
    coreApi: { majorVersion: 1, minorVersion: 6 },
    embedTypes: ["iframe"],
    preloadedJs: [{ path: "oal-animation.js" }],
    preloadedCss: [{ path: "oal-animation.css" }]
  }, null, 2));

  zip.file(`${libDir}/semantics.json`, JSON.stringify([
    {
      name: "htmlBase64",
      type: "text",
      widget: "textarea",
      label: "Animation (Base64)",
      description: "Exported from the Open Animation Lab. Do not edit – export a new package instead.",
      optional: true
    },
    {
      name: "htmlContent",
      type: "text",
      widget: "textarea",
      label: "Animation (HTML, packages before version 1.1)",
      optional: true
    }
  ], null, 2));

  zip.file(`${libDir}/oal-animation.js`, `\
/* H5P.OALAnimation ${v.major}.${v.minor}.${v.patch} – Open Animation Lab, MIT License
 * Shows the animation in a sandboxed iframe (scripts only: no access to the
 * page, its cookies or storage). Format 16:9, scales with the container. */
H5P.OALAnimation = (function ($) {
  function decodeBase64Utf8(base64) {
    var binary = atob(String(base64).replace(/\\s+/g, ""));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  // Packages before 1.1 stored plain HTML, which H5P masks (&lt;) on save
  function unmask(html) {
    if (!/^\\s*&lt;/.test(html)) return html;
    var t = document.createElement("textarea");
    t.innerHTML = html;
    return t.value;
  }

  function C(params, id, extras) {
    H5P.EventDispatcher.call(this);
    this.params = $.extend({}, { htmlBase64: "", htmlContent: "" }, params);
    this.id = id;
    this.title = (extras && extras.metadata && extras.metadata.title) || "";
  }
  C.prototype = Object.create(H5P.EventDispatcher.prototype);
  C.prototype.constructor = C;

  C.prototype.attach = function ($container) {
    var html = "";
    try {
      html = this.params.htmlBase64
        ? decodeBase64Utf8(this.params.htmlBase64)
        : unmask(this.params.htmlContent || "");
    } catch (e) {
      html = "<p style=\\"font-family:Arial,sans-serif\\">Animation could not be loaded.</p>";
    }

    // Name for screen readers: H5P title, else the <title> of the animation
    var title = this.title;
    if (!title) {
      var m = /<title>([^<]*)<\\/title>/i.exec(html);
      var t = document.createElement("textarea");
      t.innerHTML = m ? m[1] : "";
      title = t.value.trim() || "Animation";
    }

    $container.addClass("h5p-oal-animation");
    var frame = document.createElement("div");
    frame.className = "h5p-oal-animation-frame";
    var iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("title", title);
    iframe.setAttribute("allow", "autoplay");
    iframe.srcdoc = html;
    frame.appendChild(iframe);
    $container[0].innerHTML = "";
    $container[0].appendChild(frame);

    this.trigger("resize");
  };

  return C;
})(H5P.jQuery);
`);

  zip.file(`${libDir}/oal-animation.css`, `\
.h5p-oal-animation {
  width: 100%;
  overflow: hidden;
  background: #fff;
}
.h5p-oal-animation-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
}
@supports not (aspect-ratio: 16 / 9) {
  .h5p-oal-animation-frame { height: 0; padding-top: 56.25%; }
}
.h5p-oal-animation-frame iframe {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  border: 0;
}
`);

  // Generate and download
  // Komprimiert (DEFLATE): hält vor allem H5P (offline) klein – wichtig für
  // die Upload-Grenzen der Lernsysteme (E-007, 3.20.0)
  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const fileBase = exportFileBase(exportTitle, built.tabName); // 3.20.2
  link.download = offline ? `${fileBase} (offline).h5p` : `${fileBase}.h5p`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Screenshot-Button Event Listener
document
  .getElementById("screenshotButton")
  .addEventListener("click", takeScreenshot);

// Dynamisch html-to-image laden
function loadHtmlToImage() {
  return new Promise((resolve, reject) => {
    if (window.htmlToImage) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load html-to-image"));
    document.head.appendChild(script);
  });
}

/**
 * Hauptfunktion für Screenshot – erkennt den aktiven Renderer
 * und delegiert an die passende Methode.
 */
async function takeScreenshot() {
  const renderer =
    typeof getActiveRenderer === "function" ? getActiveRenderer() : "pixi";

  if (renderer === "svg") {
    await takeScreenshotSVG();
  } else {
    await takeScreenshotPixi();
  }
}

// =========================================================================
// Hilfsfunktionen: Model3D-Iframes in Screenshot einblenden
// =========================================================================

/**
 * Prüft, ob Model3D-Instanzen vorhanden sind.
 */
function hasModel3DInstances() {
  return (
    typeof HtmlSvgEdu !== "undefined" &&
    HtmlSvgEdu.Model3D &&
    HtmlSvgEdu.Model3D._instances &&
    HtmlSvgEdu.Model3D._instances.size > 0
  );
}

/**
 * Erfasst die Bilder aller aktiven Model3D-Instanzen asynchron.
 * Gibt ein Array von { img, destX, destY, destW, destH } zurück,
 * bereit zum Zeichnen auf einen Canvas.
 *
 * @param {number} scaleFactor - Faktor zum Umrechnen von Board-Koordinaten in Canvas-Pixel
 * @returns {Promise<Array<{img:HTMLImageElement, destX:number, destY:number, destW:number, destH:number}>>}
 */
async function collectModel3DImages(scaleFactor) {
  if (!hasModel3DInstances()) {
    return [];
  }

  const results = [];
  for (const instance of HtmlSvgEdu.Model3D._instances) {
    const destX = instance.x * scaleFactor;
    const destY = instance.y * scaleFactor;
    const destW = instance.width * scaleFactor;
    const destH = instance.height * scaleFactor;

    let imageData = null;
    try {
      const result = await instance.captureScreenshot();
      imageData = result && result.imageData;
    } catch (e) {
      console.warn("[Screenshot] Model3D nicht erfasst:", e.message);
      continue;
    }
    if (!imageData) continue;

    const img = await new Promise((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = imageData;
    });
    if (img) results.push({ img, destX, destY, destW, destH });
  }
  return results;
}

/**
 * Zeichnet vorbereitete Model3D-Bilder auf den Canvas-Kontext.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} images - Ergebnis von collectModel3DImages()
 */
function drawModel3DImages(ctx, images) {
  for (const { img, destX, destY, destW, destH } of images) {
    ctx.drawImage(img, destX, destY, destW, destH);
  }
}

/**
 * Rendert ein SVG-Element als Canvas.
 * Nutzt XMLSerializer, um das SVG zu serialisieren und als Bild zu laden.
 */
async function renderSVGToCanvas(svgElement, width, height) {
  return new Promise((resolve) => {
    try {
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgElement);
      const svgBlob = new Blob([svgString], {
        type: "image/svg+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        console.warn("[Screenshot] SVG konnte nicht als Bild gerendert werden");
        resolve(null);
      };
      img.src = url;
    } catch (e) {
      console.warn("[Screenshot] SVG-Serialisierung fehlgeschlagen:", e);
      resolve(null);
    }
  });
}

// =========================================================================
// SVG-Renderer Screenshot
// =========================================================================

/**
 * Screenshot für den SVG.js-Renderer.
 *
 * Beide Pfade (mit und ohne Model3D) nutzen html2canvas auf den gesamten
 * canvas-container. Das ist entscheidend: SVG und HTML-Overlay müssen
 * ZUSAMMEN erfasst werden, weil html2canvas die SVG-<style>-Elemente
 * innerhalb der Text-Klasse nur korrekt verarbeitet, wenn der gesamte
 * DOM-Kontext erhalten bleibt. Ein separates Rendering von SVG (via
 * XMLSerializer) und Overlay (via html2canvas) führte zu fehlerhafter
 * Darstellung: Text mit <sub>/<sup> wurde in falscher Größe gerendert,
 * und SplinePath-Kurven fehlten im Screenshot.
 *
 * Mit Model3D werden die iframes vor html2canvas versteckt (sie würden
 * sonst als weiße Rechtecke erscheinen) und die 3D-Inhalte separat
 * erfasst und danach auf das Ergebnis composited.
 */
async function takeScreenshotSVG() {
  const boardInstance =
    typeof BoardSVG !== "undefined" && BoardSVG.getInstance
      ? BoardSVG.getInstance()
      : typeof Board !== "undefined" && Board.getInstance
        ? Board.getInstance()
        : null;

  if (!boardInstance) {
    console.error("Kein Board (SVG) initialisiert.");
    return;
  }

  const boardWidth = boardInstance.width;
  const boardHeight = boardInstance.height;

  const canvasContainer = document.getElementById("canvas-container");
  if (!canvasContainer) {
    console.error("Kein canvas-container gefunden.");
    return;
  }

  // Tab-Name für Dateinamen
  const activeTab = document.querySelector(".tab.active");
  const tabName = activeTab
    ? activeTab.textContent.trim().slice(0, -1).trim()
    : "screenshot";

  if (hasModel3DInstances()) {
    await takeScreenshotSVGWithModel3D(
      canvasContainer,
      boardWidth,
      boardHeight,
      tabName,
    );
  } else {
    await takeScreenshotSVGClassic(
      canvasContainer,
      boardWidth,
      boardHeight,
      tabName,
    );
  }
}

/**
 * Bewährter SVG-Screenshot ohne Model3D.
 * Nutzt html2canvas auf den gesamten canvas-container.
 *
 * Dieser Ansatz ist der Referenz-Mechanismus: SVG und HTML-Overlay werden
 * ZUSAMMEN erfasst, was zuverlässige Ergebnisse liefert. Der Model3D-Pfad
 * (takeScreenshotSVGWithModel3D) nutzt denselben Mechanismus und ergänzt
 * nur die 3D-Inhalte als separate Schicht.
 */
async function takeScreenshotSVGClassic(
  canvasContainer,
  boardWidth,
  boardHeight,
  tabName,
) {
  const guiElement = document.getElementById("pixi-ui-overlay");

  // MathJax-Elemente temporär ausblenden
  const mathJaxElements = guiElement
    ? guiElement.querySelectorAll("mjx-assistive-mml")
    : [];
  mathJaxElements.forEach((el) => (el.style.display = "none"));

  try {
    await document.fonts.ready;

    // html2canvas auf den gesamten canvas-container anwenden
    const resultCanvas = await html2canvas(canvasContainer, {
      backgroundColor: "#ffffff",
      scale: boardWidth / canvasContainer.offsetWidth,
      width: canvasContainer.offsetWidth,
      height: canvasContainer.offsetHeight,
      useCORS: true,
      allowTaint: true,
      logging: false,
      letterRendering: true,
      foreignObjectRendering: false,
      onclone: prepareClonedDocInputs,
    });

    downloadCanvas(resultCanvas, `${tabName}.png`);
  } catch (error) {
    console.error("Fehler beim SVG-Screenshot (html2canvas):", error);

    // Fallback: SVG direkt als Bild exportieren
    try {
      const svgElement = canvasContainer.querySelector("svg");
      if (svgElement) {
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);
        const svgBlob = new Blob([svgString], {
          type: "image/svg+xml;charset=utf-8",
        });
        const url = URL.createObjectURL(svgBlob);

        const img = new Image();
        img.onload = () => {
          const fallbackCanvas = document.createElement("canvas");
          fallbackCanvas.width = boardWidth;
          fallbackCanvas.height = boardHeight;
          const ctx = fallbackCanvas.getContext("2d");
          ctx.drawImage(img, 0, 0, boardWidth, boardHeight);
          downloadCanvas(fallbackCanvas, `${tabName}.png`);
          URL.revokeObjectURL(url);
        };
        img.src = url;
      }
    } catch (fallbackError) {
      console.error(
        "Auch der Fallback-Screenshot ist fehlgeschlagen:",
        fallbackError,
      );
    }
  } finally {
    mathJaxElements.forEach((el) => (el.style.display = ""));
  }
}

/**
 * SVG-Screenshot mit Model3D-Unterstützung.
 *
 * WICHTIG – NICHT den Ansatz ändern, SVG und Overlay in Layer 1 getrennt
 * zu erfassen!
 *
 * Ein früherer Ansatz (v3.19.3) renderte drei separate Layer:
 *   1. SVG via XMLSerializer → Image → Canvas
 *   2. Overlay via html2canvas (expandiert auf Board-Größe, transform:none)
 *   3. Model3D-iframes separat
 * Das führte zu zwei Problemen:
 *   - Text-Elemente mit <sub>/<sup> wurden von html2canvas ohne ihren
 *     SVG-<style>-Kontext gerendert → riesige, falsch skalierte Schrift
 *   - SplinePath-Kurven und andere SVG-Elemente fehlten teilweise
 *
 * Der aktuelle Ansatz nutzt html2canvas auf den GESAMTEN canvas-container
 * (identisch mit takeScreenshotSVGClassic) als Basis, composited die
 * Model3D-Bilder darüber, und rendert das GUI-Overlay als oberste Schicht,
 * damit HTML-Elemente (HtmlRectangle, Text, Checkbox etc.) über dem
 * 3D-Modell sichtbar bleiben – wie im Live-DOM.
 */
async function takeScreenshotSVGWithModel3D(
  canvasContainer,
  boardWidth,
  boardHeight,
  tabName,
) {
  const guiElement = document.getElementById("pixi-ui-overlay");

  // MathJax-Elemente temporär ausblenden
  const mathJaxElements = guiElement
    ? guiElement.querySelectorAll("mjx-assistive-mml")
    : [];
  mathJaxElements.forEach((el) => (el.style.display = "none"));

  // Model3D-Screenshots starten, BEVOR iframes ausgeblendet werden.
  // Scale = 1, weil das html2canvas-Ergebnis in Board-Dimensionen vorliegt.
  const model3dPromise = collectModel3DImages(1);

  // iframes ausblenden, damit html2canvas sie nicht als weiße Rechtecke rendert
  const iframeElements = guiElement
    ? [...guiElement.querySelectorAll("iframe")]
    : [];
  iframeElements.forEach((el) => (el.style.visibility = "hidden"));

  try {
    await document.fonts.ready;

    // html2canvas auf den gesamten canvas-container (SVG + Overlay zusammen)
    const resultCanvas = await html2canvas(canvasContainer, {
      backgroundColor: "#ffffff",
      scale: boardWidth / canvasContainer.offsetWidth,
      width: canvasContainer.offsetWidth,
      height: canvasContainer.offsetHeight,
      useCORS: true,
      allowTaint: true,
      logging: false,
      letterRendering: true,
      foreignObjectRendering: false,
      onclone: prepareClonedDocInputs,
    });

    iframeElements.forEach((el) => (el.style.visibility = ""));

    const model3dImages = await model3dPromise;

    // Falls Model3D-Bilder vorhanden, auf das Ergebnis compositen
    if (model3dImages.length > 0) {
      // GUI-Overlay separat erfassen, damit es ÜBER den Model3D-Bildern liegt.
      // Model3D-iframes können die volle Board-Fläche einnehmen und würden
      // sonst die HTML-Elemente (HtmlRectangle, Text, Checkbox etc.) verdecken.
      let guiCanvas = null;
      if (guiElement) {
        const originalTransform = guiElement.style.transform || "";
        const originalOrigin = guiElement.style.transformOrigin || "";
        const originalWidth = guiElement.style.width;
        const originalHeight = guiElement.style.height;
        const originalOverflow = canvasContainer ? canvasContainer.style.overflow : "";

        guiElement.style.width = boardWidth + "px";
        guiElement.style.height = boardHeight + "px";
        guiElement.style.transform = "none";
        guiElement.style.transformOrigin = "0 0";
        if (canvasContainer) canvasContainer.style.overflow = "visible";

        try {
          guiCanvas = await html2canvas(guiElement, {
            backgroundColor: null,
            scale: resultCanvas.width / boardWidth,
            width: boardWidth,
            height: boardHeight,
            useCORS: true,
            allowTaint: true,
            logging: false,
            letterRendering: true,
            foreignObjectRendering: false,
            onclone: prepareClonedDocInputs,
          });
        } catch (e) {
          console.warn("[Screenshot] GUI-Overlay-Capture fehlgeschlagen:", e);
        }

        if (canvasContainer) canvasContainer.style.overflow = originalOverflow;
        guiElement.style.width = originalWidth;
        guiElement.style.height = originalHeight;
        guiElement.style.transform = originalTransform;
        guiElement.style.transformOrigin = originalOrigin;
      }

      const finalCanvas = document.createElement("canvas");
      finalCanvas.width = resultCanvas.width;
      finalCanvas.height = resultCanvas.height;
      const ctx = finalCanvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      // ── WICHTIG: Layer-Reihenfolge nicht ändern! ──────────────────
      // Model3D-iframes können die gesamte Board-Fläche (z.B. 1280×720)
      // einnehmen. Wenn Model3D als oberstes Layer gezeichnet wird,
      // verdeckt es alle HTML-Overlay-Elemente (HtmlRectangle, Text,
      // Checkbox etc.). Deshalb MUSS das GUI-Overlay als letztes Layer
      // gezeichnet werden, damit es – wie im Live-DOM – über dem
      // 3D-Modell sichtbar bleibt. (Fix aus v3.19.6)
      // ─────────────────────────────────────────────────────────────

      // Layer 1: html2canvas-Ergebnis (SVG + Overlay)
      ctx.drawImage(resultCanvas, 0, 0);

      // Layer 2: Model3D-Bilder
      drawModel3DImages(ctx, model3dImages);

      // Layer 3: GUI-Overlay obenauf
      if (guiCanvas) {
        ctx.drawImage(guiCanvas, 0, 0, finalCanvas.width, finalCanvas.height);
      }

      downloadCanvas(finalCanvas, `${tabName}.png`);
    } else {
      downloadCanvas(resultCanvas, `${tabName}.png`);
    }
  } catch (error) {
    console.error("Fehler beim SVG-Screenshot mit Model3D:", error);
  } finally {
    iframeElements.forEach((el) => (el.style.visibility = ""));
    mathJaxElements.forEach((el) => (el.style.display = ""));
  }
}

// =========================================================================
// PixiJS-Renderer Screenshot (bisherige Logik)
// =========================================================================

/**
 * Screenshot für den PixiJS-Renderer.
 * Extrahiert den PixiJS-Canvas und erfasst das GUI-Overlay
 * mit html2canvas, dann werden beide Layer auf einem Canvas kombiniert.
 *
 * Kernidee: Das Overlay nutzt CSS scale(), um Board-Koordinaten
 * (z.B. 1280×720) auf die Container-Größe (z.B. 487×274) zu mappen.
 * Für den Screenshot setzen wir das Overlay temporär auf die volle
 * Board-Größe und entfernen den Scale, damit html2canvas die Elemente
 * in ihren natürlichen Positionen erfasst.
 */
async function takeScreenshotPixi() {
  if (!app) {
    console.error("PixiJS-Anwendung ist nicht initialisiert.");
    return;
  }

  // Board-Instanz für die logischen Dimensionen
  const boardInstance = Board.getInstance();
  if (!boardInstance) {
    console.error("Keine Board-Instanz gefunden.");
    return;
  }

  const boardWidth = boardInstance.width;
  const boardHeight = boardInstance.height;

  // Tab-Name für Dateinamen
  const activeTab = document.querySelector(".tab.active");
  const tabName = activeTab
    ? activeTab.textContent.trim().slice(0, -1).trim()
    : "screenshot";

  // UI-Overlay Element finden
  const guiElement = document.getElementById("pixi-ui-overlay");

  // Original-Styles sichern (werden im finally-Block wiederhergestellt)
  let originalTransform, originalOrigin, originalWidth, originalHeight;

  try {
    // PixiJS-Canvas extrahieren (PixiJS v8 kann ein Promise zurückgeben)
    let pixiCanvas = app.renderer.extract.canvas(app.stage);
    if (pixiCanvas instanceof Promise) pixiCanvas = await pixiCanvas;

    if (!guiElement) {
      // Kein Overlay vorhanden → nur PixiJS-Canvas speichern
      downloadCanvas(pixiCanvas, `${tabName}.png`);
      return;
    }

    // Original-Styles sichern
    originalTransform = guiElement.style.transform || "";
    originalOrigin = guiElement.style.transformOrigin || "";
    originalWidth = guiElement.style.width;
    originalHeight = guiElement.style.height;

    // MathJax-Elemente temporär ausblenden
    const mathJaxElements = guiElement.querySelectorAll("mjx-assistive-mml");
    mathJaxElements.forEach((el) => (el.style.display = "none"));

    // Model3D-Screenshots erfassen BEVOR iframes versteckt werden,
    // da captureScreenshot() via postMessage mit dem iframe kommuniziert.
    const scaleFactor = pixiCanvas.width / boardWidth;
    const model3dImages = await collectModel3DImages(scaleFactor);

    // Erst NACH dem Capture die iframes ausblenden, damit html2canvas
    // sie nicht als opake Fläche rendert (onclone setzt display:none).
    const iframeElements = [...guiElement.querySelectorAll("iframe")];
    iframeElements.forEach((el) => (el.style.visibility = "hidden"));

    // ---------------------------------------------------------------
    // Temporäre Overlay-Anpassung für html2canvas:
    //
    // Normal:  Overlay = 487×274px + scale(0.381) → Kinder bei left:1100px
    //          werden visuell bei 1100×0.381 = 419px dargestellt
    //
    // Screenshot: Overlay = 1280×720px + scale(1) → Kinder bleiben bei
    //             left:1100px und liegen korrekt im 1280px breiten Overlay
    // ---------------------------------------------------------------
    guiElement.style.width = boardWidth + "px";
    guiElement.style.height = boardHeight + "px";
    guiElement.style.transform = "none";
    guiElement.style.transformOrigin = "0 0";

    // Canvas-Container temporär auf overflow:visible setzen, damit
    // html2canvas alle Elemente im expandierten Overlay erfasst
    const canvasContainer = guiElement.parentElement;
    const originalOverflow = canvasContainer ? canvasContainer.style.overflow : "";
    if (canvasContainer) canvasContainer.style.overflow = "visible";

    await document.fonts.ready;

    // html2canvas erfasst das Overlay in Board-Dimensionen.
    // scale sorgt dafür, dass die Ausgabe die gleiche Pixel-Auflösung
    // wie der PixiJS-Canvas hat (boardWidth × resolution).
    const guiCanvas = await html2canvas(guiElement, {
      backgroundColor: null,
      scale: scaleFactor,
      width: boardWidth,
      height: boardHeight,
      useCORS: true,
      allowTaint: true,
      logging: false,
      letterRendering: true,
      foreignObjectRendering: false,
      onclone: prepareClonedDocInputs,
    });

    // Styles und iframes sofort wiederherstellen
    if (canvasContainer) canvasContainer.style.overflow = originalOverflow;
    iframeElements.forEach((el) => (el.style.visibility = ""));
    guiElement.style.width = originalWidth;
    guiElement.style.height = originalHeight;
    guiElement.style.transform = originalTransform;
    guiElement.style.transformOrigin = originalOrigin;

    // Finales Canvas erstellen
    const finalCanvas = document.createElement("canvas");
    finalCanvas.width = pixiCanvas.width;
    finalCanvas.height = pixiCanvas.height;
    const ctx = finalCanvas.getContext("2d");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // ── WICHTIG: Layer-Reihenfolge nicht ändern! ────────────────
    // Model3D-iframes können die gesamte Board-Fläche einnehmen.
    // GUI-Overlay MUSS als letztes Layer gezeichnet werden, damit
    // HTML-Elemente über dem 3D-Modell sichtbar bleiben. (v3.19.6)
    // ───────────────────────────────────────────────────────────

    // Layer 1: PixiJS-Rendering (Hintergrund)
    ctx.drawImage(pixiCanvas, 0, 0);

    // Layer 2: 3D-Modelle
    drawModel3DImages(ctx, model3dImages);

    // Layer 3: GUI-Overlay obenauf (Text, Buttons, Rahmen etc.)
    ctx.drawImage(guiCanvas, 0, 0, pixiCanvas.width, pixiCanvas.height);

    // Download
    downloadCanvas(finalCanvas, `${tabName}.png`);

    // MathJax wiederherstellen
    mathJaxElements.forEach((el) => (el.style.display = ""));
  } catch (error) {
    console.error("Fehler beim PixiJS-Screenshot:", error);

    // Styles und iframes wiederherstellen falls noch nicht geschehen
    if (guiElement && originalTransform !== undefined) {
      const canvasContainer = guiElement.parentElement;
      if (canvasContainer) canvasContainer.style.overflow = "";
      const iframes = guiElement.querySelectorAll("iframe");
      iframes.forEach((el) => (el.style.visibility = ""));
      guiElement.style.width = originalWidth;
      guiElement.style.height = originalHeight;
      guiElement.style.transform = originalTransform;
      guiElement.style.transformOrigin = originalOrigin;

      const mathJaxElements = guiElement.querySelectorAll("mjx-assistive-mml");
      mathJaxElements.forEach((el) => (el.style.display = ""));
    }

    // Fallback: nur PixiJS-Canvas ohne GUI
    try {
      let pixiCanvas = app.renderer.extract.canvas(app.stage);
      if (pixiCanvas instanceof Promise) pixiCanvas = await pixiCanvas;
      downloadCanvas(pixiCanvas, `${tabName}.png`);
    } catch (fallbackError) {
      console.error(
        "Auch der Fallback-Screenshot ist fehlgeschlagen:",
        fallbackError,
      );
    }
  }
}

/**
 * Fonts für Embedding vorbereiten
 */
async function embedFonts() {
  const fontCSS = [];

  // Alle geladenen Fonts durchgehen
  for (const font of document.fonts) {
    if (font.status === "loaded") {
      // Font-Face CSS generieren
      fontCSS.push(`
                @font-face {
                    font-family: '${font.family}';
                    font-style: ${font.style};
                    font-weight: ${font.weight};
                    src: local('${font.family}');
                }
            `);
    }
  }

  return fontCSS.join("\n");
}

/**
 * Alternative: Hybrid-Ansatz mit html2canvas
 * Nutzt html2canvas aber mit speziellen Optimierungen für Text
 */
async function takeScreenshotWithHtml2Canvas() {
  // Renderer-Check: nur für PixiJS sinnvoll
  if (!app) return;

  const pixiCanvas = app.renderer.extract.canvas(app.stage);
  const activeTab = document.querySelector(".tab.active");
  const tabName = activeTab
    ? activeTab.textContent.trim().slice(0, -1).trim()
    : "screenshot";

  const guiElement = document.getElementById("pixi-ui-overlay");
  if (!guiElement) {
    downloadCanvas(pixiCanvas, `${tabName}.png`);
    return;
  }

  const originalTransform = guiElement.style.transform || "";
  const match = originalTransform.match(/scale\((-?\d+(\.\d+)?)\)/);
  let scaleValue = match ? parseFloat(match[1]) : 1;
  scaleValue = scaleValue * 0.8;

  // Vorbereitung für besseres Text-Rendering
  await prepareForHtml2Canvas(guiElement);

  try {
    const guiCanvas = await html2canvas(guiElement, {
      backgroundColor: null,
      scale: 1 / scaleValue,
      width: pixiCanvas.width,
      height: pixiCanvas.height,
      useCORS: true,
      allowTaint: true,
      logging: false,
      // Experimentelle Optionen für besseres Text-Rendering
      letterRendering: true,
      foreignObjectRendering: false,
      onclone: prepareClonedDocInputs,
    });

    // Kombiniere Canvas
    const finalCanvas = document.createElement("canvas");
    finalCanvas.width = pixiCanvas.width;
    finalCanvas.height = pixiCanvas.height;
    const ctx = finalCanvas.getContext("2d");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.drawImage(pixiCanvas, 0, 0);
    ctx.drawImage(guiCanvas, 0, 0);

    downloadCanvas(finalCanvas, `${tabName}.png`);
  } catch (error) {
    console.error("Html2Canvas Fehler:", error);
    downloadCanvas(pixiCanvas, `${tabName}.png`);
  }
}

/**
 * Bereitet DOM für html2canvas vor
 */
async function prepareForHtml2Canvas(element) {
  // Stelle sicher dass alle Fonts geladen sind
  await document.fonts.ready;

  // Force-Render von Fonts
  const testDiv = document.createElement("div");
  testDiv.style.position = "absolute";
  testDiv.style.left = "-9999px";
  testDiv.style.visibility = "hidden";

  // Sammle alle verwendeten Fonts
  const fonts = new Set();
  element.querySelectorAll("*").forEach((el) => {
    const style = window.getComputedStyle(el);
    if (style.fontFamily) {
      fonts.add(style.fontFamily);
    }
  });

  // Rendere Test-Text mit allen Fonts
  fonts.forEach((font) => {
    const span = document.createElement("span");
    span.style.fontFamily = font;
    span.textContent =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    testDiv.appendChild(span);
  });

  document.body.appendChild(testDiv);

  // Warte auf Rendering
  await new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.body.removeChild(testDiv);
        resolve();
      });
    });
  });
}

/**
 * Download-Funktion
 */
/**
 * K-004: html2canvas rundet die Höhe mitunter um 1 px auf (z. B. 1280×721).
 * Weicht das Bild nur um bis zu 2 px von der Board-Größe ab, wird es auf die
 * exakte Board-Größe gebracht (überstehende Pixel abschneiden, fehlende
 * durch Skalieren auffüllen). Größere Abweichungen (z. B. hohe Auflösung)
 * bleiben unverändert.
 */
function fitCanvasToBoardSize(canvas) {
  let board = null;
  try {
    board =
      typeof BoardSVG !== "undefined" && BoardSVG.getInstance
        ? BoardSVG.getInstance()
        : typeof Board !== "undefined" && Board.getInstance
          ? Board.getInstance()
          : null;
  } catch (e) {
    board = null;
  }
  if (!board || !board.width || !board.height) return canvas;

  const w = Math.round(board.width);
  const h = Math.round(board.height);
  const dw = canvas.width - w;
  const dh = canvas.height - h;
  if ((dw === 0 && dh === 0) || Math.abs(dw) > 2 || Math.abs(dh) > 2) {
    return canvas;
  }

  const fitted = document.createElement("canvas");
  fitted.width = w;
  fitted.height = h;
  const ctx = fitted.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  // Breite/Höhe: zu groß → abschneiden, zu klein → strecken
  const sw = dw > 0 ? w : canvas.width;
  const sh = dh > 0 ? h : canvas.height;
  ctx.drawImage(canvas, 0, 0, sw, sh, 0, 0, w, h);
  return fitted;
}

function downloadCanvas(canvas, filename) {
  canvas = fitCanvasToBoardSize(canvas);
  canvas.toBlob(
    (blob) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();

      setTimeout(() => {
        URL.revokeObjectURL(link.href);
      }, 100);
    },
    "image/png",
    1.0,
  );
}

// Globale Variable für den Vorschau-Vollbildmodus Status
let isPreviewFullscreen = false;
let fullscreenScrollPosition = null;

// Funktion für den Vorschau-Vollbildmodus
function togglePreviewFullscreen() {
  const preview = document.getElementById("preview");
  const canvasContainer = document.getElementById("canvas-container");
  const actions = document.querySelector(".actions");
  const header = document.querySelector(".header");
  const editorArea = document.getElementById("editorArea");

  if (!isPreviewFullscreen) {
    // Vollbildmodus aktivieren

    // Editor-Scrollposition vor Vollbild speichern
    if (typeof editor !== "undefined" && editor && editor.getScrollInfo) {
      fullscreenScrollPosition = editor.getScrollInfo();
    }

    // Aktuelle Splitter-Position vor Vollbild speichern
    if (window.editorPreviewSplitter) {
      window.editorPreviewSplitter.saveCurrentPosition();
    }

    // Alle anderen Elemente ausblenden
    if (header) header.style.display = "none";
    if (editorArea) editorArea.style.display = "none";
    if (actions) actions.style.display = "none";

    // Preview auf Vollbild setzen
    preview.style.position = "fixed";
    preview.style.top = "0";
    preview.style.left = "0";
    preview.style.width = "100vw";
    preview.style.height = "100vh";
    preview.style.zIndex = "9999";
    preview.style.backgroundColor = "#f5f5f5";

    // Canvas Container anpassen
    canvasContainer.style.width = "100%";
    canvasContainer.style.height = "100%";
    canvasContainer.style.display = "flex";
    canvasContainer.style.alignItems = "center";
    canvasContainer.style.justifyContent = "center";

    // Fullscreen-Status an Splitter weiterleiten
    if (window.editorPreviewSplitter) {
      window.editorPreviewSplitter.setFullscreenMode(true);
    }

    // Exit-Button erstellen
    const exitButton = document.createElement("button");
    exitButton.id = "fullscreen-exit-btn";
    exitButton.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    exitButton.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 10000;
      background: #4CAF50;
      color: white;
      border: none;
      padding: 10px;
      border-radius: 50%;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      transition: background-color 0.2s ease;
      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3);
    `;

    exitButton.addEventListener("click", togglePreviewFullscreen);
    document.body.appendChild(exitButton);

    // ESC-Taste zum Beenden
    document.addEventListener("keydown", handleEscapeKey);
  } else {
    // Vollbildmodus deaktivieren

    // Exit-Button entfernen
    const exitButton = document.getElementById("fullscreen-exit-btn");
    if (exitButton) {
      exitButton.remove();
    }

    // ESC-Handler entfernen
    document.removeEventListener("keydown", handleEscapeKey);

    // Fullscreen-Status an Splitter weiterleiten
    if (window.editorPreviewSplitter) {
      window.editorPreviewSplitter.setFullscreenMode(false);
    }

    // Alle Elemente wieder anzeigen
    if (header) header.style.display = "";
    if (editorArea) editorArea.style.display = "";
    if (actions) actions.style.display = "";

    // Preview-Styles zurücksetzen
    preview.style.position = "";
    preview.style.top = "";
    preview.style.left = "";
    preview.style.width = "";
    preview.style.height = "";
    preview.style.zIndex = "";
    preview.style.backgroundColor = "";

    // Canvas Container zurücksetzen
    canvasContainer.style.width = "";
    canvasContainer.style.height = "";
    canvasContainer.style.display = "";
    canvasContainer.style.alignItems = "";
    canvasContainer.style.justifyContent = "";

    // Wichtig: Splitter-Position nach Vollbild wiederherstellen
    setTimeout(() => {
      if (window.editorPreviewSplitter) {
        window.editorPreviewSplitter.restorePosition();
      }
      // Editor nach display:none neu berechnen lassen und Scrollposition wiederherstellen
      if (typeof editor !== "undefined" && editor) {
        if (editor.refresh) {
          editor.refresh();
        }
        setTimeout(() => {
          if (fullscreenScrollPosition && editor.scrollTo) {
            editor.scrollTo(fullscreenScrollPosition.left, fullscreenScrollPosition.top);
            fullscreenScrollPosition = null;
          }
        }, 50);
      }
    }, 10);
  }

  isPreviewFullscreen = !isPreviewFullscreen;
  toggleBodyFullscreenClass();

  // Explizite Neuberechnung der Größe und Position der Animation
  setTimeout(() => {
    // Force rerender und resizing der Pixi-Anwendung
    window.dispatchEvent(new Event("resize"));

    // Falls es ein Board-Objekt gibt, explizit die Größe anpassen
    const boardInstance = window.getBoardInstance();
    if (boardInstance) boardInstance.resizeCanvas();

    // Alternative: Falls board als globale Variable existiert
    if (window.board && typeof window.board.resizeCanvas === "function") {
      window.board.resizeCanvas();
    }

    // Falls die Animation mit einem anderen Mechanismus gerendert wird
    const pixiApp = document.querySelector("#canvas-container canvas");
    if (pixiApp) {
      // Sichtbarkeit kurz wechseln und zurück, um Rendering zu erzwingen
      pixiApp.style.visibility = "hidden";
      setTimeout(() => {
        pixiApp.style.visibility = "visible";
      }, 50);
    }
  }, 100);
}

// Handler für ESC-Taste
function handleEscapeKey(event) {
  if (event.key === "Escape" && isPreviewFullscreen) {
    togglePreviewFullscreen();
  }
}

// Hier wird der onclick-Handler für den Vollbild-Button hinzugefügt
document.addEventListener("DOMContentLoaded", function () {
  const fullscreenBtn = document.getElementById("preview-fullscreen-btn");
  if (fullscreenBtn) {
    fullscreenBtn.onclick = togglePreviewFullscreen;
  }
});

// Optional: CSS für bessere Vollbild-Darstellung hinzufügen
const fullscreenCSS = `
  #fullscreen-exit-btn:hover {
    transform: scale(1.05);
  }
  
  #fullscreen-exit-btn:active {
    transform: scale(0.95);
  }
  
  /* Verhindert Scrollen im Vollbildmodus */
  body.fullscreen-mode {
    overflow: hidden;
  }
`;

// CSS zur Seite hinzufügen
const style2 = document.createElement("style");
style2.textContent = fullscreenCSS;
document.head.appendChild(style2);

// Body-Klasse für Vollbildmodus hinzufügen/entfernen
function toggleBodyFullscreenClass() {
  if (isPreviewFullscreen) {
    document.body.classList.add("fullscreen-mode");
  } else {
    document.body.classList.remove("fullscreen-mode");
  }
}

// ==============================================
// UNIFIED COLLAPSIBLE SYSTEM HELPERS
// Einheitliche Helper-Funktionen für Formular und Templates
// ==============================================

/**
 * Erstellt eine aufklappbare Gruppe (für Formular und Templates)
 * @param {string} title - Titel der Gruppe
 * @param {boolean} startExpanded - Soll die Gruppe initial geöffnet sein?
 * @param {string} type - 'form' oder 'template' für spezifische Styling
 * @returns {Object} - { container, header, content, toggle }
 */
function createCollapsibleGroup(title, startExpanded = false, type = "form") {
  const container = document.createElement("div");
  container.className = "collapsible-group";

  // Header erstellen
  const header = document.createElement("div");
  header.className = "collapsible-header";

  const icon = document.createElement("span");
  icon.className = "collapsible-icon";
  icon.innerHTML = "▼";

  const titleElement = document.createElement("h3");
  titleElement.textContent = title;

  header.appendChild(icon);
  header.appendChild(titleElement);

  // Content Container
  const content = document.createElement("div");
  content.className = "collapsible-content";

  const contentInner = document.createElement("div");
  contentInner.className = "collapsible-content-inner";
  content.appendChild(contentInner);

  // Initial state
  if (!startExpanded) {
    content.classList.add("collapsed");
    icon.classList.add("collapsed");
  }

  // Toggle function
  const toggle = () => {
    const isCollapsed = content.classList.contains("collapsed");
    content.classList.toggle("collapsed");
    icon.classList.toggle("collapsed");

    // Optional: Smooth scroll to header when expanding
    if (isCollapsed && type === "template") {
      setTimeout(() => {
        header.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 100);
    }
  };

  // Event listener
  header.addEventListener("click", toggle);

  // Assembly
  container.appendChild(header);
  container.appendChild(content);

  return {
    container,
    header,
    content: contentInner, // Return inner content for easier access
    toggle,
  };
}

/**
 * Erstellt ein Template-Item mit einheitlichem Styling
 * @param {Object} template - Template-Objekt mit title, image, code
 * @param {string} tabName - Name des aktuellen Tabs
 * @returns {HTMLElement} - Template-Item Element
 */
function createTemplateItem(template, tabName) {
  const item = document.createElement("div");
  item.className = "template-item";

  const img = document.createElement("img");
  img.src = "./src/images/" + template.image;
  img.alt = template.title;

  const title = document.createElement("div");
  title.className = "template-item-title";
  title.textContent = template.title;

  item.appendChild(img);
  item.appendChild(title);

  // Click event
  item.addEventListener("click", () => {
    if (typeof loadTemplateCode === "function") {
      loadTemplateCode(tabName, template.code);
    }
  });

  return item;
}

/**
 * Erstellt eine Formular-Zeile mit einheitlichem Styling
 * @param {string} labelText - Text für das Label
 * @param {HTMLElement} inputElement - Input-Element
 * @param {string} infoText - Optionaler Info-Text
 * @returns {HTMLElement} - Formular-Zeile Element
 */
function createFormRow(labelText, inputElement, infoText = "") {
  const row = document.createElement("div");
  row.className = "form-row";

  // Label Column
  const labelColumn = document.createElement("div");
  labelColumn.className = "form-label-column";

  const label = document.createElement("label");
  label.textContent = labelText;
  label.className = "field-label";
  labelColumn.appendChild(label);

  if (infoText) {
    const info = document.createElement("div");
    info.className = "info-text";
    info.textContent = infoText;
    labelColumn.appendChild(info);
  }

  // Input Column
  const inputColumn = document.createElement("div");
  inputColumn.className = "form-input-column";
  inputColumn.appendChild(inputElement);

  row.appendChild(labelColumn);
  row.appendChild(inputColumn);

  return row;
}

/**
 * Erstellt eine Methoden-Zeile für das Formular
 * @param {string} methodName - Name der Methode
 * @param {string} example - Beispiel-Code
 * @param {string} infoText - Info-Text
 * @returns {HTMLElement} - Methoden-Zeile Element
 */
function createMethodRow(methodName, example, infoText = "") {
  const row = document.createElement("div");
  row.className = "form-row";

  // Label Column
  const labelColumn = document.createElement("div");
  labelColumn.className = "form-label-column";

  const label = document.createElement("label");
  label.textContent = methodName;
  labelColumn.appendChild(label);

  if (infoText) {
    const info = document.createElement("div");
    info.className = "info-text";
    info.textContent = infoText;
    labelColumn.appendChild(info);
  }

  // Method Display
  const methodDisplay = document.createElement("div");
  methodDisplay.className = "method-display";

  const methodExample = document.createElement("div");
  methodExample.className = "method-example";
  methodExample.textContent = example;

  const copyButton = createCopyButton(example);

  methodDisplay.appendChild(methodExample);
  methodDisplay.appendChild(copyButton);

  row.appendChild(labelColumn);
  row.appendChild(methodDisplay);

  return row;
}

/**
 * Erstellt einen einheitlichen Kopier-Button
 * @param {string} textToCopy - Text zum Kopieren
 * @returns {HTMLElement} - Kopier-Button Element
 */
function createCopyButton(textToCopy) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-secondary btn-small";
  button.textContent = getTranslationSafe("copy_button", "Copy");

  button.addEventListener("click", (event) => {
    event.stopPropagation();

    navigator.clipboard
      .writeText(textToCopy)
      .then(() => {
        const originalText = button.textContent;
        button.textContent = getTranslationSafe("copied", "Copied");
        button.classList.add("btn-success");

        setTimeout(() => {
          button.textContent = originalText;
          button.classList.remove("btn-success");
        }, 1000);
      })
      .catch((err) => {
        console.error("Error copying text:", err);
      });
  });

  return button;
}

/**
 * Erstellt Form-Buttons (OK, Cancel)
 * @param {Function} onSave - Callback für Speichern
 * @param {Function} onCancel - Callback für Abbrechen
 * @returns {HTMLElement} - Button-Container
 */
function createFormButtons(onSave, onCancel) {
  const container = document.createElement("div");
  container.className = "form-buttons";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "btn-secondary";
  cancelButton.textContent = getTranslationSafe("cancel", "Cancel");
  cancelButton.addEventListener("click", onCancel);

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "btn-primary";
  saveButton.textContent = getTranslationSafe("ok", "OK");
  saveButton.addEventListener("click", onSave);

  container.appendChild(cancelButton);
  container.appendChild(saveButton);

  return container;
}

/**
 * Organisiert Templates in Kategorien und erstellt aufklappbare Gruppen
 * @param {Array} templates - Array von Template-Objekten
 * @param {string} tabName - Name des aktuellen Tabs
 * @returns {HTMLElement} - Container mit allen Template-Kategorien
 */
function createTemplateCategories(templates, tabName) {
  const container = document.createElement("div");
  container.className = "template-categories";

  const categoryOrder = [
    "General",
    "Geometry",
    "UI",
    "Elements",
    "Lines & Curves",
    "Math",
    "Special",
  ];
  const categories = {};

  // Templates nach Kategorien organisieren
  templates.forEach((template) => {
    if (!categories[template.category]) {
      categories[template.category] = [];
    }
    categories[template.category].push(template);
  });

  // Kategorien als aufklappbare Gruppen erstellen
  categoryOrder.forEach((categoryName, index) => {
    if (!categories[categoryName]) return;

    const { container: groupContainer, content } = createCollapsibleGroup(
      categoryName,
      index === 0, // Erste Kategorie geöffnet
      "template",
    );

    // Template-Grid erstellen
    const grid = document.createElement("div");
    grid.className = "template-grid";

    categories[categoryName].forEach((template) => {
      const templateItem = createTemplateItem(template, tabName);
      grid.appendChild(templateItem);
    });

    content.appendChild(grid);
    container.appendChild(groupContainer);
  });

  return container;
}

/**
 * Erstellt das Formular mit aufklappbaren Gruppen
 * @param {Object} formData - Formular-Daten
 * @param {string} variableName - Name der Variable
 * @returns {HTMLElement} - Formular-Container
 */
function createFormWithCollapsibleGroups(formData, variableName = "") {
  const container = document.createElement("div");
  container.className = "form-container";

  // Close Button
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "close-button";
  closeButton.innerHTML = "&times;";
  closeButton.addEventListener("click", () => {
    if (typeof closeForm === "function") {
      closeForm(false);
    }
  });
  container.appendChild(closeButton);

  // Parameter Group
  if (formData.constructor && Object.keys(formData.constructor).length > 0) {
    const { container: paramGroup, content } = createCollapsibleGroup(
      getTranslationSafe("parameters", "Parameters"),
      true, // Parameters initial geöffnet
    );

    const fieldsContainer = document.createElement("div");
    fieldsContainer.className = "form-fields";

    Object.entries(formData.constructor).forEach(([key, value]) => {
      if (typeof createFormField === "function") {
        const { labelColumn, inputColumn } = createFormField(
          key,
          value,
          "constructor",
        );
        const row = createFormRow(formatLabel(key), inputColumn, "");
        // Replace label with original label column to preserve info text
        row.replaceChild(labelColumn, row.firstChild);
        fieldsContainer.appendChild(row);
      }
    });

    // Add form buttons
    const formButtons = createFormButtons(
      () => {
        if (typeof saveFormChanges === "function") {
          saveFormChanges();
        }
      },
      () => {
        if (typeof closeForm === "function") {
          closeForm(false);
        }
      },
    );
    fieldsContainer.appendChild(formButtons);

    content.appendChild(fieldsContainer);
    container.appendChild(paramGroup.container);
  }

  // Setter Group
  if (formData.setter && Object.keys(formData.setter).length > 0) {
    const { container: setterGroup, content } = createCollapsibleGroup(
      getTranslationSafe("additional", "Additional"),
      false,
    );

    const fieldsContainer = document.createElement("div");
    fieldsContainer.className = "form-fields";

    Object.entries(formData.setter).forEach(([key, value]) => {
      const methodExample = createMethodExample(key, value, variableName);
      const row = createMethodRow(
        value && typeof value === "object" && value.name ? value.name : key,
        methodExample,
        value && typeof value === "object" && value.info
          ? translateSerializationInfoSafe(value.info)
          : "",
      );
      fieldsContainer.appendChild(row);
    });

    content.appendChild(fieldsContainer);
    container.appendChild(setterGroup.container);
  }

  // Methods Group
  if (formData.methods && Object.keys(formData.methods).length > 0) {
    const { container: methodsGroup, content } = createCollapsibleGroup(
      getTranslationSafe("methods", "Methods"),
      false,
    );

    const fieldsContainer = document.createElement("div");
    fieldsContainer.className = "form-fields";

    Object.entries(formData.methods).forEach(([key, value]) => {
      const methodExample = createMethodExample(key, value, variableName, true);
      const row = createMethodRow(
        key,
        methodExample,
        value && typeof value === "object" && value.info
          ? translateSerializationInfoSafe(value.info)
          : "",
      );
      fieldsContainer.appendChild(row);
    });

    content.appendChild(fieldsContainer);
    container.appendChild(methodsGroup.container);
  }

  return container;
}

/**
 * Hilfsfunktion für Methoden-Beispiele
 * @param {string} key - Methoden-Name
 * @param {*} value - Methoden-Wert
 * @param {string} variableName - Variable Name
 * @param {boolean} isMethod - Ist es eine Methode?
 * @returns {string} - Beispiel-Code
 */
function createMethodExample(key, value, variableName, isMethod = false) {
  let exampleText = "";
  if (value && typeof value === "object" && value.example) {
    exampleText = variableName
      ? `${variableName}.${value.example}`
      : value.example;
  } else if (isMethod) {
    exampleText = variableName ? `${variableName}.${value}` : value;
  } else {
    exampleText = variableName
      ? `${variableName}.${value.name || key}(value)`
      : value.name
        ? `${value.name}(value)`
        : `${key}(value)`;
  }
  return exampleText;
}

/**
 * Utility: Alle aufklappbaren Gruppen schließen
 * @param {HTMLElement} container - Container mit Gruppen
 */
function collapseAllGroups(container) {
  const groups = container.querySelectorAll(".collapsible-content");
  const icons = container.querySelectorAll(".collapsible-icon");

  groups.forEach((group) => group.classList.add("collapsed"));
  icons.forEach((icon) => icon.classList.add("collapsed"));
}

/**
 * Utility: Alle aufklappbaren Gruppen öffnen
 * @param {HTMLElement} container - Container mit Gruppen
 */
function expandAllGroups(container) {
  const groups = container.querySelectorAll(".collapsible-content");
  const icons = container.querySelectorAll(".collapsible-icon");

  groups.forEach((group) => group.classList.remove("collapsed"));
  icons.forEach((icon) => icon.classList.remove("collapsed"));
}

/**
 * Safe wrapper für getTranslation - verwendet Fallback falls Funktion nicht verfügbar
 * @param {string} key - Translation key
 * @param {string} fallback - Fallback text
 * @returns {string} - Übersetzter oder Fallback-Text
 */
function getTranslationSafe(key, fallback = key) {
  if (typeof getTranslation === "function") {
    return getTranslation(key, fallback);
  } else if (
    typeof window !== "undefined" &&
    window.i18n &&
    typeof window.i18n.translate === "function"
  ) {
    return window.i18n.translate(key, fallback);
  }
  return fallback;
}

/**
 * Safe wrapper für translateSerializationInfo
 * @param {string} info - Info text to translate
 * @returns {string} - Translated info text
 */
function translateSerializationInfoSafe(info) {
  if (typeof translateSerializationInfo === "function") {
    return translateSerializationInfo(info);
  }
  return info;
}

/**
 * Safe wrapper für formatLabel
 * @param {string} key - Label key
 * @returns {string} - Formatted label
 */
function formatLabel(key) {
  if (typeof window.formatLabel === "function") {
    return window.formatLabel(key);
  }
  return key;
}

// Export functions for use in other modules (falls Module-System verwendet wird)
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    createCollapsibleGroup,
    createTemplateItem,
    createFormRow,
    createMethodRow,
    createCopyButton,
    createFormButtons,
    createTemplateCategories,
    createFormWithCollapsibleGroups,
    createMethodExample,
    collapseAllGroups,
    expandAllGroups,
    getTranslationSafe,
    translateSerializationInfoSafe,
  };
}

// Globale Verfügbarkeit für Browser-Umgebung
if (typeof window !== "undefined") {
  window.UnifiedHelpers = {
    createCollapsibleGroup,
    createTemplateItem,
    createFormRow,
    createMethodRow,
    createCopyButton,
    createFormButtons,
    createTemplateCategories,
    createFormWithCollapsibleGroups,
    createMethodExample,
    collapseAllGroups,
    expandAllGroups,
    getTranslationSafe,
    translateSerializationInfoSafe,
  };
}
