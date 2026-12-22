let code;

// Count net open parentheses in a string, respecting string literals
// (single-quoted, double-quoted, and template literals) so that parentheses
// inside strings are not counted.  Returns the change in nesting depth.
function countParensDelta(text) {
  let delta = 0;
  let inString = false;
  let stringChar = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    // Handle string delimiters
    if (!inString && (ch === "'" || ch === '"' || ch === "`")) {
      inString = true;
      stringChar = ch;
      continue;
    }
    if (inString) {
      if (ch === "\\" && i + 1 < text.length) {
        i++; // skip escaped character
        continue;
      }
      if (ch === stringChar) {
        inString = false;
      }
      continue;
    }

    // Handle line comments
    if (ch === "/" && i + 1 < text.length && text[i + 1] === "/") {
      break; // rest of the line is a comment
    }

    if (ch === "(") delta++;
    else if (ch === ")") delta--;
  }
  return delta;
}

// UTILITY FUNCTIONS
// Extract class names from an object
function extractClassNames(obj) {
  if (!obj) return [];
  return Object.keys(obj).filter((key) => {
    try {
      const val = obj[key];
      return typeof val === "function" && val.toString().startsWith("class");
    } catch (e) {
      return false;
    }
  });
}

/**
 * Returns the active graphics namespace (PixiJSEdu or SvgJSEdu).
 * Uses the renderer selector if available, otherwise falls back to PixiJSEdu.
 */
function getActiveGraphicsNamespace() {
  if (typeof getRendererNamespace === "function") {
    return getRendererNamespace();
  }
  // Fallback order
  if (typeof PixiJSEdu !== "undefined") return PixiJSEdu;
  if (typeof SvgJSEdu !== "undefined") return SvgJSEdu;
  return {};
}

/**
 * Returns the active renderer type ('pixi' or 'svg').
 */
function getActiveRendererType() {
  if (typeof getActiveRenderer === "function") {
    return getActiveRenderer();
  }
  return "pixi"; // default
}

// Klassen ab 3.27.0 werden nur nach "new" ersetzt ("new Spring(" →
// "new SvgJSEdu.Spring("). So bleiben Kommentare wie "// Spring (gedämpft)" in
// älteren Animationen unberührt und ihre Exporte byte-gleich.
const REPLACER_NEW_ONLY = ["Plot", "Spring", "Arc", "PlayButton", "TextInput"];

function replaceAfterNew(code, word, ns) {
  const regex = new RegExp(`(\\bnew\\s+)(${word})\\b(?=\\s*\\()`, "g");
  return code.replace(regex, `$1${ns}.$2`);
}

// 4.4.0: Schutz vor Endlosschleifen beim Ausführen im Lab (nicht im Export).
// In jeden Schleifenrumpf kommt ein Aufruf __oalLoop(Zeile); läuft eine Schleife
// länger als 4 s am Stück, bricht sie mit einer Meldung ab, statt den Browser
// einzufrieren. Eingefügt wird ohne neue Zeilen – Zeilennummern bleiben gleich.
function addLoopGuards(code) {
  if (typeof acorn === "undefined") return code;
  let ast;
  try {
    ast = acorn.parse(code, { ecmaVersion: 2020, locations: true });
  } catch (e) {
    return code;
  }
  const inserts = [];
  const loopTypes = {
    ForStatement: 1,
    WhileStatement: 1,
    DoWhileStatement: 1,
    ForInStatement: 1,
    ForOfStatement: 1,
  };
  (function walk(node) {
    if (!node || typeof node.type !== "string") return;
    if (loopTypes[node.type] && node.body) {
      const call = "__oalLoop(" + node.loc.start.line + ");";
      if (node.body.type === "BlockStatement") {
        inserts.push({ pos: node.body.start + 1, text: call });
      } else {
        inserts.push({ pos: node.body.start, text: "{" + call });
        inserts.push({ pos: node.body.end, text: "}" });
      }
    }
    for (const key in node) {
      if (key === "loc") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object" && typeof v.type === "string") walk(v);
    }
  })(ast);
  inserts.sort((a, b) => b.pos - a.pos);
  for (const ins of inserts) {
    code = code.slice(0, ins.pos) + ins.text + code.slice(ins.pos);
  }
  return code;
}

// 4.4.0: Zeichenketten vor dem Ersetzen schützen. Sonst wurde aus dem Text
// "Timer(0): " im Bild "SvgJSEdu.Timer(0): ". Kommentare bleiben wie bisher
// (Exporte älterer Animationen bleiben byte-gleich). Regex-Literale werden
// grob erkannt, damit ein Anführungszeichen darin keinen String eröffnet.
function maskStringLiterals(code) {
  const strings = [];
  let out = "";
  let i = 0;
  let prev = ""; // letztes bedeutsames Zeichen außerhalb von Strings/Kommentaren
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    const nx = code[i + 1];
    if (ch === "/" && nx === "/") {
      const end = code.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      out += code.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === "/" && nx === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      out += code.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === "/" && (prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev))) {
      // Regex-Literal
      let j = i + 1;
      let inClass = false;
      while (j < n && code[j] !== "\n") {
        if (code[j] === "\\") { j += 2; continue; }
        if (code[j] === "[") inClass = true;
        else if (code[j] === "]") inClass = false;
        else if (code[j] === "/" && !inClass) break;
        j++;
      }
      if (j < n && code[j] === "/") {
        out += code.slice(i, j + 1);
        i = j + 1;
        prev = "/";
        continue;
      }
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < n && code[j] !== ch) {
        if (code[j] === "\\") j++;
        else if (ch !== "`" && code[j] === "\n") break;
        j++;
      }
      const lit = code.slice(i, Math.min(j + 1, n));
      out += "\u0000" + strings.length + "\u0000";
      strings.push(lit);
      i = j + 1;
      prev = "a";
      continue;
    }
    if (!/\s/.test(ch)) prev = ch;
    out += ch;
    i++;
  }
  return { code: out, strings };
}

function unmaskStringLiterals(code, strings) {
  return code.replace(/\u0000(\d+)\u0000/g, (m, k) => strings[Number(k)]);
}

// Replace bare class names with their fully qualified namespace equivalents
function replacer(code) {
  const masked = maskStringLiterals(code);
  return unmaskStringLiterals(replaceClassNames(masked.code), masked.strings);
}

function replaceClassNames(code) {
  const rendererType = getActiveRendererType();
  const graphicsNs = getActiveGraphicsNamespace();
  const graphicsNsName = rendererType === "svg" ? "SvgJSEdu" : "PixiJSEdu";

  if (
    rendererType === "pixi" &&
    typeof PixiJSEdu !== "undefined" &&
    typeof PIXI !== "undefined"
  ) {
    // Qualify classes that inherit from PIXI.Container
    const pixiReplacements = Object.keys(PixiJSEdu).filter((key) => {
      const val = PixiJSEdu[key];
      return (
        typeof val === "function" && val.prototype instanceof PIXI.Container
      );
    });

    pixiReplacements.forEach((word) => {
      if (REPLACER_NEW_ONLY.includes(word)) {
        code = replaceAfterNew(code, word, "PixiJSEdu");
        return;
      }
      const regex = new RegExp(`\\b(${word})\\b(?=\\s*\\()`, "g");
      code = code.replace(regex, `PixiJSEdu.$1`);
    });
  } else if (rendererType === "svg" && typeof SvgJSEdu !== "undefined") {
    // Qualify all function-valued exports in the SvgJSEdu namespace
    const svgReplacements = Object.keys(SvgJSEdu).filter((key) => {
      const val = SvgJSEdu[key];
      return typeof val === "function";
    });

    svgReplacements.forEach((word) => {
      // Skip BoardGUI – the Board alias is handled separately
      if (word === "BoardGUI") return;
      if (REPLACER_NEW_ONLY.includes(word)) {
        code = replaceAfterNew(code, word, "SvgJSEdu");
        return;
      }
      const regex = new RegExp(`\\b(${word})\\b(?=\\s*\\()`, "g");
      code = code.replace(regex, `SvgJSEdu.$1`);
    });
  }

  // Always qualify HtmlSvgEdu UI classes regardless of the active renderer
  if (typeof HtmlSvgEdu !== "undefined") {
    const uiReplacements = Object.keys(HtmlSvgEdu).filter((key) => {
      const val = HtmlSvgEdu[key];
      return (
        typeof val === "function" &&
        val.prototype instanceof HtmlSvgEdu.Component
      );
    });

    uiReplacements.forEach((word) => {
      if (REPLACER_NEW_ONLY.includes(word)) {
        code = replaceAfterNew(code, word, "HtmlSvgEdu");
        return;
      }
      const regex = new RegExp(`\\b(${word})\\b(?=\\s*\\()`, "g");
      code = code.replace(regex, `HtmlSvgEdu.$1`);
    });

    // Calc ist eine statische Hilfsklasse ohne "new" (3.27.0):
    // Calc.format(…) → HtmlSvgEdu.Calc.format(…). Nur vor einem Punkt und nicht
    // als Teil eines anderen Namens (meinCalc., obj.Calc.) – Code ohne Calc bleibt
    // unverändert.
    if (HtmlSvgEdu.Calc) {
      code = code.replace(/(^|[^\w$.])Calc(?=\s*\.)/g, "$1HtmlSvgEdu.Calc");
    }
  }

  return code;
}

