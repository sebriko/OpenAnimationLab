// ===== UTILITY FUNCTIONS =====

let svgoOptimize;

async function loadSVGO() {
  if (!svgoOptimize) {
    try {
      const svgo =
        await import("https://cdn.jsdelivr.net/npm/svgo@3.0.2/dist/svgo.browser.js");
      svgoOptimize = svgo.optimize;
    } catch (error) {
      console.warn("Failed to load SVGO:", error);
      svgoOptimize = false;
    }
  }
  return svgoOptimize;
}

const svgoConfig = {
  plugins: [
    "preset-default",
    { name: "removeViewBox", active: false },
    { name: "removeDimensions", active: true },
    { name: "removeXMLNS", active: false },
    { name: "sortAttrs", active: true },
    { name: "removeComments", active: true },
    { name: "removeMetadata", active: true },
    { name: "removeTitle", active: true },
    { name: "removeDesc", active: true },
    { name: "removeUselessDefs", active: true },
    { name: "removeEditorsNSData", active: true },
    { name: "removeEmptyAttrs", active: true },
    { name: "removeHiddenElems", active: true },
    { name: "removeEmptyText", active: true },
    { name: "removeEmptyContainers", active: true },
    { name: "removeUnusedNS", active: true },
    { name: "cleanupIds", active: true },
    { name: "minifyStyles", active: true },
    { name: "convertStyleToAttrs", active: true },
    { name: "convertColors", active: true },
    { name: "convertPathData", active: true },
    { name: "convertTransform", active: true },
    { name: "removeUnknownsAndDefaults", active: true },
    { name: "removeNonInheritableGroupAttrs", active: true },
    { name: "removeUselessStrokeAndFill", active: true },
    { name: "removeUnusedNS", active: true },
    {
      name: "cleanupNumericValues",
      active: true,
      params: { floatPrecision: 2 },
    },
    { name: "moveElemsAttrsToGroup", active: true },
    { name: "moveGroupAttrsToElems", active: true },
    { name: "collapseGroups", active: true },
    { name: "mergePaths", active: true },
  ],
};

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

async function optimizeSVG(svgContent) {
  try {
    const svgoFunction = await loadSVGO();
    if (svgoFunction) {
      const result = svgoFunction(svgContent, svgoConfig);
      return result.data;
    } else {
      console.warn("SVGO not available, returning original SVG");
      return svgContent;
    }
  } catch (error) {
    console.warn("SVG optimization failed:", error);
    return svgContent;
  }
}

function fileToBase64(file, includeDataUrl = false) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (includeDataUrl) {
        resolve(reader.result);
      } else {
        const base64 = reader.result.split(",")[1];
        resolve(base64);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function addDataUrlPrefix(base64String, mimeType = "model/gltf-binary") {
  if (base64String.startsWith("data:")) {
    return base64String;
  }
  return `data:${mimeType};base64,${base64String}`;
}

// Shows which file was chosen next to a file button (c107)
function showChosenFile(container, file) {
  if (!container || !file) return;
  let info = container.querySelector(".chosen-file-info");
  if (!info) {
    info = document.createElement("div");
    info.className = "chosen-file-info";
    container.appendChild(info);
  }
  const kb = Math.max(1, Math.round(file.size / 1024));
  info.textContent =
    getTranslation("file_selected", "Selected:") +
    " " +
    file.name +
    " (" +
    kb +
    " KB)";
  info.title = file.name;
}

// ── Eingebettetes Bild wieder als Datei speichern (4.9.0, Wunsch Sebastian) ──
// Holt den Inhalt eines SVG- oder Bild-Feldes als Liste (meist ein Eintrag).
// 1. Steht im Feld ein vollständiges Literal ("…", '…', `…`), wird es genommen.
// 2. Steht dort ein Variablenname mit vollständigem Literal im Code, ebenso.
// 3. Sonst (Text entsteht erst beim Ausführen, z. B. '<svg …' + b) kommt das
//    Bild aus dem letzten Lauf: alle SimpleSVG/SimplePNG, die in genau dieser
//    Codezeile erzeugt wurden (z. B. zwei Aufrufe derselben Funktion → 2 Dateien).
// Ergebnis: { sources: [...] } oder { reason: "empty" | "run" }
function readEmbeddedFileSources(rawValue, kind, sourceLine) {
  let value = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!value) return { reason: "empty" };

  let expression = value;
  const code = typeof editor !== "undefined" ? editor.getValue() : "";

  if (/^[A-Za-z_$][\w$]*$/.test(value)) {
    const assigned = findEmbeddedVariableExpression(code, value);
    if (assigned !== null) expression = assigned;
  }

  const literal = readCompleteLiteral(expression);
  if (literal !== null) {
    const text = literal.trim();
    return isEmbeddedImageText(text, kind)
      ? { sources: [text] }
      : { reason: "empty" };
  }

  // Das Formular zeigt Literale ohne die äußeren Anführungszeichen. Ein
  // zusammengesetzter Ausdruck ('…' + b + '…') sieht dann aus wie SVG-Text.
  const looksLikeExpression =
    /['"`]\s*\+\s*[\w$('"`]|[\w$)\]]\s*\+\s*['"`]|\$\{/.test(expression);
  if (!looksLikeExpression) {
    // SVG direkt im Feld (wie das Formular es zeigt): \` und \\ zurück
    if (kind === "svg" && /^<svg[\s>]/i.test(expression)) {
      return { sources: [expression.replace(/\\([`\\$])/g, "$1")] };
    }
    if (/^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/=\s]+$/i.test(expression)) {
      return { sources: [expression] };
    }
  }

  const line = findEmbeddedNewLine(code, kind, sourceLine);
  const fromRun = line === null ? [] : embeddedImagesFromLastRun(kind, line);
  return fromRun.length ? { sources: fromRun } : { reason: "run" };
}

function isEmbeddedImageText(text, kind) {
  if (/^data:[\w.+-]+\/[\w.+-]+;base64,/i.test(text)) return true;
  return kind === "svg" && /<svg[\s>]/i.test(text);
}

// Liest ein Zeichenketten-Literal ab Position start ("…", '…' oder `…`).
// Ergebnis { text, end } (end = Index hinter dem schließenden Zeichen) oder null.
function parseEmbeddedStringLiteral(text, start) {
  const quote = text.charAt(start);
  let out = "";
  for (let i = start + 1; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === "\\") {
      const next = text.charAt(i + 1);
      out += next === "n" ? "\n" : next;
      i++;
    } else if (quote === "`" && c === "$" && text.charAt(i + 1) === "{") {
      return null; // Template mit ${…} – erst zur Laufzeit bekannt
    } else if (c === quote) {
      return { text: out, end: i + 1 };
    } else {
      out += c;
    }
  }
  return null;
}

// Nur ein einziges Literal (sonst nichts außer Leerzeichen)? Dann dessen Text.
function readCompleteLiteral(expression) {
  const t = expression.trim();
  const q = t.charAt(0);
  if (q !== '"' && q !== "'" && q !== "`") return null;
  const lit = parseEmbeddedStringLiteral(t, 0);
  return lit && lit.end === t.length ? lit.text : null;
}

// Ausdruck hinter "name =" bis zum Ende der Anweisung (; oder Zeilenende auf
// oberster Klammerebene, Zeichenketten werden übersprungen)
function readEmbeddedExpressionAt(code, pos) {
  let depth = 0;
  for (let i = pos; i < code.length; i++) {
    const c = code.charAt(i);
    if (c === '"' || c === "'" || c === "`") {
      const lit = parseEmbeddedStringLiteral(code, i);
      if (!lit) return code.slice(pos);
      i = lit.end - 1;
    } else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth === 0) return code.slice(pos, i);
      depth--;
    } else if (depth === 0 && (c === ";" || c === "," || c === "\n")) {
      const rest = code.slice(pos, i);
      if (c === "\n" && /[+(,]\s*$/.test(rest)) continue; // Ausdruck geht weiter
      return rest;
    }
  }
  return code.slice(pos);
}

// Sucht "let|const|var name = …" (sonst "name = …") und gibt den Ausdruck zurück
function findEmbeddedVariableExpression(code, name) {
  const patterns = [
    new RegExp("\\b(?:let|const|var)\\s+" + name + "\\s*=\\s*", "g"),
    new RegExp("(?:^|[^.\\w$])" + name + "\\s*=(?!=)\\s*", "g"),
  ];
  for (const re of patterns) {
    const m = re.exec(code);
    if (m) return readEmbeddedExpressionAt(code, m.index + m[0].length).trim();
  }
  return null;
}