// Copy selected text to clipboard
function copySelectedText() {
  const editor = document.querySelector(".CodeMirror").CodeMirror;
  const selectedText = editor.getSelection();

  if (!selectedText) {
    return;
  }

  navigator.clipboard
    .writeText(selectedText)
    .then(() => {
      // nothing to do on success
    })
    .catch((err) => {
      console.error(err);
    });
}

// LINTING FUNCTIONS
// Custom linter for JavaScript with special handling for framework classes
function customLinter(text, options) {
  const defaultOptions = {
    esversion: 9,
    asi: true,
    browser: true,
    devel: true,
    undef: true,
    unused: false,
    globals: {
      PixiJSEdu: true,
      SvgJSEdu: true,
      HtmlSvgEdu: true,
      PIXI: true,
      SVG: true,
      isSafe: true,
      Board: true,
      BoardSVG: true,
      replacer: true,
      editor: true,
      addTab: true,
      CodeMirror: true,
    },
  };

  const lintOptions = Object.assign(
    {},
    defaultOptions,
    {
      "-W027": true,
    },
    options,
  );

  JSHINT(text, lintOptions);
  const errors = JSHINT.errors || [];

  const ignoreErrors = [
    "Expected an assignment or function call",
    "unreachable code after return statement",
    "'PixiJSEdu' is not defined",
    "'SvgJSEdu' is not defined",
    "'HtmlSvgEdu' is not defined",
    "'PIXI' is not defined",
    "'SVG' is not defined",
    "'BoardSVG' is not defined",
  ];

  // Collect known class names from all framework namespaces for error filtering
  const knownFrameworkClasses = [
    ...extractClassNames(HtmlSvgEdu),
    ...(typeof PixiJSEdu !== "undefined" ? extractClassNames(PixiJSEdu) : []),
    ...(typeof SvgJSEdu !== "undefined" ? extractClassNames(SvgJSEdu) : []),
    "Board",
    "BoardSVG",
  ];

  return errors
    .filter((err) => {
      if (!err) return false;

      if (ignoreErrors.some((msg) => err.reason.includes(msg))) {
        return false;
      }

      if (
        err.reason.includes("is not defined") &&
        knownFrameworkClasses.some((cls) => err.reason.includes(cls))
      ) {
        return false;
      }

      return true;
    })
    .map((err) => ({
      message: err.reason,
      severity: err.code && err.code.startsWith("E") ? "error" : "warning",
      from: CodeMirror.Pos(err.line - 1, err.character - 1),
      to: CodeMirror.Pos(err.line - 1, err.character),
    }));
}

// EDITOR FUNCTIONALITY
// Resize the editor to fit available space, with portrait-mode support
function resizeEditor() {
  const actions = document.querySelector(".actions");
  const header = document.querySelector(".header");
  const editorElement = window.editor
    ? window.editor.getWrapperElement()
    : null;

  if (!editorElement) return;

  const isPortraitMode =
    window.innerWidth <= 768 ||
    (window.innerHeight > window.innerWidth && window.innerWidth <= 1024);

  if (isPortraitMode) {
    window.editor.setSize(null, "auto");
    editorElement.style.height = "auto";

    const scrollElement = editorElement.querySelector(".CodeMirror-scroll");
    if (scrollElement) {
      scrollElement.style.height = "auto";
      scrollElement.style.minHeight = "300px";
      scrollElement.style.maxHeight = "none";
      scrollElement.style.overflowY = "visible";
    }

    const sizerElement = editorElement.querySelector(".CodeMirror-sizer");
    if (sizerElement) {
      sizerElement.style.minHeight = "300px";
    }

    const formElement = document.querySelector(".form-container");
    if (formElement) {
      formElement.style.height = "auto";
      formElement.style.minHeight = "300px";
    }
  } else {
    const h = window.innerHeight - (actions.offsetHeight + header.offsetHeight);

    window.editor.setSize(null, h);
    editorElement.style.height = h + "px";

    const scrollElement = editorElement.querySelector(".CodeMirror-scroll");
    if (scrollElement) {
      scrollElement.style.height = h + "px";
      scrollElement.style.minHeight = h + "px";
      scrollElement.style.maxHeight = "";
      scrollElement.style.overflowY = "";
    }

    const formElement = document.querySelector(".form-container");
    if (formElement) {
      // Höhe kommt aus dem Flex-Layout (style.css: flex 1, min-height 0).
      // Feste Pixel aus offsetHeight waren bei Bruchteil-Pixeln (Opera) 1-2 px zu hoch -> zweiter Scrollbalken (5.2.1)
      formElement.style.height = "";
      formElement.style.minHeight = "";
    }
  }

  if (window.editor && window.editor.refresh) {
    setTimeout(() => {
      window.editor.refresh();
    }, 10);
  }
}

// Add button to line in gutter
function addButtonToLine(cm, line) {
  const marker = document.createElement("div");
  marker.className = "form-Start-btn";

  marker.innerHTML =
    '<span style="' +
    "display: inline-block;" +
    "width: 16px;" +
    "height: 16px;" +
    "line-height: 16px;" +
    "text-align: center;" +
    "background: #4CAF50;" +
    "color: white;" +
    "border-radius: 50%;" +
    "font-size: 11px;" +
    "font-weight: bold;" +
    "font-style: italic;" +
    "font-family: Georgia, serif;" +
    "cursor: pointer;" +
    "margin-left: -2px;" +
    "transform: translateY(-1px);" +
    '">i</span>';

  marker.onclick = () => {
    editor.setCursor({ line });
    checkForNewStatement();
  };

  cm.setGutterMarker(line, "custom-gutter", marker);
}

// Check if line has lint errors or warnings
function hasLintErrors(line) {
  if (!editor.state || !editor.state.lint || !editor.state.lint.marked) {
    return false;
  }

  const markers = editor.state.lint.marked;
  return markers.some((mark) => {
    const pos = mark.find();
    return pos && pos.from.line === line;
  });
}

// Update gutter buttons based on code content
function updateGutterButtons() {
  editor.clearGutter("custom-gutter");

  editor.eachLine((lineHandle) => {
    const text = lineHandle.text;
    const lineNum = editor.getLineNumber(lineHandle);

    if (isValidNewStatement(text) && !hasLintErrors(lineNum)) {
      addButtonToLine(editor, lineNum);
    }
  });
}

// Clear error markers from editor
function clearErrorMarkers() {
  if (editor.runtimeErrorMarkers) {
    editor.runtimeErrorMarkers.forEach(({ widget, marker }) => {
      editor.removeLineWidget(widget);
      marker.clear();
    });
    editor.runtimeErrorMarkers = [];
  }
}

// Add a visual error marker to a specific line in the editor (0-based line index)
function addErrorMarker(lineIndex, message) {
  if (!editor || lineIndex < 0 || lineIndex >= editor.lineCount()) return;
  if (!editor.runtimeErrorMarkers) editor.runtimeErrorMarkers = [];

  // Highlight the entire line with a red background
  const marker = editor.markText(
    { line: lineIndex, ch: 0 },
    { line: lineIndex, ch: editor.getLine(lineIndex).length },
    { className: "cm-runtime-error" },
  );

  // Add an inline widget below the line showing the error message
  const widgetNode = document.createElement("div");
  widgetNode.className = "cm-runtime-error-widget";
  widgetNode.textContent = "\u26A0 " + message;
  const widget = editor.addLineWidget(lineIndex, widgetNode, {
    coverGutter: false,
    noHScroll: true,
  });

  editor.runtimeErrorMarkers.push({ widget, marker });
}