// Zeile (1-basiert) mit "new SimpleSVG(" bzw. "new SimplePNG(" an oder über der
// Zeile, in der das Formular geöffnet wurde
function findEmbeddedNewLine(code, kind, sourceLine) {
  const start = parseInt(sourceLine, 10);
  if (isNaN(start)) return null;
  const re = kind === "svg" ? /\bnew\s+SimpleSVG\s*\(/ : /\bnew\s+SimplePNG\s*\(/;
  const lines = code.split("\n");
  for (let i = Math.min(start, lines.length - 1); i >= 0 && i >= start - 30; i--) {
    if (re.test(lines[i])) return i + 1;
  }
  return null;
}

// Merkt sich im Editor (nicht im Export), in welcher Codezeile jedes
// SimpleSVG/SimplePNG entstand und mit welchem Inhalt.
const embeddedImageRuns = { context: null, images: [] };

function embeddedImagesFromLastRun(kind, line) {
  if (embeddedImageRuns.context !== window.__codeErrorContext) return [];
  const found = [];
  for (const img of embeddedImageRuns.images) {
    if (img.kind === kind && img.line === line && !found.includes(img.text)) {
      found.push(img.text);
    }
  }
  return found;
}

(function watchEmbeddedImages() {
  function recordLine() {
    const ctx = window.__codeErrorContext;
    if (!ctx || typeof extractLineFromStack !== "function") return null;
    try {
      return extractLineFromStack(new Error(), ctx.wrapperLineCount, ctx.lineMap);
    } catch (e) {
      return null;
    }
  }
  function wrap(ns, className, kind) {
    if (!ns || typeof ns[className] !== "function" || ns[className].__oalWatched) {
      return;
    }
    const original = ns[className];
    ns[className] = new Proxy(original, {
      construct(target, args, newTarget) {
        const instance = Reflect.construct(
          target,
          args,
          newTarget === ns[className] ? target : newTarget,
        );
        try {
          const text = args[0];
          if (typeof text === "string" && isEmbeddedImageText(text.trim(), kind)) {
            if (embeddedImageRuns.context !== window.__codeErrorContext) {
              embeddedImageRuns.context = window.__codeErrorContext;
              embeddedImageRuns.images = [];
            }
            const line = recordLine();
            if (line !== null) {
              embeddedImageRuns.images.push({ kind, line, text: text.trim() });
            }
          }
        } catch (e) {
          // Merken ist nur eine Hilfe – nie die Animation stören
        }
        return instance;
      },
      get(target, prop, receiver) {
        if (prop === "__oalWatched") return true;
        return Reflect.get(target, prop, receiver);
      },
    });
  }
  for (const ns of [
    typeof SvgJSEdu !== "undefined" ? SvgJSEdu : null,
    typeof PixiJSEdu !== "undefined" ? PixiJSEdu : null,
  ]) {
    wrap(ns, "SimpleSVG", "svg");
    wrap(ns, "SimplePNG", "png");
  }
})();

// Baut Dateiinhalt und Dateiendung; null, wenn nichts zu speichern ist
function buildEmbeddedFile(source) {
  if (!source) return null;
  const m = source.match(/^data:([\w.+-]+\/[\w.+-]+);base64,(.*)$/is);
  if (m) {
    const mime = m[1].toLowerCase();
    const binary = atob(m[2].replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const extensions = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/gif": "gif",
      "image/webp": "webp",
      "image/bmp": "bmp",
      "image/svg+xml": "svg",
    };
    return {
      blob: new Blob([bytes], { type: mime }),
      extension: extensions[mime] || mime.split("/")[1].replace(/[^\w]/g, ""),
    };
  }
  let svg = source;
  if (!/xmlns\s*=/.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (/\bxlink:/.test(svg) && !/xmlns:xlink/.test(svg)) {
    svg = svg.replace(
      /<svg\b/i,
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink"',
    );
  }
  return {
    blob: new Blob([svg], { type: "image/svg+xml" }),
    extension: "svg",
  };
}

// Knopf „Als Datei speichern“ neben „… auswählen“
function addSaveEmbeddedFileButton(inputRow, container, input, kind) {
  const saveButton = UIComponents.createButton(
    getTranslation("save_as_file", "Save as file"),
  );
  saveButton.title = getTranslation(
    kind === "svg" ? "save_svg_file_hint" : "save_image_file_hint",
    "",
  );
  inputRow.appendChild(saveButton);

  saveButton.addEventListener("click", (event) => {
    event.preventDefault();
    let info = container.querySelector(".chosen-file-info");
    if (!info) {
      info = document.createElement("div");
      info.className = "chosen-file-info";
      container.appendChild(info);
    }

    const form = document.querySelector("form");
    const result = readEmbeddedFileSources(
      input.value,
      kind,
      form ? form.dataset.sourceLine : null,
    );
    const files = (result.sources || [])
      .map((source) => buildEmbeddedFile(source))
      .filter(Boolean);
    if (!files.length) {
      info.textContent =
        result.reason === "run"
          ? getTranslation(
              "save_needs_run",
              "This image is only built when the code runs – click ▶ first.",
            )
          : getTranslation("nothing_to_save", "No image in this field yet.");
      return;
    }

    const objectName =
      (form && form.dataset.variableName) ||
      (kind === "svg" ? "graphic" : "image");
    const names = [];
    files.forEach((file, i) => {
      const fileName =
        objectName +
        (files.length > 1 ? "-" + (i + 1) : "") +
        "." +
        file.extension;
      names.push(fileName);
      setTimeout(() => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file.blob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      }, i * 400);
    });

    const kb = Math.max(
      1,
      Math.round(files.reduce((sum, f) => sum + f.blob.size, 0) / 1024),
    );
    info.textContent =
      getTranslation("file_saved", "Saved:") +
      " " +
      names.join(", ") +
      " (" +
      kb +
      " KB)";
    info.title = names.join("\n");
  });

  return saveButton;
}

// MP3 erkennen (SimpleMP3, E-012). Windows meldet teils "audio/mp3".
function isAudioFile(file) {
  const audioTypes = ["audio/mpeg", "audio/mp3", "audio/mpeg3", "audio/x-mpeg-3"];
  return (
    audioTypes.includes(file.type) || /\.mp3$/i.test(file.name || "")
  );
}

// Hinweis unter der Dateiwahl, wenn die MP3 groß ist (SimpleMP3, E-012)
const MP3_LARGE_FILE_KB = 300;
function showMp3SizeHint(container, file) {
  if (!container || !file) return;
  let hint = container.querySelector(".mp3-size-hint");
  const kb = Math.round(file.size / 1024);
  if (kb <= MP3_LARGE_FILE_KB) {
    if (hint) hint.remove();
    return;
  }
  if (!hint) {
    hint = document.createElement("div");
    hint.className = "chosen-file-info mp3-size-hint";
    container.appendChild(hint);
  }
  hint.textContent = getTranslation("mp3_large_hint").replace(
    "{kb}",
    String(MP3_LARGE_FILE_KB),
  );
}

function isImageFile(file) {
  const imageTypes = [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/gif",
    "image/webp",
  ];
  return (
    imageTypes.includes(file.type) ||
    file.name.toLowerCase().match(/\.(png|jpg|jpeg|gif|webp)$/)
  );
}

function getTranslation(key, lang = null) {
  if (window.i18n) {
    if (lang) {
      const translations = window.i18n.translations[lang];
      return translations && translations[key] ? translations[key] : key;
    }
    return window.i18n.translate(key, key);
  }
  return key;
}

function translateSerializationInfo(infoObject) {
  if (!infoObject || !window.i18n) return infoObject;

  if (typeof infoObject === "object" && !Array.isArray(infoObject)) {
    const currentLanguage = window.i18n.currentLanguage || "en";
    return infoObject[currentLanguage] || infoObject.en || infoObject;
  }

  if (typeof infoObject === "string") {
    return window.i18n.translate(infoObject, infoObject);
  }

  return infoObject;
}

function getLocalizedName(nameObject) {
  if (!nameObject) return "";

  if (
    typeof nameObject === "object" &&
    !Array.isArray(nameObject) &&
    window.i18n
  ) {
    const currentLanguage = window.i18n.currentLanguage || "en";
    return nameObject[currentLanguage] || nameObject.en || nameObject;
  }

  if (typeof nameObject === "string") {
    return nameObject;
  }

  return nameObject;
}

function getLocalizedExample(exampleObject) {
  if (!exampleObject) return "";

  if (
    typeof exampleObject === "object" &&
    !Array.isArray(exampleObject) &&
    window.i18n
  ) {
    const currentLanguage = window.i18n.currentLanguage || "en";
    return exampleObject[currentLanguage] || exampleObject.en || exampleObject;
  }

  if (typeof exampleObject === "string") {
    return exampleObject;
  }

  return exampleObject;
}

function isJavaScriptExpression(value) {
  if (typeof value !== "string") return false;

  const trimmed = value.trim();

  if (
    trimmed === "true" ||
    trimmed === "false" ||
    trimmed === "null" ||
    trimmed === "undefined"
  ) {
    return false;
  }

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return false;
  }

  if (/^0x[0-9A-Fa-f]+$/i.test(trimmed)) {
    return false;
  }

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith("`") && trimmed.endsWith("`"))
  ) {
    return false;
  }

  if (
    (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}"))
  ) {
    return false;
  }

  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(trimmed)) {
    return true;
  }

  if (
    /^[a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*|\[[^\]]+\])+$/.test(
      trimmed,
    )
  ) {
    return true;
  }

  if (/\(.*\)/.test(trimmed)) {
    return true;
  }

  if (/[+\-*/%]/.test(trimmed)) {
    return true;
  }

  if (/[&|!]/.test(trimmed)) {
    return true;
  }

  if (/[<>=]/.test(trimmed)) {
    return true;
  }

  if (/\?.*:/.test(trimmed)) {
    return true;
  }

  if (/^new\s+/.test(trimmed)) {
    return true;
  }

  return false;
}

function isVariableName(value) {
  if (typeof value !== "string") return false;
  return (
    /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(value) &&
    !["true", "false", "null", "undefined"].includes(value)
  );
}

function inferDataTypeFromName(paramName) {
  // Model3D: Szenen-Adresse mit Knopf zum 3D-Editor (4.5.0)
  if (paramName === "url") {
    return "scene3d";
  }

  if (paramName.includes("points") || paramName.includes("vertices")) {
    return "matrix";
  }

  if (
    paramName === "values" ||
    paramName.includes("values") ||
    paramName.includes("options")
  ) {
    return "array";
  }

  if (paramName === "svgString" || paramName.includes("svg")) {
    return "svg";
  }

  if (paramName === "x3dString" || paramName.includes("x3d")) {
    return "x3d";
  }

  if (paramName === "glbContent" || paramName.includes("glbContent")) {
    return "glb";
  }

  if (paramName === "mp3Content" || paramName.includes("mp3Content")) {
    return "mp3";
  }

  if (
    paramName === "pngContent" ||
    paramName.includes("pngContent") ||
    paramName === "imageContent" ||
    paramName.includes("imageContent") ||
    (paramName.includes("image") && paramName.includes("Content"))
  ) {
    return "png";
  }

  if (paramName.includes("color") || paramName.includes("Color")) {
    return "color";
  }

  // String-Erkennung VOR Number-Erkennung, damit Parameternamen wie "text"
  // oder "textAlign" nicht fälschlich als Zahl erkannt werden (z.B. weil
  // "text" den Buchstaben "x" enthält).
  if (
    paramName.includes("text") ||
    paramName.includes("font") ||
    paramName.includes("name") ||
    paramName.includes("url")
  ) {
    return "string";
  }

  // Koordinatenparameter: Nur echte Koordinatennamen matchen, nicht jedes
  // Wort das zufällig "x" oder "y" enthält. Erkannt werden z.B.:
  //   "x", "y", "x1", "y2", "startX", "endY", "cx", "dy"
  // Nicht erkannt (korrekt): "text", "textAlign", "proxy", "display"
  if (
    /^[xy]\d*$/.test(paramName) ||
    /[XY]\d*$/.test(paramName) ||
    paramName.includes("rotation") ||
    paramName.includes("base") ||
    paramName.includes("height") ||
    paramName.includes("width") ||
    paramName.includes("radius") ||
    paramName.includes("fontSize") ||
    paramName.includes("size") ||
    paramName.includes("thickness") ||
    paramName.includes("scale")
  ) {
    return "number";
  }

  return "string";
}

function formatLabel(key) {
  return key;
}

function tryParseSpecialValue(value) {
  if (!value || typeof value !== "string") return value;

  const trimmed = value.trim();
  if (trimmed === "") return "";
  if (/^0x[0-9A-Fa-f]+$/i.test(trimmed)) return trimmed;

  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      console.warn("JSON-Parse-Fehler:", e);
      return value;
    }
  }

  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;

  if (!isNaN(trimmed) && !isNaN(parseFloat(trimmed)) && !/^0x/i.test(trimmed)) {
    return parseFloat(trimmed);
  }

  return value;
}

function parseConstructorArgs(argsString) {
  if (!argsString.trim()) return [];

  const result = [];
  let current = "";
  let inString = false;
  let stringChar = "";
  let inObject = 0;
  let inArray = 0;
  let inParen = 0;
  let inTemplate = false;

  for (let i = 0; i < argsString.length; i++) {
    const char = argsString[i];

    if (char === "`") {
      inTemplate = !inTemplate;
      current += char;
      continue;
    }

    if (
      !inTemplate &&
      (char === '"' || char === "'") &&
      (i === 0 || argsString[i - 1] !== "\\")
    ) {
      if (!inString) {
        inString = true;
        stringChar = char;
      } else if (char === stringChar) {
        inString = false;
      }
      current += char;
      continue;
    }

    if (!inString && !inTemplate) {
      if (char === "{") inObject++;
      if (char === "}") inObject--;
      if (char === "[") inArray++;
      if (char === "]") inArray--;
      if (char === "(") inParen++;
      if (char === ")") inParen--;
    }

    if (
      char === "," &&
      !inString &&
      !inTemplate &&
      inObject === 0 &&
      inArray === 0 &&
      inParen === 0
    ) {
      const trimmed = current.trim();
      result.push({
        value: evaluateArgValue(trimmed),
        raw: trimmed,
        isExpression: isJavaScriptExpression(trimmed),
      });
      current = "";
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    const trimmed = current.trim();
    result.push({
      value: evaluateArgValue(trimmed),
      raw: trimmed,
      isExpression: isJavaScriptExpression(trimmed),
    });
  }

  return result;
}

function evaluateArgValue(value) {
  if (isJavaScriptExpression(value)) {
    return value;
  }

  if (value === "null") return null;
  if (value === "undefined") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;

  if (/^-?\d+(\.\d+)?$/.test(value)) return parseFloat(value);

  if (/^0x[0-9A-Fa-f]+$/i.test(value)) return value;

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.substring(1, value.length - 1);
  }

  if (value.startsWith("`") && value.endsWith("`")) {
    return value.substring(1, value.length - 1);
  }

  if (
    (value.startsWith("[") && value.endsWith("]")) ||
    (value.startsWith("{") && value.endsWith("}"))
  ) {
    try {
      return JSON.parse(value);
    } catch (e) {
      return value;
    }
  }

  return value;
}

function processConstructorArgs(
  className,
  constructorArgs,
  serializationMap,
  variableName,
) {
  const args = parseConstructorArgs(constructorArgs);
  // Model3D ohne Adresse (Blanko-Szene, 4.5.2): new Model3D(1280, 720)
  if (
    className === "Model3D" &&
    args.length > 0 &&
    args.length < 3 &&
    !/^["'`]/.test(String(args[0].raw != null ? args[0].raw : args[0].value).trim())
  ) {
    args.unshift({ value: "", raw: '""', isExpression: false });
  }
  const resultJson = { constructor: {} };
  const constructorParams = Object.keys(serializationMap.constructor);

  constructorParams.forEach((paramKey, index) => {
    let paramName, paramInfo;

    if (typeof serializationMap.constructor[paramKey] === "object") {
      paramName = getLocalizedName(serializationMap.constructor[paramKey].name);
      paramInfo = serializationMap.constructor[paramKey].info;
    } else {
      paramName = serializationMap.constructor[paramKey];
      paramInfo = "";
    }

    const cleanParamName = paramName.startsWith("_")
      ? paramName.substring(1)
      : paramName;
    const arg = args[index] || { value: null, raw: null, isExpression: false };

    resultJson.constructor[cleanParamName] = {
      value: arg.isExpression ? arg.raw : arg.value,
      info: paramInfo,
      isExpression: arg.isExpression,
    };
  });

  return resultJson;
}

function formatConstructorArgument(key, val, isExpression = false) {
  if (val === null || val === undefined) {
    return "null";
  }

  if (isExpression) {
    return val;
  }

  const dataType = inferDataTypeFromName(key);

  switch (dataType) {
    case "svg":
      if (typeof val === "string") {
        let cleanedSvg = val.trim();

        if (
          (cleanedSvg.startsWith("`") && cleanedSvg.endsWith("`")) ||
          (cleanedSvg.startsWith('"') && cleanedSvg.endsWith('"')) ||
          (cleanedSvg.startsWith("'") && cleanedSvg.endsWith("'"))
        ) {
          cleanedSvg = cleanedSvg.substring(1, cleanedSvg.length - 1);
        }

        cleanedSvg = cleanedSvg.replace(/`/g, "\\`");

        return `\`${cleanedSvg}\``;
      } else {
        return `\`${String(val).replace(/`/g, "\\`")}\``;
      }

    case "x3d":
      if (typeof val === "string") {
        let cleanedX3d = val.trim();

        if (
          (cleanedX3d.startsWith("`") && cleanedX3d.endsWith("`")) ||
          (cleanedX3d.startsWith('"') && cleanedX3d.endsWith('"')) ||
          (cleanedX3d.startsWith("'") && cleanedX3d.endsWith("'"))
        ) {
          cleanedX3d = cleanedX3d.substring(1, cleanedX3d.length - 1);
        }

        cleanedX3d = cleanedX3d.replace(/`/g, "\\`");

        return `\`${cleanedX3d}\``;
      } else {
        return `\`${String(val).replace(/`/g, "\\`")}\``;
      }

    case "glb":
      if (typeof val === "string") {
        return `"${val.replace(/"/g, '\\"')}"`;
      } else {
        return `"${String(val).replace(/"/g, '\\"')}"`;
      }

    case "png":
      if (typeof val === "string") {
        return `"${val.replace(/"/g, '\\"')}"`;
      } else {
        return `"${String(val).replace(/"/g, '\\"')}"`;
      }

    case "mp3":
      if (typeof val === "string") {
        return `"${val.replace(/"/g, '\\"')}"`;
      } else {
        return `"${String(val).replace(/"/g, '\\"')}"`;
      }

    case "color":
      return String(val);

    case "matrix":
    case "array":
      if (Array.isArray(val)) {
        return JSON.stringify(val);
      } else if (typeof val === "string" && val.trim().startsWith("[")) {
        return val;
      } else {
        return JSON.stringify(val);
      }

    case "number":
      return Number(val);

    default:
      if (typeof val === "string") {
        if (val === "true" || val === "false") {
          return val;
        } else if (val.trim().startsWith("[") && val.trim().endsWith("]")) {
          return val;
        } else {
          return `"${val.replace(/"/g, '\\"')}"`;
        }
      } else if (typeof val === "boolean") {
        return val.toString();
      } else if (Array.isArray(val)) {
        return JSON.stringify(val);
      } else {
        return val;
      }
  }
}