// Install global error handlers to catch async errors (animation callbacks,
// event handlers, promises) that occur outside the synchronous eval try/catch.
function installGlobalErrorHandlers() {
  // Remove previous handlers if any
  if (window.__userCodeErrorHandler) {
    window.removeEventListener("error", window.__userCodeErrorHandler);
  }
  if (window.__userCodeRejectionHandler) {
    window.removeEventListener(
      "unhandledrejection",
      window.__userCodeRejectionHandler,
    );
  }

  window.__userCodeErrorHandler = function (event) {
    const ctx = window.__codeErrorContext;
    if (!ctx) return;

    const err = event.error;
    if (!err) {
      // Some errors (e.g. network/resource) don't have an Error object
      window.logEvalMessage(event.message || "Unbekannter Fehler", "error");
      return;
    }

    const lineNumber = extractLineFromStack(
      err,
      ctx.wrapperLineCount || 0,
      ctx.lineMap,
    );
    window.logEvalMessage(err.message || err.toString(), "error", lineNumber);

    event.preventDefault();
  };

  window.__userCodeRejectionHandler = function (event) {
    const ctx = window.__codeErrorContext;
    if (!ctx) return;

    const reason = event.reason;
    let message = "Unbehandelter Promise-Fehler";
    let lineNumber = null;

    if (reason instanceof Error) {
      message = reason.message || reason.toString();
      lineNumber = extractLineFromStack(
        reason,
        ctx.wrapperLineCount || 0,
        ctx.lineMap,
      );
    } else if (reason) {
      message = String(reason);
    }

    window.logEvalMessage(message, "error", lineNumber);
    event.preventDefault();
  };

  window.addEventListener("error", window.__userCodeErrorHandler);
  window.addEventListener(
    "unhandledrejection",
    window.__userCodeRejectionHandler,
  );
}

// Extract user-code line number from an error stack trace.
// Works across Chrome/Edge, Firefox, and Safari.
function extractLineFromStack(err, wrapperLineCount, lineMap) {
  const stack = err.stack;
  if (!stack) return null;

  const stackLines = stack.split("\n");
  for (let i = 0; i < stackLines.length; i++) {
    const line = stackLines[i];

    // Chrome/Edge: "at ... (eval at ..., <anonymous>:LINE:COL)"
    let match = line.match(/<anonymous>:(\d+):(\d+)/);

    // Firefox: "...> eval:LINE:COL" or "@debugger eval code:LINE:COL"
    if (!match) match = line.match(/eval:(\d+):(\d+)/);

    // Safari: "eval code@...:LINE:COL" or "eval@...:LINE:COL"
    if (!match) match = line.match(/eval[^@]*@[^:]*:(\d+):(\d+)/);

    if (match) {
      const rawLine = parseInt(match[1]);
      // Subtract the wrapper lines to get the line within the transformed user code.
      // rawLine is 1-based, so transformedLine is 1-based as well (K-026, 3.19.22:
      // before, it was used as a 0-based index and the message was 1–2 lines too low).
      const transformedLine = rawLine - wrapperLineCount;
      if (transformedLine < 1) continue;

      // Map back through injectNames (lineMap is 0-based) to the original user code line (1-based)
      const index = transformedLine - 1;
      if (lineMap && index < lineMap.length) {
        return lineMap[index] + 1;
      }
      return transformedLine;
    }
  }
  return null;
}