function updateConstructorLine(jsonInput) {
  const cursor = editor.getCursor();
  const scrollInfo = editor.getScrollInfo();
  const currentLine = editor.getLine(cursor.line);

  const fullStatementRegex =
    /^(\s*)(?:(let|const|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*)?new\s+([A-Za-z0-9_]+)\s*\(/;
  const match = currentLine.match(fullStatementRegex);

  if (!match) {
    console.warn("Kein new-Statement in der aktuellen Zeile gefunden.");
    return;
  }

  const indentation = match[1] || "";
  const varKeyword = match[2] || "";
  const varName = match[3] || "";
  const className = match[4];

  const constructorArgs = [];
  const json =
    typeof jsonInput === "string" ? JSON.parse(jsonInput) : jsonInput;

  if (json.constructor) {
    for (const key of Object.keys(json.constructor)) {
      let val,
        isExpression = false;

      if (
        typeof json.constructor[key] === "object" &&
        json.constructor[key].value !== undefined
      ) {
        val = json.constructor[key].value;
        isExpression = json.constructor[key].isExpression || false;
      } else {
        val = json.constructor[key];
      }

      const formattedArg = formatConstructorArgument(key, val, isExpression);
      constructorArgs.push(formattedArg);
    }
  }

  // Trim trailing empty/null arguments so the generated call stays minimal.
  let lastNonEmptyIndex = -1;
  for (let i = constructorArgs.length - 1; i >= 0; i--) {
    const argStr = String(constructorArgs[i]).trim();
    if (
      argStr !== '""' &&
      argStr !== "''" &&
      argStr !== "" &&
      argStr !== "undefined" &&
      argStr !== "null"
    ) {
      lastNonEmptyIndex = i;
      break;
    }
  }

  const filteredArgs =
    lastNonEmptyIndex >= 0
      ? constructorArgs.slice(0, lastNonEmptyIndex + 1)
      : [];

  let newConstructor;
  if (varKeyword && varName) {
    newConstructor = `${varKeyword} ${varName} = new ${className}(${filteredArgs.join(", ")});`;
  } else {
    newConstructor = `new ${className}(${filteredArgs.join(", ")});`;
  }

  const allContent = editor.getValue();
  const lines = allContent.split("\n");

  let startLine = cursor.line;
  let endLine = cursor.line;

  let constructorContent = "";
  let openParens = 0;
  let foundStart = false;

  for (let i = startLine; i < lines.length; i++) {
    const line = lines[i];

    if (!foundStart && line.includes("new " + className)) {
      foundStart = true;
      startLine = i;
    }

    if (foundStart) {
      constructorContent += line;

      openParens += countParensDelta(line);

      endLine = i;

      if (openParens === 0 && line.includes(";")) {
        break;
      }

      if (i < lines.length - 1) {
        constructorContent += "\n";
      }
    }
  }

  if (foundStart) {
    const finalConstructor = indentation + newConstructor;

    const newLines = [...lines];
    newLines.splice(startLine, endLine - startLine + 1, finalConstructor);

    const newContent = newLines.join("\n");

    if (newContent !== allContent) {
      editor.operation(() => {
        editor.setValue(newContent);
        editor.setCursor(startLine, finalConstructor.length);
        editor.scrollTo(scrollInfo.left, scrollInfo.top);
      });
    }
  }
}

// ===== Feste Werte in Zeilen unter dem Konstruktor (v5.0.0) =====
// Das Zeichenwerkzeug schreibt z. B. „kreis1.x = 500;“ und „kreis1.setBorder(0x444444, 2);“.
// Solche Zeilen mit festen Werten (Zahl, 0x-Farbe, true/false, Text) zeigt das
// Formular unter den Konstruktor-Parametern zum Ändern an. Nur Zeilen ohne Einrückung
// (oberste Ebene); gilt ein Wert mehrfach, die letzte. Berechnete Werte bleiben im Code.
const CODE_LINE_LITERAL = String.raw`0x[0-9a-fA-F]+|-?\d+(?:\.\d+)?|true|false|"[^"\\\n]*"|'[^'\\\n]*'`;

function findLiteralCodeLines(code, name, setterKeys, methodKeys) {
  if (!name || !/^[A-Za-z_$][\w$]*$/.test(name)) return [];
  const L = CODE_LINE_LITERAL;
  const esc = name.replace(/\$/g, "\\$");
  const propRe = new RegExp("^" + esc + "\\.(\\w+)\\s*=\\s*(" + L + ")\\s*;?\\s*(//.*)?$");
  const methRe = new RegExp("^" + esc + "\\.(set\\w*)\\(\\s*((?:" + L + ")(?:\\s*,\\s*(?:" + L + "))*)\\s*\\)\\s*;?\\s*(//.*)?$");
  const found = new Map();
  code.split("\n").forEach((text, line) => {
    const t = text.replace(/\r$/, "");
    let m = t.match(propRe);
    if (m && setterKeys.includes(m[1])) {
      found.set("p:" + m[1], { line, text: t, kind: "prop", key: m[1], args: [m[2]], comment: m[3] || "" });
      return;
    }
    m = t.match(methRe);
    if (m && methodKeys.includes(m[1])) {
      const args = m[2].match(new RegExp(L, "g")) || [];
      found.set("m:" + m[1], { line, text: t, kind: "method", key: m[1], args, comment: m[3] || "" });
    }
  });
  return [...found.values()].sort((a, b) => a.line - b.line);
}

function buildLiteralCodeLine(name, entry, values) {
  const comment = entry.comment ? " " + entry.comment : "";
  if (entry.kind === "prop") return `${name}.${entry.key} = ${values[0]};${comment}`;
  return `${name}.${entry.key}(${values.join(", ")});${comment}`;
}

// ===== MAIN FORM CLASS =====

class ParameterForm {
  constructor(jsonData, variableName = "") {
    this.data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
    this.variableName = variableName;
    this.formElement = document.querySelector("form");
    this.scrollInfo = editor.getScrollInfo();
    if (this.formElement) {
      this.formElement.dataset.variableName = this.variableName || "";
      this.formElement.dataset.sourceLine = String(editor.getCursor().line);
    }

      this.container = null;
    this.groups = new Map();
  }

  render() {
    this.formElement.style.display = "flex";
    this.formElement.style.flexDirection = "column";
    this.formElement.style.height = "100%";
    this.formElement.style.overflow = "hidden"; // nur .form-container scrollt (5.2.1)

    editor.getWrapperElement().style.display = "none";

    tabObjects[currentTabName] = {
      formOpen: true,
      formData: this.data,
      scrollInfo: this.scrollInfo,
    };

    tabContents[currentTabName] = editor.getValue();

    this.formElement.innerHTML = "";
    this.container = this._createFormContainer();

    this._addParameterGroup(this.data.constructor || {}, "parameters", "form");
    this._addParameterGroup(
      this.data.setter || {},
      "additional",
      "form",
      this.variableName,
    );
    this._addParameterGroup(
      this.data.methods || {},
      "methods",
      "method",
      this.variableName,
    );

    this.formElement.appendChild(this.container);
    this.formElement.addEventListener("submit", (e) =>
      this._handleFormSubmit(e),
    );

    resizeEditor();
  }

  close(save = false) {
    editor.getWrapperElement().style.display = "block";
    this.formElement.style.display = "none";

    if (!save) {
      editor.setValue(tabContents[currentTabName]);
    }

    const savedScrollInfo = tabObjects[currentTabName]?.scrollInfo;
    if (savedScrollInfo) {
      setTimeout(() => {
        editor.scrollTo(savedScrollInfo.left, savedScrollInfo.top);
      }, 10);
    }

    tabObjects[currentTabName].formOpen = false;
  }

  save() {
    const newData = this._generateJSONFromForm();
    this._applyCodeLineEdits(); // vor dem Konstruktor: ändert keine Zeilenzahl
    updateConstructorLine(newData);

    editor.getWrapperElement().style.display = "block";
    setTimeout(() => editor.refresh(), 1);

    this.formElement.style.display = "none";

    const savedScrollInfo = tabObjects[currentTabName]?.scrollInfo;
    if (savedScrollInfo) {
      setTimeout(() => {
        editor.scrollTo(savedScrollInfo.left, savedScrollInfo.top);
      }, 10);
    }

    tabObjects[currentTabName] = {
      formOpen: false,
      formData: newData,
    };

    tabContents[currentTabName] = editor.getValue();
    code = tabContents[currentTabName];

    if (typeof runCode === "function") {
      runCode();
    }
  }

  openSection(sectionTitle) {
    if (!this.container) {
      console.warn("Container not initialized yet in openSection");
      return;
    }

    const allGroups = this.container.querySelectorAll(".parameter-group");
    let targetGroup = null;

    allGroups.forEach((group) => {
      const header = group.querySelector(".group-header h3");
      if (header && header.textContent === sectionTitle) {
        targetGroup = group;
      }
    });

    if (!targetGroup) return;

    allGroups.forEach((group) => {
      const fieldsContainer = group.querySelector(".group-fields");
      const toggleIcon = group.querySelector(".group-header-icon");

      if (fieldsContainer && toggleIcon) {
        fieldsContainer.classList.add("collapsed");
        toggleIcon.classList.add("collapsed");
      }
    });

    const targetFields = targetGroup.querySelector(".group-fields");
    const targetIcon = targetGroup.querySelector(".group-header-icon");

    if (targetFields && targetIcon) {
      targetFields.classList.remove("collapsed");
      targetIcon.classList.remove("collapsed");
    }
  }

  _createFormContainer() {
    const container = document.createElement("div");
    container.className = "form-container";

    // Clearly labelled way back to the code (c107): the form replaces the
    // code editor, a small unlabelled "×" was easy to miss.
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "form-back-button";
    closeButton.setAttribute("data-i18n", "back_to_code");
    closeButton.setAttribute("data-i18n-title", "back_to_code_hint");
    closeButton.textContent = getTranslation("back_to_code", "Back to code");
    closeButton.title = getTranslation(
      "back_to_code_hint",
      "Close the form without applying changes and return to the code",
    );
    closeButton.onclick = () => this.close(false);

    container.appendChild(closeButton);
    return container;
  }

  _addParameterGroup(params, groupTitle, type = "form", variableName = "") {
    if (Object.keys(params).length === 0) return;

    const groupContainer = document.createElement("div");
    groupContainer.className = "parameter-group";

    const translatedTitle = getTranslation(groupTitle);

    const { headerContainer, fieldsContainer } =
      this._createGroupHeader(translatedTitle);

    Object.entries(params).forEach(([key, value]) => {
      const rowContainer = document.createElement("div");
      rowContainer.className = "row-container";

      if (type === "form" && groupTitle === "parameters") {
        const fieldBuilder = new FormFieldBuilder(key, value, "constructor");
        const { labelColumn, inputColumn } = fieldBuilder.build();
        rowContainer.appendChild(labelColumn);
        rowContainer.appendChild(inputColumn);
      } else if (type === "form" && groupTitle === "additional") {
        this._createSetterRow(rowContainer, key, value, variableName);
      } else if (type === "method") {
        this._createMethodRow(rowContainer, key, value, variableName);
      }

      fieldsContainer.appendChild(rowContainer);
    });

    if (groupTitle === "parameters") {
      this._addCodeLineRows(fieldsContainer);
      this._addFormButtons(fieldsContainer);
    }

    groupContainer.appendChild(headerContainer);
    groupContainer.appendChild(fieldsContainer);
    this.container.appendChild(groupContainer);

    this.groups.set(translatedTitle, groupContainer);
  }

  _createGroupHeader(groupTitle) {
    const headerContainer = document.createElement("div");
    headerContainer.className = "group-header";

    const toggleIcon = document.createElement("span");
    toggleIcon.innerHTML = "▼";
    toggleIcon.className = "group-header-icon";

    const headerTitle = document.createElement("h3");
    headerTitle.textContent = groupTitle;
    headerTitle.style.margin = "0";

    headerContainer.appendChild(toggleIcon);
    headerContainer.appendChild(headerTitle);

    const fieldsContainer = document.createElement("div");
    fieldsContainer.className = "group-fields";

    fieldsContainer.classList.add("collapsed");
    toggleIcon.classList.add("collapsed");

    headerContainer.addEventListener("click", () => {
      const isCurrentlyCollapsed =
        fieldsContainer.classList.contains("collapsed");

      const allGroupsInForm =
        headerContainer
          .closest(".form-container")
          ?.querySelectorAll(".parameter-group") || [];
      allGroupsInForm.forEach((group) => {
        const otherFieldsContainer = group.querySelector(".group-fields");
        const otherToggleIcon = group.querySelector(".group-header-icon");

        if (
          otherFieldsContainer &&
          otherToggleIcon &&
          otherFieldsContainer !== fieldsContainer
        ) {
          otherFieldsContainer.classList.add("collapsed");
          otherToggleIcon.classList.add("collapsed");
        }
      });

      if (isCurrentlyCollapsed) {
        fieldsContainer.classList.remove("collapsed");
        toggleIcon.classList.remove("collapsed");
      } else {
        fieldsContainer.classList.add("collapsed");
        toggleIcon.classList.add("collapsed");
      }
    });

    return { headerContainer, fieldsContainer };
  }

  _createSetterRow(rowContainer, key, value, variableName) {
    const labelColumn = document.createElement("div");
    labelColumn.className = "label-column";

    const label = document.createElement("label");
    let labelText =
      value && typeof value === "object" && value.name
        ? getLocalizedName(value.name)
        : key;
    label.textContent = formatLabel(labelText);
    labelColumn.appendChild(label);

    if (value && typeof value === "object" && value.info) {
      const infoText = this._createInfoElement(
        translateSerializationInfo(value.info),
      );
      labelColumn.appendChild(infoText);
    }

    const methodExample = this._createMethodExample(key, value, variableName);
    const copyButton = UIComponents.createCopyButton(methodExample.textContent);

    rowContainer.appendChild(labelColumn);
    rowContainer.appendChild(methodExample);
    rowContainer.appendChild(copyButton);
  }

  _createMethodRow(rowContainer, key, value, variableName) {
    const labelColumn = document.createElement("div");
    labelColumn.className = "label-column";

    const label = document.createElement("label");
    label.textContent = key;
    labelColumn.appendChild(label);

    if (value && typeof value === "object" && value.info) {
      const infoText = this._createInfoElement(
        translateSerializationInfo(value.info),
      );
      labelColumn.appendChild(infoText);
    }

    const methodExample = this._createMethodExample(
      key,
      value,
      variableName,
      true,
    );

    const originalText =
      methodExample.getAttribute("data-original-text") ||
      methodExample.textContent;
    const copyButton = UIComponents.createCopyButton(originalText);

    rowContainer.appendChild(labelColumn);
    rowContainer.appendChild(methodExample);
    rowContainer.appendChild(copyButton);
  }

  _createInfoElement(info) {
    const infoText = document.createElement("div");
    infoText.className = "info-text";
    infoText.textContent = info;
    return infoText;
  }

  _createMethodExample(key, value, variableName, isMethod = false) {
    const methodExample = document.createElement("div");
    methodExample.className = "method-example";

    let exampleText = "";
    if (value && typeof value === "object" && value.example) {
      const localizedExample = getLocalizedExample(value.example);
      exampleText = variableName
        ? `${variableName}.${localizedExample}`
        : localizedExample;
    } else if (isMethod) {
      exampleText = variableName ? `${variableName}.${value}` : value;
    } else {
      const localizedName =
        value && value.name ? getLocalizedName(value.name) : key;
      exampleText = variableName
        ? `${variableName}.${localizedName}(value)`
        : `${localizedName}(value)`;
    }

    methodExample.setAttribute("data-original-text", exampleText);

    if (exampleText.includes("\n")) {
      methodExample.innerHTML = exampleText
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br>");
    } else {
      methodExample.textContent = exampleText;
    }

    return methodExample;
  }

  // Feste Werte aus Zeilen wie „name.x = 500;“ (v5.0.0)
  _addCodeLineRows(fieldsContainer) {
    this.codeLines = [];
    if (!this.variableName) return;
    const setterKeys = Object.keys(this.data.setter || {});
    const methodKeys = Object.keys(this.data.methods || {});
    const entries = findLiteralCodeLines(editor.getValue(), this.variableName, setterKeys, methodKeys);
    if (!entries.length) return;
    this.codeLines = entries;

    const head = document.createElement("div");
    head.className = "row-container code-lines-head";
    const headLabel = document.createElement("div");
    headLabel.className = "label-column";
    const h = document.createElement("label");
    h.textContent = getTranslation("form_code_lines");
    headLabel.appendChild(h);
    const hint = this._createInfoElement(getTranslation("form_code_lines_hint"));
    headLabel.appendChild(hint);
    head.appendChild(headLabel);
    fieldsContainer.appendChild(head);

    entries.forEach((entry, i) => {
      const row = document.createElement("div");
      row.className = "row-container code-line-row";
      const labelColumn = document.createElement("div");
      labelColumn.className = "label-column";
      const label = document.createElement("label");
      label.textContent = entry.kind === "prop" ? entry.key : entry.key + "(…)";
      labelColumn.appendChild(label);
      const map = entry.kind === "prop" ? this.data.setter : this.data.methods;
      const meta = map && map[entry.key];
      if (meta && typeof meta === "object" && meta.info) {
        labelColumn.appendChild(this._createInfoElement(translateSerializationInfo(meta.info)));
      }
      const inputColumn = document.createElement("div");
      inputColumn.className = "input-column code-line-inputs";
      entry.args.forEach((arg, j) => {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "form-input code-line-input";
        input.dataset.group = "codeline";
        input.dataset.entry = String(i);
        input.dataset.arg = String(j);
        input.value = arg;
        inputColumn.appendChild(input);
        if (/^0x[0-9a-fA-F]{6}$/.test(arg)) {
          const color = document.createElement("input");
          color.type = "color";
          color.className = "code-line-color";
          color.value = "#" + arg.slice(2).toLowerCase();
          color.addEventListener("input", () => {
            input.value = "0x" + color.value.slice(1).toUpperCase();
          });
          input.addEventListener("input", () => {
            if (/^0x[0-9a-fA-F]{6}$/.test(input.value.trim())) color.value = "#" + input.value.trim().slice(2).toLowerCase();
          });
          inputColumn.appendChild(color);
        }
      });
      row.appendChild(labelColumn);
      row.appendChild(inputColumn);
      fieldsContainer.appendChild(row);
    });
  }

  _applyCodeLineEdits() {
    if (!this.codeLines || !this.codeLines.length || !this.formElement) return;
    this.codeLines.forEach((entry, i) => {
      const inputs = this.formElement.querySelectorAll(`.code-line-input[data-entry="${i}"]`);
      const values = entry.args.map((arg, j) => {
        const input = [...inputs].find((x) => x.dataset.arg === String(j));
        const v = input ? input.value.trim() : "";
        return v === "" ? arg : v;
      });
      if (values.every((v, j) => v === entry.args[j])) return;
      const current = editor.getLine(entry.line);
      if (current === undefined || current.replace(/\r$/, "") !== entry.text) return; // Code hat sich geändert
      const text = buildLiteralCodeLine(this.variableName, entry, values);
      editor.replaceRange(text, { line: entry.line, ch: 0 }, { line: entry.line, ch: current.length });
    });
  }

  _addFormButtons(fieldsContainer) {
    const buttonsRow = document.createElement("div");
    buttonsRow.className = "buttons-row";

    const cancelButton = UIComponents.createButton(getTranslation("cancel"));
    cancelButton.onclick = () => this.close(false);

    const saveButton = UIComponents.createButton(getTranslation("ok"));
    saveButton.onclick = () => this.save();

    buttonsRow.appendChild(cancelButton);
    buttonsRow.appendChild(saveButton);

    const emptyColumn = document.createElement("div");
    emptyColumn.className = "label-column";

    const buttonsColumn = document.createElement("div");
    buttonsColumn.className = "flex-column-gap";
    buttonsColumn.appendChild(buttonsRow);

    const buttonsContainer = document.createElement("div");
    buttonsContainer.className = "row-container";
    buttonsContainer.appendChild(emptyColumn);
    buttonsContainer.appendChild(buttonsColumn);

    fieldsContainer.appendChild(buttonsContainer);
  }

  _generateJSONFromForm() {
    const inputs = document.querySelectorAll(".form-input");
    const constructorData = {};

    const originalData = tabObjects[currentTabName]?.formData || {};
    const setterData = originalData.setter || {};
    const methodsData = originalData.methods || {};

    inputs.forEach((input) => {
      const key = input.name;
      let value = input.value;
      const isExpression = input.hasAttribute("data-is-expression");

      if (isExpression) {
        value = input.value;
      } else {
        const isColorField =
          key.toLowerCase().includes("color") ||
          key.toLowerCase().includes("farbe") ||
          /^0x[0-9A-Fa-f]+$/i.test(value);

        if (isColorField && value.trim().startsWith("0x")) {
          value = value.trim();
        } else if (input.type === "number") {
          value = parseFloat(value);
        } else {
          value = tryParseSpecialValue(value);
        }
      }

      if (input.dataset.group === "constructor") {
        const original = originalData.constructor?.[key];
        if (original && typeof original === "object" && original.info) {
          constructorData[key] = {
            value,
            info: original.info,
            isExpression: isExpression,
          };
        } else {
          constructorData[key] = value;
        }
      }
    });

    return {
      constructor: constructorData,
      setter: setterData,
      methods: methodsData,
    };
  }

  _handleFormSubmit(event) {
    event.preventDefault();
    this.save();
  }
}

// ===== UI COMPONENTS CLASS =====

class UIComponents {
  static createButton(text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "form-button";
    button.textContent = text;
    return button;
  }

  static createCopyButton(textToCopy) {
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.textContent = getTranslation("copy_button");
    copyButton.className = "copy-button";

    copyButton.onclick = function (event) {
      event.stopPropagation();

      let textToClipboard = textToCopy;

      // Convert <br> tags back to newlines before writing to clipboard.
      if (typeof textToCopy === "string" && textToCopy.includes("<br>")) {
        const temp = document.createElement("div");
        temp.innerHTML = textToCopy;

        const brElements = temp.getElementsByTagName("br");
        for (let i = brElements.length - 1; i >= 0; i--) {
          brElements[i].parentNode.replaceChild(
            document.createTextNode("\n"),
            brElements[i],
          );
        }

        textToClipboard = temp.textContent || temp.innerText || "";
      }

      textToClipboard = "\n" + textToClipboard + "\n";

      navigator.clipboard
        .writeText(textToClipboard)
        .then(() => {
          const originalText = this.textContent;
          this.textContent = getTranslation("copied");
          this.classList.add("success");

          setTimeout(() => {
            this.textContent = originalText;
            this.classList.remove("success");
          }, 1000);
        })
        .catch((err) => {
          console.error(getTranslation("error_copying"), err);
        });
    };

    return copyButton;
  }
}

// ===== FORM FIELD BUILDER CLASS =====

class FormFieldBuilder {
  constructor(key, value, group) {
    this.key = key;
    this.value = value;
    this.group = group;

    this.infoText = "";
    this.fieldValue = value;
    this.isExpression = false;

    if (value && typeof value === "object") {
      if (value.info !== undefined) {
        this.infoText = translateSerializationInfo(value.info);
      }
      if (value.value !== undefined) {
        this.fieldValue = value.value;
      }
      if (value.isExpression !== undefined) {
        this.isExpression = value.isExpression;
      }
      // isVariable was the legacy name for isExpression
      if (value.isVariable !== undefined) {
        this.isExpression = value.isVariable;
      }
    }

    this.dataType = inferDataTypeFromName(key);
    this.isVariableValue =
      this.fieldValue === null || this.fieldValue === undefined;
  }

  build() {
    const labelColumn = this._createLabelColumn();
    const inputColumn = this._createInputColumn();

    return { labelColumn, inputColumn };
  }

  _createLabelColumn() {
    const labelColumn = document.createElement("div");
    labelColumn.className = "label-column";

    const label = this._createFieldLabel();
    labelColumn.appendChild(label);

    if (this.infoText) {
      const infoElement = this._createInfoElement();
      labelColumn.appendChild(infoElement);
    }

    return labelColumn;
  }

  _createInputColumn() {
    const inputColumn = document.createElement("div");
    inputColumn.className = "flex-column-gap";

    const inputElement = this._createInput();
    inputColumn.appendChild(inputElement);

    return inputColumn;
  }

  _createFieldLabel() {
    const label = document.createElement("label");
    label.setAttribute("for", this.key);

    let labelText = this.key;
    if (this.value && typeof this.value === "object" && this.value.name) {
      labelText = getLocalizedName(this.value.name);
    }

    label.textContent = formatLabel(labelText);
    label.className = "field-label";
    return label;
  }

  _createInfoElement() {
    const infoText = document.createElement("div");
    infoText.className = "info-text";
    infoText.textContent = this.infoText;
    return infoText;
  }

  _createInput() {
    if (this.isExpression) {
      return new ExpressionInputBuilder(this).build();
    }

    const inputFactory = new InputFactory(this);
    return inputFactory.create();
  }
}

// ===== INPUT FACTORY CLASS =====

class InputFactory {
  constructor(fieldBuilder) {
    this.fieldBuilder = fieldBuilder;
  }

  create() {
    const { dataType, key, fieldValue, isVariableValue, group } =
      this.fieldBuilder;

    switch (dataType) {
      case "svg":
        return this._createSvgInput();
      case "x3d":
        return this._createX3dInput();
      case "glb":
        return this._createGlbInput();
      case "scene3d":
        return this._createScene3dInput();
      case "png":
        return this._createPngInput();
      case "mp3":
        return this._createMp3Input();
      case "color":
        return this._createColorInput();
      case "number":
        return this._createNumberInput();
      case "matrix":
        return this._createMatrixInput();
      case "array":
        return this._createArrayInput();
      default:
        return this._createTextInput();
    }
  }

  _createSvgInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    return createSvgInput(key, isVariableValue ? "" : fieldValue, group);
  }

  _createX3dInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    return createX3dInput(key, isVariableValue ? "" : fieldValue, group);
  }

  _createGlbInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    return createGlbInput(key, isVariableValue ? "" : fieldValue, group);
  }

  // Model3D-Adresse + Knopf "3D-Editor" (4.5.0, src/scene3d.js): leer → neue
  // eigene Szene, local:… → Szene öffnen, Adresse der Website → Kopie/online
  _createScene3dInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    const input = createTextInput(key, isVariableValue ? "" : String(fieldValue ?? ""), group);
    if (!window.OAL3D) return input;
    const container = document.createElement("div");
    container.className = "scene3d-input-container flex-column-gap";
    const row = document.createElement("div");
    row.className = "input-row";
    row.appendChild(input);
    const de = window.i18n && window.i18n.getCurrentLanguage && window.i18n.getCurrentLanguage() === "de";
    const button = UIComponents.createButton(de ? "3D-Editor" : "3D editor");
    button.title = de ? "Szene im 3D-Editor bearbeiten (leer: neue Szene)" : "Edit the scene in the 3D editor (empty: new scene)";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      window.OAL3D.editScene(input.value, (newValue) => {
        input.value = newValue;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
    row.appendChild(button);
    container.appendChild(row);
    return container;
  }

  _createPngInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    return createPngInput(key, isVariableValue ? "" : fieldValue, group);
  }

  _createMp3Input() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    return createMp3Input(key, isVariableValue ? "" : fieldValue, group);
  }

  _createColorInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    const colorValue = isVariableValue
      ? ""
      : typeof fieldValue === "string" &&
          fieldValue.toLowerCase().startsWith("0x")
        ? fieldValue
        : typeof fieldValue === "number"
          ? "0x" + fieldValue.toString(16).padStart(6, "0")
          : "";
    return createColorInput(key, colorValue, null, group);
  }

  _createNumberInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    const numValue = isVariableValue
      ? 0
      : typeof fieldValue === "number"
        ? fieldValue
        : parseFloat(fieldValue) || 0;
    return createNumberInput(key, numValue, group);
  }

  _createMatrixInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    let matrixValue;
    if (isVariableValue) {
      matrixValue = [[0, 0]];
    } else {
      try {
        if (typeof fieldValue === "string") {
          matrixValue = JSON.parse(fieldValue);
        } else if (Array.isArray(fieldValue)) {
          matrixValue = fieldValue;
        } else {
          matrixValue = [[0, 0]];
        }
      } catch (e) {
        console.warn("Fehler beim Parsen der Matrix:", e);
        matrixValue = [[0, 0]];
      }
    }
    return createMatrixInput(key, matrixValue, group);
  }

  _createArrayInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    let arrayString = "";

    if (!isVariableValue) {
      if (Array.isArray(fieldValue)) {
        arrayString = JSON.stringify(fieldValue);
      } else if (typeof fieldValue === "string") {
        if (
          fieldValue.trim().startsWith("[") &&
          fieldValue.trim().endsWith("]")
        ) {
          arrayString = fieldValue;
        } else {
          arrayString = `[${fieldValue}]`;
        }
      } else {
        arrayString = JSON.stringify(fieldValue);
      }
    }

    return createTextInput(key, arrayString, group);
  }

  _createTextInput() {
    const { key, fieldValue, isVariableValue, group } = this.fieldBuilder;
    const strValue = isVariableValue
      ? ""
      : typeof fieldValue === "string"
        ? fieldValue
        : fieldValue !== null && fieldValue !== undefined
          ? fieldValue.toString()
          : "";
    return createTextInput(key, strValue, group);
  }
}

// ===== EXPRESSION INPUT BUILDER CLASS =====

class ExpressionInputBuilder {
  constructor(fieldBuilder) {
    this.fieldBuilder = fieldBuilder;
  }

  build() {
    const { dataType, key, fieldValue: expression, group } = this.fieldBuilder;

    const container = document.createElement("div");
    container.className = "variable-input-container";

    const input = this._createExpressionInput(expression);

    const inputRow = document.createElement("div");
    inputRow.className = "input-row";
    inputRow.appendChild(input);

    switch (dataType) {
      case "color":
        this._addColorHelper(inputRow, input, container);
        break;
      case "matrix":
        this._addMatrixHelper(inputRow, input, container);
        break;
      case "svg":
        this._addSvgHelper(inputRow, input, container);
        break;
      case "x3d":
        this._addX3dHelper(inputRow, input, container);
        break;
      case "glb":
        this._addGlbHelper(inputRow, input, container);
        break;
      case "png":
        this._addPngHelper(inputRow, input, container);
        break;
      case "mp3":
        this._addMp3Helper(inputRow, input, container);
        break;
      default:
        container.appendChild(inputRow);
    }

    return container;
  }

  _createExpressionInput(expression) {
    const { key, group } = this.fieldBuilder;

    const input = document.createElement("input");
    input.type = "text";
    input.id = key;
    input.name = key;
    input.value = expression;
    input.setAttribute("data-original-value", expression);
    input.setAttribute("data-is-expression", "true");
    input.classList.add("form-input");
    if (group) input.setAttribute("data-group", group);

    return input;
  }