// CLASS DETECTION & FORM HANDLING
// Regular expressions for detecting class instantiations
const ASSIGNMENT_REGEX =
  /(?:const|let|var)?\s*([A-Za-z0-9_]+)\s*=\s*new\s+([A-Za-z0-9_]+)\s*\(/;
const SIMPLE_NEW_REGEX = /new\s+([A-Za-z0-9_]+)\s*\(/;

/**
 * Looks up a class in the active graphics namespace and HtmlSvgEdu.
 * Handles the Board alias (Board / BoardSVG → BoardGUI in the namespace).
 */
function findClassSource(className) {
  const ns = getActiveGraphicsNamespace();

  // "Board" and "BoardSVG" are both aliases for "BoardGUI" inside the namespace
  let lookupName = className;
  if (className === "Board" || className === "BoardSVG") {
    lookupName = "BoardGUI";
  }

  // 1. Active graphics namespace
  if (ns && ns[lookupName]) return ns[lookupName];

  // 2. Explicit fallback across both namespaces
  if (typeof PixiJSEdu !== "undefined" && PixiJSEdu[lookupName])
    return PixiJSEdu[lookupName];
  if (typeof SvgJSEdu !== "undefined" && SvgJSEdu[lookupName])
    return SvgJSEdu[lookupName];

  // 3. HtmlSvgEdu
  if (typeof HtmlSvgEdu !== "undefined" && HtmlSvgEdu[lookupName])
    return HtmlSvgEdu[lookupName];

  return null;
}

// Check if a text block contains a valid new statement for a known class
function isValidNewStatement(text) {
  const normalizedText = text.replace(/\s+/g, " ").trim();

  let match =
    normalizedText.match(ASSIGNMENT_REGEX) ||
    normalizedText.match(SIMPLE_NEW_REGEX);

  if (!match) return false;

  let className = match[2] || match[1];

  const classSource = findClassSource(className);

  if (!classSource) return false;

  return !!classSource.serializationMap;
}

// Parse and analyze the constructor statement at the current cursor position
function parseConstructorStatement() {
  const cursor = editor.getCursor();

  let completeStatement = "";
  let startLine = cursor.line;
  let endLine = cursor.line;

  while (startLine >= 0) {
    const line = editor.getLine(startLine);
    completeStatement = line + "\n" + completeStatement;

    if (line.includes("=") || line.includes("new ")) {
      break;
    }
    startLine--;
  }

  let parenCount = 0;
  let foundStart = false;

  for (let i = startLine; i <= editor.lastLine(); i++) {
    const line = editor.getLine(i);

    if (i > startLine) {
      completeStatement += "\n" + line;
    }

    // Find the first '(' to mark the start of the argument list, then use
    // string-aware parenthesis counting to find the matching ')'.
    if (!foundStart) {
      const idx = line.indexOf("(");
      if (idx !== -1) {
        foundStart = true;
        // Count from the first '(' onward using string-aware counting.
        // We add 1 for the opening '(' itself, then count the rest.
        parenCount = 1 + countParensDelta(line.slice(idx + 1));
      }
    } else {
      parenCount += countParensDelta(line);
    }

    if (foundStart && parenCount === 0) {
      endLine = i;
      break;
    }
  }

  const normalizedStatement = completeStatement.replace(/\s+/g, " ").trim();

  // Try to match as assignment first
  let match = normalizedStatement.match(
    /(?:const|let|var)?\s*([A-Za-z0-9_]+)\s*=\s*new\s+([A-Za-z0-9_]+)\s*\((.*)\)/,
  );
  let variableName = null;

  if (match) {
    variableName = match[1];
    let className = match[2];

    const classSource = findClassSource(className);
    if (!classSource) return null;

    // Board and BoardSVG are both displayed as BoardGUI in the form
    const displayClassName =
      className === "Board" || className === "BoardSVG"
        ? "BoardGUI"
        : className;

    const serializationMap = classSource.serializationMap;
    if (!serializationMap) return null;

    return {
      className: displayClassName,
      constructorArgs: match[3],
      serializationMap,
      variableName,
    };
  }

  // Try to match simple new expression
  match = normalizedStatement.match(/new\s+([A-Za-z0-9_]+)\s*\((.*)\)/);
  if (match) {
    const className = match[1];
    const constructorArgs = match[2];

    const classSource = findClassSource(className);
    if (!classSource) return null;

    const displayClassName =
      className === "Board" || className === "BoardSVG"
        ? "BoardGUI"
        : className;

    const serializationMap = classSource.serializationMap;
    if (!serializationMap) return null;

    return {
      className: displayClassName,
      constructorArgs,
      serializationMap,
      variableName: null,
    };
  }

  return null;
}

// Check for and handle new statements at current cursor position
function checkForNewStatement() {
  const constructorInfo = parseConstructorStatement();
  if (!constructorInfo) return null;

  const { className, constructorArgs, serializationMap, variableName } =
    constructorInfo;
  const resultJson = processConstructorArgs(
    className,
    constructorArgs,
    serializationMap,
    variableName,
  );

  if (serializationMap.setter) {
    resultJson.setter = {};
    Object.entries(serializationMap.setter).forEach(([key, value]) => {
      resultJson.setter[key] = value;
    });
  }

  if (serializationMap.methods) {
    resultJson.methods = {};
    Object.entries(serializationMap.methods).forEach(([key, value]) => {
      resultJson.methods[key] = value;
    });
  }

  generateFormFromJSON(resultJson, variableName);
  return resultJson;
}

// Stop the timers of the previous run. Otherwise their callbacks keep running and draw
// onto the new board, where the old code can no longer remove the objects.
function stopPreviousTimers() {
  try {
    if (typeof SvgJSEdu !== "undefined" && SvgJSEdu.Timer && SvgJSEdu.Timer.stopAll) {
      SvgJSEdu.Timer.stopAll();
    }
  } catch (e) {
    // ignore
  }
}

// CODE EXECUTION
function runCode() {
  stopPreviousTimers();
  const leftActions = document.getElementById("left-actions");
  const rightActions = document.getElementById("right-actions");

  leftActions.style.display = "flex";
  rightActions.style.display = "flex";

  clearErrorMarkers();
  installGlobalErrorHandlers();

  if (typeof window.clearMessageLog === "function") {
    window.clearMessageLog();
  }

  // Apply renderer aliases before executing user code so that bare names like
  // Board, Rectangle, Circle etc. resolve to the correct namespace (PixiJSEdu
  // or SvgJSEdu) depending on the currently selected renderer.
  if (typeof window.applyRendererAliases === "function") {
    window.applyRendererAliases();
  }

  code = editor.getValue();

  // Sprache der Animation für Calc.format und PlayButton (3.27.0) – wie beim
  // Export, der <html lang> nach derselben Regel setzt.
  if (
    typeof HtmlSvgEdu !== "undefined" &&
    HtmlSvgEdu.Calc &&
    typeof detectAnimationLanguage === "function"
  ) {
    HtmlSvgEdu.Calc._lang = null;
    HtmlSvgEdu.Calc._autoLang = detectAnimationLanguage(code);
  }

  // Double lone backslashes so that escape sequences like \n in user strings
  // become literal \\n (the Text component renders \\n as a line break).
  // Only exclude \\ so that already-escaped backslashes are not doubled again.
  code = code.replace(/\\(?!\\)/g, "\\\\");

  const activeTab = document.querySelector(".tab.active");
  let tabName = activeTab ? activeTab.getAttribute("data-tab") : "Tab 1";
  const previewCode = document.getElementById("preview-" + tabName);

  const preview = document.getElementById("preview");

  preview.style.visibility = "hidden";
  previewCode.innerHTML = "";

  code = replacer(code);

  // Inject instance names for debugging.
  // Returns { code, lineMap } where lineMap[transformedLineIndex] = originalLineIndex (0-based).
  function injectNames(code) {
    const lines = code.split("\n");
    let result = [];
    let lineMap = [];

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      result.push(line);
      lineMap.push(i);

      const declMatch = line.match(
        /^(?:const|let|var)\s+(\w+)\s*=\s*new\s+[\w.]+\s*\((.*)/,
      );
      if (declMatch) {
        const varName = declMatch[1];
        let rest = declMatch[2];

        // Count parentheses in `rest` while respecting string context so that
        // nested calls like String(value) or strings like "foo)" don't trick
        // us into thinking the constructor ends on this line.
        let openParens = 1 + countParensDelta(rest);

        if (openParens === 0) {
          result.push(`${varName}.instanceName = "${varName}";`);
          lineMap.push(i);
        } else {
          while (i + 1 < lines.length && openParens > 0) {
            i++;
            const nextLine = lines[i];
            result.push(nextLine);
            lineMap.push(i);

            openParens += countParensDelta(nextLine);

            if (openParens === 0) {
              result.push(`${varName}.instanceName = "${varName}";`);
              lineMap.push(i);
              break;
            }
          }
        }
      }
    }

    return { code: result.join("\n"), lineMap };
  }

  setTimeout(() => {
    // In SVG mode, inject "const Board = BoardSVG;" so user code using "new Board(...)"
    // automatically targets the SVG renderer.
    const rendererAlias =
      typeof getActiveRendererType === "function" &&
      getActiveRendererType() === "svg"
        ? "const Board = BoardSVG;"
        : "";

    try {
      if (isSafe(code)) {
        const injected = injectNames(code);
        let userCode = addLoopGuards(injected.code);
        const lineMap = injected.lineMap;

        // Build the wrapper prefix (everything before user code).
        // We count its lines dynamically so the line-number offset is always correct.
        const wrapperPrefix = `(function() {
var __maxMsgs = 10;
var __msgCount = 0;
var __limitReached = false;
var __oalLoopN = 0, __oalLoopT0 = 0;
function __oalLoop(line) { if (++__oalLoopN % 20000 !== 0) return; var now = Date.now(); if (!__oalLoopT0) { __oalLoopT0 = now; setTimeout(function () { __oalLoopT0 = 0; }, 0); return; } if (now - __oalLoopT0 > 4000) { __oalLoopT0 = 0; throw new Error(window.oalLoopMessage ? window.oalLoopMessage(line) : 'Endless loop?'); } }
var console = {
log: function() { var args = [].slice.call(arguments); if (__limitReached) return; __msgCount++; if (__msgCount > __maxMsgs) { __limitReached = true; window.logEvalMessage('Limit erreicht: Nur die letzten ' + __maxMsgs + ' console.log-Meldungen werden angezeigt. Weitere Aufrufe werden ignoriert.', 'info'); return; } window.logEvalMessage(args.join(' '), 'log'); },
error: function() { var args = [].slice.call(arguments); window.logEvalMessage(args.join(' '), 'error'); },
info: function() { var args = [].slice.call(arguments); window.logEvalMessage(args.join(' '), 'info'); }
};
${rendererAlias}
`;
        const wrapperSuffix = `\n})();`;
        const wrapperLineCount = wrapperPrefix.split("\n").length - 1;

        let preparedCode = wrapperPrefix + userCode + wrapperSuffix;

        // Store line mapping info globally so the async error handler can use it
        window.__codeErrorContext = { wrapperLineCount, lineMap };

        // Destroy any existing Board singleton before re-running so resources
        // from the previous execution are fully released. INSTANCE_KEY is a
        // global defined in PixiJSEdu.js.

        stopPreviousTimers();

        // PixiJS Board instance
        if (
          typeof Board !== "undefined" &&
          typeof INSTANCE_KEY !== "undefined" &&
          Board[INSTANCE_KEY]
        ) {
          const existingInstance = Board[INSTANCE_KEY];
          if (
            existingInstance &&
            typeof existingInstance.destroy === "function"
          ) {
            try {
              existingInstance.destroy();
            } catch (e) {
              console.warn(
                "Fehler beim Zerstören der PixiJS Board-Instanz:",
                e,
              );
            }
            delete Board[INSTANCE_KEY];
          }
        }

        // SVG Board instance
        if (
          typeof BoardSVG !== "undefined" &&
          typeof INSTANCE_KEY !== "undefined" &&
          BoardSVG[INSTANCE_KEY]
        ) {
          const existingSvgInstance = BoardSVG[INSTANCE_KEY];
          if (
            existingSvgInstance &&
            typeof existingSvgInstance.destroy === "function"
          ) {
            try {
              existingSvgInstance.destroy();
            } catch (e) {
              console.warn("Fehler beim Zerstören der SVG Board-Instanz:", e);
            }
            delete BoardSVG[INSTANCE_KEY];
          }
        }

        // Clean up the PIXI Application if one exists
        if (window.app) {
          try {
            if (window.app.ticker) window.app.ticker.stop();
            window.app.destroy(true, {
              children: true,
              texture: true,
              baseTexture: true,
            });
          } catch (e) {
            // ignore
          }
          window.app = null;
        }

        // Clean up SVG root if one exists
        if (typeof svgRoot !== "undefined" && svgRoot) {
          try {
            svgRoot.remove();
          } catch (e) {
            // ignore
          }
          svgRoot = null;
        }

        // Clear the canvas container
        const canvasContainer = document.getElementById("canvas-container");
        if (canvasContainer) {
          while (canvasContainer.firstChild) {
            canvasContainer.removeChild(canvasContainer.firstChild);
          }
        }

        eval(preparedCode);
      }
    } catch (err) {
      const ctx = window.__codeErrorContext || {};
      const lineNumber = extractLineFromStack(
        err,
        ctx.wrapperLineCount || 0,
        ctx.lineMap,
      );
      window.logEvalMessage(err.message || err.toString(), "error", lineNumber);
    }
  }, 50);

  setTimeout(() => {
    const boardInstance = window.getBoardInstance();
    if (boardInstance) boardInstance.resizeCanvas();

    preview.style.visibility = "visible";
  }, 50);
}

// INITIALIZATION
// Register custom linting helper
CodeMirror.registerHelper("lint", "javascript", customLinter);

// Register custom autocomplete helper
CodeMirror.registerHelper("hint", "custom", function (editor) {
  var cursor = editor.getCursor();
  var token = editor.getTokenAt(cursor);
  var line = editor.getLine(cursor.line);
  var textBefore = line.slice(0, cursor.ch);

  // ── 1. "new " keyword completion ──────────────────────────────────
  var newMatch = textBefore.match(/\bnew\s+(\w*)$/);
  if (newMatch) {
    var typed = newMatch[1]; // partial class name typed so far
    var fromCh = cursor.ch - typed.length;

    // Collect library classes from active renderer + HtmlSvgEdu
    var classes = [];
    var graphicsNs = getActiveGraphicsNamespace();
    var rendererType = getActiveRendererType();
    var graphicsNsName = rendererType === "svg" ? "SvgJSEdu" : "PixiJSEdu";

    // Classes to hide from autocomplete suggestions
    var excludedClasses = [
      "BoardGUI", "Component", "Particles", "Preloader",
    ];

    if (graphicsNs) {
      Object.keys(graphicsNs).forEach(function (key) {
        if (typeof graphicsNs[key] === "function" && /^[A-Z]/.test(key)
            && excludedClasses.indexOf(key) === -1) {
          classes.push({ name: key, source: graphicsNsName, cls: graphicsNs[key] });
        }
      });
    }
    if (typeof HtmlSvgEdu !== "undefined") {
      Object.keys(HtmlSvgEdu).forEach(function (key) {
        if (typeof HtmlSvgEdu[key] === "function" && /^[A-Z]/.test(key)
            && excludedClasses.indexOf(key) === -1) {
          // Avoid duplicates (e.g. MathForm exists in both)
          if (!classes.some(function (c) { return c.name === key; })) {
            classes.push({ name: key, source: "HtmlSvgEdu", cls: HtmlSvgEdu[key] });
          }
        }
      });
    }

    // JS built-in constructors
    var jsBuiltins = [
      "Array", "ArrayBuffer", "Boolean", "DataView", "Date", "Error",
      "Float32Array", "Float64Array", "Function", "Int8Array", "Int16Array",
      "Int32Array", "Map", "Number", "Object", "Promise", "Proxy",
      "RegExp", "Set", "String", "Symbol", "TypeError", "Uint8Array",
      "Uint16Array", "Uint32Array", "URL", "URLSearchParams",
      "WeakMap", "WeakSet",
    ];
    jsBuiltins.forEach(function (name) {
      classes.push({ name: name, source: "JavaScript", cls: null });
    });

    // Filter by what the user has typed so far
    var filtered = classes.filter(function (c) {
      return c.name.toLowerCase().indexOf(typed.toLowerCase()) === 0;
    });

    // Sort: graphics classes first, then GUI (HtmlSvgEdu), then JS builtins
    function sourceOrder(s) {
      if (s === "HtmlSvgEdu") return 1;
      if (s === "JavaScript") return 2;
      return 0; // PixiJSEdu / SvgJSEdu
    }
    filtered.sort(function (a, b) {
      var diff = sourceOrder(a.source) - sourceOrder(b.source);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

    // Build hint items with constructor signature info
    var hintList = filtered.map(function (c) {
      var displayText = c.name;
      var signatureText = "";

      // Extract constructor params from serializationMap if available
      if (c.cls && c.cls.serializationMap && c.cls.serializationMap.constructor) {
        var params = Object.keys(c.cls.serializationMap.constructor);
        signatureText = "(" + params.join(", ") + ")";
        displayText = c.name + signatureText;
      }

      return {
        text: c.name,
        displayText: displayText,
        className: c.source !== "JavaScript" ? "cm-hint-library" : "cm-hint-builtin",
        render: function (element, self, data) {
          // Class name (bold)
          var nameSpan = document.createElement("span");
          nameSpan.className = "cm-hint-classname";
          nameSpan.textContent = c.name;
          element.appendChild(nameSpan);

          // Constructor signature
          if (signatureText) {
            var sigSpan = document.createElement("span");
            sigSpan.className = "cm-hint-signature";
            sigSpan.textContent = signatureText;
            element.appendChild(sigSpan);
          }

          // Source badge
          var badge = document.createElement("span");
          badge.className = "cm-hint-badge";
          badge.textContent = c.source;
          element.appendChild(badge);
        },
      };
    });

    return {
      list: hintList,
      from: { line: cursor.line, ch: fromCh },
      to: { line: cursor.line, ch: cursor.ch },
    };
  }

  // ── 2. Dot-operator member completion ──────────────────────────────
  // Extract the word before the dot (handles "myVar." and partial "myVar.se")
  var dotMatch = textBefore.match(/(\w+)\.(\w*)$/);
  if (dotMatch) {
    var varName = dotMatch[1];
    var partialMember = dotMatch[2]; // may be "" if cursor is right after the dot
    var memberFromCh = cursor.ch - partialMember.length;

    // Scan all lines in the editor for: let/const/var <varName> = new <ClassName>(
    var resolvedClass = null;
    var allCode = editor.getValue();
    var declRegex = new RegExp(
      "(?:const|let|var)\\s+" + varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
      "\\s*=\\s*new\\s+(\\w+)\\s*\\(",
    );
    var declMatch = allCode.match(declRegex);
    if (declMatch) {
      var className = declMatch[1];

      // Resolve the class from the active renderer namespace or HtmlSvgEdu
      var graphicsNs = getActiveGraphicsNamespace();
      if (graphicsNs && typeof graphicsNs[className] === "function") {
        resolvedClass = graphicsNs[className];
      } else if (typeof HtmlSvgEdu !== "undefined" && typeof HtmlSvgEdu[className] === "function") {
        resolvedClass = HtmlSvgEdu[className];
      }
      // Handle the "Board" alias (always available at top level)
      if (!resolvedClass && className === "Board") {
        if (typeof Board !== "undefined") resolvedClass = Board;
        else if (typeof BoardSVG !== "undefined") resolvedClass = BoardSVG;
      }
    }

    if (resolvedClass) {
      var memberHints = [];
      var smap = resolvedClass.serializationMap;
      var hintLang =
        window.i18n && typeof window.i18n.getCurrentLanguage === "function"
          ? window.i18n.getCurrentLanguage()
          : "en";

      if (smap) {
        // Collect setters (properties)
        if (smap.setter) {
          Object.keys(smap.setter).forEach(function (key) {
            var entry = smap.setter[key];
            var info = entry.info;
            var desc = info ? (info[hintLang] || info.en || info.de || "") : "";
            memberHints.push({
              name: key,
              kind: "property",
              example: entry.example || "",
              desc: desc,
            });
          });
        }

        // Collect methods
        if (smap.methods) {
          Object.keys(smap.methods).forEach(function (key) {
            var entry = smap.methods[key];
            var info = entry.info;
            var desc = info ? (info[hintLang] || info.en || info.de || "") : "";
            // Extract signature from example, e.g. "setFillColor(0xff0000)" → "(0xff0000)"
            var sig = "";
            if (entry.example) {
              var sigMatch = entry.example.match(/^\w+(\([^)]*\))/);
              if (sigMatch) sig = sigMatch[1];
            }
            memberHints.push({
              name: key,
              kind: "method",
              sig: sig,
              example: entry.example || "",
              desc: desc,
            });
          });
        }
      }

      // Filter by partial member name typed so far
      if (partialMember) {
        memberHints = memberHints.filter(function (h) {
          return h.name.toLowerCase().indexOf(partialMember.toLowerCase()) === 0;
        });
      }

      // Sort: properties first, then methods, alphabetically within each group
      memberHints.sort(function (a, b) {
        var aOrd = a.kind === "property" ? 0 : 1;
        var bOrd = b.kind === "property" ? 0 : 1;
        if (aOrd !== bOrd) return aOrd - bOrd;
        return a.name.localeCompare(b.name);
      });

      var hintItems = memberHints.map(function (h) {
        return {
          text: h.name,
          displayText: h.kind === "method" ? h.name + (h.sig || "()") : h.name,
          render: function (element, self, data) {
            // Kind icon
            var icon = document.createElement("span");
            icon.className = "cm-hint-kind";
            icon.textContent = h.kind === "property" ? "P" : "M";
            icon.title = h.kind === "property" ? "Property" : "Method";
            element.appendChild(icon);

            // Member name
            var nameSpan = document.createElement("span");
            nameSpan.className = "cm-hint-classname";
            nameSpan.textContent = h.name;
            element.appendChild(nameSpan);

            // Signature for methods
            if (h.kind === "method" && h.sig) {
              var sigSpan = document.createElement("span");
              sigSpan.className = "cm-hint-signature";
              sigSpan.textContent = h.sig;
              element.appendChild(sigSpan);
            }

            // Description
            if (h.desc) {
              var descSpan = document.createElement("span");
              descSpan.className = "cm-hint-desc";
              descSpan.textContent = h.desc;
              element.appendChild(descSpan);
            }
          },
        };
      });

      if (hintItems.length > 0) {
        return {
          list: hintItems,
          from: { line: cursor.line, ch: memberFromCh },
          to: { line: cursor.line, ch: cursor.ch },
        };
      }
    }

    // Fallback: try eval for global objects (e.g. Math., JSON.)
    try {
      var obj = eval(varName);
      if (obj) {
        var suggestions = Object.getOwnPropertyNames(obj)
          .concat(Object.keys(obj))
          .filter(function (item, pos, arr) { return arr.indexOf(item) === pos; });
        if (partialMember) {
          suggestions = suggestions.filter(function (s) {
            return s.toLowerCase().indexOf(partialMember.toLowerCase()) === 0;
          });
        }
        return {
          list: suggestions,
          from: { line: cursor.line, ch: memberFromCh },
          to: { line: cursor.line, ch: cursor.ch },
        };
      }
    } catch (e) {
      // no global object found — that's fine
    }
  }

  return { list: [], from: cursor, to: cursor };
});

// Add comprehensive styles for the editor
const style = document.createElement("style");
style.textContent = `
/* Runtime error styling */
.runtime-error-widget {
  background-color: rgba(244, 67, 54, 0.1);
  border-left: 3px solid #f44336;
  padding: 5px;
  margin: 5px 0;
  display: flex;
  align-items: center;
}

.error-icon {
  margin-right: 8px;
  color: #f44336;
}

.error-message {
  color: #f44336;
  font-family: monospace;
}

.runtime-error-line {
  background-color: rgba(244, 67, 54, 0.1);
  text-decoration: wavy underline #f44336;
}

/* Lint markers */
.CodeMirror-lint-marker-error,
.CodeMirror-lint-marker-warning {
  cursor: pointer;
  margin-left: 3px;
}

.CodeMirror-lint-mark-error {
  text-decoration: wavy underline #f44336;
}

.CodeMirror-lint-mark-warning {
  text-decoration: wavy underline #ff9800;
}

/* Bracket matching styles */
.CodeMirror-matchingbracket {
  background-color: rgba(99, 102, 241, 0.2) !important;
  color: #6366f1 !important;
  font-weight: bold;
  outline: 1px solid rgba(99, 102, 241, 0.5);
  outline-offset: -1px;
  border-radius: 2px;
}

.CodeMirror-nonmatchingbracket {
  background-color: rgba(244, 67, 54, 0.2) !important;
  color: #ef4444 !important;
  font-weight: bold;
  outline: 1px solid rgba(244, 67, 54, 0.5);
  outline-offset: -1px;
  border-radius: 2px;
}

/* Alternative subtle bracket matching (add .subtle class to use) */
.CodeMirror-matchingbracket.subtle {
  background-color: rgba(99, 102, 241, 0.1);
  color: inherit;
  outline: 1px solid rgba(99, 102, 241, 0.3);
  outline-offset: -1px;
  border-radius: 1px;
}

.CodeMirror-activeline-background {
  background: rgba(99, 102, 241, 0.1) !important;
}

.CodeMirror-cursor {
  border-left: 2px solid #6366f1;
  border-right: none;
  width: 0;
}

.CodeMirror-selected {
  background: rgba(99, 102, 241, 0.2) !important;
}

/* Matching text highlighting */
.cm-matchhighlight {
  background-color: rgba(255, 255, 0, 0.3);
  border-radius: 2px;
}

.CodeMirror {
  color: var(--text-light) !important;
}

.CodeMirror .CodeMirror-code {
  color: var(--text-light) !important;
}

.CodeMirror-lines {
  color: var(--text-light) !important;
}

.CodeMirror .cm-variable {
  color: var(--text-light) !important;
}

.CodeMirror .cm-variable-2 {
  color: var(--text-light) !important;
}

.CodeMirror .cm-variable-3 {
  color: var(--text-light) !important;
}

.CodeMirror .cm-def {
  color: var(--text-light) !important;
}

.CodeMirror .cm-property {
  color: var(--text-light) !important;
}

.CodeMirror .cm-atom {
  color: var(--text-light) !important;
}

.CodeMirror .cm-meta {
  color: var(--text-light) !important;
}

.CodeMirror .cm-qualifier {
  color: var(--text-light) !important;
}

.CodeMirror .cm-builtin {
  color: var(--text-light) !important;
}

.CodeMirror .cm-bracket {
  color: var(--text-light) !important;
}

.CodeMirror .cm-tag {
  color: var(--text-light) !important;
}

.CodeMirror .cm-attribute {
  color: var(--text-light) !important;
}

.CodeMirror .cm-comment {
  color: #808080 !important;
  font-style: italic;
}

/* Narrow line-number column */
.CodeMirror-linenumbers {
  width: 28px !important;
  min-width: 20px !important;
}

.CodeMirror-linenumber {
  padding: 0 3px 0 2px !important;
  min-width: 20px !important;
  text-align: right !important;
}

/* Performance optimisations for faster double-click response */
.CodeMirror {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}

.CodeMirror-lines {
  cursor: text;
  will-change: auto;
}

.CodeMirror-code > div:hover {
  transition: none !important;
}

/* Disable transitions during selection for snappier feel */
.CodeMirror-selected,
.CodeMirror-selectedtext,
.CodeMirror-line::selection,
.CodeMirror-line > span::selection,
.CodeMirror-line > span > span::selection {
  transition: none !important;
}

.CodeMirror-cursors {
  animation: blink 1s step-end infinite;
}

@keyframes blink {
  0% { opacity: 1; }
  50% { opacity: 0; }
  100% { opacity: 1; }
}

.CodeMirror-sizer {
  min-height: auto !important;
}

.CodeMirror-vscrollbar,
.CodeMirror-hscrollbar {
  outline: none;
}

.CodeMirror {
  font-size: 15px !important;
}

.CodeMirror-lines {
  line-height: 1.4 !important;
}

/* ── Autocomplete hint styles ────────────────────────────────────── */
.CodeMirror-hints {
  max-height: 260px !important;
  min-width: 280px !important;
  font-family: 'Consolas', 'Monaco', 'Menlo', monospace !important;
  font-size: 13px !important;
  border: 1px solid rgba(0,0,0,0.15) !important;
  border-radius: 6px !important;
  box-shadow: 0 4px 16px rgba(0,0,0,0.15) !important;
  padding: 4px 0 !important;
  overflow-y: auto !important;
}

.CodeMirror-hint {
  padding: 4px 10px !important;
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  white-space: nowrap !important;
  cursor: pointer !important;
}

li.CodeMirror-hint-active {
  background: #4a90d9 !important;
  color: #fff !important;
}

li.CodeMirror-hint-active .cm-hint-signature {
  color: rgba(255,255,255,0.75) !important;
}

li.CodeMirror-hint-active .cm-hint-badge {
  background: rgba(255,255,255,0.2) !important;
  color: #fff !important;
}

.cm-hint-classname {
  font-weight: 600;
}

.cm-hint-signature {
  color: #888;
  font-weight: 400;
  font-size: 0.92em;
}

.cm-hint-badge {
  margin-left: auto;
  font-size: 0.78em;
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(99, 102, 241, 0.1);
  color: #6366f1;
  font-weight: 500;
}

.cm-hint-builtin .cm-hint-badge {
  background: rgba(150, 150, 150, 0.12);
  color: #888;
}

/* Kind indicator (P = Property, M = Method) */
.cm-hint-kind {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 3px;
  font-size: 0.75em;
  font-weight: 700;
  flex-shrink: 0;
}

.cm-hint-kind[title="Property"] {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
}

.cm-hint-kind[title="Method"] {
  background: rgba(168, 85, 247, 0.15);
  color: #a855f7;
}

li.CodeMirror-hint-active .cm-hint-kind {
  background: rgba(255,255,255,0.2) !important;
  color: #fff !important;
}

.cm-hint-desc {
  margin-left: auto;
  font-size: 0.78em;
  color: #888;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
}

li.CodeMirror-hint-active .cm-hint-desc {
  color: rgba(255,255,255,0.7) !important;
}
`;
document.head.appendChild(style);

// Main initialization
document.addEventListener("DOMContentLoaded", () => {
  const textarea = document.getElementById("code");

  const initialTheme = window.getCodeMirrorTheme
    ? window.getCodeMirrorTheme()
    : "neat";

  editor = CodeMirror.fromTextArea(textarea, {
    // Name des Codefensters für Vorlesesoftware (B-011, 3.19.22)
    screenReaderLabel: window.i18n
      ? window.i18n.translate("code_editor_label")
      : "Code",
    mode: "javascript",
    theme: initialTheme,
    lineNumbers: true,
    lineWrapping: true,
    foldGutter: true,
    gutters: [
      "CodeMirror-linenumbers",
      "CodeMirror-foldgutter",
      "CodeMirror-lint-markers",
      "custom-gutter",
    ],

    autoIndent: true,
    smartIndent: true,
    electricChars: true,
    indentUnit: 2,
    tabSize: 2,
    indentWithTabs: false,

    matchBrackets: true,
    autoCloseBrackets: true,

    styleActiveLine: true,
    showCursorWhenSelecting: true,
    dragDrop: true,

    configureMouse: function (cm, repeat, event) {
      if (repeat === "double") {
        const pos = cm.coordsChar({ left: event.clientX, top: event.clientY });
        const word = cm.findWordAt(pos);
        cm.setSelection(word.anchor, word.head);
        return { unit: "word" };
      }
      return {};
    },

    viewportMargin: 10,
    maxHighlightLength: 10000,

    extraKeys: {
      "Ctrl-Space": "autocomplete",
      Tab: function (cm) {
        if (cm.getSelection()) {
          cm.indentSelection("add");
        } else {
          if (cm.options.indentWithTabs) {
            cm.replaceSelection("\t");
          } else {
            const spaces = Array(cm.getOption("indentUnit") + 1).join(" ");
            cm.replaceSelection(spaces);
          }
        }
      },
      "Shift-Tab": function (cm) {
        cm.indentSelection("subtract");
      },
      "Ctrl-/": function (cm) {
        cm.toggleComment();
      },
      "Ctrl-D": function (cm) {
        const cursor = cm.getCursor();
        const line = cm.getLine(cursor.line);
        cm.replaceRange(line + "\n", { line: cursor.line + 1, ch: 0 });
      },
      // Mac: Cmd variants of the same shortcuts
      "Cmd-/": function (cm) {
        cm.toggleComment();
      },
      "Cmd-D": function (cm) {
        const cursor = cm.getCursor();
        const line = cm.getLine(cursor.line);
        cm.replaceRange(line + "\n", { line: cursor.line + 1, ch: 0 });
      },
      "Alt-Up": function (cm) {
        const cursor = cm.getCursor();
        const line = cm.getLine(cursor.line);
        if (cursor.line > 0) {
          const prevLine = cm.getLine(cursor.line - 1);
          cm.replaceRange(
            line + "\n",
            { line: cursor.line - 1, ch: 0 },
            { line: cursor.line, ch: 0 },
          );
          cm.replaceRange(
            prevLine,
            { line: cursor.line, ch: 0 },
            { line: cursor.line + 1, ch: 0 },
          );
          cm.setCursor({ line: cursor.line - 1, ch: cursor.ch });
        }
      },
      "Alt-Down": function (cm) {
        const cursor = cm.getCursor();
        const line = cm.getLine(cursor.line);
        if (cursor.line < cm.lineCount() - 1) {
          const nextLine = cm.getLine(cursor.line + 1);
          cm.replaceRange(
            nextLine + "\n",
            { line: cursor.line, ch: 0 },
            { line: cursor.line + 1, ch: 0 },
          );
          cm.replaceRange(
            line,
            { line: cursor.line + 1, ch: 0 },
            { line: cursor.line + 2, ch: 0 },
          );
          cm.setCursor({ line: cursor.line + 1, ch: cursor.ch });
        }
      },
    },

    lint: true,
    hintOptions: { hint: CodeMirror.hint.custom },

    highlightSelectionMatches: {
      minChars: 2,
      trim: true,
      style: "matchhighlight",
      delay: 50,
    },
  });

  editor.setOption("pollInterval", 50);

  let changeEventsEnabled = false;

  editor.on("beforeChange", function (cm, changeObj) {
    if (
      changeObj.text.length === 2 &&
      changeObj.text[0] === "" &&
      changeObj.text[1] === ""
    ) {
      const pos = changeObj.from;
      const prevChar = cm.getRange(
        { line: pos.line, ch: Math.max(0, pos.ch - 1) },
        pos,
      );

      const nextChar = cm.getRange(pos, { line: pos.line, ch: pos.ch + 1 });

      if (
        (prevChar === "{" && nextChar === "}") ||
        (prevChar === "[" && nextChar === "]") ||
        (prevChar === "(" && nextChar === ")")
      ) {
        const line = cm.getLine(pos.line);
        const indent = line.match(/^\s*/)[0];
        const indentUnit = " ".repeat(cm.getOption("indentUnit"));

        const newIndent = indent + indentUnit;

        changeObj.update(changeObj.from, changeObj.to, ["", newIndent, indent]);

        setTimeout(() => {
          cm.setCursor({ line: pos.line + 1, ch: newIndent.length });
        }, 0);
      }
    }
  });

  editor.on("inputRead", function (cm, changeObj) {
    if (changeObj.text[0] === ".") {
      cm.showHint();
    }

    // Trigger autocomplete after "new " (space after new keyword)
    if (changeObj.text[0] === " " || /^[A-Za-z]$/.test(changeObj.text[0])) {
      var cur = cm.getCursor();
      var lineSoFar = cm.getLine(cur.line).slice(0, cur.ch);
      if (/\bnew\s+\w*$/.test(lineSoFar)) {
        cm.showHint({ completeSingle: false });
      }
    }

    if (changeObj.text[0] === "}" || changeObj.text[0] === "]") {
      const pos = changeObj.from;
      cm.indentLine(pos.line);
    }
  });

  addTab();
  resizeEditor();

  let copyBtnTimeout = null;
  editor.on("cursorActivity", function (cm) {
    if (copyBtnTimeout) clearTimeout(copyBtnTimeout);

    copyBtnTimeout = setTimeout(() => {
      const selectedText = cm.getSelection();
      const copyBtn = document.getElementById("copy-btn");
      if (copyBtn) {
        copyBtn.style.display = selectedText ? "inline-flex" : "none";
      }
    }, 10);
  });

  setTimeout(() => {
    changeEventsEnabled = true;

    editor.on("change", () => {
      if (!changeEventsEnabled) return;

      const code = editor.getValue();

      if (window.contentMarks) {
        window.contentMarks.forEach((mark) => mark.clear());
        window.contentMarks = [];
      } else {
        window.contentMarks = [];
      }

      // 1. Mask SVG literals
      const svgRegex = /`?<svg[\s\S]*?<\/svg>`?/gi;
      let match;

      while ((match = svgRegex.exec(code)) !== null) {
        const startIndex = match.index;
        const endIndex = match.index + match[0].length;

        const span = document.createElement("span");
        span.textContent = "🎨 SVG";
        span.style.color = "#6B7280";
        span.style.fontStyle = "italic";
        span.style.fontWeight = "500";
        span.style.backgroundColor = "rgba(99, 102, 241, 0.1)";
        span.style.border = "1px solid rgba(99, 102, 241, 0.3)";
        span.style.padding = "3px 8px";
        span.style.borderRadius = "6px";
        span.style.cursor = "text";
        span.style.fontSize = "0.9em";
        span.style.letterSpacing = "0.5px";

        span.setAttribute("data-svg-content", match[0]);

        const mark = editor.markText(
          editor.posFromIndex(startIndex),
          editor.posFromIndex(endIndex),
          {
            replacedWith: span,
            atomic: true,
            handleMouseEvents: true,
          },
        );

        span.addEventListener("click", function () {
          const pos = editor.posFromIndex(endIndex);
          editor.setCursor(pos);
          editor.focus();
        });

        window.contentMarks.push(mark);
      }

      // 2. Mask base64 PNG literals
      const base64PngRegex = /"data:image\/png;base64,[A-Za-z0-9+/=]+"/gi;
      base64PngRegex.lastIndex = 0;

      while ((match = base64PngRegex.exec(code)) !== null) {
        const startIndex = match.index;
        const endIndex = match.index + match[0].length;

        const span = document.createElement("span");
        span.textContent = "🎨 PNG";
        span.style.color = "#059669";
        span.style.fontStyle = "italic";
        span.style.fontWeight = "500";
        span.style.backgroundColor = "rgba(5, 150, 105, 0.1)";
        span.style.border = "1px solid rgba(5, 150, 105, 0.3)";
        span.style.padding = "3px 8px";
        span.style.borderRadius = "6px";
        span.style.cursor = "text";
        span.style.fontSize = "0.9em";
        span.style.letterSpacing = "0.5px";

        span.setAttribute("data-base64-content", match[0]);

        const base64Length = match[0].length;
        const sizeKB = Math.round((base64Length * 0.75) / 1024);
        span.title = `Base64 PNG (≈${sizeKB}KB)`;

        const mark = editor.markText(
          editor.posFromIndex(startIndex),
          editor.posFromIndex(endIndex),
          {
            replacedWith: span,
            atomic: true,
            handleMouseEvents: true,
          },
        );

        span.addEventListener("click", function () {
          const pos = editor.posFromIndex(endIndex);
          editor.setCursor(pos);
          editor.focus();
        });

        window.contentMarks.push(mark);
      }

      // 3. Mask other base64 image formats
      const base64ImageRegex =
        /"data:image\/(jpeg|jpg|gif|webp|bmp);base64,[A-Za-z0-9+/=]+"/gi;
      base64ImageRegex.lastIndex = 0;

      while ((match = base64ImageRegex.exec(code)) !== null) {
        const startIndex = match.index;
        const endIndex = match.index + match[0].length;
        const imageType = match[1].toUpperCase();

        const span = document.createElement("span");
        span.textContent = `🖼️ ${imageType}`;
        span.style.color = "#DC2626";
        span.style.fontStyle = "italic";
        span.style.fontWeight = "500";
        span.style.backgroundColor = "rgba(220, 38, 38, 0.1)";
        span.style.border = "1px solid rgba(220, 38, 38, 0.3)";
        span.style.padding = "3px 8px";
        span.style.borderRadius = "6px";
        span.style.cursor = "text";
        span.style.fontSize = "0.9em";
        span.style.letterSpacing = "0.5px";

        span.setAttribute("data-base64-content", match[0]);

        const base64Length = match[0].length;
        const sizeKB = Math.round((base64Length * 0.75) / 1024);
        span.title = `Base64 ${imageType} (≈${sizeKB}KB)`;

        const mark = editor.markText(
          editor.posFromIndex(startIndex),
          editor.posFromIndex(endIndex),
          {
            replacedWith: span,
            atomic: true,
            handleMouseEvents: true,
          },
        );

        span.addEventListener("click", function () {
          const pos = editor.posFromIndex(endIndex);
          editor.setCursor(pos);
          editor.focus();
        });

        window.contentMarks.push(mark);
      }

      // 3b. Mask base64 audio (SimpleMP3, E-012)
      const base64AudioRegex =
        /"data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/=]+"/gi;
      base64AudioRegex.lastIndex = 0;

      while ((match = base64AudioRegex.exec(code)) !== null) {
        const startIndex = match.index;
        const endIndex = match.index + match[0].length;

        const span = document.createElement("span");
        span.textContent = "🔊 MP3";
        span.style.color = "#B45309";
        span.style.fontStyle = "italic";
        span.style.fontWeight = "500";
        span.style.backgroundColor = "rgba(217, 119, 6, 0.1)";
        span.style.border = "1px solid rgba(217, 119, 6, 0.35)";
        span.style.padding = "3px 8px";
        span.style.borderRadius = "6px";
        span.style.cursor = "text";
        span.style.fontSize = "0.9em";
        span.style.letterSpacing = "0.5px";

        span.setAttribute("data-base64-content", match[0]);

        const base64Length = match[0].length;
        const sizeKB = Math.max(1, Math.round((base64Length * 0.75) / 1024));
        span.textContent = `🔊 MP3 (≈${sizeKB} KB)`;
        span.title = `Base64 MP3 (≈${sizeKB}KB)`;

        const mark = editor.markText(
          editor.posFromIndex(startIndex),
          editor.posFromIndex(endIndex),
          {
            replacedWith: span,
            atomic: true,
            handleMouseEvents: true,
          },
        );

        span.addEventListener("click", function () {
          const pos = editor.posFromIndex(endIndex);
          editor.setCursor(pos);
          editor.focus();
        });

        window.contentMarks.push(mark);
      }

      // 4. Mask X3D scene literals
      const x3dRegex = /`[^`]*<scene[\s\S]*?<\/scene>[^`]*`/gi;
      x3dRegex.lastIndex = 0;

      while ((match = x3dRegex.exec(code)) !== null) {
        const startIndex = match.index;
        const endIndex = match.index + match[0].length;

        const span = document.createElement("span");
        span.textContent = "🌐 X3D";
        span.style.color = "#7C3AED";
        span.style.fontStyle = "italic";
        span.style.fontWeight = "500";
        span.style.backgroundColor = "rgba(124, 58, 237, 0.1)";
        span.style.border = "1px solid rgba(124, 58, 237, 0.3)";
        span.style.padding = "3px 8px";
        span.style.borderRadius = "6px";
        span.style.cursor = "text";
        span.style.fontSize = "0.9em";
        span.style.letterSpacing = "0.5px";

        span.setAttribute("data-x3d-content", match[0]);

        const x3dLength = match[0].length;
        const lines = match[0].split("\n").length;
        span.title = `X3D Scene (${x3dLength} chars, ${lines} lines)`;

        const mark = editor.markText(
          editor.posFromIndex(startIndex),
          editor.posFromIndex(endIndex),
          {
            replacedWith: span,
            atomic: true,
            handleMouseEvents: true,
          },
        );

        span.addEventListener("click", function () {
          const pos = editor.posFromIndex(endIndex);
          editor.setCursor(pos);
          editor.focus();
        });

        window.contentMarks.push(mark);
      }

      // 5. Model3D: Knopf "3D-Editor" hinter der Szenen-Adresse (4.5.0, src/scene3d.js)
      if (window.OAL3D && code.indexOf("Model3D") !== -1) {
        window.OAL3D.decorateEditor(editor, window.contentMarks);
      }

      // Refresh editor so scrollbar reflects collapsed content size
      setTimeout(() => editor.refresh(), 0);
    });

    editor.on("changes", () => {
      setTimeout(updateGutterButtons, 100);
    });

    updateGutterButtons();
  }, 100);

  window.addEventListener("resize", resizeEditor);

  const formElement = document.querySelector("form");
  if (formElement) {
    formElement.style.display = "none";
  }
});