  _addColorHelper(inputRow, input, container) {
    const { key } = this.fieldBuilder;
    const colorButton = UIComponents.createButton(
      getTranslation("choose_color"),
    );
    inputRow.appendChild(colorButton);

    const pickerContainerId = `color-picker-${key}-variable`;
    const pickerContainer = document.createElement("div");
    pickerContainer.id = pickerContainerId;
    pickerContainer.style.display = "none";

    container.appendChild(inputRow);
    container.appendChild(pickerContainer);

    colorButton.addEventListener("click", () => {
      const isHidden = pickerContainer.style.display === "none";

      document
        .querySelectorAll('.variable-input-container [id^="color-picker-"]')
        .forEach((el) => (el.style.display = "none"));

      pickerContainer.style.display = isHidden ? "block" : "none";

      if (isHidden && !pickerContainer.hasAttribute("data-initialized")) {
        new ColorPicker(pickerContainerId, "0x000000", (newColor) => {
          input.value = newColor;
          input.removeAttribute("data-is-expression");
        });
        pickerContainer.setAttribute("data-initialized", "true");
      }
    });
  }

  _addMatrixHelper(inputRow, input, container) {
    const matrixButton = UIComponents.createButton(
      getTranslation("edit_matrix"),
    );
    inputRow.appendChild(matrixButton);

    const editorContainer = createMatrixEditorForVariable([[0, 0]], input);
    container.appendChild(inputRow);
    container.appendChild(editorContainer);

    matrixButton.addEventListener("click", () => {
      editorContainer.style.display =
        editorContainer.style.display === "none" ? "block" : "none";
    });
  }

  _addSvgHelper(inputRow, input, container) {
    const svgButton = UIComponents.createButton(getTranslation("svg_file"));
    inputRow.appendChild(svgButton);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".svg";
    fileInput.style.display = "none";

    svgButton.addEventListener("click", () => fileInput.click());
    addSaveEmbeddedFileButton(inputRow, container, input, "svg");

    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (file && file.name.toLowerCase().endsWith(".svg")) {
        const reader = new FileReader();
        reader.onload = async (e) => {
          let svgContent = e.target.result;
          const optimizedSvg = await optimizeSVG(svgContent);
          input.value = optimizedSvg
            .replace(/[\r\n]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          input.removeAttribute("data-is-expression");
          showChosenFile(container, file);
        };
        reader.readAsText(file);
      }
    });

    container.appendChild(inputRow);
    container.appendChild(fileInput);
  }

  _addX3dHelper(inputRow, input, container) {
    const x3dButton = UIComponents.createButton(getTranslation("x3d_file"));
    inputRow.appendChild(x3dButton);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".x3d,.xml";
    fileInput.style.display = "none";

    x3dButton.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (
        file &&
        (file.name.toLowerCase().endsWith(".x3d") ||
          file.name.toLowerCase().endsWith(".xml"))
      ) {
        const reader = new FileReader();
        reader.onload = async (e) => {
          let x3dContent = e.target.result;
          input.value = x3dContent
            .replace(/[\r\n]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          input.removeAttribute("data-is-expression");
          showChosenFile(container, file);
        };
        reader.readAsText(file);
      }
    });

    container.appendChild(inputRow);
    container.appendChild(fileInput);
  }

  _addGlbHelper(inputRow, input, container) {
    const glbButton = UIComponents.createButton(getTranslation("glb_file"));
    inputRow.appendChild(glbButton);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".glb";
    fileInput.style.display = "none";

    glbButton.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (
        file &&
        (file.type === "model/gltf-binary" ||
          file.name.toLowerCase().endsWith(".glb"))
      ) {
        try {
          const result = await fileToBase64(file, true);
          input.value = result;
          input.removeAttribute("data-is-expression");
          showChosenFile(container, file);
        } catch (error) {
          console.error("Error converting GLB to base64:", error);
        }
      }
    });

    container.appendChild(inputRow);
    container.appendChild(fileInput);
  }

  _addPngHelper(inputRow, input, container) {
    const pngButton = UIComponents.createButton(getTranslation("png_file"));
    inputRow.appendChild(pngButton);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.style.display = "none";

    pngButton.addEventListener("click", () => fileInput.click());
    addSaveEmbeddedFileButton(inputRow, container, input, "png");

    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (file && isImageFile(file)) {
        try {
          const result = await fileToBase64(file, true);
          input.value = result;
          input.removeAttribute("data-is-expression");
          showChosenFile(container, file);
        } catch (error) {
          console.error("Error converting image to base64:", error);
        }
      }
    });

    container.appendChild(inputRow);
    container.appendChild(fileInput);
  }

  _addMp3Helper(inputRow, input, container) {
    const mp3Button = UIComponents.createButton(getTranslation("mp3_file"));
    inputRow.appendChild(mp3Button);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".mp3,audio/mpeg";
    fileInput.style.display = "none";

    mp3Button.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (file && isAudioFile(file)) {
        try {
          const result = await fileToBase64(file, true);
          input.value = normalizeMp3DataUrl(result);
          input.removeAttribute("data-is-expression");
          showChosenFile(container, file);
          showMp3SizeHint(container, file);
        } catch (error) {
          console.error("Error converting MP3 to base64:", error);
        }
      }
    });

    container.appendChild(inputRow);
    container.appendChild(fileInput);
  }
}

// ===== GLOBAL FUNCTIONS =====

const formElement = document.querySelector("form");
formElement.style.display = "none";

function generateFormFromJSON(jsonString, variableName) {
  const form = new ParameterForm(jsonString, variableName);
  form.render();
}

function createTextInput(key, value, group) {
  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;
  input.value = value;
  input.setAttribute("data-original-value", value);
  input.classList.add("form-input");
  if (group) input.setAttribute("data-group", group);
  return input;
}

function createNumberInput(key, value, group) {
  const input = document.createElement("input");
  input.type = "number";
  input.id = key;
  input.name = key;
  input.step =
    key.includes("radius") || key.includes("width") || key.includes("height")
      ? "10"
      : "1";
  input.value = value;
  input.setAttribute("data-original-value", value);
  input.classList.add("form-input");
  if (group) input.setAttribute("data-group", group);
  return input;
}

function createColorInput(key, value, parentFormId, group) {
  const container = document.createElement("div");
  container.className = "color-input-container flex-column-gap";

  const pickerContainerId = `color-picker-${key}-${parentFormId}`;
  const pickerContainer = document.createElement("div");
  pickerContainer.id = pickerContainerId;
  pickerContainer.style.display = "none";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;

  if (value !== "") {
    const hexColor = value.startsWith("0x")
      ? value.slice(2).padStart(6, "0")
      : value.padStart(6, "0");
    input.value = "0x" + hexColor;
  } else {
    input.value = "";
  }

  input.setAttribute("data-original-value", value);
  input.classList.add("form-input");
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const toggleButton = UIComponents.createButton(
    getTranslation("choose_color"),
  );
  inputRow.appendChild(toggleButton);

  container.appendChild(inputRow);
  container.appendChild(pickerContainer);

  toggleButton.addEventListener("click", () => {
    const isHidden = pickerContainer.style.display === "none";

    document
      .querySelectorAll('.color-input-container [id^="color-picker-"]')
      .forEach((el) => (el.style.display = "none"));

    pickerContainer.style.display = isHidden ? "block" : "none";

    if (isHidden && !pickerContainer.hasAttribute("data-initialized")) {
      const currentValue = input.value || "0x000000";
      new ColorPicker(pickerContainerId, currentValue, (newColor) => {
        input.value = newColor;
      });
      pickerContainer.setAttribute("data-initialized", "true");
    }
  });

  input.addEventListener("change", () => {
    if (pickerContainer.hasAttribute("data-initialized") && input.value) {
      new ColorPicker(pickerContainerId, input.value);
    }
  });

  return container;
}

function createMatrixInput(key, value, group) {
  const container = document.createElement("div");
  container.className = "matrix-input-container";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;
  input.value = JSON.stringify(value);
  input.setAttribute("data-original-value", JSON.stringify(value));
  input.classList.add("form-input", "matrix-input");
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const toggleButton = UIComponents.createButton(getTranslation("edit_matrix"));
  inputRow.appendChild(toggleButton);
  container.appendChild(inputRow);

  const editorContainer = createMatrixEditor(value, input);
  container.appendChild(editorContainer);

  toggleButton.addEventListener("click", () => {
    editorContainer.style.display =
      editorContainer.style.display === "none" ? "block" : "none";
  });

  return container;
}

function createMatrixEditor(value, input) {
  const editorContainer = document.createElement("div");
  editorContainer.className = "inline-matrix-editor";

  const rowContainer = document.createElement("div");
  rowContainer.style.display = "flex";
  rowContainer.style.alignItems = "center";
  rowContainer.style.gap = "10px";
  rowContainer.style.marginBottom = "15px";

  const rowLabel = document.createElement("label");
  rowLabel.textContent = getTranslation("number_of_points");

  const rowInput = document.createElement("input");
  rowInput.type = "number";
  rowInput.min = "1";
  rowInput.max = "10";
  rowInput.value = value.length;
  rowInput.style.width = "60px";

  rowContainer.appendChild(rowLabel);
  rowContainer.appendChild(rowInput);

  const matrixGrid = document.createElement("div");
  matrixGrid.className = "matrix-grid";

  const createGrid = (rows) => {
    matrixGrid.innerHTML = "";
    for (let i = 0; i < rows; i++) {
      const x = value[i] ? value[i][0] : 0;
      const y = value[i] ? value[i][1] : 0;

      ["number", "number"].forEach((type, idx) => {
        const inp = document.createElement("input");
        inp.type = type;
        inp.value = idx === 0 ? x : y;
        matrixGrid.appendChild(inp);
      });
    }
  };

  createGrid(value.length);

  const buttonsRow = document.createElement("div");
  buttonsRow.className = "buttons-row";

  const applyBtn = UIComponents.createButton(getTranslation("apply"));
  const closeBtn = UIComponents.createButton(getTranslation("close"));

  buttonsRow.appendChild(applyBtn);
  buttonsRow.appendChild(closeBtn);

  editorContainer.appendChild(rowContainer);
  editorContainer.appendChild(matrixGrid);
  editorContainer.appendChild(buttonsRow);

  rowInput.addEventListener("input", () =>
    createGrid(parseInt(rowInput.value) || 1),
  );

  applyBtn.addEventListener("click", () => {
    const rows = parseInt(rowInput.value) || 1;
    const matrix = [];
    const inputs = matrixGrid.querySelectorAll("input");

    for (let i = 0; i < rows; i++) {
      const x = parseFloat(inputs[i * 2].value) || 0;
      const y = parseFloat(inputs[i * 2 + 1].value) || 0;
      matrix.push([x, y]);
    }

    input.value = JSON.stringify(matrix);
    editorContainer.style.display = "none";
  });

  closeBtn.addEventListener("click", () => {
    editorContainer.style.display = "none";
  });

  return editorContainer;
}

function createMatrixEditorForVariable(defaultValue, input) {
  const editorContainer = document.createElement("div");
  editorContainer.className = "inline-matrix-editor";

  const rowContainer = document.createElement("div");
  rowContainer.style.display = "flex";
  rowContainer.style.alignItems = "center";
  rowContainer.style.gap = "10px";
  rowContainer.style.marginBottom = "15px";

  const rowLabel = document.createElement("label");
  rowLabel.textContent = getTranslation("number_of_points");

  const rowInput = document.createElement("input");
  rowInput.type = "number";
  rowInput.min = "1";
  rowInput.max = "10";
  rowInput.value = defaultValue.length;
  rowInput.style.width = "60px";

  rowContainer.appendChild(rowLabel);
  rowContainer.appendChild(rowInput);

  const matrixGrid = document.createElement("div");
  matrixGrid.className = "matrix-grid";

  const createGrid = (rows) => {
    matrixGrid.innerHTML = "";
    for (let i = 0; i < rows; i++) {
      const x = defaultValue[i] ? defaultValue[i][0] : 0;
      const y = defaultValue[i] ? defaultValue[i][1] : 0;

      ["number", "number"].forEach((type, idx) => {
        const inp = document.createElement("input");
        inp.type = type;
        inp.value = idx === 0 ? x : y;
        matrixGrid.appendChild(inp);
      });
    }
  };

  createGrid(defaultValue.length);

  const buttonsRow = document.createElement("div");
  buttonsRow.className = "buttons-row";

  const applyBtn = UIComponents.createButton(getTranslation("apply"));
  const closeBtn = UIComponents.createButton(getTranslation("close"));

  buttonsRow.appendChild(applyBtn);
  buttonsRow.appendChild(closeBtn);

  editorContainer.appendChild(rowContainer);
  editorContainer.appendChild(matrixGrid);
  editorContainer.appendChild(buttonsRow);

  rowInput.addEventListener("input", () =>
    createGrid(parseInt(rowInput.value) || 1),
  );

  applyBtn.addEventListener("click", () => {
    const rows = parseInt(rowInput.value) || 1;
    const matrix = [];
    const inputs = matrixGrid.querySelectorAll("input");

    for (let i = 0; i < rows; i++) {
      const x = parseFloat(inputs[i * 2].value) || 0;
      const y = parseFloat(inputs[i * 2 + 1].value) || 0;
      matrix.push([x, y]);
    }

    input.value = JSON.stringify(matrix);
    input.removeAttribute("data-is-expression");
    editorContainer.style.display = "none";
  });

  closeBtn.addEventListener("click", () => {
    editorContainer.style.display = "none";
  });

  return editorContainer;
}

function createSvgInput(key, value, group) {
  const container = document.createElement("div");
  container.className = "svg-input-container flex-column-gap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;

  let cleanedValue = value || "";
  if (typeof cleanedValue === "string") {
    if (
      (cleanedValue.startsWith("`") && cleanedValue.endsWith("`")) ||
      (cleanedValue.startsWith('"') && cleanedValue.endsWith('"')) ||
      (cleanedValue.startsWith("'") && cleanedValue.endsWith("'"))
    ) {
      cleanedValue = cleanedValue.substring(1, cleanedValue.length - 1);
    }
  }

  input.value = cleanedValue;
  input.setAttribute("data-original-value", cleanedValue);
  input.classList.add("form-input");
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".svg";
  fileInput.style.display = "none";

  const selectButton = UIComponents.createButton(
    getTranslation("select_svg_file"),
  );

  selectButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (file && file.name.toLowerCase().endsWith(".svg")) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        let svgContent = e.target.result;
        const optimizedSvg = await optimizeSVG(svgContent);
        input.value = optimizedSvg
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        showChosenFile(container, file);
      };
      reader.readAsText(file);
    }
  });

  inputRow.appendChild(selectButton);
  addSaveEmbeddedFileButton(inputRow, container, input, "svg");
  container.appendChild(inputRow);
  container.appendChild(fileInput);

  return container;
}

function createX3dInput(key, value, group) {
  const container = document.createElement("div");
  container.className = "x3d-input-container flex-column-gap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;

  let cleanedValue = value || "";
  if (typeof cleanedValue === "string") {
    if (
      (cleanedValue.startsWith("`") && cleanedValue.endsWith("`")) ||
      (cleanedValue.startsWith('"') && cleanedValue.endsWith('"')) ||
      (cleanedValue.startsWith("'") && cleanedValue.endsWith("'"))
    ) {
      cleanedValue = cleanedValue.substring(1, cleanedValue.length - 1);
    }
  }

  input.value = cleanedValue;
  input.setAttribute("data-original-value", cleanedValue);
  input.classList.add("form-input");
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".x3d,.xml";
  fileInput.style.display = "none";

  const selectButton = UIComponents.createButton(
    getTranslation("select_x3d_file"),
  );

  selectButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (
      file &&
      (file.name.toLowerCase().endsWith(".x3d") ||
        file.name.toLowerCase().endsWith(".xml"))
    ) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        let x3dContent = e.target.result;
        input.value = x3dContent
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        showChosenFile(container, file);
      };
      reader.readAsText(file);
    }
  });

  inputRow.appendChild(selectButton);
  container.appendChild(inputRow);
  container.appendChild(fileInput);

  return container;
}

function createGlbInput(key, value, group) {
  const container = document.createElement("div");
  container.className = "glb-input-container flex-column-gap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;
  input.value = value || "";
  input.setAttribute("data-original-value", value || "");
  input.classList.add("form-input");
  input.placeholder = "Base64-encoded GLB content...";
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".glb";
  fileInput.style.display = "none";

  const selectButton = UIComponents.createButton(
    getTranslation("select_glb_file"),
  );

  selectButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (
      file &&
      (file.type === "model/gltf-binary" ||
        file.name.toLowerCase().endsWith(".glb"))
    ) {
      try {
        const result = await fileToBase64(file, true);
        input.value = result;
        showChosenFile(container, file);
      } catch (error) {
        console.error("Error converting GLB to base64:", error);
      }
    }
  });

  inputRow.appendChild(selectButton);
  container.appendChild(inputRow);
  container.appendChild(fileInput);

  return container;
}

function createPngInput(key, value, group) {
  const container = document.createElement("div");
  container.className = "png-input-container flex-column-gap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;
  input.value = value || "";
  input.setAttribute("data-original-value", value || "");
  input.classList.add("form-input");
  input.placeholder = "Base64-encoded image content...";
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.style.display = "none";

  const selectButton = UIComponents.createButton(
    getTranslation("select_image_file"),
  );

  selectButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (file && isImageFile(file)) {
      try {
        const result = await fileToBase64(file, true);
        input.value = result;
        showChosenFile(container, file);
      } catch (error) {
        console.error("Error converting image to base64:", error);
      }
    }
  });

  inputRow.appendChild(selectButton);
  addSaveEmbeddedFileButton(inputRow, container, input, "png");
  container.appendChild(inputRow);
  container.appendChild(fileInput);

  return container;
}

// Einheitlicher MIME-Typ, egal was der Browser meldet ("audio/mp3", leer …)
function normalizeMp3DataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return dataUrl;
  const commaPos = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaPos < 0) return dataUrl;
  return "data:audio/mpeg;base64," + dataUrl.substring(commaPos + 1);
}

function createMp3Input(key, value, group) {
  const container = document.createElement("div");
  container.className = "png-input-container mp3-input-container flex-column-gap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = key;
  input.name = key;
  input.value = value || "";
  input.setAttribute("data-original-value", value || "");
  input.classList.add("form-input");
  input.placeholder = "Base64-encoded MP3 content...";
  if (group) input.setAttribute("data-group", group);

  const inputRow = document.createElement("div");
  inputRow.className = "input-row";
  inputRow.appendChild(input);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".mp3,audio/mpeg";
  fileInput.style.display = "none";

  const selectButton = UIComponents.createButton(
    getTranslation("select_mp3_file"),
  );

  selectButton.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (file && isAudioFile(file)) {
      try {
        const result = await fileToBase64(file, true);
        input.value = normalizeMp3DataUrl(result);
        showChosenFile(container, file);
        showMp3SizeHint(container, file);
      } catch (error) {
        console.error("Error converting MP3 to base64:", error);
      }
    }
  });

  inputRow.appendChild(selectButton);
  container.appendChild(inputRow);
  container.appendChild(fileInput);

  return container;
}

// ===== LANGUAGE CHANGE HANDLER =====

document.addEventListener("languageChanged", function () {
  const openForms = document.querySelectorAll(".form-container");
  openForms.forEach((form) => {
    const buttons = form.querySelectorAll("button");
    buttons.forEach((button) => {
      if (
        button.textContent === "Abbrechen" ||
        button.textContent === "Cancel"
      ) {
        button.textContent = getTranslation("cancel");
      } else if (button.textContent === "OK") {
        button.textContent = getTranslation("ok");
      } else if (
        button.textContent === "Kopieren" ||
        button.textContent === "Copy"
      ) {
        button.textContent = getTranslation("copy_button");
      } else if (
        button.textContent === "Farbe wählen" ||
        button.textContent === "Choose Color"
      ) {
        button.textContent = getTranslation("choose_color");
      } else if (
        button.textContent === "Matrix bearbeiten" ||
        button.textContent === "Edit Matrix"
      ) {
        button.textContent = getTranslation("edit_matrix");
      } else if (
        button.textContent === "SVG-Datei" ||
        button.textContent === "SVG File"
      ) {
        button.textContent = getTranslation("svg_file");
      } else if (
        button.textContent === "SVG-Datei auswählen" ||
        button.textContent === "Select SVG file"
      ) {
        button.textContent = getTranslation("select_svg_file");
      } else if (
        button.textContent === "X3D-Datei" ||
        button.textContent === "X3D File"
      ) {
        button.textContent = getTranslation("x3d_file");
      } else if (
        button.textContent === "X3D-Datei auswählen" ||
        button.textContent === "Select X3D file"
      ) {
        button.textContent = getTranslation("select_x3d_file");
      } else if (
        button.textContent === "GLB-Datei" ||
        button.textContent === "GLB File"
      ) {
        button.textContent = getTranslation("glb_file");
      } else if (
        button.textContent === "GLB-Datei auswählen" ||
        button.textContent === "Select GLB file"
      ) {
        button.textContent = getTranslation("select_glb_file");
      } else if (
        button.textContent === "PNG-Datei" ||
        button.textContent === "PNG File"
      ) {
        button.textContent = getTranslation("png_file");
      } else if (
        button.textContent === "Bilddatei auswählen" ||
        button.textContent === "Select image file"
      ) {
        button.textContent = getTranslation("select_image_file");
      } else if (
        button.textContent === "MP3-Datei" ||
        button.textContent === "MP3 File"
      ) {
        button.textContent = getTranslation("mp3_file");
      } else if (
        button.textContent === "MP3-Datei auswählen" ||
        button.textContent === "Select MP3 file"
      ) {
        button.textContent = getTranslation("select_mp3_file");
      } else if (
        button.textContent === "Übernehmen" ||
        button.textContent === "Apply"
      ) {
        button.textContent = getTranslation("apply");
      } else if (
        button.textContent === "Schließen" ||
        button.textContent === "Close"
      ) {
        button.textContent = getTranslation("close");
      }
    });

    const labels = form.querySelectorAll("label");
    labels.forEach((label) => {
      if (
        label.textContent === "Anzahl Punkte:" ||
        label.textContent === "Number of points:"
      ) {
        label.textContent = getTranslation("number_of_points");
      }
    });

      const groupHeaders = form.querySelectorAll(".group-header h3");
    groupHeaders.forEach((header) => {
      const currentText = header.textContent;

      let key = null;
      if (
        currentText === getTranslation("parameters", "en") ||
        currentText === getTranslation("parameters", "de")
      ) {
        key = "parameters";
      } else if (
        currentText === getTranslation("additional", "en") ||
        currentText === getTranslation("additional", "de")
      ) {
        key = "additional";
      } else if (
        currentText === getTranslation("methods", "en") ||
        currentText === getTranslation("methods", "de")
      ) {
        key = "methods";
      }

      if (key) {
        header.textContent = getTranslation(key);
      }
    });
  });
});

// ===== EXPORTS =====

window.processConstructorArgs = processConstructorArgs;
window.inferDataTypeFromName = inferDataTypeFromName;
window.getLocalizedName = getLocalizedName;
