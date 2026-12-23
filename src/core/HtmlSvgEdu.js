/**
 * HtmlSvgEdu - Educational Animation Library
 * Version: 1.0.1
 * Author: Sebastian Rikowski
 * License: MIT
 *
 * Copyright (c) 2025 Sebastian Rikowski
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const HtmlSvgEdu = {};
HtmlSvgEdu.Component = class Component {
  static serializationMap = {
    description: {
      de: "Basis-Klasse für alle HTML UI Komponenten",
      en: "Base class for all HTML UI components",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myComponent = new Component();",
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
    },
  };
  constructor() {
    this._x = 0;
    this._y = 0;
    this._element = null;
    this._visible = true;
  }
  static updateContainerScale(scaleValue) {
    const container = document.getElementById("pixi-ui-overlay");
    if (container) {
      container.style.transform = "scale(" + scaleValue + ")";
      container.style.transformOrigin = "top left";
    }
    // Ebene unter der Grafik für Model3D.setBehindGraphics (5.6.0)
    const under = document.getElementById("oal-model3d-underlay");
    if (under) {
      under.style.transform = "scale(" + scaleValue + ")";
      under.style.transformOrigin = "top left";
    }
  }
  _createElement(type) {
    const element = document.createElement(type);
    element.classList.add("pixi-html-ui");
    const uiContainer =
      document.getElementById("pixi-ui-overlay") || this._createUiContainer();
    uiContainer.appendChild(element);
    this._element = element;
    this._applyPosition();
    Board[INSTANCE_KEY].addChild(this);
    return element;
  }
  _createUiContainer() {
    const container = document.createElement("div");
    container.id = "pixi-ui-overlay";
    container.style.position = "absolute";
    container.style.top = "0";
    container.style.left = "0";
    container.style.width = "100%";
    container.style.height = "100%";
    container.style.pointerEvents = "none";
    document.getElementById("canvas-container").appendChild(container);
    return container;
  }
  _applyPosition() {
    if (!this._element) return;
    const boardHeight = Board[INSTANCE_KEY].height;
    this._element.style.position = "absolute";
    this._element.style.left = this._x + "px";
    this._element.style.top = this._y + "px";
  }
  set x(value) {
    this._x = value;
    this._applyPosition();
  }
  get x() {
    return this._x;
  }
  set y(value) {
    this._y = value;
    this._applyPosition();
  }
  get y() {
    return this._y;
  }
  // Sichtbarkeit: Beim Ausblenden wird die bisherige display-Angabe gemerkt
  // und beim Einblenden wiederhergestellt. Bis 3.19.22 wurde beim Einblenden
  // immer "block" gesetzt – das zerstörte das Flex-Layout von NumericStepper
  // (Pfeil-Knöpfe verschwanden), ButtonSlider und Button (Beschriftung nicht
  // mehr mittig), sobald visible gesetzt wurde (K-027).
  set visible(value) {
    this._visible = value;
    if (!this._element) return;
    const style = this._element.style;
    if (this._visible) {
      if (style.display === "none") {
        style.display = this._displayBeforeHide || "";
      }
    } else if (style.display !== "none") {
      this._displayBeforeHide = style.display;
      style.display = "none";
    }
    if (!this._visible && HtmlSvgEdu.Component._tipOwner === this) {
      HtmlSvgEdu.Component._hideTooltip(true);
    }
  }
  get visible() {
    return this._visible;
  }
  remove() {
    if (HtmlSvgEdu.Component._tipOwner === this) {
      HtmlSvgEdu.Component._hideTooltip(true);
    }
    this._removeTooltipDescription();
    if (this._element && this._element.parentNode) {
      this._element.parentNode.removeChild(this._element);
    }
  }
  // ---------- Tooltip (Hinweistext) ----------
  // Eigener, barrierefreier Tooltip statt des Browser-"title": erscheint bei
  // Maus (kurze Verzögerung), Tastaturfokus (Tab) und langem Antippen (Touch),
  // lässt sich mit Esc schließen und bleibt stehen, solange die Maus auf dem
  // Hinweis liegt (WCAG 1.4.13). Bildschirmleser bekommen den Text über
  // aria-describedby. Alle Komponenten nutzen eine gemeinsame Blase in der
  // Komponenten-Ebene – sie skaliert also mit der Bühne.
  setTooltip(text, position) {
    const value =
      text === undefined || text === null ? "" : String(text).trim();
    const positions = ["top", "bottom", "left", "right"];
    this._tooltipPosition = positions.includes(position) ? position : "top";
    if (!value) {
      this._tooltipText = "";
      this._removeTooltipDescription();
      if (HtmlSvgEdu.Component._tipOwner === this) {
        HtmlSvgEdu.Component._hideTooltip(true);
      }
      return;
    }
    // "\n" als Zeilenwechsel (Editor verdoppelt Backslashes), <br> ebenso
    this._tooltipText = value.replace(/\\n|<br\s*\/?>/gi, "\n");
    if (!this._element) return;
    this._setupTooltipEvents();
    this._updateTooltipDescription();
    if (HtmlSvgEdu.Component._tipOwner === this) {
      HtmlSvgEdu.Component._showTooltip(this);
    }
  }
  _setupTooltipEvents() {
    if (this._tooltipEventsReady || !this._element) return;
    this._tooltipEventsReady = true;
    const C = HtmlSvgEdu.Component;
    const el = this._element;
    C._installTooltipKeyHandler();
    // Maus und Stift: zeigen, sobald der Zeiger kurz ruht – und zwar dort,
    // wo er ruht (über der Pfeilspitze, damit der Pfeil nichts verdeckt)
    const restart = (e) => {
      if (e.pointerType === "touch" || !this._tooltipText) return;
      this._tipPointer = { x: e.clientX, y: e.clientY };
      if (C._tipOwner === this) return; // schon sichtbar: nicht mitwandern
      C._cancelTooltipHide();
      clearTimeout(this._tipShowTimer);
      this._tipShowTimer = setTimeout(
        () => C._showTooltip(this, this._tipPointer),
        400,
      );
    };
    el.addEventListener("pointerenter", restart);
    el.addEventListener("pointermove", restart);
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "touch") return;
      clearTimeout(this._tipShowTimer);
      if (C._tipOwner === this && !this._tipFocused) C._scheduleTooltipHide();
    });
    // Klick mit der Maus schließt den Hinweis
    el.addEventListener("pointerdown", (e) => {
      clearTimeout(this._tipShowTimer);
      if (e.pointerType !== "touch") {
        if (C._tipOwner === this) C._hideTooltip(true);
        return;
      }
      // Touch: langes Antippen (0,5 s) zeigt den Hinweis
      if (!this._tooltipText) return;
      this._tipTouchStart = { x: e.clientX, y: e.clientY };
      clearTimeout(this._tipLongPressTimer);
      this._tipLongPressTimer = setTimeout(() => {
        this._tipLongPress = true;
        C._showTooltip(this);
      }, 500);
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch" || !this._tipTouchStart) return;
      const dx = e.clientX - this._tipTouchStart.x;
      const dy = e.clientY - this._tipTouchStart.y;
      if (dx * dx + dy * dy > 100) clearTimeout(this._tipLongPressTimer);
    });
    const endTouch = (e) => {
      if (e.pointerType !== "touch") return;
      clearTimeout(this._tipLongPressTimer);
      this._tipTouchStart = null;
      if (this._tipLongPress && C._tipOwner === this) {
        C._scheduleTooltipHide(2500);
      }
    };
    el.addEventListener("pointerup", endTouch);
    el.addEventListener("pointercancel", endTouch);
    // Nach langem Antippen keinen Klick auslösen (man wollte nur den Hinweis)
    el.addEventListener(
      "click",
      (e) => {
        if (this._tipLongPress) {
          this._tipLongPress = false;
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    el.addEventListener("contextmenu", (e) => {
      if (this._tipLongPress) e.preventDefault();
    });
    // Tastatur: sofort zeigen, wenn per Tab fokussiert
    el.addEventListener("focusin", (e) => {
      if (!this._tooltipText) return;
      this._addTooltipDescription(e.target);
      let keyboard = true;
      try {
        keyboard = e.target.matches(":focus-visible");
      } catch (err) {}
      if (!keyboard) return;
      this._tipFocused = true;
      C._cancelTooltipHide();
      C._showTooltip(this);
    });
    el.addEventListener("focusout", (e) => {
      if (e.relatedTarget && el.contains(e.relatedTarget)) return;
      this._tipFocused = false;
      if (C._tipOwner === this) C._hideTooltip(true);
    });
  }
  // Unsichtbarer Beschreibungstext für Bildschirmleser (aria-describedby)
  _updateTooltipDescription() {
    const overlay = this._element && this._element.parentNode;
    if (!overlay) return;
    if (!this._tipDescId) {
      HtmlSvgEdu.Component._tipCounter =
        (HtmlSvgEdu.Component._tipCounter || 0) + 1;
      this._tipDescId = "oal-tooltip-desc-" + HtmlSvgEdu.Component._tipCounter;
    }
    let desc = document.getElementById(this._tipDescId);
    if (!desc) {
      desc = document.createElement("span");
      desc.id = this._tipDescId;
      desc.hidden = true;
      overlay.appendChild(desc);
    }
    desc.textContent = this._tooltipText;
    this._addTooltipDescription(this._element);
    this._element
      .querySelectorAll("button, input, select, textarea, [tabindex]")
      .forEach((node) => this._addTooltipDescription(node));
  }
  _addTooltipDescription(node) {
    if (!node || !this._tipDescId || !node.setAttribute) return;
    const ids = (node.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter(Boolean);
    if (!ids.includes(this._tipDescId)) {
      ids.push(this._tipDescId);
      node.setAttribute("aria-describedby", ids.join(" "));
    }
  }
  _removeTooltipDescription() {
    if (!this._tipDescId) return;
    const desc = document.getElementById(this._tipDescId);
    if (desc && desc.parentNode) desc.parentNode.removeChild(desc);
    if (this._element) {
      const nodes = [this._element].concat(
        Array.from(this._element.querySelectorAll("[aria-describedby]")),
      );
      nodes.forEach((node) => {
        const ids = (node.getAttribute("aria-describedby") || "")
          .split(/\s+/)
          .filter((id) => id && id !== this._tipDescId);
        if (ids.length) node.setAttribute("aria-describedby", ids.join(" "));
        else node.removeAttribute("aria-describedby");
      });
    }
  }
  static _getTooltipElement() {
    const overlay = document.getElementById("pixi-ui-overlay");
    if (!overlay) return null;
    let tip = HtmlSvgEdu.Component._tipElement;
    if (!tip || tip.parentNode !== overlay) {
      tip = document.createElement("div");
      tip.className = "oal-tooltip";
      tip.setAttribute("aria-hidden", "true");
      Object.assign(tip.style, {
        position: "absolute",
        left: "0px",
        top: "0px",
        zIndex: "10000",
        display: "none",
        boxSizing: "border-box",
        // max-content: sonst bricht der Text bei verkleinerter Bühne um,
        // weil die Ebene im Layout schmaler ist als die Bühne
        width: "max-content",
        maxWidth: "300px",
        padding: "6px 10px",
        background: "rgba(40, 40, 40, 0.94)",
        color: "#ffffff",
        fontFamily: "Arial, sans-serif",
        fontSize: "15px",
        lineHeight: "1.35",
        textAlign: "left",
        whiteSpace: "pre-line",
        overflowWrap: "break-word",
        borderRadius: "5px",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.25)",
        pointerEvents: "auto",
        opacity: "0",
        transition: "opacity 0.12s ease-out",
      });
      // Maus darf auf den Hinweis wandern, ohne dass er verschwindet
      tip.addEventListener("pointerenter", () =>
        HtmlSvgEdu.Component._cancelTooltipHide(),
      );
      tip.addEventListener("pointerleave", () =>
        HtmlSvgEdu.Component._scheduleTooltipHide(),
      );
      overlay.appendChild(tip);
      HtmlSvgEdu.Component._tipElement = tip;
    } else if (tip !== overlay.lastElementChild) {
      overlay.appendChild(tip); // immer über allen Komponenten
    }
    return tip;
  }
  // point: Mausposition (clientX/Y) – dann steht der Hinweis an der
  // Pfeilspitze; ohne point (Tastatur, Touch) steht er am Element.
  static _showTooltip(owner, point) {
    const C = HtmlSvgEdu.Component;
    if (!owner || !owner._tooltipText || !owner._element) return;
    if (!owner._element.isConnected || !owner._visible) return;
    const tip = C._getTooltipElement();
    if (!tip) return;
    C._cancelTooltipHide();
    if (C._tipOwner && C._tipOwner !== owner) {
      C._tipOwner._tipLongPress = false;
    }
    if (point || C._tipOwner !== owner) {
      // Mauspunkt relativ zum Element merken (Anteil an Breite/Höhe),
      // damit der Hinweis mitwandert, wenn sich das Element bewegt
      owner._tipAnchor = null;
      if (point) {
        const r = owner._element.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          owner._tipAnchor = {
            fx: Math.max(0, Math.min(1, (point.x - r.left) / r.width)),
            fy: Math.max(0, Math.min(1, (point.y - r.top) / r.height)),
          };
        }
      }
    }
    C._tipOwner = owner;
    tip.textContent = owner._tooltipText;
    tip.style.display = "block";
    C._positionTooltip();
    let reduce = false;
    try {
      reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (err) {}
    tip.style.transition = reduce ? "none" : "opacity 0.12s ease-out";
    requestAnimationFrame(() => {
      if (C._tipOwner === owner) tip.style.opacity = "1";
    });
    // Während der Hinweis sichtbar ist: mitwandern, wenn sich das Element
    // bewegt; verschwinden, wenn es ausgeblendet oder entfernt wird
    if (!C._tipFrame) {
      const follow = () => {
        const o = C._tipOwner;
        if (!o) {
          C._tipFrame = null;
          return;
        }
        if (!o._element || !o._element.isConnected || !o._visible) {
          C._tipFrame = null;
          C._hideTooltip(true);
          return;
        }
        C._positionTooltip();
        C._tipFrame = requestAnimationFrame(follow);
      };
      C._tipFrame = requestAnimationFrame(follow);
    }
  }
  static _positionTooltip() {
    const C = HtmlSvgEdu.Component;
    const owner = C._tipOwner;
    const tip = C._tipElement;
    if (!owner || !tip || !owner._element) return;
    const overlay = tip.parentNode;
    if (!overlay) return;
    const oRect = overlay.getBoundingClientRect();
    const scale =
      overlay.offsetWidth > 0 ? oRect.width / overlay.offsetWidth || 1 : 1;
    const r = owner._element.getBoundingClientRect();
    const ex = (r.left - oRect.left) / scale;
    const ey = (r.top - oRect.top) / scale;
    const ew = r.width / scale;
    const eh = r.height / scale;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let board = null;
    try {
      board = Board[INSTANCE_KEY];
    } catch (err) {}
    const stageW = (board && board.width) || overlay.offsetWidth || 1280;
    const stageH = (board && board.height) || overlay.offsetHeight || 720;
    const gap = 8;
    const margin = 4;
    const place = (pos) => {
      if (pos === "bottom") return { x: ex + ew / 2 - tw / 2, y: ey + eh + gap };
      if (pos === "left") return { x: ex - tw - gap, y: ey + eh / 2 - th / 2 };
      if (pos === "right") return { x: ex + ew + gap, y: ey + eh / 2 - th / 2 };
      return { x: ex + ew / 2 - tw / 2, y: ey - th - gap };
    };
    // Oben/unten: nur die Höhe muss passen (seitlich wird verschoben);
    // links/rechts: nur die Breite. Sonst auf die Gegenseite klappen.
    const fits = (p, pos) =>
      pos === "top" || pos === "bottom"
        ? p.y >= margin && p.y + th <= stageH - margin
        : p.x >= margin && p.x + tw <= stageW - margin;
    const wanted = owner._tooltipPosition || "top";
    const anchor = owner._tipAnchor;
    if (anchor) {
      // Maus: Pfeilspitze bei (ax, ay); der Pfeil hängt nach rechts unten
      const ax = ex + anchor.fx * ew;
      const ay = ey + anchor.fy * eh;
      const cursorBelow = 24; // Platz für den Pfeil unter der Spitze
      let q;
      if (wanted === "left" || wanted === "right") {
        const y = ay - th / 2;
        const leftP = { x: ex - tw - gap, y: y };
        const rightP = { x: ex + ew + gap, y: y };
        const first = wanted === "left" ? leftP : rightP;
        const second = wanted === "left" ? rightP : leftP;
        const fitsX = (c) => c.x >= margin && c.x + tw <= stageW - margin;
        q = fitsX(first) ? first : fitsX(second) ? second : first;
      } else {
        const above = { x: ax - tw / 2, y: ay - th - gap };
        const below = { x: ax - tw / 2, y: ay + cursorBelow };
        const fitsY = (c) => c.y >= margin && c.y + th <= stageH - margin;
        const first = wanted === "bottom" ? below : above;
        const second = wanted === "bottom" ? above : below;
        q = fitsY(first) ? first : fitsY(second) ? second : first;
      }
      q.x = Math.max(margin, Math.min(q.x, stageW - tw - margin));
      q.y = Math.max(margin, Math.min(q.y, stageH - th - margin));
      tip.style.left = Math.round(q.x) + "px";
      tip.style.top = Math.round(q.y) + "px";
      return;
    }
    const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" };
    const order = [wanted, opposite[wanted], "top", "bottom"];
    let p = null;
    for (const pos of order) {
      const candidate = place(pos);
      if (fits(candidate, pos)) {
        p = candidate;
        break;
      }
    }
    if (!p) p = place(wanted);
    p.x = Math.max(margin, Math.min(p.x, stageW - tw - margin));
    p.y = Math.max(margin, Math.min(p.y, stageH - th - margin));
    tip.style.left = Math.round(p.x) + "px";
    tip.style.top = Math.round(p.y) + "px";
  }
  static _scheduleTooltipHide(delay) {
    const C = HtmlSvgEdu.Component;
    clearTimeout(C._tipHideTimer);
    C._tipHideTimer = setTimeout(() => C._hideTooltip(true), delay || 150);
  }
  static _cancelTooltipHide() {
    clearTimeout(HtmlSvgEdu.Component._tipHideTimer);
  }
  static _hideTooltip() {
    const C = HtmlSvgEdu.Component;
    clearTimeout(C._tipHideTimer);
    if (C._tipFrame) {
      cancelAnimationFrame(C._tipFrame);
      C._tipFrame = null;
    }
    if (C._tipOwner) {
      clearTimeout(C._tipOwner._tipShowTimer);
      C._tipOwner._tipFocused = false;
    }
    C._tipOwner = null;
    const tip = C._tipElement;
    if (tip) {
      tip.style.opacity = "0";
      tip.style.display = "none";
    }
  }
  static _installTooltipKeyHandler() {
    if (HtmlSvgEdu.Component._tipKeyHandlerInstalled) return;
    HtmlSvgEdu.Component._tipKeyHandlerInstalled = true;
    document.addEventListener("keydown", (e) => {
      if (
        (e.key === "Escape" || e.key === "Esc") &&
        HtmlSvgEdu.Component._tipOwner
      ) {
        HtmlSvgEdu.Component._hideTooltip(true);
      }
    });
  }
  _hexToCSS(hexColor) {
    if (typeof hexColor === "string") {
      if (
        hexColor.startsWith("#") ||
        hexColor.startsWith("rgb") ||
        /^[a-z]+$/i.test(hexColor)
      ) {
        return hexColor;
      }
      return "#" + hexColor;
    }
    if (typeof hexColor === "number") {
      return "#" + hexColor.toString(16).padStart(6, "0");
    }
    return "#000000";
  }
  _parseHtmlTags(text) {
    const parts = [];
    let currentPos = 0;
    const tagRegex = /<(sub|sup)>(.*?)<\/\1>/gi;
    let match;
    while ((match = tagRegex.exec(text)) !== null) {
      if (match.index > currentPos) {
        const beforeText = text.substring(currentPos, match.index);
        if (beforeText) {
          parts.push({ type: "normal", text: beforeText });
        }
      }
      parts.push({
        type: match[1].toLowerCase(),
        text: match[2],
      });
      currentPos = match.index + match[0].length;
    }
    if (currentPos < text.length) {
      const remainingText = text.substring(currentPos);
      if (remainingText) {
        parts.push({ type: "normal", text: remainingText });
      }
    }
    if (parts.length === 0) {
      parts.push({ type: "normal", text: text });
    }
    return parts;
  }
  // Zerlegt Text in Abschnitte mit Formatierung: <b> (fett), <i> (kursiv),
  // <sub>, <sup> – auch kombiniert und verschachtelt. Andere Zeichen (z. B. "<")
  // bleiben normaler Text. Mit "state" werden offene Tags an die nächste Zeile
  // weitergegeben (z. B. bei Zeilenumbruch innerhalb von <b>…</b>).
  _parseFormattedText(text, state) {
    const st = state || { bold: 0, italic: 0, typeStack: [] };
    const segments = [];
    const tagRegex = /<(\/?)(b|i|sub|sup|c)(?::([^>]*))?>/gi;
    if (!st.colorStack) st.colorStack = [];
    let lastIndex = 0;
    let match;
    const pushText = (t) => {
      if (!t) return;
      segments.push({
        text: t,
        type: st.typeStack.length
          ? st.typeStack[st.typeStack.length - 1]
          : "normal",
        bold: st.bold > 0,
        italic: st.italic > 0,
        color: st.colorStack.length
          ? st.colorStack[st.colorStack.length - 1]
          : null,
      });
    };
    while ((match = tagRegex.exec(text)) !== null) {
      pushText(text.substring(lastIndex, match.index));
      const closing = match[1] === "/";
      const tag = match[2].toLowerCase();
      if (tag === "c") {
        // Farbe (4.4.0), intern aus <span style="color:…"> erzeugt
        if (closing) st.colorStack.pop();
        else st.colorStack.push(match[3] || null);
      } else if (tag === "b") {
        st.bold = closing ? Math.max(0, st.bold - 1) : st.bold + 1;
      } else if (tag === "i") {
        st.italic = closing ? Math.max(0, st.italic - 1) : st.italic + 1;
      } else if (closing) {
        const pos = st.typeStack.lastIndexOf(tag);
        if (pos >= 0) st.typeStack.splice(pos, 1);
      } else {
        st.typeStack.push(tag);
      }
      lastIndex = tagRegex.lastIndex;
    }
    pushText(text.substring(lastIndex));
    return segments;
  }
  _calculateTextDimensions() {
    const lines = HtmlSvgEdu.Text.brToNewline(this._label).split("\\n");
    let maxLineWidth = 0;
    let totalHeight = 0;
    lines.forEach((line) => {
      const parsedLine = this._parseHtmlTags(line);
      let lineWidth = 0;
      let lineHeight = this._fontSize;
      parsedLine.forEach((part) => {
        let charWidth, partHeight;
        if (part.type === "sub" || part.type === "sup") {
          const subSupSize = this._fontSize * 0.85;
          charWidth = part.text.length * (subSupSize * 0.6);
          partHeight = subSupSize;
        } else {
          charWidth = part.text.length * (this._fontSize * 0.6);
          partHeight = this._fontSize;
        }
        lineWidth += charWidth;
        lineHeight = Math.max(lineHeight, partHeight);
      });
      maxLineWidth = Math.max(maxLineWidth, lineWidth);
      totalHeight += lineHeight;
    });
    if (lines.length > 1) {
      totalHeight += (lines.length - 1) * (this._fontSize * 0.2);
    }
    return {
      width: maxLineWidth,
      height: totalHeight,
      lineCount: lines.length,
      lines: lines,
    };
  }
  // Browser-specific sub/sup baseline adjustments for SVG text
  _getSubSupStyles() {
    const ua = navigator.userAgent.toLowerCase();
    const isFirefox = ua.indexOf("firefox") > -1;
    const isChrome = ua.indexOf("chrome") > -1 && ua.indexOf("edg") === -1;
    const isEdge = ua.indexOf("edg") > -1;
    const isSafari =
      ua.indexOf("safari") > -1 && !isChrome && !isEdge;
    if (isFirefox) {
      return {
        subStyle: "baseline-shift: sub;",
        supStyle: "baseline-shift: super;",
        subDy: this._fontSize * 0.2 + 3,
        supDy: -this._fontSize * 0.3,
        subResetDy: -(this._fontSize * 0.2 + 3),
        supResetDy: this._fontSize * 0.3,
      };
    } else if (isChrome || isEdge) {
      return {
        subStyle: "baseline-shift: -25%;",
        supStyle: "baseline-shift: 40%;",
        subDy: this._fontSize * 0.1,
        supDy: -this._fontSize * 0.15,
        subResetDy: -(this._fontSize * 0.1),
        supResetDy: this._fontSize * 0.15,
      };
    } else if (isSafari) {
      return {
        subStyle: "baseline-shift: -20%;",
        supStyle: "baseline-shift: 35%;",
        subDy: this._fontSize * 0.15,
        supDy: -this._fontSize * 0.2,
        subResetDy: -(this._fontSize * 0.15),
        supResetDy: this._fontSize * 0.2,
      };
    }
    return {
      subStyle: "baseline-shift: sub;",
      supStyle: "baseline-shift: super;",
      subDy: this._fontSize * 0.2,
      supDy: -this._fontSize * 0.25,
      subResetDy: -(this._fontSize * 0.2),
      supResetDy: this._fontSize * 0.25,
    };
  }
};
HtmlSvgEdu.Button = class Button extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Schaltfläche mit Klick-Event",
      en: "Button with click event",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myButton = new Button("Click me", 100, 40);',
    constructor: {
      label: {
        name: "label",
        info: {
          en: "Label or text of the element (<br> or backslash-n for a line break)",
          de: "Bezeichner oder Text des Elements (<br> oder Backslash-n für Zeilenwechsel)",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the element in pixels",
          de: "Breite des Elements in Pixeln",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the element in pixels",
          de: "Höhe des Elements in Pixeln",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      onClick: {
        name: "onClick",
        info: {
          en: "Registers a callback that is executed on click",
          de: "Registriert einen Callout, der beim Klick ausgeführt wird",
        },
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hallo World"); }',
      },
      setText: {
        name: "setText",
        info: {
          en: "Sets the label text of the button (<br> or backslash-n for a line break)",
          de: "Setzt den Beschriftungstext des Buttons (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setText("Neuer Text")',
      },
      onPress: {
        name: "onPress",
        info: {
          en: "Registers a callback for pressing the button down (mouse, finger, Space or Enter key). While it is held, the button looks pressed in. Together with onRelease for actions that last as long as the button is held, e.g. spraying",
          de: "Registriert einen Callout für das Herunterdrücken des Buttons (Maus, Finger, Leertaste oder Eingabetaste). Solange er gehalten wird, sieht er eingedrückt aus. Zusammen mit onRelease für Vorgänge, die dauern, solange man drückt, z. B. Sprühen",
        },
        example:
          'onPress(start); \n\nfunction start() { console.log("gedrückt"); }',
      },
      onRelease: {
        name: "onRelease",
        info: {
          en: "Registers a callback for letting go of the button, also when the pointer leaves it while pressed or the window loses focus",
          de: "Registriert einen Callout für das Loslassen des Buttons, auch wenn der Zeiger beim Drücken hinausrutscht oder das Fenster den Fokus verliert",
        },
        example:
          'onRelease(stopp); \n\nfunction stopp() { console.log("losgelassen"); }',
      },
      setPressed: {
        name: "setPressed",
        info: {
          en: "Shows the button pressed in (true) or normal (false), e.g. while a key on the keyboard does the same job. Calls no callback",
          de: "Zeigt den Button eingedrückt (true) oder normal (false), z. B. während eine Taste auf der Tastatur dasselbe tut. Ruft keinen Callout auf",
        },
        example: "setPressed(true)",
      },
      isPressed: {
        name: "isPressed",
        info: {
          en: "Returns true while the button is held down",
          de: "Gibt true zurück, solange der Button gedrückt gehalten wird",
        },
        example: "isPressed()",
      },
    },
  };
  constructor(label, width, height, font, fontSize) {
    super();
    this._label = label;
    this._width = width;
    this._height = height;
    this._font = font || "Arial";
    this._fontSize = fontSize || 16;
    this._toggleMode = false;
    this._active = false;
    this._clickHandler = null;
    this._pressHandler = null;     // gedrückt halten (4.11.0)
    this._releaseHandler = null;
    this._pressed = false;         // wird gerade gehalten
    this._shownPressed = false;    // per setPressed eingedrückt gezeigt
    this._element = this._createElement("button");
    this._renderLabel(label);
    this._element.className = "pixi-html-ui pixi-button";
    this._applyStyles();
    this._setupEvents();
  }
  _applyStyles() {
    if (!this._element) return;
    this._element.style.width = this._width + "px";
    this._element.style.height = this._height + "px";
    this._element.style.fontFamily = this._font;
    this._element.style.fontSize = this._fontSize + "px";
    this._applyCentering();
    if (this._toggleMode && this._active) {
      this._element.classList.add("active");
    } else {
      this._element.classList.remove("active");
    }
  }
  // Beschriftung exakt mittig, auch bei sehr kleinen Buttons:
  // Flex-Zentrierung (bleibt mittig, wenn der Text übersteht) und Innenabstand,
  // der bei kleinen Buttons schrumpft (sonst wird der Button größer als angegeben
  // und der Text rutscht nach rechts unten). Große Buttons bleiben unverändert.
  _applyCentering() {
    if (!this._element) return;
    const style = this._element.style;
    style.display = "inline-flex";
    style.alignItems = "center";
    style.justifyContent = "center";
    const padV = Math.max(0, Math.min(8, (this._height - 2 - this._fontSize) / 2));
    const padH = Math.max(0, Math.min(10, (this._width - 2 - this._fontSize) / 2));
    style.padding = padV + "px " + padH + "px";
    // Mehrzeilige Beschriftung: normaler Zeilenabstand (CSS hat line-height 0.7)
    // und Zeilen mittig. Einzeilig sieht der Button genauso aus wie vorher.
    style.lineHeight = "1.2";
    style.textAlign = "center";
    style.whiteSpace = "pre-line";
  }
  // Zeilenwechsel mit "\n" (wie bei Text und Checkbox); <br> wird auch verstanden.
  // Der Editor verdoppelt Backslashes, deshalb kommt "\n" auch als \ + n an.
  _renderLabel(label) {
    if (!this._element) return;
    const text = label === undefined || label === null ? "" : String(label);
    this._element.textContent = text.replace(/\\n|<br\s*\/?>/gi, "\n");
  }
  _setupEvents() {
    if (!this._element) return;
    this._element.addEventListener("click", (e) => {
      if (this._toggleMode) {
        this._active = !this._active;
        this._element.classList.toggle("active", this._active);
      }
      const event = new CustomEvent("button-click", {
        detail: { component: this },
      });
      this._element.dispatchEvent(event);
      if (typeof this._clickHandler === "function") {
        this._clickHandler();
      }
    });
    // Gedrückt halten (4.11.0) – nur aktiv, wenn onPress oder onRelease gesetzt ist,
    // damit bestehende Buttons genau so aussehen und reagieren wie bisher.
    const el = this._element;
    const holds = () => this._pressHandler !== null || this._releaseHandler !== null;
    el.addEventListener("pointerdown", (e) => {
      if (!holds() || (e.button !== undefined && e.button > 0)) return;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ältere Browser */ }
      this._press();
    });
    const loslassen = () => this._release();
    el.addEventListener("pointerup", loslassen);
    el.addEventListener("pointercancel", loslassen);
    el.addEventListener("lostpointercapture", loslassen);
    el.addEventListener("blur", loslassen);
    el.addEventListener("keydown", (e) => {
      if (!holds() || e.repeat) return;
      if (e.key === " " || e.key === "Enter") this._press();
    });
    el.addEventListener("keyup", (e) => {
      if (e.key === " " || e.key === "Enter") this._release();
    });
    el.addEventListener("contextmenu", (e) => { if (holds()) e.preventDefault(); });
  }
  _press() {
    if (this._pressed) return;
    this._pressed = true;
    this._updatePressedLook();
    if (typeof this._pressHandler === "function") this._pressHandler({ value: true, component: this });
  }
  _release() {
    if (!this._pressed) return;
    this._pressed = false;
    this._updatePressedLook();
    if (typeof this._releaseHandler === "function") this._releaseHandler({ value: false, component: this });
  }
  _updatePressedLook() {
    if (this._element) this._element.classList.toggle("pressed", this._pressed || this._shownPressed);
  }
  _enableHold() {
    // Auf Touch-Geräten soll Halten nicht scrollen oder ein Menü öffnen
    if (this._element) this._element.style.touchAction = "none";
    // Fenster verliert den Fokus (Alt+Tab) → loslassen
    if (!this._blurBound && typeof window !== "undefined") {
      this._blurBound = () => this._release();
      window.addEventListener("blur", this._blurBound);
    }
  }
  onPress(callout) {
    this._pressHandler = typeof callout === "function" ? callout : null;
    this._enableHold();
  }
  onRelease(callout) {
    this._releaseHandler = typeof callout === "function" ? callout : null;
    this._enableHold();
  }
  setPressed(pressed) {
    this._shownPressed = !!pressed;
    this._updatePressedLook();
  }
  isPressed() {
    return this._pressed;
  }
  setText(label) {
    this._text = label;
    this._label = label;
    this._renderLabel(label);
  }
  setFont(font) {
    this._font = font;
    if (this._element) {
      this._element.style.fontFamily = font;
    }
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    if (this._element) {
      this._element.style.fontSize = fontSize + "px";
      this._applyCentering();
    }
  }
  setToggleMode(toggleMode, active) {
    this._toggleMode = toggleMode;
    this._active = active || false;
    if (this._element) {
      this._element.classList.toggle(
        "active",
        this._toggleMode && this._active,
      );
    }
  }
  addClickListener(callback) {
    if (this._element) {
      this._element.addEventListener("button-click", callback);
    }
  }
  removeClickListener(callback) {
    if (this._element) {
      this._element.removeEventListener("button-click", callback);
    }
  }
  onClick(callout) {
    this._clickHandler = callout;
  }
};

HtmlSvgEdu.Checkbox = class Checkbox extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Kontrollkästchen mit Ein-/Ausschaltzustand",
      en: "Checkbox with on/off state",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myCheckbox = new Checkbox(true, 20, "Select option");',
    constructor: {
      checked: {
        name: "checked",
        info: {
          en: "Indicates whether the element is selected",
          de: "Gibt an, ob das Element ausgewählt ist",
        },
      },
      size: {
        name: "size",
        info: {
          en: "Size of the element (e.g. 20 for 20px)",
          de: "Größe des Elements (z.B. 20 für 20px)",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Label or text of the element (<br> or backslash-n for a line break, <sub></sub> and <sup></sup> for subscript/superscript possible)",
          de: "Bezeichner oder Text des Elements (<br> oder Backslash-n für Zeilenwechsel, <sub></sub> und <sup></sup> für tiefgestellt/hochgestellt möglich)",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      textColor: {
        name: "textColor",
        info: {
          en: "Text color of the label (e.g. 0x000000)",
          de: "Textfarbe des Labels (z.B. 0x000000)",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      checked: {
        name: "checked",
        info: {
          en: "Indicates whether the element is selected (true/false)",
          de: "Gibt an, ob das Element ausgewählt ist (true/false)",
        },
        example: "checked = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      onClick: {
        name: "onClick",
        info: {
          en: "Adds an event listener for changes",
          de: "Fügt einen Event-Listener für Änderungen hinzu",
        },
        example:
          'onClick(handleClick); \n\nfunction handleClick(event) { console.log("Status:", event.value); }',
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Registers a function that is called when the box is ticked or unticked. e.value is true or false (same as onClick)",
          de: "Legt fest, welche Funktion beim An- oder Abhaken aufgerufen wird. e.value ist true oder false (wie onClick)",
        },
        example:
          "onChange(handleChange); \n\nfunction handleChange(e) { console.log(e.value); }",
      },
    },
  };
  constructor(
    checked = false,
    size = 20,
    label = "Checkbox",
    font = "Arial",
    fontSize = 16,
    textColor = 0x000000,
  ) {
    super();
    this._checked = checked;
    this._size = size;
    this._label = label;
    this._font = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._focused = false;
    this._cssTextColor = this._hexToCSS(textColor);

    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-svg-checkbox-container";
    this._svgElement = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    this._svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    this._calculateSvgSize();
    this._addStyles();
    this._createCheckboxElements();
    this._container.appendChild(this._svgElement);
    this._element = this._container;
    this._setupEvents();
  }
  _calculateSvgSize() {
    const adaptiveSize = Math.max(this._size, this._fontSize * 0.8);
    const strokeWidth = 2;
    const strokeOffset = strokeWidth / 2;
    const textDimensions = this._calculateTextDimensions();
    const svgWidth =
      strokeOffset +
      adaptiveSize +
      strokeOffset +
      10 +
      textDimensions.width +
      20;
    const basePadding = 30;
    const extraPadding = this._fontSize > 100 ? this._fontSize * 0.3 : 0;
    const minHeight = Math.max(
      adaptiveSize + strokeWidth,
      textDimensions.height,
    );
    const svgHeight = minHeight + basePadding + extraPadding;
    this._svgElement.setAttribute("width", svgWidth);
    this._svgElement.setAttribute("height", svgHeight);
    this._svgElement.setAttribute(
      "viewBox",
      "0 0 " + svgWidth + " " + svgHeight,
    );
    this._adaptiveSize = adaptiveSize;
    this._strokeOffset = strokeOffset;
    this._textDimensions = textDimensions;
  }

  _addStyles() {
    const browserStyles = this._getSubSupStyles();
    const style = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "style",
    );
    style.textContent =
      "/* Checkbox-Stil */" +
      ".checkbox-container { cursor: pointer; }" +
      ".checkbox-box { " +
      "stroke: #555555; " +
      "stroke-width: 1;" +
      "fill: white;" +
      "}" +
      ".checkbox-container:hover .checkbox-box { stroke: #228B22; }" +
      ".checkbox-check {" +
      "stroke: #228B22;" +
      "stroke-width: 3;" +
      "fill: none;" +
      "stroke-linecap: round;" +
      "stroke-linejoin: round;" +
      "visibility: hidden;" +
      "}" +
      ".checkbox-checked .checkbox-check { visibility: visible; }" +
      ".checkbox-label {" +
      "font-family: " +
      this._font +
      ";" +
      "font-size: " +
      this._fontSize +
      "px;" +
      "fill: " +
      this._cssTextColor +
      ";" +
      "dominant-baseline: middle;" +
      "user-select: none;" +
      "}" +
      ".checkbox-sub {" +
      "font-size: " +
      this._fontSize * 0.85 +
      "px;" +
      browserStyles.subStyle +
      "}" +
      ".checkbox-sup {" +
      "font-size: " +
      this._fontSize * 0.85 +
      "px;" +
      browserStyles.supStyle +
      "}";
    this._svgElement.appendChild(style);
  }
  _createCheckboxElements() {
    const checkboxSize =
      this._adaptiveSize || Math.max(this._size, this._fontSize * 0.8);
    const textDimensions = this._textDimensions;
    const contentWidth = checkboxSize + 10 + textDimensions.width;
    const svgWidth = parseInt(this._svgElement.getAttribute("width"));
    const svgHeight = parseInt(this._svgElement.getAttribute("height"));
    const contentStartX = (svgWidth - contentWidth) / 2;
    const totalContentHeight = Math.max(checkboxSize, textDimensions.height);
    const contentCenterY = svgHeight / 2;
    this._checkboxGroup = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    this._checkboxGroup.setAttribute("class", "checkbox-container");
    this._checkboxGroup.setAttribute(
      "id",
      "checkbox-" + Math.random().toString(36).substr(2, 9),
    );
    if (this._checked) {
      this._checkboxGroup.classList.add("checkbox-checked");
    }
    const checkboxX = contentStartX;
    const checkboxY = contentCenterY - checkboxSize / 2;
    const radius = 3;
    const r = Math.min(radius, checkboxSize / 2);

    const pathData = `
      M ${checkboxX + r} ${checkboxY}
      L ${checkboxX + checkboxSize - r} ${checkboxY}
      Q ${checkboxX + checkboxSize} ${checkboxY} ${checkboxX + checkboxSize} ${checkboxY + r}
      L ${checkboxX + checkboxSize} ${checkboxY + checkboxSize - r}
      Q ${checkboxX + checkboxSize} ${checkboxY + checkboxSize} ${checkboxX + checkboxSize - r} ${checkboxY + checkboxSize}
      L ${checkboxX + r} ${checkboxY + checkboxSize}
      Q ${checkboxX} ${checkboxY + checkboxSize} ${checkboxX} ${checkboxY + checkboxSize - r}
      L ${checkboxX} ${checkboxY + r}
      Q ${checkboxX} ${checkboxY} ${checkboxX + r} ${checkboxY}
      Z
    `
      .trim()
      .replace(/\s+/g, " ");

    this._box = document.createElementNS("http://www.w3.org/2000/svg", "path");
    this._box.setAttribute("d", pathData);
    this._box.setAttribute("class", "checkbox-box");
    this._checkboxGroup.appendChild(this._box);
    this._checkmark = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    );
    this._checkmark.setAttribute("class", "checkbox-check");
    this._checkmark.setAttribute(
      "d",
      "M " +
        (checkboxX + checkboxSize * 0.25) +
        " " +
        (checkboxY + checkboxSize * 0.55) +
        " L " +
        (checkboxX + checkboxSize * 0.45) +
        " " +
        (checkboxY + checkboxSize * 0.75) +
        " L " +
        (checkboxX + checkboxSize * 0.75) +
        " " +
        (checkboxY + checkboxSize * 0.25),
    );
    this._checkboxGroup.appendChild(this._checkmark);
    this._createStyledLabel(checkboxX, checkboxSize, contentCenterY);
    this._svgElement.appendChild(this._checkboxGroup);
  }
  _createStyledLabel(checkboxX, checkboxSize, contentCenterY) {
    const textX = checkboxX + checkboxSize + 10;
    const lines = HtmlSvgEdu.Text.brToNewline(this._label).split("\\n");
    const lineHeight = this._fontSize * 1.2;
    const totalTextHeight = lines.length * lineHeight;
    const textCenteringDelta = -(this._fontSize * 0.2);
    const textStartY =
      contentCenterY - totalTextHeight / 2 + textCenteringDelta;
    const browserStyles = this._getSubSupStyles();

    lines.forEach((line, lineIndex) => {
      const textElement = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text",
      );
      textElement.setAttribute("class", "checkbox-label");
      textElement.setAttribute("x", textX.toString());
      textElement.setAttribute(
        "y",
        (
          textStartY +
          (lineIndex + 0.5) * lineHeight +
          this._fontSize * 0.3
        ).toString(),
      );
      textElement.setAttribute("dominant-baseline", "middle");
      textElement.setAttribute("font-family", this._font);
      textElement.setAttribute("font-size", this._fontSize + "px");
      textElement.setAttribute("fill", this._cssTextColor);
      const parsedLine = this._parseHtmlTags(line);
      if (parsedLine.length === 1 && parsedLine[0].type === "normal") {
        textElement.textContent = parsedLine[0].text;
      } else {
        let currentX = 0;
        parsedLine.forEach((part) => {
          const tspan = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "tspan",
          );
          tspan.textContent = part.text;
          if (currentX > 0) {
            tspan.setAttribute("dx", "0");
          }
          if (part.type === "sub") {
            tspan.setAttribute("class", "checkbox-sub");
            tspan.setAttribute("font-size", (this._fontSize * 0.85) + "px");
            tspan.setAttribute("dy", browserStyles.subDy);
          } else if (part.type === "sup") {
            tspan.setAttribute("class", "checkbox-sup");
            tspan.setAttribute("font-size", (this._fontSize * 0.85) + "px");
            tspan.setAttribute("dy", browserStyles.supDy);
          } else {
            if (lineIndex > 0 || parsedLine.indexOf(part) > 0) {
              const prevPart = parsedLine[parsedLine.indexOf(part) - 1];
              if (
                prevPart &&
                (prevPart.type === "sub" || prevPart.type === "sup")
              ) {
                tspan.setAttribute(
                  "dy",
                  prevPart.type === "sub"
                    ? browserStyles.subResetDy
                    : browserStyles.supResetDy,
                );
              }
            }
          }
          textElement.appendChild(tspan);
          const charWidth =
            part.type === "normal"
              ? this._fontSize * 0.6
              : this._fontSize * 0.85 * 0.6;
          currentX += part.text.length * charWidth;
        });
      }
      this._checkboxGroup.appendChild(textElement);
    });
  }
  _setupEvents() {
    this._checkboxGroup.addEventListener("click", (e) => {
      this.checked = !this._checked;
      const customEvent = new CustomEvent("checkbox-change", {
        detail: { component: this, checked: this._checked },
      });
      customEvent.value = this._checked;
      this._element.dispatchEvent(customEvent);
    });
    this._container.tabIndex = 0;
    this._container.addEventListener("focus", () => {
      this._focused = true;
    });
    this._container.addEventListener("blur", () => {
      this._focused = false;
    });
    this._container.addEventListener("keydown", (e) => {
      if (e.key === " " || e.keyCode === 32) {
        e.preventDefault();
        this.checked = !this._checked;
        const customEvent = new CustomEvent("checkbox-change", {
          detail: { component: this, checked: this._checked },
        });
        customEvent.value = this._checked;
        this._element.dispatchEvent(customEvent);
      }
    });
  }
  get checked() {
    return this._checked;
  }
  set checked(value) {
    this._checked = value;
    if (this._checkboxGroup) {
      if (value) {
        this._checkboxGroup.classList.add("checkbox-checked");
      } else {
        this._checkboxGroup.classList.remove("checkbox-checked");
      }
    }
  }
  setFont(font) {
    this._font = font;
    this._updateStyles();
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._calculateSvgSize();
    this._repositionElements();
    this._updateStyles();
  }
  setLabel(label) {
    this._label = label;
    this._calculateSvgSize();
    this._repositionElements();
  }
  setTextColor(textColor) {
    this._textColor = textColor;
    this._cssTextColor = this._hexToCSS(textColor);
    this._updateStyles();
  }
  _updateStyles() {
    const oldStyle = this._svgElement.querySelector("style");
    if (oldStyle) {
      oldStyle.remove();
    }
    this._addStyles();
  }
  _repositionElements() {
    if (this._checkboxGroup) {
      this._checkboxGroup.remove();
      this._adaptiveSize = Math.max(this._size, this._fontSize * 0.8);
      this._createCheckboxElements();
    }
  }
  onClick(callback) {
    if (this._element) {
      this._element.addEventListener("checkbox-change", callback);
    }
  }
  // 4.4.0: wie bei Regler, Zahlenfeld und Dropdown – e.value ist true/false
  onChange(callback) {
    this.onClick(callback);
  }
};

HtmlSvgEdu.RadioButton = class RadioButton extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Optionsfeld für Gruppenauswahl",
      en: "Radio button for group selection",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myRadio = new RadioButton("group1", false, 20, "Option 1");',
    constructor: {
      groupName: {
        name: "groupName",
        info: {
          en: "Name of the radio button group (radio buttons with the same name belong together)",
          de: "Name der Radiobutton-Gruppe (Radiobuttons mit gleichem Namen gehören zusammen)",
        },
      },
      checked: {
        name: "checked",
        info: {
          en: "Indicates whether the element is selected",
          de: "Gibt an, ob das Element ausgewählt ist",
        },
      },
      size: {
        name: "size",
        info: {
          en: "Size of the element (e.g. 20 for 20px)",
          de: "Größe des Elements (z.B. 20 für 20px)",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Label or text of the element (<br> or backslash-n for a line break, <sub></sub> and <sup></sup> for subscript/superscript possible)",
          de: "Bezeichner oder Text des Elements (<br> oder Backslash-n für Zeilenwechsel, <sub></sub> und <sup></sup> für tiefgestellt/hochgestellt möglich)",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      textColor: {
        name: "textColor",
        info: {
          en: "Text color of the label (e.g. 0x000000)",
          de: "Textfarbe des Labels (z.B. 0x000000)",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      onClick: {
        name: "onClick",
        info: {
          en: "Adds an event listener for clicks",
          de: "Fügt einen Event-Listener für Klicks hinzu",
        },
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hallo World"); }',
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Registers a function that is called when this option is selected. e.value is true",
          de: "Legt fest, welche Funktion aufgerufen wird, wenn diese Option gewählt wird. e.value ist true",
        },
        example:
          "onChange(handleChange); \n\nfunction handleChange(e) { console.log(e.value); }",
      },
    },
  };
  static _groups = new Map();
  constructor(
    groupName = "default",
    checked = false,
    size = 20,
    label = "RadioButton",
    font = "Arial",
    fontSize = 16,
    textColor = 0x000000,
  ) {
    super();
    this._groupName = groupName;
    this._checked = checked;
    this._size = size;
    this._label = label;
    this._font = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._focused = false;
    this._cssTextColor = this._hexToCSS(textColor);
    this._clickCallback = null;

    this._registerInGroup();
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-svg-radiobutton-container";
    this._svgElement = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    this._svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    this._calculateSvgSize();
    this._addStyles();
    this._createRadioButtonElements();
    this._container.appendChild(this._svgElement);
    this._element = this._container;
    this._setupEvents();
    if (this._checked) {
      this._setAsCheckedInGroup();
    }
  }
  _registerInGroup() {
    if (!RadioButton._groups.has(this._groupName)) {
      RadioButton._groups.set(this._groupName, new Set());
    }
    RadioButton._groups.get(this._groupName).add(this);
  }
  _unregisterFromGroup() {
    if (RadioButton._groups.has(this._groupName)) {
      RadioButton._groups.get(this._groupName).delete(this);
      if (RadioButton._groups.get(this._groupName).size === 0) {
        RadioButton._groups.delete(this._groupName);
      }
    }
  }
  _setAsCheckedInGroup() {
    if (RadioButton._groups.has(this._groupName)) {
      const group = RadioButton._groups.get(this._groupName);
      group.forEach((radioButton) => {
        if (radioButton !== this) {
          radioButton._setCheckedState(false);
        }
      });
    }
  }
  _setCheckedState(checked) {
    this._checked = checked;
    if (this._radioButtonGroup) {
      if (checked) {
        this._radioButtonGroup.classList.add("radiobutton-checked");
      } else {
        this._radioButtonGroup.classList.remove("radiobutton-checked");
      }
    }
  }
  _calculateSvgSize() {
    const adaptiveSize = Math.max(this._size, this._fontSize * 0.8);
    const strokeWidth = 2;
    const strokeOffset = strokeWidth / 2;
    const textDimensions = this._calculateTextDimensions();
    const svgWidth =
      strokeOffset +
      adaptiveSize +
      strokeOffset +
      10 +
      textDimensions.width +
      20;
    const basePadding = 30;
    const extraPadding = this._fontSize > 100 ? this._fontSize * 0.3 : 0;
    const minHeight = Math.max(
      adaptiveSize + strokeWidth,
      textDimensions.height,
    );
    const svgHeight = minHeight + basePadding + extraPadding;
    this._svgElement.setAttribute("width", svgWidth);
    this._svgElement.setAttribute("height", svgHeight);
    this._svgElement.setAttribute(
      "viewBox",
      "0 0 " + svgWidth + " " + svgHeight,
    );
    this._adaptiveSize = adaptiveSize;
    this._strokeOffset = strokeOffset;
    this._textDimensions = textDimensions;
  }

  _addStyles() {
    const browserStyles = this._getSubSupStyles();
    const style = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "style",
    );
    style.textContent =
      "/* RadioButton-Stil */" +
      ".radiobutton-container { cursor: pointer; }" +
      ".radiobutton-circle { " +
      "stroke: #555555; " +
      "stroke-width: 1;" +
      "fill: white;" +
      "}" +
      ".radiobutton-container:hover .radiobutton-circle { stroke: #228B22; }" +
      ".radiobutton-dot {" +
      "fill: #228B22;" +
      "visibility: hidden;" +
      "}" +
      ".radiobutton-checked .radiobutton-dot { visibility: visible; }" +
      ".radiobutton-label {" +
      "font-family: " +
      this._font +
      ";" +
      "font-size: " +
      this._fontSize +
      "px;" +
      "dominant-baseline: middle;" +
      "user-select: none;" +
      "}" +
      ".radiobutton-sub {" +
      "font-size: " +
      this._fontSize * 0.85 +
      "px;" +
      browserStyles.subStyle +
      "}" +
      ".radiobutton-sup {" +
      "font-size: " +
      this._fontSize * 0.85 +
      "px;" +
      browserStyles.supStyle +
      "}";
    this._svgElement.appendChild(style);
  }
  _createRadioButtonElements() {
    const radioButtonSize =
      this._adaptiveSize || Math.max(this._size, this._fontSize * 0.8);
    const textDimensions = this._textDimensions;
    const contentWidth = radioButtonSize + 10 + textDimensions.width;
    const svgWidth = parseInt(this._svgElement.getAttribute("width"));
    const svgHeight = parseInt(this._svgElement.getAttribute("height"));
    const contentStartX = (svgWidth - contentWidth) / 2;
    const totalContentHeight = Math.max(radioButtonSize, textDimensions.height);
    const contentCenterY = svgHeight / 2;
    this._radioButtonGroup = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    this._radioButtonGroup.setAttribute("class", "radiobutton-container");
    this._radioButtonGroup.setAttribute(
      "id",
      "radiobutton-" + Math.random().toString(36).substr(2, 9),
    );
    if (this._checked) {
      this._radioButtonGroup.classList.add("radiobutton-checked");
    }
    const radioButtonX = contentStartX + radioButtonSize / 2;
    const radioButtonY = contentCenterY;
    this._circle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    this._circle.setAttribute("class", "radiobutton-circle");
    this._circle.setAttribute("cx", radioButtonX.toString());
    this._circle.setAttribute("cy", radioButtonY.toString());
    this._circle.setAttribute("r", (radioButtonSize / 2).toString());
    this._radioButtonGroup.appendChild(this._circle);
    this._dot = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    this._dot.setAttribute("class", "radiobutton-dot");
    this._dot.setAttribute("cx", radioButtonX.toString());
    this._dot.setAttribute("cy", radioButtonY.toString());
    this._dot.setAttribute("r", (radioButtonSize / 6).toString());
    this._radioButtonGroup.appendChild(this._dot);
    this._createStyledLabel(contentStartX, radioButtonSize, contentCenterY);
    this._svgElement.appendChild(this._radioButtonGroup);
  }
  _createStyledLabel(radioButtonX, radioButtonSize, contentCenterY) {
    const textX = radioButtonX + radioButtonSize + 10;
    const lines = HtmlSvgEdu.Text.brToNewline(this._label).split("\\n");
    const lineHeight = this._fontSize * 1.2;
    const totalTextHeight = lines.length * lineHeight;
    const textCenteringDelta = -(this._fontSize * 0.2);
    const textStartY =
      contentCenterY - totalTextHeight / 2 + textCenteringDelta;
    const browserStyles = this._getSubSupStyles();

    this._textElements = [];

    lines.forEach((line, lineIndex) => {
      const textElement = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text",
      );
      textElement.setAttribute("class", "radiobutton-label");
      textElement.setAttribute("x", textX.toString());
      textElement.setAttribute(
        "y",
        (
          textStartY +
          (lineIndex + 0.5) * lineHeight +
          this._fontSize * 0.3
        ).toString(),
      );
      textElement.setAttribute("dominant-baseline", "middle");
      textElement.setAttribute("font-family", this._font);
      textElement.setAttribute("font-size", this._fontSize + "px");
      textElement.setAttribute("fill", this._cssTextColor);

      const parsedLine = this._parseHtmlTags(line);
      if (parsedLine.length === 1 && parsedLine[0].type === "normal") {
        textElement.textContent = parsedLine[0].text;
      } else {
        let currentX = 0;
        parsedLine.forEach((part) => {
          const tspan = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "tspan",
          );
          tspan.textContent = part.text;
          if (currentX > 0) {
            tspan.setAttribute("dx", "0");
          }
          if (part.type === "sub") {
            tspan.setAttribute("class", "radiobutton-sub");
            tspan.setAttribute("font-size", (this._fontSize * 0.85) + "px");
            tspan.setAttribute("dy", browserStyles.subDy);
          } else if (part.type === "sup") {
            tspan.setAttribute("class", "radiobutton-sup");
            tspan.setAttribute("font-size", (this._fontSize * 0.85) + "px");
            tspan.setAttribute("dy", browserStyles.supDy);
          } else {
            if (lineIndex > 0 || parsedLine.indexOf(part) > 0) {
              const prevPart = parsedLine[parsedLine.indexOf(part) - 1];
              if (
                prevPart &&
                (prevPart.type === "sub" || prevPart.type === "sup")
              ) {
                tspan.setAttribute(
                  "dy",
                  prevPart.type === "sub"
                    ? browserStyles.subResetDy
                    : browserStyles.supResetDy,
                );
              }
            }
          }
          textElement.appendChild(tspan);
          const charWidth =
            part.type === "normal"
              ? this._fontSize * 0.6
              : this._fontSize * 0.85 * 0.6;
          currentX += part.text.length * charWidth;
        });
      }
      this._radioButtonGroup.appendChild(textElement);
      this._textElements.push(textElement);
    });
  }
  _setupEvents() {
    this._radioButtonGroup.addEventListener("click", (e) => {
      if (!this._checked) {
        this.checked = true;
      }

      if (this._clickCallback) {
        this._clickCallback();
      }
      if (this._changeCallback) {
        this._changeCallback({ value: this._checked, component: this });
      }
    });
    this._container.tabIndex = 0;
    this._container.addEventListener("focus", () => {
      this._focused = true;
    });
    this._container.addEventListener("blur", () => {
      this._focused = false;
    });
    this._container.addEventListener("keydown", (e) => {
      if (e.key === " " || e.keyCode === 32) {
        e.preventDefault();
        if (!this._checked) {
          this.checked = true;
        }

        if (this._clickCallback) {
          this._clickCallback();
        }
        if (this._changeCallback) {
          this._changeCallback({ value: this._checked, component: this });
        }
      } else if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        this._navigateInGroup(e.key);
        e.preventDefault();
      }
    });
  }
  _navigateInGroup(keyDirection) {
    if (!RadioButton._groups.has(this._groupName)) return;
    const group = Array.from(RadioButton._groups.get(this._groupName));
    const currentIndex = group.indexOf(this);
    if (currentIndex === -1) return;
    let nextIndex;
    if (keyDirection === "ArrowUp" || keyDirection === "ArrowLeft") {
      nextIndex = currentIndex === 0 ? group.length - 1 : currentIndex - 1;
    } else {
      nextIndex = currentIndex === group.length - 1 ? 0 : currentIndex + 1;
    }
    const nextRadioButton = group[nextIndex];
    nextRadioButton._container.focus();
    nextRadioButton.checked = true;

    if (nextRadioButton._clickCallback) {
      nextRadioButton._clickCallback();
    }
  }
  get checked() {
    return this._checked;
  }
  set checked(value) {
    if (value && !this._checked) {
      this._setAsCheckedInGroup();
      this._setCheckedState(true);
    } else if (!value) {
      this._setCheckedState(false);
    }
  }
  get groupName() {
    return this._groupName;
  }
  get value() {
    return this._label;
  }
  static getCheckedInGroup(groupName) {
    if (!RadioButton._groups.has(groupName)) return null;
    const group = RadioButton._groups.get(groupName);
    for (const radioButton of group) {
      if (radioButton.checked) {
        return radioButton;
      }
    }
    return null;
  }
  static getValueInGroup(groupName) {
    const checked = RadioButton.getCheckedInGroup(groupName);
    return checked ? checked.value : null;
  }
  static getAllInGroup(groupName) {
    if (!RadioButton._groups.has(groupName)) return [];
    return Array.from(RadioButton._groups.get(groupName));
  }
  setFont(font) {
    this._font = font;
    this._updateStyles();
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._calculateSvgSize();
    this._repositionElements();
    this._updateStyles();
  }
  setLabel(label) {
    this._label = label;
    this._calculateSvgSize();
    this._repositionElements();
  }
  setTextColor(textColor) {
    this._textColor = textColor;
    this._cssTextColor = this._hexToCSS(textColor);
    if (this._textElements) {
      this._textElements.forEach((textElement) => {
        textElement.setAttribute("fill", this._cssTextColor);
      });
    }
  }
  _updateStyles() {
    const oldStyle = this._svgElement.querySelector("style");
    if (oldStyle) {
      oldStyle.remove();
    }
    this._addStyles();
  }
  _repositionElements() {
    if (this._radioButtonGroup) {
      this._radioButtonGroup.remove();
      this._adaptiveSize = Math.max(this._size, this._fontSize * 0.8);
      this._createRadioButtonElements();
    }
  }
  onClick(callback) {
    this._clickCallback = callback;
  }
  // 4.4.0: Rückruf bei Auswahl, e.value ist true (wie bei Checkbox)
  onChange(callback) {
    this._changeCallback = callback;
  }
  destroy() {
    this._unregisterFromGroup();
    if (this._element && this._element.parentNode) {
      this._element.parentNode.removeChild(this._element);
    }
    if (super.destroy) {
      super.destroy();
    }
  }
};
HtmlSvgEdu.NumericStepper = class NumericStepper extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Numerischer Stepper mit Plus/Minus-Buttons",
      en: "Numeric stepper with plus/minus buttons",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myStepper = new NumericStepper(50, 0, 100, 5, 120);",
    constructor: {
      value: {
        name: "value",
        info: {
          en: "Current value of the element",
          de: "Aktueller Wert des Elements",
        },
      },
      min: {
        name: "min",
        info: {
          en: "Minimum value of the element",
          de: "Minimaler Wert des Elements",
        },
      },
      max: {
        name: "max",
        info: {
          en: "Maximum value of the element",
          de: "Maximaler Wert des Elements",
        },
      },
      step: {
        name: "step",
        info: {
          en: "Step size of the element",
          de: "Schrittgröße des Elements",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the element in pixels",
          de: "Breite des Elements in Pixeln",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      decimalSeparator: {
        name: "decimalSeparator",
        info: {
          en: "Decimal separator: comma or point. Default: comma in German, point in English animations",
          de: "Dezimaltrennzeichen: Komma oder Punkt. Ohne Angabe: Komma in deutschen, Punkt in englischen Animationen",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setValue: {
        info: {
          en: "Sets the value (does not call onChange)",
          de: "Setzt den Wert (ruft onChange nicht auf)",
        },
        example: "setValue(1.5)",
      },
      setDecimalSeparator: {
        info: {
          en: "Sets the decimal separator: point or comma. Default: comma in German, point in English animations",
          de: "Setzt das Dezimaltrennzeichen: Punkt oder Komma. Ohne Angabe: Komma in deutschen, Punkt in englischen Animationen",
        },
        example: 'setDecimalSeparator(",")',
      },
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Adds an event listener for value changes",
          de: "Fügt einen Event-Listener für Wertänderungen hinzu",
        },
        example:
          "onChange(handleChange);\n\nfunction handleChange(event) {  console.log(event.value); }",
      },
    },
  };
  constructor(value, min, max, step, width, font, fontSize, decimalSeparator) {
    super();
    this._value = value || 0;
    this._min = min !== undefined ? min : Number.MIN_SAFE_INTEGER;
    this._max = max !== undefined ? max : Number.MAX_SAFE_INTEGER;
    this._step = step || 1;
    this._width = width || 120;
    this._font = font || "Arial";
    this._fontSize = fontSize || 16;
    this._decimalSeparator =
      decimalSeparator === "," || decimalSeparator === "."
        ? decimalSeparator
        : HtmlSvgEdu.defaultDecimalSeparator();
    this._holdTimer = null;
    this._holdInterval = null;
    this._holdDirection = 0;
    this._initialHoldDelay = 500;
    this._holdRepeatRate = 100;
    this._decimals = this._calculateDecimals(this._step);
    this._oldValue = this._value;
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-numeric-stepper";
    this._input = document.createElement("input");
    this._input.type = "text";
    this._input.value = this._formatValue(this._roundValue(value));
    this._input.className = "pixi-numeric-input";
    this._container.appendChild(this._input);
    this._buttonsContainer = document.createElement("div");
    this._buttonsContainer.className = "pixi-stepper-buttons";
    this._increaseBtn = document.createElement("button");
    this._increaseBtn.innerHTML =
      "<svg width='12' height='8' viewBox='0 0 12 8'>" +
      "<path d='M6 0 L12 8 L0 8 Z' fill='currentColor'/>" +
      "</svg>";
    this._increaseBtn.className = "pixi-stepper-btn pixi-stepper-increase";
    this._buttonsContainer.appendChild(this._increaseBtn);
    this._decreaseBtn = document.createElement("button");
    this._decreaseBtn.innerHTML =
      "<svg width='12' height='8' viewBox='0 0 12 8'>" +
      "<path d='M6 8 L0 0 L12 0 Z' fill='currentColor'/>" +
      "</svg>";
    this._decreaseBtn.className = "pixi-stepper-btn pixi-stepper-decrease";
    this._buttonsContainer.appendChild(this._decreaseBtn);
    this._container.appendChild(this._buttonsContainer);
    this._element = this._container;
    this._applyStyles();
    this._setupEvents();
  }
  _calculateDecimals(step) {
    const stepStr = step.toString();
    const decimalIndex = stepStr.indexOf(".");
    if (decimalIndex === -1) {
      return 0;
    }
    return stepStr.length - decimalIndex - 1;
  }
  _roundValue(value) {
    const factor = Math.pow(10, this._decimals);
    return Math.round(value * factor) / factor;
  }
  _formatValue(value) {
    let formattedValue = value.toFixed(this._decimals);
    if (this._decimalSeparator === ",") {
      formattedValue = formattedValue.replace(".", ",");
    }
    return formattedValue;
  }
  _parseValue(valueStr) {
    if (typeof valueStr !== "string") {
      valueStr = String(valueStr);
    }
    const normalizedValue = valueStr.replace(",", ".");
    return parseFloat(normalizedValue) || 0;
  }
  _applyStyles() {
    if (!this._element) return;
    const baseHeight = this._fontSize * 1.5;
    const buttonWidth = Math.max(22, this._fontSize * 1.2);
    this._container.style.display = "flex";
    this._container.style.width = this._width + "px";
    this._container.style.height = baseHeight + "px";
    this._input.style.fontFamily = this._font;
    this._input.style.fontSize = this._fontSize + "px";
    this._input.style.width = this._width - buttonWidth + "px";
    this._input.style.height = "100%";
    this._input.style.boxSizing = "border-box";
    this._buttonsContainer.style.display = "flex";
    this._buttonsContainer.style.flexDirection = "column";
    this._buttonsContainer.style.width = buttonWidth + "px";
    this._buttonsContainer.style.height = "100%";
    const btnStyle = {
      fontFamily: this._font,
      fontSize: Math.floor(this._fontSize * 0.8) + "px",
      padding: "0",
      margin: "0",
      lineHeight: "1",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      height: "50%",
      boxSizing: "border-box",
    };
    Object.entries(btnStyle).forEach(
      function ([key, value]) {
        this._decreaseBtn.style[key] = value;
        this._increaseBtn.style[key] = value;
      }.bind(this),
    );
  }
  _startHold(direction) {
    this._stopHold();
    this._holdDirection = direction;
    this._performStepAction(direction);
    this._holdTimer = setTimeout(() => {
      this._holdInterval = setInterval(() => {
        this._performStepAction(this._holdDirection);
      }, this._holdRepeatRate);
    }, this._initialHoldDelay);
  }
  _stopHold() {
    if (this._holdTimer) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }
    if (this._holdInterval) {
      clearInterval(this._holdInterval);
      this._holdInterval = null;
    }
    this._holdDirection = 0;
  }
  _performStepAction(direction) {
    const currentValue = this._parseValue(this._input.value);
    this._oldValue = this._value;
    if (direction === 1) {
      this._value = this._roundValue(currentValue + this._step);
    } else if (direction === -1) {
      this._value = this._roundValue(currentValue - this._step);
    }
    this._validateValue();
    this._input.value = this._formatValue(this._value);
    this._triggerChangeEvent();
  }
  _triggerChangeEvent() {
    const event = new CustomEvent("stepper-change", {
      detail: {
        component: this,
        value: this._value,
        oldValue: this._oldValue,
        newValue: this._value,
      },
    });
    event.value = this._value;
    event.oldValue = this._oldValue;
    event.newValue = this._value;
    this._element.dispatchEvent(event);
  }
  _setupEvents() {
    this._input.addEventListener("change", (e) => {
      const parsedValue = this._parseValue(this._input.value);
      this._oldValue = this._value;
      if (isNaN(parsedValue)) {
        this._input.value = this._formatValue(this._value);
        return;
      }
      this._value = this._roundValue(parsedValue);
      this._validateValue();
      this._triggerChangeEvent();
    });
    this._input.addEventListener("input", (e) => {
      const allowedChars = new RegExp(
        "^-?\\d*\\" + this._decimalSeparator + "?\\d*$",
      );
      if (!allowedChars.test(this._input.value)) {
        this._input.value = this._input.value.slice(0, -1);
      }
    });
    this._decreaseBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      this._startHold(-1);
    });
    this._decreaseBtn.addEventListener("mouseup", (e) => {
      this._stopHold();
    });
    this._decreaseBtn.addEventListener("mouseleave", (e) => {
      this._stopHold();
    });
    this._increaseBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      this._startHold(1);
    });
    this._increaseBtn.addEventListener("mouseup", (e) => {
      this._stopHold();
    });
    this._increaseBtn.addEventListener("mouseleave", (e) => {
      this._stopHold();
    });
    document.addEventListener("mouseup", () => {
      this._stopHold();
    });
    this._decreaseBtn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this._startHold(-1);
    });
    this._decreaseBtn.addEventListener("touchend", (e) => {
      e.preventDefault();
      this._stopHold();
    });
    this._decreaseBtn.addEventListener("touchcancel", (e) => {
      this._stopHold();
    });
    this._increaseBtn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this._startHold(1);
    });
    this._increaseBtn.addEventListener("touchend", (e) => {
      e.preventDefault();
      this._stopHold();
    });
    this._increaseBtn.addEventListener("touchcancel", (e) => {
      this._stopHold();
    });
  }
  _validateValue() {
    if (this._value < this._min) this._value = this._min;
    if (this._value > this._max) this._value = this._max;
    this._value = this._roundValue(this._value);
    if (this._input) {
      this._input.value = this._formatValue(this._value);
    }
  }
  setValue(value) {
    this._oldValue = this._value;
    this._value = this._roundValue(Number(value));
    this._validateValue();
    this._triggerChangeEvent();
  }
  setMin(min) {
    this._min = Number(min);
    this._validateValue();
  }
  setMax(max) {
    this._max = Number(max);
    this._validateValue();
  }
  setStep(step) {
    this._step = Number(step);
    this._decimals = this._calculateDecimals(this._step);
    this._value = this._roundValue(this._value);
    this._validateValue();
  }
  setFont(font) {
    this._font = font;
    this._applyStyles();
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._applyStyles();
    if (this._element) {
      const baseHeight = this._fontSize * 1.5;
      this._container.style.height = baseHeight + "px";
    }
  }
  setDecimalSeparator(separator) {
    if (separator === "," || separator === ".") {
      this._decimalSeparator = separator;
      if (this._input) {
        this._input.value = this._formatValue(this._value);
      }
    }
  }
  setHoldTimings(initialDelay, repeatRate) {
    this._initialHoldDelay = initialDelay || 500;
    this._holdRepeatRate = repeatRate || 100;
  }
  get value() {
    return this._value;
  }
  set value(val) {
    this.setValue(val);
  }
  get decimalSeparator() {
    return this._decimalSeparator;
  }
  set decimalSeparator(separator) {
    this.setDecimalSeparator(separator);
  }
  onChange(callback) {
    if (this._element) {
      this._element.addEventListener("stepper-change", callback);
    }
  }
  destroy() {
    this._stopHold();
    document.removeEventListener("mouseup", this._stopHold);
    if (super.destroy) {
      super.destroy();
    }
  }
};
// 5.7.0: Eingabefeld für Text und Code (Wunsch Sebastian: CNC-Spiel, in dem man kleine Programme schreibt).
// Einzeilig (ohne Höhe) oder mehrzeilig (mit Höhe). Code-Modus: Festbreitenschrift, Zeilennummern,
// keine Rechtschreibprüfung, Tab rückt ein. markLine() hinterlegt Zeilen farbig (z. B. die laufende
// Programmzeile). Tasten im Feld gehen nicht an board.onKeyDown – sonst steuert Tippen die Animation.
HtmlSvgEdu.TextInput = class TextInput extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Eingabefeld für Text oder Programmcode, einzeilig oder mehrzeilig",
      en: "Input field for text or program code, single line or multi-line",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myInput = new TextInput("", 300);',
    constructor: {
      text: {
        name: "text",
        info: {
          en: "Text at the start",
          de: "Text am Anfang",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the element in pixels",
          de: "Breite des Elements in Pixeln",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height in pixels. Without a height the field has one line, with a larger height it has several lines",
          de: "Höhe in Pixeln. Ohne Höhe hat das Feld eine Zeile, mit größerer Höhe mehrere Zeilen",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      value: {
        name: "value",
        info: {
          en: "The text in the field. Setting it does not call onChange",
          de: "Der Text im Feld. Setzen ruft onChange nicht auf",
        },
        example: 'value = "G01 X50"',
      },
    },
    methods: {
      setValue: {
        name: "setValue",
        info: {
          en: "Sets the text (does not call onChange)",
          de: "Setzt den Text (ruft onChange nicht auf)",
        },
        example: 'setValue("Hello")',
      },
      getValue: {
        name: "getValue",
        info: {
          en: "Returns the text in the field",
          de: "Gibt den Text im Feld zurück",
        },
        example: "getValue()",
      },
      getLines: {
        name: "getLines",
        info: {
          en: "Returns the lines of the text as a list",
          de: "Gibt die Zeilen des Textes als Liste zurück",
        },
        example: "getLines()",
      },
      getCursorLine: {
        name: "getCursorLine",
        info: {
          en: "Returns the number of the line with the text cursor, counted from 1",
          de: "Gibt die Nummer der Zeile mit der Schreibmarke zurück, gezählt ab 1",
        },
        example: "getCursorLine()",
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Calls the function on every change by typing. The new text is e.value",
          de: "Ruft die Funktion bei jeder Änderung durch Tippen auf. Der neue Text ist e.value",
        },
        example: "onChange(e => console.log(e.value))",
      },
      onEnter: {
        name: "onEnter",
        info: {
          en: "Calls the function when Enter is pressed. In a field with several lines: Ctrl and Enter. The text is e.value",
          de: "Ruft die Funktion auf, wenn Enter gedrückt wird. Im mehrzeiligen Feld: Strg und Enter. Der Text ist e.value",
        },
        example: "onEnter(e => console.log(e.value))",
      },
      setCodeMode: {
        name: "setCodeMode",
        info: {
          en: "Field for program code: fixed-width font, line numbers, no spell check, no line wrap, Tab key indents. Esc leaves the field",
          de: "Feld für Programmcode: Festbreitenschrift, Zeilennummern, keine Rechtschreibprüfung, kein Zeilenumbruch, Tab-Taste rückt ein. Esc verlässt das Feld",
        },
        example: "setCodeMode(true)",
      },
      setLineNumbers: {
        name: "setLineNumbers",
        info: {
          en: "Shows or hides line numbers on the left (fields with several lines)",
          de: "Zeigt oder verbirgt Zeilennummern am linken Rand (mehrzeilige Felder)",
        },
        example: "setLineNumbers(true)",
      },
      markLine: {
        name: "markLine",
        info: {
          en: "Gives a line a coloured background, counted from 1, for example the line being run or a line with an error. Without a colour: light yellow",
          de: "Hinterlegt eine Zeile farbig, gezählt ab 1, etwa die laufende Programmzeile oder eine Zeile mit Fehler. Ohne Farbe: hellgelb",
        },
        example: "markLine(3, 0xfff1cc)",
      },
      clearMarks: {
        name: "clearMarks",
        info: {
          en: "Removes all coloured line backgrounds",
          de: "Entfernt alle farbigen Zeilen",
        },
        example: "clearMarks()",
      },
      setPlaceholder: {
        name: "setPlaceholder",
        info: {
          en: "Grey hint text that is shown while the field is empty",
          de: "Grauer Hinweistext, der erscheint, solange das Feld leer ist",
        },
        example: 'setPlaceholder("Type your program here")',
      },
      setReadOnly: {
        name: "setReadOnly",
        info: {
          en: "true: the text can be read and selected but not changed",
          de: "true: Der Text lässt sich lesen und markieren, aber nicht ändern",
        },
        example: "setReadOnly(true)",
      },
      setMaxLength: {
        name: "setMaxLength",
        info: {
          en: "Largest number of characters",
          de: "Höchstzahl der Zeichen",
        },
        example: "setMaxLength(200)",
      },
      setSize: {
        name: "setSize",
        info: {
          en: "Sets width and height in pixels",
          de: "Setzt Breite und Höhe in Pixeln",
        },
        example: "setSize(400, 300)",
      },
      setFont: {
        name: "setFont",
        info: {
          en: "Sets the font family",
          de: "Setzt die Schriftart",
        },
        example: 'setFont("Courier New")',
      },
      setFontSize: {
        name: "setFontSize",
        info: {
          en: "Sets the font size in pixels",
          de: "Setzt die Schriftgröße in Pixeln",
        },
        example: "setFontSize(20)",
      },
      setTextColor: {
        name: "setTextColor",
        info: {
          en: "Sets the text colour",
          de: "Setzt die Textfarbe",
        },
        example: "setTextColor(0x1d2733)",
      },
      setBackgroundColor: {
        name: "setBackgroundColor",
        info: {
          en: "Sets the background colour of the field",
          de: "Setzt die Hintergrundfarbe des Feldes",
        },
        example: "setBackgroundColor(0xffffff)",
      },
      focus: {
        name: "focus",
        info: {
          en: "Puts the text cursor into the field",
          de: "Setzt die Schreibmarke in das Feld",
        },
        example: "focus()",
      },
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Dein Programm")',
      },
    },
  };
  constructor(text, width, height, font, fontSize) {
    super();
    this._value = HtmlSvgEdu.TextInput._clean(text);
    this._width = width || 200;
    this._font = font || "Arial";
    this._fontGiven = !!font;
    this._fontSize = fontSize || 16;
    this._multiline = !!height && height > this._singleHeight() * 1.5;
    this._height = height || this._singleHeight();
    this._codeMode = false;
    this._lineNumbers = false;
    this._marks = {};
    this._textColor = "#333333";
    this._background = "#ffffff";
    HtmlSvgEdu.TextInput._injectStyles();

    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui oal-textinput";
    this._gutter = document.createElement("div");
    this._gutter.className = "oal-textinput-gutter";
    this._gutter.setAttribute("aria-hidden", "true");
    this._gutterInner = document.createElement("div");
    this._gutter.appendChild(this._gutterInner);
    this._backdrop = document.createElement("div");
    this._backdrop.className = "oal-textinput-backdrop";
    this._backdrop.setAttribute("aria-hidden", "true");
    this._field = document.createElement(this._multiline ? "textarea" : "input");
    if (!this._multiline) this._field.type = "text";
    this._field.className = "oal-textinput-field";
    this._field.value = this._value;
    this._field.setAttribute("autocomplete", "off");
    this._container.appendChild(this._gutter);
    this._container.appendChild(this._backdrop);
    this._container.appendChild(this._field);
    this._element = this._container;
    this._applyStyles();
    this._setupEvents();
  }
  static _injectStyles() {
    if (document.getElementById("oal-textinput-styles")) return;
    const st = document.createElement("style");
    st.id = "oal-textinput-styles";
    st.textContent =
      ".oal-textinput{position:absolute;pointer-events:auto;border:1px solid #c4c4c4;border-radius:6px;overflow:hidden;box-sizing:border-box;}" +
      ".oal-textinput:focus-within{border-color:#17A03A;box-shadow:0 0 0 2px rgba(23,160,58,0.25);}" +
      ".oal-textinput-field{position:absolute;top:0;bottom:0;right:0;margin:0;border:0;outline:none;background:transparent;resize:none;box-sizing:border-box;overflow:auto;}" +
      ".oal-textinput-field::placeholder{color:#8a949e;opacity:1;}" +
      ".oal-textinput-backdrop{position:absolute;top:0;bottom:0;right:0;overflow:hidden;pointer-events:none;}" +
      ".oal-textinput-mark{position:absolute;left:0;right:0;}" +
      ".oal-textinput-gutter{position:absolute;top:0;bottom:0;left:0;overflow:hidden;background:#f2f4f6;border-right:1px solid #dde1e5;color:#8a949e;text-align:right;box-sizing:border-box;pointer-events:none;}";
    document.head.appendChild(st);
  }
  _singleHeight() {
    return Math.round(this._fontSize * 1.9);
  }
  _lineHeight() {
    return Math.round(this._fontSize * 1.4);
  }
  _padding() {
    return Math.round(this._fontSize * 0.4);
  }
  _gutterWidth() {
    if (!this._lineNumbers || !this._multiline) return 0;
    const digits = String(Math.max(9, this._lineCount())).length;
    return Math.round(this._fontSize * 0.62 * digits + this._fontSize * 1.1);
  }
  _lineCount() {
    return this._field ? this._field.value.split("\n").length : 1;
  }
  // Im Lab werden Backslashes vor dem Ausführen verdoppelt: "\n" kommt als Backslash + n an (wie bei Text)
  static _clean(text) {
    if (text === undefined || text === null) return "";
    return String(text).replace(/\\n/g, "\n");
  }
  static _css(color, fallback) {
    if (color === undefined || color === null) return fallback;
    if (typeof color === "number") return "#" + color.toString(16).padStart(6, "0");
    return String(color);
  }
  _applyStyles() {
    if (!this._container) return;
    const c = this._container.style;
    c.width = this._width + "px";
    c.height = this._height + "px";
    c.background = this._background;
    const font = this._codeMode && !this._fontGiven ? "'Courier New', Courier, monospace" : this._font;
    const pad = this._padding();
    const gw = this._gutterWidth();
    const f = this._field.style;
    f.fontFamily = font;
    f.fontSize = this._fontSize + "px";
    f.color = this._textColor;
    f.left = gw + "px";
    f.width = this._width - 2 - gw + "px";
    if (this._multiline) {
      f.lineHeight = this._lineHeight() + "px";
      f.padding = pad + "px " + pad + "px";
      f.whiteSpace = this._codeMode ? "pre" : "pre-wrap";
      this._field.setAttribute("wrap", this._codeMode ? "off" : "soft");
    } else {
      f.lineHeight = "normal";
      f.padding = "0 " + pad + "px";
    }
    this._field.spellcheck = !this._codeMode;
    this._field.setAttribute("autocapitalize", this._codeMode ? "off" : "sentences");
    this._field.setAttribute("autocorrect", this._codeMode ? "off" : "on");
    this._backdrop.style.left = gw + "px";
    this._backdrop.style.display = this._multiline ? "block" : "none";
    const g = this._gutter.style;
    g.display = gw > 0 ? "block" : "none";
    g.width = gw + "px";
    g.fontFamily = font;
    g.fontSize = this._fontSize + "px";
    g.lineHeight = this._lineHeight() + "px";
    g.paddingTop = pad + "px";
    g.paddingRight = Math.round(this._fontSize * 0.45) + "px";
    this._updateGutter();
    this._drawMarks();
  }
  _updateGutter() {
    if (!this._gutter || this._gutter.style.display === "none") return;
    const n = this._lineCount();
    if (this._gutterLines !== n) {
      this._gutterLines = n;
      const nums = [];
      for (let i = 1; i <= n; i++) nums.push(i);
      this._gutterInner.textContent = nums.join("\n");
      this._gutterInner.style.whiteSpace = "pre";
    }
    this._gutterInner.style.transform = "translateY(" + -this._field.scrollTop + "px)";
  }
  _drawMarks() {
    if (!this._backdrop) return;
    this._backdrop.textContent = "";
    if (!this._multiline) return;
    const lh = this._lineHeight();
    const top = this._padding() - this._field.scrollTop;
    Object.keys(this._marks).forEach((key) => {
      const line = Number(key);
      const bar = document.createElement("div");
      bar.className = "oal-textinput-mark";
      bar.style.top = top + (line - 1) * lh + "px";
      bar.style.height = lh + "px";
      bar.style.background = this._marks[key];
      this._backdrop.appendChild(bar);
    });
  }
  _dispatch(type) {
    const event = new CustomEvent(type, { detail: { component: this, value: this._value } });
    event.value = this._value;
    this._element.dispatchEvent(event);
  }
  _setupEvents() {
    const field = this._field;
    field.addEventListener("input", () => {
      this._value = field.value;
      const before = this._gutterWidth();
      this._updateGutter();
      if (this._gutterWidth() !== before) this._applyStyles();
      this._dispatch("textinput-change");
    });
    field.addEventListener("scroll", () => {
      this._updateGutter();
      this._drawMarks();
    });
    // Tippen gehört dem Feld: nicht an board.onKeyDown/onKeyUp und Tastenkürzel der Seite weitergeben
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        field.blur();
        return;
      }
      if (e.key === "Tab" && this._codeMode && this._multiline && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!field.readOnly) {
          field.setRangeText("  ", field.selectionStart, field.selectionEnd, "end");
          field.dispatchEvent(new Event("input"));
        }
        return;
      }
      if (e.key === "Enter" && (!this._multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this._dispatch("textinput-enter");
      }
    });
    field.addEventListener("keyup", (e) => e.stopPropagation());
    field.addEventListener("keypress", (e) => e.stopPropagation());
  }
  setValue(text) {
    this._value = HtmlSvgEdu.TextInput._clean(text);
    if (this._field) this._field.value = this._value;
    this._applyStyles();
  }
  getValue() {
    return this._field ? this._field.value : this._value;
  }
  get value() {
    return this.getValue();
  }
  set value(text) {
    this.setValue(text);
  }
  getLines() {
    return this.getValue().split("\n");
  }
  getCursorLine() {
    if (!this._field) return 1;
    return this._field.value.substring(0, this._field.selectionStart).split("\n").length;
  }
  onChange(callback) {
    if (this._element && typeof callback === "function") this._element.addEventListener("textinput-change", callback);
  }
  onEnter(callback) {
    if (this._element && typeof callback === "function") this._element.addEventListener("textinput-enter", callback);
  }
  setCodeMode(on) {
    this._codeMode = on !== false;
    if (this._multiline) this._lineNumbers = this._codeMode;
    this._applyStyles();
  }
  setLineNumbers(on) {
    this._lineNumbers = on !== false;
    this._gutterLines = 0;
    this._applyStyles();
  }
  markLine(line, color) {
    const n = Math.round(Number(line));
    if (!(n >= 1)) return;
    this._marks[n] = HtmlSvgEdu.TextInput._css(color, "#fff1cc");
    this._drawMarks();
  }
  clearMarks() {
    this._marks = {};
    this._drawMarks();
  }
  setPlaceholder(text) {
    if (this._field) this._field.placeholder = text || "";
  }
  setReadOnly(on) {
    if (this._field) this._field.readOnly = on !== false;
  }
  setMaxLength(n) {
    if (!this._field) return;
    if (n > 0) this._field.maxLength = Math.round(n);
    else this._field.removeAttribute("maxlength");
  }
  setSize(width, height) {
    if (width > 0) this._width = width;
    if (height > 0) this._height = height;
    this._applyStyles();
  }
  setFont(font) {
    this._font = font || "Arial";
    this._fontGiven = !!font;
    this._applyStyles();
  }
  setFontSize(size) {
    if (size > 0) this._fontSize = size;
    this._applyStyles();
  }
  setTextColor(color) {
    this._textColor = HtmlSvgEdu.TextInput._css(color, "#333333");
    this._applyStyles();
  }
  setBackgroundColor(color) {
    this._background = HtmlSvgEdu.TextInput._css(color, "#ffffff");
    this._applyStyles();
  }
  focus() {
    if (this._field) this._field.focus();
  }
  destroy() {
    this.remove();
  }
};
HtmlSvgEdu.Dropdown = class Dropdown extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Dropdown-Menü für die Auswahl aus einer Liste von Optionen",
      en: "Dropdown menu for selecting from a list of options",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myDropdown = new Dropdown(["Option 1", "Option 2"], 200, 40);',
    constructor: {
      options: {
        name: "options",
        info: {
          en: "Array of options to display in the dropdown",
          de: "Array von Optionen, die im Dropdown angezeigt werden",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the element in pixels",
          de: "Breite des Elements in Pixeln",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the element in pixels",
          de: "Höhe des Elements in Pixeln",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      selectedIndex: {
        name: "selectedIndex",
        info: {
          en: "Index of the selected option",
          de: "Index der ausgewählten Option",
        },
        example: "selectedIndex = 0",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Registers a callback that is executed when the selection changes",
          de: "Registriert einen Callback, der bei Änderung der Auswahl ausgeführt wird",
        },
        example:
          'onChange(handleChange); \n\nfunction handleChange(event) { console.log("Selected: " + event.detail.value); }',
      },
      getSelectedValue: {
        name: "getSelectedValue",
        info: {
          en: "Returns the currently selected value",
          de: "Gibt den aktuell ausgewählten Wert zurück",
        },
        example: "getSelectedValue();",
      },
      setOptions: {
        name: "setOptions",
        info: {
          en: "Updates the list of available options",
          de: "Aktualisiert die Liste der verfügbaren Optionen",
        },
        example: 'setOptions(["New Option 1", "New Option 2", "New Option 3"])',
      },
    },
  };

  constructor(options, width, height, font, fontSize) {
    super();
    this._options = options || [];
    this._width = width || 200;
    this._height = height || 40;
    this._font = font || "Arial";
    this._fontSize = fontSize || 16;
    this._selectedIndex = 0;
    this._isOpen = false;

    this._element = this._createElement("div");
    this._element.className = "pixi-html-ui pixi-dropdown-container";

    this._buttonElement = document.createElement("div");
    this._buttonElement.className = "pixi-dropdown-button";
    this._element.appendChild(this._buttonElement);

    this._selectedText = document.createElement("span");
    this._selectedText.className = "pixi-dropdown-text";
    this._buttonElement.appendChild(this._selectedText);

    this._arrowElement = document.createElement("div");
    this._arrowElement.className = "pixi-dropdown-arrow";
    this._arrowElement.innerHTML = this._createArrowSVG();
    this._buttonElement.appendChild(this._arrowElement);

    this._listElement = document.createElement("div");
    this._listElement.className = "pixi-dropdown-list";
    this._element.appendChild(this._listElement);

    this._populateOptions();
    this._applyStyles();
    this._applyPosition();
    this._setupEvents();
    this._updateSelectedText();
  }

  _createArrowSVG() {
    const svgSize = Math.round(this._fontSize * 0.75);

    return `
      <svg width="${svgSize}" height="${svgSize}" viewBox="0 0 12 12" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 4.5 L6 7.5 L9 4.5" 
              stroke="currentColor" 
              stroke-width="1.5" 
              fill="none" 
              stroke-linecap="round" 
              stroke-linejoin="round"/>
      </svg>
    `;
  }

  _populateOptions() {
    if (!this._listElement) return;
    this._listElement.innerHTML = "";

    this._options.forEach((option, index) => {
      const optionElement = document.createElement("div");
      optionElement.className = "pixi-dropdown-option";
      optionElement.textContent = option;
      optionElement.dataset.index = index;

      if (index === this._selectedIndex) {
        optionElement.classList.add("selected");
      }

      this._listElement.appendChild(optionElement);
    });
  }

  _applyStyles() {
    if (!this._element) return;

    this._element.style.position = "absolute";
    this._element.style.width = this._width + "px";
    this._element.style.fontFamily = this._font;
    this._element.style.fontSize = this._fontSize + "px";

    this._buttonElement.style.width = "100%";
    this._buttonElement.style.height = this._height + "px";
    this._buttonElement.style.background =
      "linear-gradient(to bottom, #fafafa, #efefef)";
    this._buttonElement.style.border = "1px solid #aaaaaa";
    this._buttonElement.style.borderRadius = "10px";
    this._buttonElement.style.padding = "4px 8px";
    this._buttonElement.style.cursor = "pointer";
    this._buttonElement.style.display = "flex";
    this._buttonElement.style.alignItems = "center";
    this._buttonElement.style.justifyContent = "space-between";
    this._buttonElement.style.transition = "all 0.2s";
    this._buttonElement.style.boxSizing = "border-box";
    this._buttonElement.style.userSelect = "none";
    this._buttonElement.style.color = "#555";

    this._selectedText.style.flex = "1";
    this._selectedText.style.overflow = "hidden";
    this._selectedText.style.textOverflow = "ellipsis";
    this._selectedText.style.whiteSpace = "nowrap";

    this._arrowElement.style.display = "flex";
    this._arrowElement.style.alignItems = "center";
    this._arrowElement.style.marginLeft = "8px";
    this._arrowElement.style.transition = "transform 0.2s";
    this._arrowElement.style.color = "#666";

    this._listElement.style.position = "absolute";
    this._listElement.style.top = this._height + 2 + "px";
    this._listElement.style.left = "0";
    this._listElement.style.width = "100%";
    this._listElement.style.maxHeight = "200px";
    this._listElement.style.overflowY = "auto";
    this._listElement.style.background = "white";
    this._listElement.style.border = "1px solid #aaaaaa";
    this._listElement.style.borderRadius = "4px";
    this._listElement.style.boxShadow = "0 2px 4px rgba(0,0,0,0.1)";
    this._listElement.style.display = "none";
    this._listElement.style.zIndex = "1000";

    const styleId = "pixi-dropdown-styles";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        .pixi-dropdown-option {
          padding: 8px 12px !important;
          cursor: pointer;
          transition: background-color 0.2s;
          color: #555;
          font-size: inherit !important;
          font-family: inherit !important;
          line-height: 1.5 !important;
          font-weight: normal !important;
          letter-spacing: normal !important;
          text-transform: none !important;
          box-sizing: border-box;
          min-height: 36px;
          height: auto !important;
          display: flex;
          align-items: center;
        }
        .pixi-dropdown-option:hover {
          background-color: #f0f0f0;
          padding: 8px 12px !important;
          font-size: inherit !important;
          line-height: 1.5 !important;
        }
        .pixi-dropdown-option.selected {
          background-color: #e8f5e8;
          background-image: none;
          font-weight: normal !important;
          font-size: inherit !important;
          font-family: inherit !important;
          line-height: 1.5 !important;
          letter-spacing: normal !important;
          text-transform: none !important;
          padding: 8px 12px !important;
          min-height: 36px;
          height: auto !important;
          box-sizing: border-box;
        }
        .pixi-dropdown-button:hover {
          border-color: #228B22;
          background: #ffffff;
        }
        .pixi-dropdown-button.open {
          border-color: #228B22;
        }
        .pixi-dropdown-button.open .pixi-dropdown-arrow {
          transform: rotate(180deg);
        }
      `;
      document.head.appendChild(style);
    }
  }

  _applyPosition() {
    if (!this._element) return;
    this._element.style.left = this._x + "px";
    this._element.style.top = this._y + "px";
  }

  _setupEvents() {
    if (!this._buttonElement || !this._listElement) return;

    this._buttonElement.addEventListener("click", (e) => {
      e.stopPropagation();
      this._toggleDropdown();
    });

    this._listElement.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.classList.contains("pixi-dropdown-option")) {
        const index = parseInt(e.target.dataset.index);
        this._selectOption(index);
      }
    });

    this._documentClickHandler = (e) => {
      if (!this._element.contains(e.target)) {
        this._closeDropdown();
      }
    };

    this._keydownHandler = (e) => {
      if (e.key === "Escape" && this._isOpen) {
        this._closeDropdown();
      }
    };

    document.addEventListener("click", this._documentClickHandler);
    document.addEventListener("keydown", this._keydownHandler);
  }

  _toggleDropdown() {
    if (this._isOpen) {
      this._closeDropdown();
    } else {
      this._openDropdown();
    }
  }

  _openDropdown() {
    this._isOpen = true;
    this._listElement.style.display = "block";
    this._buttonElement.classList.add("open");
  }

  _closeDropdown() {
    this._isOpen = false;
    this._listElement.style.display = "none";
    this._buttonElement.classList.remove("open");
  }

  _selectOption(index) {
    if (index >= 0 && index < this._options.length) {
      const oldIndex = this._selectedIndex;
      this._selectedIndex = index;

      const options = this._listElement.querySelectorAll(
        ".pixi-dropdown-option",
      );
      options.forEach((opt, i) => {
        if (i === index) {
          opt.classList.add("selected");
        } else {
          opt.classList.remove("selected");
        }
      });

      this._updateSelectedText();
      this._closeDropdown();

      if (oldIndex !== index) {
        const customEvent = new CustomEvent("dropdown-change", {
          detail: {
            component: this,
            index: this._selectedIndex,
            value: this._options[this._selectedIndex],
            oldIndex: oldIndex,
            oldValue: this._options[oldIndex],
          },
        });
        customEvent.selectedIndex = this._selectedIndex;
        customEvent.selectedValue = this._options[this._selectedIndex];
        this._element.dispatchEvent(customEvent);
      }
    }
  }

  _updateSelectedText() {
    if (this._selectedText && this._options.length > 0) {
      this._selectedText.textContent = this._options[this._selectedIndex] || "";
    }
  }

  set x(value) {
    this._x = value;
    this._applyPosition();
  }

  get x() {
    return this._x;
  }

  set y(value) {
    this._y = value;
    this._applyPosition();
  }

  get y() {
    return this._y;
  }

  // visible: wie Component (merkt und erneuert die display-Angabe, K-027)

  set selectedIndex(value) {
    if (value >= 0 && value < this._options.length) {
      this._selectOption(value);
    }
  }

  get selectedIndex() {
    return this._selectedIndex;
  }

  set fontSize(value) {
    this._fontSize = value;
    if (this._element) {
      this._element.style.fontSize = this._fontSize + "px";
    }
    if (this._arrowElement) {
      this._arrowElement.innerHTML = this._createArrowSVG();
    }
  }

  get fontSize() {
    return this._fontSize;
  }

  getSelectedValue() {
    return this._options[this._selectedIndex];
  }

  setOptions(options) {
    this._options = options;
    this._selectedIndex = Math.min(
      this._selectedIndex,
      Math.max(0, options.length - 1),
    );
    this._populateOptions();
    this._updateSelectedText();
  }

  onChange(callback) {
    if (this._element) {
      this._element.addEventListener("dropdown-change", callback);
    }
  }

  remove() {
    if (this._documentClickHandler) {
      document.removeEventListener("click", this._documentClickHandler);
    }
    if (this._keydownHandler) {
      document.removeEventListener("keydown", this._keydownHandler);
    }

    if (this._element && this._element.parentNode) {
      this._element.parentNode.removeChild(this._element);
    }
  }
};
HtmlSvgEdu.ButtonSlider = class ButtonSlider extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Schieberegler mit ziehbarer Schaltfläche",
      en: "Slider with draggable button",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let mySlider = new ButtonSlider(0, 100, 50, 1, 40, 200);",
    constructor: {
      min: {
        name: "min",
        info: {
          en: "Minimum value of the element",
          de: "Minimaler Wert des Elements",
        },
      },
      max: {
        name: "max",
        info: {
          en: "Maximum value of the element",
          de: "Maximaler Wert des Elements",
        },
      },
      value: {
        name: "value",
        info: {
          en: "Current value of the element",
          de: "Aktueller Wert des Elements",
        },
      },
      step: {
        name: "step",
        info: {
          en: "Step size of the element",
          de: "Schrittgröße des Elements",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the button in pixels (recommended: 40, easy to use with a finger)",
          de: "Höhe des Buttons in Pixeln (empfohlen: 40, gut mit dem Finger bedienbar)",
        },
      },
      trackLength: {
        name: "trackLength",
        info: {
          en: "Length of the slider track in pixels",
          de: "Länge des Schieberegler-Tracks in Pixeln",
        },
      },
      thumbShape: {
        name: "thumbShape",
        info: {
          en: "Shape of the thumb: rectangle, circle, triangle-A, triangle-B",
          de: "Form des Knopfs: rectangle, circle, triangle-A, triangle-B",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      value: {
        name: "value",
        info: {
          en: "Sets the current value",
          de: "Setzt den aktuellen Wert",
        },
        example: "value = 30",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setValue: {
        info: {
          en: "Sets the current value",
          de: "Setzt den aktuellen Wert",
        },
        example: "setValue(25)",
      },
      enableValueDisplay: {
        info: {
          en: "Enables the value display",
          de: "Aktiviert die Wertanzeige",
        },
        example: "enableValueDisplay()",
      },
      setValueDisplayFont: {
        info: {
          en: "Sets font family and size for the value display",
          de: "Setzt Schriftart und -größe für die Wertanzeige",
        },
        example: 'setValueDisplayFont("Arial", 16)',
      },
      setDecimalSeparator: {
        info: {
          en: "Sets the decimal separator of the value display: point or comma. Default: comma in German, point in English animations",
          de: "Setzt das Dezimaltrennzeichen der Wertanzeige: Punkt oder Komma. Ohne Angabe: Komma in deutschen, Punkt in englischen Animationen",
        },
        example: 'setDecimalSeparator(",")',
      },
      setThumbShape: {
        info: {
          en: "Sets the shape of the thumb (rectangle, circle, triangle-A, triangle-B)",
          de: "Setzt die Form des Knopfs (rectangle, circle, triangle-A, triangle-B)",
        },
        example: 'setThumbShape("triangle-A")',
      },
      enableSnap: {
        info: {
          en: "Enables snapping to specific values",
          de: "Aktiviert das Einrasten an bestimmten Werten",
        },
        example: "enableSnap([10, 20, 30])",
      },
      setRangeMarker: {
        info: {
          en: "Sets a semi-transparent green range marker on the track",
          de: "Setzt einen halbtransparenten grünen Wertebereich-Marker auf dem Track",
        },
        example: "setRangeMarker(20, 60) // Markiert Bereich von 20 bis 60",
      },
      setVertical: {
        info: {
          en: "Sets the slider to vertical orientation",
          de: "Setzt den Schieberegler auf vertikale Ausrichtung",
        },
        example: "setVertical()",
      },
      onChange: {
        info: {
          en: "Adds a listener for value changes",
          de: "Fügt einen Listener für Wertänderungen hinzu",
        },
        example:
          "onChange(handleChange);\n\nfunction handleChange(e) { console.log(e.value); }",
      },
    },
  };
  constructor(min, max, value, step, height, trackLength, thumbShape) {
    super();
    this._value = value !== undefined ? value : 50;
    this._min = min !== undefined ? min : 0;
    this._max = max !== undefined ? max : 100;
    this._step = step !== undefined ? step : 1;
    this._height = height || 20;
    this._width = this._height / 2;
    this._trackLength = trackLength || 200;
    this._showValue = false;
    this._valueFormatter = null;
    this._decimalSeparator = HtmlSvgEdu.defaultDecimalSeparator();
    this._font = "Arial";
    this._fontSize = 16;
    this._snapValues = null;
    this._snapEnabled = false;
    this._thumbShape = thumbShape || "rectangle";
    this._valueDisplay = null;
    this._isVertical = false;
    this._rangeMarkerStart = null;
    this._rangeMarkerEnd = null;
    this._rangeMarkerVisible = false;
    this._rangeMarker = null;
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-svg-slider-container";
    this._createSVGElements();
    this._element = this._container;
    this._applyStyles();
    this._setupEvents();
    this._updateThumbPosition();
  }
  _createSVGElements() {
    let svgWidth, svgHeight;
    if (this._isVertical) {
      svgWidth = this._height + 10;
      svgHeight = this._trackLength + this._width;
    } else {
      svgWidth = this._trackLength + this._width;
      svgHeight = this._height + 10;
    }
    this._svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this._svg.setAttribute("width", svgWidth);
    this._svg.setAttribute("height", svgHeight);
    this._svg.setAttribute("viewBox", "0 0 " + svgWidth + " " + svgHeight);
    this._svg.style.overflow = "visible";
    this._track = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "line",
    );
    if (this._isVertical) {
      const offset = (this._height - this._width) / 2;
      this._track.setAttribute("x1", svgWidth / 2);
      this._track.setAttribute("y1", this._width / 2 + offset);
      this._track.setAttribute("x2", svgWidth / 2);
      this._track.setAttribute(
        "y2",
        this._trackLength + this._width / 2 + offset,
      );
    } else {
      this._track.setAttribute("x1", this._width / 2);
      this._track.setAttribute("y1", svgHeight / 2);
      this._track.setAttribute("x2", this._trackLength + this._width / 2);
      this._track.setAttribute("y2", svgHeight / 2);
    }
    this._track.setAttribute("stroke", "#555555");
    this._track.setAttribute("stroke-width", "1");
    this._rangeMarker = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect",
    );
    this._rangeMarker.setAttribute("fill", "rgba(34, 139, 34, 0.4)");
    this._rangeMarker.setAttribute("stroke", "rgba(34, 139, 34, 0.8)");
    this._rangeMarker.setAttribute("stroke-width", "0.5");
    this._rangeMarker.setAttribute("rx", "2");
    this._rangeMarker.setAttribute("ry", "2");
    this._rangeMarker.style.display = "none";
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const gradient = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "linearGradient",
    );
    gradient.setAttribute("id", "sliderGradient" + Math.random());
    if (this._isVertical) {
      gradient.setAttribute("x1", "0%");
      gradient.setAttribute("y1", "0%");
      gradient.setAttribute("x2", "100%");
      gradient.setAttribute("y2", "0%");
    } else {
      gradient.setAttribute("x1", "0%");
      gradient.setAttribute("y1", "0%");
      gradient.setAttribute("x2", "0%");
      gradient.setAttribute("y2", "100%");
    }
    const stop1 = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "stop",
    );
    stop1.setAttribute("offset", "0%");
    stop1.setAttribute("stop-color", "rgba(250, 250, 250, 0.5)");
    const stop2 = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "stop",
    );
    stop2.setAttribute("offset", "100%");
    stop2.setAttribute("stop-color", "rgba(204, 204, 204, 0.3)");
    gradient.appendChild(stop1);
    gradient.appendChild(stop2);
    defs.appendChild(gradient);
    this._gradientId = gradient.getAttribute("id");
    this._hitArea = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect",
    );
    this._hitArea.setAttribute("width", svgWidth);
    this._hitArea.setAttribute("height", svgHeight);
    this._hitArea.setAttribute("fill", "transparent");
    this._hitArea.style.cursor = "pointer";
    this._svg.appendChild(defs);
    this._svg.appendChild(this._hitArea);
    this._svg.appendChild(this._rangeMarker);
    this._svg.appendChild(this._track);
    this._thumbGroup = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    this._createThumb();
    this._svg.appendChild(this._thumbGroup);
    this._container.appendChild(this._svg);
  }
  _createThumb() {
    while (this._thumbGroup.firstChild) {
      this._thumbGroup.removeChild(this._thumbGroup.firstChild);
    }
    this._thumbInnerGroup = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    switch (this._thumbShape) {
      case "circle":
        this._createCircleThumb();
        break;
      case "triangle-A":
        this._createTriangleUpThumb();
        break;
      case "triangle-B":
        this._createTriangleDownThumb();
        break;
      case "rectangle":
      default:
        this._createRectangleThumb();
        break;
    }
    if (this._isVertical) {
      const centerX = this._width / 2;
      const centerY = this._height / 2;
      this._thumbInnerGroup.setAttribute(
        "transform",
        "rotate(90 " + centerX + " " + centerY + ")",
      );
    }
    this._thumbGroup.appendChild(this._thumbInnerGroup);
    this._thumbGroup.style.cursor = "pointer";
  }
  _createRectangleThumb() {
    this._thumb = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "rect",
    );
    this._thumb.setAttribute("width", this._width);
    this._thumb.setAttribute("height", this._height);
    this._thumb.setAttribute("rx", "2");
    this._thumb.setAttribute("ry", "2");
    this._thumb.setAttribute("fill", "url(#" + this._gradientId + ")");
    this._thumb.setAttribute("stroke", "#999999");
    this._thumb.setAttribute("stroke-width", "0.5");
    this._thumbLine = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "line",
    );
    this._thumbLine.setAttribute("x1", this._width / 2);
    this._thumbLine.setAttribute("y1", 0);
    this._thumbLine.setAttribute("x2", this._width / 2);
    this._thumbLine.setAttribute("y2", this._height);
    this._thumbLine.setAttribute("stroke", "rgba(20, 20, 20, 0.9)");
    this._thumbLine.setAttribute("stroke-width", "1");
    this._thumbInnerGroup.appendChild(this._thumb);
    this._thumbInnerGroup.appendChild(this._thumbLine);
  }
  _createCircleThumb() {
    const radius = Math.min(this._width, this._height) / 2;
    this._thumb = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    this._thumb.setAttribute("cx", this._width / 2);
    this._thumb.setAttribute("cy", this._height / 2);
    this._thumb.setAttribute("r", radius);
    this._thumb.setAttribute("fill", "url(#" + this._gradientId + ")");
    this._thumb.setAttribute("stroke", "#999999");
    this._thumb.setAttribute("stroke-width", "0.5");
    this._thumbLine = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    this._thumbLine.setAttribute("cx", this._width / 2);
    this._thumbLine.setAttribute("cy", this._height / 2);
    this._thumbLine.setAttribute("r", "2");
    this._thumbLine.setAttribute("fill", "rgba(20, 20, 20, 0.9)");
    this._thumbInnerGroup.appendChild(this._thumb);
    this._thumbInnerGroup.appendChild(this._thumbLine);
  }
  _createTriangleDownThumb() {
    const centerX = this._width / 2;
    const topY = 0;
    const bottomY = this._height / 2;
    const leftX = 0;
    const rightX = this._width;
    const points =
      leftX +
      "," +
      topY +
      " " +
      rightX +
      "," +
      topY +
      " " +
      centerX +
      "," +
      bottomY;
    this._thumb = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polygon",
    );
    this._thumb.setAttribute("points", points);
    this._thumb.setAttribute("fill", "url(#" + this._gradientId + ")");
    this._thumb.setAttribute("stroke", "#999999");
    this._thumb.setAttribute("stroke-width", "0.5");
    this._thumbLine = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "line",
    );
    this._thumbLine.setAttribute("x1", centerX);
    this._thumbLine.setAttribute("y1", topY + 1);
    this._thumbLine.setAttribute("x2", centerX);
    this._thumbLine.setAttribute("y2", bottomY - 1);
    this._thumbLine.setAttribute("stroke", "rgba(20, 20, 20, 0.9)");
    this._thumbLine.setAttribute("stroke-width", "1");
    this._thumbInnerGroup.appendChild(this._thumb);
    this._thumbInnerGroup.appendChild(this._thumbLine);
  }
  _createTriangleUpThumb() {
    const centerX = this._width / 2;
    const topY = this._height / 2;
    const bottomY = this._height;
    const leftX = 0;
    const rightX = this._width;
    const points =
      centerX +
      "," +
      topY +
      " " +
      leftX +
      "," +
      bottomY +
      " " +
      rightX +
      "," +
      bottomY;
    this._thumb = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polygon",
    );
    this._thumb.setAttribute("points", points);
    this._thumb.setAttribute("fill", "url(#" + this._gradientId + ")");
    this._thumb.setAttribute("stroke", "#999999");
    this._thumb.setAttribute("stroke-width", "0.5");
    this._thumbLine = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "line",
    );
    this._thumbLine.setAttribute("x1", centerX);
    this._thumbLine.setAttribute("y1", topY + 1);
    this._thumbLine.setAttribute("x2", centerX);
    this._thumbLine.setAttribute("y2", bottomY - 1);
    this._thumbLine.setAttribute("stroke", "rgba(20, 20, 20, 0.9)");
    this._thumbLine.setAttribute("stroke-width", "1");
    this._thumbInnerGroup.appendChild(this._thumb);
    this._thumbInnerGroup.appendChild(this._thumbLine);
  }
  _formatDisplayValue(value) {
    let roundedValue = Math.round(value / this._step) * this._step;

    let decimalPlaces = 0;
    if (this._step < 1) {
      decimalPlaces = Math.max(0, -Math.floor(Math.log10(this._step)));
    }

    let displayString = roundedValue.toFixed(decimalPlaces);
    if (this._decimalSeparator === ",") {
      displayString = displayString.replace(".", ",");
    }

    if (this._valueFormatter) {
      displayString = String(this._valueFormatter(roundedValue, displayString));
    }

    return displayString;
  }
  _updateRangeMarker() {
    if (!this._rangeMarker || !this._rangeMarkerVisible) return;
    if (this._isVertical) {
      const svgWidth = this._svg.getAttribute("width");
      const trackX = svgWidth / 2;
      const markerWidth = 20;
      const markerX = trackX - markerWidth / 2;
      const offset = (this._height - this._width) / 2;
      const startPercentage =
        1 - (this._rangeMarkerEnd - this._min) / (this._max - this._min);
      const endPercentage =
        1 - (this._rangeMarkerStart - this._min) / (this._max - this._min);
      const startY =
        this._width / 2 + offset + startPercentage * this._trackLength;
      const endY = this._width / 2 + offset + endPercentage * this._trackLength;
      const height = endY - startY;
      this._rangeMarker.setAttribute("x", markerX);
      this._rangeMarker.setAttribute("y", startY);
      this._rangeMarker.setAttribute("width", markerWidth);
      this._rangeMarker.setAttribute("height", height);
    } else {
      const svgHeight = this._svg.getAttribute("height");
      const trackY = svgHeight / 2;
      const markerHeight = 20;
      const markerY = trackY - markerHeight / 2;
      const startPercentage =
        (this._rangeMarkerStart - this._min) / (this._max - this._min);
      const endPercentage =
        (this._rangeMarkerEnd - this._min) / (this._max - this._min);
      const startX = this._width / 2 + startPercentage * this._trackLength;
      const endX = this._width / 2 + endPercentage * this._trackLength;
      const width = endX - startX;
      this._rangeMarker.setAttribute("x", startX);
      this._rangeMarker.setAttribute("y", markerY);
      this._rangeMarker.setAttribute("width", width);
      this._rangeMarker.setAttribute("height", markerHeight);
    }
  }
  _applyStyles() {
    if (!this._element) return;
    this._container.style.display = "flex";
    this._container.style.alignItems = "center";
    this._container.style.backgroundColor = "transparent";
    this._container.style.padding = "5px";
    this._container.style.borderRadius = "4px";
    if (this._isVertical) {
      this._container.style.flexDirection = "column";
    } else {
      this._container.style.flexDirection = "row";
    }
    if (this._valueDisplay) {
      this._valueDisplay.style.fontFamily = this._font;
      this._valueDisplay.style.fontSize = this._fontSize + "px";
      if (this._isVertical) {
        this._valueDisplay.style.marginLeft = "0";
        this._valueDisplay.style.marginTop = "10px";
      } else {
        this._valueDisplay.style.marginLeft = "10px";
        this._valueDisplay.style.marginTop = "0";
      }
      this._valueDisplay.style.minWidth = "40px";
      this._valueDisplay.style.textAlign = "center";
      this._valueDisplay.textContent = this._formatDisplayValue(this._value);
    }
    if (this._track) {
      if (this._isVertical) {
        const svgWidth = this._svg.getAttribute("width");
        const offset = (this._height - this._width) / 2;
        this._track.setAttribute("x1", svgWidth / 2);
        this._track.setAttribute("y1", this._width / 2 + offset);
        this._track.setAttribute("x2", svgWidth / 2);
        this._track.setAttribute(
          "y2",
          this._trackLength + this._width / 2 + offset,
        );
      } else {
        const svgHeight = this._svg.getAttribute("height");
        this._track.setAttribute("x1", this._width / 2);
        this._track.setAttribute("y1", svgHeight / 2);
        this._track.setAttribute("x2", this._trackLength + this._width / 2);
        this._track.setAttribute("y2", svgHeight / 2);
      }
    }
    if (this._svg) {
      let svgWidth, svgHeight;
      if (this._isVertical) {
        svgWidth = this._height + 10;
        svgHeight = this._trackLength + this._width;
      } else {
        svgWidth = this._trackLength + this._width;
        svgHeight = this._height + 10;
      }
      this._svg.setAttribute("width", svgWidth);
      this._svg.setAttribute("height", svgHeight);
      this._svg.setAttribute("viewBox", "0 0 " + svgWidth + " " + svgHeight);
    }
    if (this._hitArea) {
      if (this._isVertical) {
        this._hitArea.setAttribute("width", this._height + 10);
        this._hitArea.setAttribute("height", this._trackLength + this._width);
      } else {
        this._hitArea.setAttribute("width", this._trackLength + this._width);
        this._hitArea.setAttribute("height", this._height + 10);
      }
    }
    this._updateRangeMarker();
    this._updateThumbPosition();
  }
  _updateThumbPosition() {
    if (!this._thumbGroup) return;
    const percentage = (this._value - this._min) / (this._max - this._min);
    let posX, posY;
    if (this._isVertical) {
      const invertedPercentage = 1 - percentage;
      posY = invertedPercentage * this._trackLength;
      const svgWidth = this._svg.getAttribute("width");
      posX = svgWidth / 2 - this._width / 2;
    } else {
      posX = percentage * this._trackLength;
      if (this._thumbShape === "triangle-B") {
        const trackY = this._svg.getAttribute("height") / 2;
        posY = trackY - this._height / 2;
      } else if (this._thumbShape === "triangle-A") {
        const trackY = this._svg.getAttribute("height") / 2;
        posY = trackY - this._height / 2;
      } else {
        posY = this._svg.getAttribute("height") / 2 - this._height / 2;
      }
    }
    this._thumbGroup.setAttribute(
      "transform",
      "translate(" + posX + ", " + posY + ")",
    );
  }
  _setupEvents() {
    if (!this._svg) return;
    let isDragging = false;
    let dragOffset = 0;
    const setThumbStroke = (color) => {
      if (this._thumb) {
        this._thumb.setAttribute("stroke", color);
      }
    };
    const getValueFromPosition = (clientX, clientY) => {
      const svgRect = this._svg.getBoundingClientRect();
      const CTM = this._svg.getScreenCTM();
      if (!CTM) return this._value;
      const svgPoint = this._svg.createSVGPoint();
      svgPoint.x = clientX;
      svgPoint.y = clientY;
      const transformedPoint = svgPoint.matrixTransform(CTM.inverse());
      let percentage;
      if (this._isVertical) {
        let trackPosition = transformedPoint.y - dragOffset;
        percentage = (trackPosition - this._width / 2) / this._trackLength;
        percentage = 1 - percentage;
        percentage = Math.max(0, Math.min(1, percentage));
      } else {
        let trackPosition = transformedPoint.x - dragOffset;
        percentage = (trackPosition - this._width / 2) / this._trackLength;
        percentage = Math.max(0, Math.min(1, percentage));
      }
      const rawValue = this._min + percentage * (this._max - this._min);
      const steppedValue = Math.round(rawValue / this._step) * this._step;
      return Math.max(this._min, Math.min(this._max, steppedValue));
    };
    const updateValue = (clientX, clientY) => {
      let newValue = getValueFromPosition(clientX, clientY);
      if (
        this._snapEnabled &&
        this._snapValues &&
        this._snapValues.length > 0
      ) {
        const CTM = this._svg.getScreenCTM();
        if (CTM) {
          const svgPoint = this._svg.createSVGPoint();
          svgPoint.x = clientX;
          svgPoint.y = clientY;
          const transformedPoint = svgPoint.matrixTransform(CTM.inverse());
          const pixelThreshold = 4 * (CTM.a !== 0 ? 1 / CTM.a : 1);
          let closestSnapValue = null;
          let minDistance = Infinity;
          for (const snapValue of this._snapValues) {
            if (snapValue >= this._min && snapValue <= this._max) {
              const snapPercentage =
                (snapValue - this._min) / (this._max - this._min);
              let snapPosition;
              if (this._isVertical) {
                const invertedPercentage = 1 - snapPercentage;
                snapPosition =
                  invertedPercentage * this._trackLength + this._width / 2;
                const distance = Math.abs(transformedPoint.y - snapPosition);
                if (distance < pixelThreshold && distance < minDistance) {
                  minDistance = distance;
                  closestSnapValue = snapValue;
                }
              } else {
                snapPosition =
                  snapPercentage * this._trackLength + this._width / 2;
                const distance = Math.abs(transformedPoint.x - snapPosition);
                if (distance < pixelThreshold && distance < minDistance) {
                  minDistance = distance;
                  closestSnapValue = snapValue;
                }
              }
            }
          }
          if (closestSnapValue !== null) {
            newValue = closestSnapValue;
          }
        }
      }
      if (newValue !== this._value) {
        this.setValue(newValue);
        const event = new CustomEvent("slider-change", {
          detail: { component: this, value: this._value },
        });
        event.value = this._value;
        this._element.dispatchEvent(event);
      }
    };
    const onMouseDown = (e) => {
      isDragging = true;
      const CTM = this._svg.getScreenCTM();
      if (!CTM) return;
      const mousePoint = this._svg.createSVGPoint();
      mousePoint.x = e.clientX;
      mousePoint.y = e.clientY;
      const transformedMousePoint = mousePoint.matrixTransform(CTM.inverse());
      if (this._isVertical) {
        const percentage = (this._value - this._min) / (this._max - this._min);
        const invertedPercentage = 1 - percentage;
        const thumbCenterInSVG =
          invertedPercentage * this._trackLength + this._width / 2;
        dragOffset = transformedMousePoint.y - thumbCenterInSVG;
      } else {
        const percentage = (this._value - this._min) / (this._max - this._min);
        const thumbCenterInSVG =
          percentage * this._trackLength + this._width / 2;
        dragOffset = transformedMousePoint.x - thumbCenterInSVG;
      }
      document.body.style.userSelect = "none";
      setThumbStroke("#228B22");
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      e.preventDefault();
    };
    const onMouseMove = (e) => {
      if (isDragging) {
        updateValue(e.clientX, e.clientY);
        e.preventDefault();
      }
    };
    const onMouseUp = (e) => {
      if (isDragging) {
        isDragging = false;
        document.body.style.userSelect = "";
        setThumbStroke("#999999");
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        updateValue(e.clientX, e.clientY);
      }
    };
    const onMouseOver = () => {
      setThumbStroke("#228B22");
    };
    const onMouseOut = () => {
      if (!isDragging) {
        setThumbStroke("#999999");
      }
    };
    const onTrackClick = (e) => {
      if (!isDragging) {
        dragOffset = 0;
        updateValue(e.clientX, e.clientY);
        isDragging = true;
        const CTM = this._svg.getScreenCTM();
        if (CTM) {
          const mousePoint = this._svg.createSVGPoint();
          mousePoint.x = e.clientX;
          mousePoint.y = e.clientY;
          const transformedMousePoint = mousePoint.matrixTransform(
            CTM.inverse(),
          );
          if (this._isVertical) {
            const percentage =
              (this._value - this._min) / (this._max - this._min);
            const invertedPercentage = 1 - percentage;
            const thumbCenterInSVG =
              invertedPercentage * this._trackLength + this._width / 2;
            dragOffset = transformedMousePoint.y - thumbCenterInSVG;
          } else {
            const percentage =
              (this._value - this._min) / (this._max - this._min);
            const thumbCenterInSVG =
              percentage * this._trackLength + this._width / 2;
            dragOffset = transformedMousePoint.x - thumbCenterInSVG;
          }
        }
        document.body.style.userSelect = "none";
        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
        setThumbStroke("#228B22");
      }
    };
    this._thumbGroup.addEventListener("mousedown", onMouseDown);
    this._thumbGroup.addEventListener("mouseover", onMouseOver);
    this._thumbGroup.addEventListener("mouseout", onMouseOut);
    this._hitArea.addEventListener("mousedown", onTrackClick);
    this._thumbGroup.addEventListener("touchstart", (e) => {
      isDragging = true;
      const CTM = this._svg.getScreenCTM();
      if (!CTM) return;
      const touchPoint = this._svg.createSVGPoint();
      touchPoint.x = e.touches[0].clientX;
      touchPoint.y = e.touches[0].clientY;
      const transformedTouchPoint = touchPoint.matrixTransform(CTM.inverse());
      if (this._isVertical) {
        const percentage = (this._value - this._min) / (this._max - this._min);
        const invertedPercentage = 1 - percentage;
        const thumbCenterInSVG =
          invertedPercentage * this._trackLength + this._width / 2;
        dragOffset = transformedTouchPoint.y - thumbCenterInSVG;
      } else {
        const percentage = (this._value - this._min) / (this._max - this._min);
        const thumbCenterInSVG =
          percentage * this._trackLength + this._width / 2;
        dragOffset = transformedTouchPoint.x - thumbCenterInSVG;
      }
      setThumbStroke("#228B22");
      document.addEventListener("touchmove", onTouchMove);
      document.addEventListener("touchend", onTouchEnd);
      e.preventDefault();
    });
    const onTouchMove = (e) => {
      if (isDragging) {
        updateValue(e.touches[0].clientX, e.touches[0].clientY);
        e.preventDefault();
      }
    };
    const onTouchEnd = (e) => {
      if (isDragging) {
        isDragging = false;
        setThumbStroke("#999999");
        document.removeEventListener("touchmove", onTouchMove);
        document.removeEventListener("touchend", onTouchEnd);
        if (
          this._snapEnabled &&
          this._snapValues &&
          this._snapValues.length > 0
        ) {
          if (e.changedTouches && e.changedTouches.length > 0) {
            updateValue(
              e.changedTouches[0].clientX,
              e.changedTouches[0].clientY,
            );
          }
        }
      }
    };
    this._hitArea.addEventListener("touchstart", (e) => {
      if (!isDragging) {
        dragOffset = 0;
        updateValue(e.touches[0].clientX, e.touches[0].clientY);
        const CTM = this._svg.getScreenCTM();
        if (CTM) {
          const touchPoint = this._svg.createSVGPoint();
          touchPoint.x = e.touches[0].clientX;
          touchPoint.y = e.touches[0].clientY;
          const transformedTouchPoint = touchPoint.matrixTransform(
            CTM.inverse(),
          );
          if (this._isVertical) {
            const percentage =
              (this._value - this._min) / (this._max - this._min);
            const invertedPercentage = 1 - percentage;
            const thumbCenterInSVG =
              invertedPercentage * this._trackLength + this._width / 2;
            dragOffset = transformedTouchPoint.y - thumbCenterInSVG;
          } else {
            const percentage =
              (this._value - this._min) / (this._max - this._min);
            const thumbCenterInSVG =
              percentage * this._trackLength + this._width / 2;
            dragOffset = transformedTouchPoint.x - thumbCenterInSVG;
          }
        }
        isDragging = true;
        document.addEventListener("touchmove", onTouchMove);
        document.addEventListener("touchend", onTouchEnd);
        setThumbStroke("#228B22");
        e.preventDefault();
      }
    });
  }
  setValue(value) {
    value = Number(value);
    value = Math.max(this._min, Math.min(this._max, value));
    value =
      Math.round((value - this._min) / this._step) * this._step + this._min;
    if (this._value !== value) {
      this._value = value;
      if (this._valueDisplay) {
        this._valueDisplay.textContent = this._formatDisplayValue(this._value);
      }
      this._updateThumbPosition();
    }
  }
  setMin(min) {
    this._min = Number(min);
    if (this._value < this._min) {
      this.setValue(this._min);
    }
    this._updateRangeMarker();
    this._updateThumbPosition();
  }
  setMax(max) {
    this._max = Number(max);
    if (this._value > this._max) {
      this.setValue(this._max);
    }
    this._updateRangeMarker();
    this._updateThumbPosition();
  }
  setStep(step) {
    this._step = Number(step);
    this.setValue(this._value);
    if (this._valueDisplay) {
      this._valueDisplay.textContent = this._formatDisplayValue(this._value);
    }
  }
  setHeight(height) {
    this._height = Number(height);
    this._width = this._height / 2;
    this._createThumb();
    this._applyStyles();
    this._setupEvents();
  }
  setTrackLength(length) {
    this._trackLength = Number(length);
    this._applyStyles();
  }
  enableValueDisplay(formatter) {
    this._showValue = true;
    if (typeof formatter === "function") {
      this._valueFormatter = formatter;
    }
    if (!this._valueDisplay) {
      this._valueDisplay = document.createElement("span");
      this._valueDisplay.className = "pixi-slider-value";
      this._container.appendChild(this._valueDisplay);
    }
    this._applyStyles();
  }
  setValueDisplayFont(font = "Arial", fontSize = 16) {
    this._font = font;
    this._fontSize = fontSize;
    if (this._valueDisplay) {
      this._applyStyles();
    }
  }
  setDecimalSeparator(separator) {
    if (separator === "," || separator === ".") {
      this._decimalSeparator = separator;
      if (this._valueDisplay) {
        this._valueDisplay.textContent = this._formatDisplayValue(this._value);
      }
    }
  }
  setThumbShape(shape) {
    const validShapes = ["rectangle", "circle", "triangle-A", "triangle-B"];
    if (validShapes.includes(shape)) {
      this._thumbShape = shape;
      this._createThumb();
      this._setupEvents();
      this._updateThumbPosition();
    } else {
      console.warn(
        "Invalid thumb shape: " +
          shape +
          ". Valid shapes are: " +
          validShapes.join(", "),
      );
    }
  }
  setRangeMarker(startValue, endValue) {
    startValue = Math.max(this._min, Math.min(this._max, Number(startValue)));
    endValue = Math.max(this._min, Math.min(this._max, Number(endValue)));
    if (startValue > endValue) {
      [startValue, endValue] = [endValue, startValue];
    }
    this._rangeMarkerStart = startValue;
    this._rangeMarkerEnd = endValue;
    this._rangeMarkerVisible = true;
    if (this._rangeMarker) {
      this._rangeMarker.style.display = "block";
      this._updateRangeMarker();
    }
  }
  setVertical() {
    if (this._isVertical) return;
    this._isVertical = true;
    if (this._svg) {
      this._container.removeChild(this._svg);
    }
    this._createSVGElements();
    this._applyStyles();
    this._setupEvents();
    this._updateThumbPosition();
  }
  get value() {
    return this._value;
  }
  set value(val) {
    this.setValue(val);
  }
  get thumbShape() {
    return this._thumbShape;
  }
  set thumbShape(shape) {
    this.setThumbShape(shape);
  }
  get rangeMarkerStart() {
    return this._rangeMarkerStart;
  }
  get rangeMarkerEnd() {
    return this._rangeMarkerEnd;
  }
  get rangeMarkerVisible() {
    return this._rangeMarkerVisible;
  }
  get isVertical() {
    return this._isVertical;
  }
  onChange(callback) {
    if (this._element) {
      this._element.addEventListener("slider-change", callback);
    }
  }
  enableSnap(values) {
    if (Array.isArray(values)) {
      this._snapValues = values.filter(
        (val) => val >= this._min && val <= this._max,
      );
      this._snapEnabled = true;
    }
  }
  static {
    if (!document.getElementById("svg-slider-styles")) {
      const styleElement = document.createElement("style");
      styleElement.id = "svg-slider-styles";
      styleElement.textContent =
        ".pixi-svg-slider-container {" +
        "background-color: transparent;" +
        "padding: 5px 10px;" +
        "border-radius: 4px;" +
        "display: flex;" +
        "align-items: center;" +
        "}" +
        ".pixi-slider-value {" +
        "margin-left: 10px;" +
        "min-width: 40px;" +
        "text-align: center;" +
        "font-family: Arial, sans-serif;" +
        "}";
      document.head.appendChild(styleElement);
    }
  }
};
HtmlSvgEdu.MathForm = class MathForm extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Mathematische Formel mit MathJax-Rendering",
      en: "Mathematical formula with MathJax rendering",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myFormula = new MathForm("x^2 + y^2 = r^2");',
    constructor: {
      formula: {
        name: "formula",
        info: {
          en: "Mathematical formula as LaTeX string or MathJax-formatted string",
          de: "Mathematische Formel als LaTeX-String oder MathJax-formatierter String",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setScale: {
        name: "setScale",
        info: {
          en: "Sets the scaling factor of the formula",
          de: "Setzt den Skalierungsfaktor der Formel",
        },
        example: "setScale(1.5)",
      },
      setColor: {
        name: "setColor",
        info: {
          en: "Sets the color of the formula",
          de: "Setzt die Farbe der Formel",
        },
        example: 'setColor("#FF0000")',
      },
    },
  };
  constructor(formula) {
    super();
    this._width = "auto";
    this._height = "auto";
    this._scale = 1;
    this._color = "#000000";
    this._element = this._createElement("div");
    this._element.className = "pixi-html-ui pixi-math-form";
    this._formulaContainer = document.createElement("div");
    this._element.appendChild(this._formulaContainer);
    this._applyStyles();
    this.setFormula(formula);
  }
  _applyStyles() {
    if (!this._element) return;
    if (typeof this._width === "number") {
      this._element.style.width = this._width + "px";
    } else {
      this._element.style.width = this._width;
    }
    if (typeof this._height === "number") {
      this._element.style.height = this._height + "px";
    } else {
      this._element.style.height = this._height;
    }
    this._formulaContainer.style.transform = "scale(" + this._scale + ")";
    this._formulaContainer.style.transformOrigin = "left top";
    this._formulaContainer.style.color = this._color;
  }
  _determineFormatType(formula) {
    if (!formula) return { rawFormula: "", isBlock: false };
    if (formula.startsWith("$$") && formula.endsWith("$$")) {
      return {
        rawFormula: formula.substring(2, formula.length - 2),
        isBlock: true,
        format: "dollar",
      };
    }
    if (formula.startsWith("\\[") && formula.endsWith("\\]")) {
      return {
        rawFormula: formula.substring(2, formula.length - 2),
        isBlock: true,
        format: "bracket",
      };
    }
    if (
      formula.startsWith("$") &&
      formula.endsWith("$") &&
      !formula.startsWith("$$")
    ) {
      return {
        rawFormula: formula.substring(1, formula.length - 1),
        isBlock: false,
        format: "dollar",
      };
    }
    if (formula.startsWith("\\(") && formula.endsWith("\\)")) {
      return {
        rawFormula: formula.substring(2, formula.length - 2),
        isBlock: false,
        format: "bracket",
      };
    }
    return {
      rawFormula: formula,
      isBlock: false,
      format: "none",
    };
  }
  _renderFormula() {
    if (!this._formulaContainer || !this._formula) return;
    const { rawFormula, isBlock, format } = this._determineFormatType(
      this._formula,
    );
    if (isBlock) {
      this._formulaContainer.innerHTML = "\\[" + rawFormula + "\\]";
      this._formulaContainer.style.display = "block";
      this._formulaContainer.style.margin = "1em 0";
    } else {
      this._formulaContainer.innerHTML = "\\(" + rawFormula + "\\)";
      this._formulaContainer.style.display = "inline-block";
      this._formulaContainer.style.margin = "0";
    }
    this._processMathJax();
  }
  _processMathJax() {
    if (window.MathJax && window.MathJax.typeset) {
      window.MathJax.typeset([this._formulaContainer]);
    } else {
      this._waitForMathJax();
    }
  }
  _waitForMathJax() {
    this._requestMathJax();
    const checkInterval = setInterval(() => {
      if (window.MathJax && window.MathJax.typeset) {
        clearInterval(checkInterval);
        window.MathJax.typeset([this._formulaContainer]);
      }
    }, 100);
    // 30 s statt 5 s: MathJax (2 MB) kommt jetzt ggf. erst bei Bedarf (4.5.3)
    setTimeout(() => {
      clearInterval(checkInterval);
      if (!(window.MathJax && window.MathJax.typeset)) {
        console.warn("MathJax wurde nicht innerhalb von 30 Sekunden geladen.");
      }
    }, 30000);
  }
  // MathJax nachladen, wenn die Seite es nicht selbst einbindet (Ladezeit,
  // 4.5.3): Exporte ohne MathForm enthalten MathJax nicht mehr; ältere Exporte
  // ohne Script-Tag laden es hier, sobald eine Formel gebraucht wird.
  _requestMathJax() {
    if (window.MathJax && window.MathJax.typeset) return;
    if (HtmlSvgEdu.MathForm._mathJaxRequested) return;
    HtmlSvgEdu.MathForm._mathJaxRequested = true;
    if (document.querySelector('script[src*="mathjax"]')) return;
    const script = document.createElement("script");
    script.src =
      "https://www.educational-animation.org/oal/lib/mathjax/3.2.2/tex-svg.js";
    script.async = true;
    script.onerror = () => {
      HtmlSvgEdu.MathForm._mathJaxRequested = false;
    };
    document.head.appendChild(script);
  }
  setFormula(formula) {
    this._formula = formula;
    this._formula.replace(/(?<!\\)\\(?!\\)/g, "\\\\");
    this._renderFormula();
  }
  setScale(scale) {
    this._scale = scale;
    this._applyStyles();
  }
  setColor(color) {
    this._color = color;
    this._applyStyles();
  }
  setWidth(width) {
    this._width = width;
    this._applyStyles();
  }
  setHeight(height) {
    this._height = height;
    this._applyStyles();
  }
};

// ---------- Silbentrennung (K-015, 3.23.0) ----------
// Liang-Verfahren mit den TeX-Trennmustern aus hyph-utf8 (MIT-Lizenz):
// Deutsch (reformierte Rechtschreibung) und britisches Englisch. Die Muster
// liegen in lib/hyph-utf8/<version>/ und werden erst geladen, wenn ein Text
// setHyphenation(true, …) aufruft; danach zeichnen sich die wartenden Texte
// neu. Gibt es keine Muster (andere Sprache, offline), wird nur an
// Bindestrichen und weichen Trennstrichen (&shy;) getrennt.
HtmlSvgEdu.Hyphenator = {
  PATH: "lib/hyph-utf8/2024-02-28/",
  MIN_WORD: 5, // kürzere Wörter werden nie getrennt
  _base: (function () {
    const cs = typeof document !== "undefined" ? document.currentScript : null;
    const src = cs && cs.src ? cs.src : "";
    const m = src.match(/^(.*\/)src\/core\/HtmlSvgEdu\.js(\?.*)?$/);
    return m ? m[1] : "https://www.educational-animation.org/oal/";
  })(),
  _tables: {},
  _state: {},
  _waiting: new Set(),
  // Sprachkürzel → Musterdatei (de, de-DE, de-AT, de-CH → de; en… → en-gb)
  fileFor(lang) {
    const l = String(lang || "").toLowerCase();
    if (l === "de" || /^de[-_]/.test(l)) return "de";
    if (l === "en" || /^en[-_]/.test(l)) return "en-gb";
    return null;
  },
  ready(file) {
    return !!this._table(file);
  },
  _table(file) {
    if (!file) return null;
    if (this._tables[file]) return this._tables[file];
    const g = typeof window !== "undefined" ? window : globalThis;
    const raw = g.OALHyphenPatterns && g.OALHyphenPatterns[file];
    if (!raw) return null;
    const map = new Map();
    let max = 0;
    for (const p of raw.patterns.split(" ")) {
      if (!p) continue;
      let letters = "";
      const pts = [0];
      for (const ch of p) {
        if (ch >= "0" && ch <= "9") {
          pts[pts.length - 1] = +ch;
        } else {
          letters += ch;
          pts.push(0);
        }
      }
      map.set(letters, pts);
      if (letters.length > max) max = letters.length;
    }
    const exc = new Map();
    for (const e of (raw.exceptions || "").split(" ")) {
      if (!e) continue;
      const pos = [];
      let n = 0;
      for (const ch of e) {
        if (ch === "-") pos.push(n);
        else n++;
      }
      exc.set(e.replace(/-/g, ""), pos);
    }
    this._tables[file] = {
      map,
      max,
      exc,
      left: raw.left || 2,
      right: raw.right || 2,
    };
    return this._tables[file];
  },
  // Trennstellen eines Wortes aus Buchstaben (Anzahl Buchstaben davor)
  _wordPoints(word, t) {
    const lower = word.toLowerCase();
    if (lower.length !== word.length) return [];
    let pos = t.exc.get(lower);
    if (!pos) {
      const w = "." + lower + ".";
      const v = new Array(w.length + 1).fill(0);
      for (let i = 0; i < w.length; i++) {
        const end = Math.min(w.length, i + t.max);
        for (let j = i + 1; j <= end; j++) {
          const p = t.map.get(w.substring(i, j));
          if (p) {
            for (let k = 0; k < p.length; k++) {
              if (p[k] > v[i + k]) v[i + k] = p[k];
            }
          }
        }
      }
      pos = [];
      for (let k = 1; k < word.length; k++) {
        if (v[k + 1] % 2 === 1) pos.push(k);
      }
    }
    return pos.filter((k) => k >= t.left && word.length - k >= t.right);
  },
  // Alle Trennstellen in einem Text (Index = Anzahl Zeichen davor).
  // Jede Buchstabenfolge wird für sich getrennt ("Feder-Masse", "(Lehrmodell)").
  hyphenate(text, file) {
    const t = this._table(file);
    if (!t) return [];
    const out = [];
    const re = /\p{L}+/gu;
    let m;
    while ((m = re.exec(text))) {
      if (m[0].length < this.MIN_WORD) continue;
      this._wordPoints(m[0], t).forEach((k) => out.push(m.index + k));
    }
    return out;
  },
  // Text bittet um Muster: einmal nachladen, danach neu zeichnen
  request(file, text) {
    if (!file || this.ready(file) || this._state[file] === "failed") return;
    if (text) this._waiting.add(text);
    if (this._state[file] === "loading") return;
    if (typeof document === "undefined") return;
    this._state[file] = "loading";
    const s = document.createElement("script");
    s.src = this._base + this.PATH + file + ".js";
    s.async = true;
    s.onload = () => this._registered(file);
    s.onerror = () => {
      this._state[file] = "failed";
      console.warn(
        "Silbentrennung: Trennmuster nicht geladen / hyphenation patterns not loaded: " +
          s.src,
      );
    };
    (document.head || document.documentElement).appendChild(s);
  },
  // Wird von der Musterdatei selbst aufgerufen (und nach onload)
  _registered(file) {
    if (!this._table(file)) return;
    this._state[file] = "ready";
    this._waiting.forEach((text) => {
      if (text._hyphenFile() !== file) return;
      this._waiting.delete(text);
      if (text._hyphenate && text._boxWidth !== null) text._refreshText();
    });
  },
};

HtmlSvgEdu.Text = class Text extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Text-Element mit Formatierung. Bezugspunkt (x, y) ist die linke OBERE Ecke der Textbox, nicht die Grundlinie unten links wie in vielen Grafikprogrammen. Die Box hat 10 px Innenabstand: Der Text beginnt bei x + 10, eine einzelne Zeile liegt mittig bei y + 0,7 × Schriftgröße + 10. Bei Ausrichtung center ist x die Mitte, bei right die rechte Kante. Mit Textbox (setSize) beginnt die erste Zeile direkt an der Oberkante.",
      en: "Text element with formatting. The reference point (x, y) is the TOP-left corner of the text box, not the bottom-left baseline used by many graphics programs. The box has 10 px padding: the text starts at x + 10, and a single line is centred at y + 0.7 × font size + 10. With alignment center, x is the middle; with right, the right edge. With a text box (setSize), the first line starts directly at the top edge.",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myText = new Text("Hello World", "Arial", 16, 0x000000, "center");',
    constructor: {
      text: {
        name: "text",
        info: {
          en: "Text content to display (<br> or backslash-n for a line break; <b></b> bold, <i></i> italic, <sub></sub> subscript, <sup></sup> superscript, <span style=color:#c0392b></span> coloured; also combined and nested)",
          de: "Anzuzeigender Textinhalt (<br> oder Backslash-n für Zeilenwechsel; <b></b> fett, <i></i> kursiv, <sub></sub> tiefgestellt, <sup></sup> hochgestellt, <span style=color:#c0392b></span> farbig; auch kombiniert und verschachtelt)",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      textColor: {
        name: "textColor",
        info: {
          en: "Color of the text (e.g. 0x000000)",
          de: "Farbe des Textes (z.B. 0x000000)",
        },
      },
      textAlign: {
        name: "textAlign",
        info: {
          en: "Text alignment: left (x = left edge), center (x = middle) or right (x = right edge)",
          de: "Textausrichtung: left (x = linke Kante), center (x = Mitte) oder right (x = rechte Kante)",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Left edge of the text box (center: middle, right: right edge). The visible text starts 10 px further right",
          de: "Linke Kante der Textbox (bei center: Mitte, bei right: rechte Kante). Der sichtbare Text beginnt 10 px weiter rechts",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "TOP edge of the text box, not the baseline. Without a text box, a single line is centred at y + 0.7 × font size + 10",
          de: "OBERKANTE der Textbox, nicht die Grundlinie. Ohne Textbox liegt eine einzelne Zeile mittig bei y + 0,7 × Schriftgröße + 10",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      width: {
        name: "width",
        info: {
          en: "Width of the text box for word wrapping (null to disable). Returns the box width that was set, not the measured text width",
          de: "Breite des Textfelds für Zeilenumbruch (null zum Deaktivieren). Liefert die gesetzte Boxbreite, nicht die gemessene Textbreite",
        },
        example: "width = 200",
      },
      height: {
        name: "height",
        info: {
          en: "Height of the text box (null for automatic height)",
          de: "Höhe des Textfelds (null für automatische Höhe)",
        },
        example: "height = 100",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setText: {
        name: "setText",
        info: {
          en: "Changes the text content (supports <b>, <i>, <sub> and <sup> tags)",
          de: "Ändert den Textinhalt (unterstützt die Tags <b>, <i>, <sub> und <sup>)",
        },
        example:
          'setText("<b>Note:</b> H<sub>2</sub>O is <i>water</i>, x<sup>2</sup> is a square")',
      },
      setFont: {
        name: "setFont",
        info: {
          en: "Changes the font family",
          de: "Ändert die Schriftart",
        },
        example: 'setFont("Times New Roman")',
      },
      setFontSize: {
        name: "setFontSize",
        info: {
          en: "Changes the font size",
          de: "Ändert die Schriftgröße",
        },
        example: "setFontSize(24)",
      },
      setTextColor: {
        name: "setTextColor",
        info: {
          en: "Changes the text color",
          de: "Ändert die Textfarbe",
        },
        example: "setTextColor(0xFF0000)",
      },
      setSize: {
        name: "setSize",
        info: {
          en: "Sets the text box dimensions for word wrapping (x, y stay the top-left corner; lines may use width − 20 px). Pass null to disable the box.",
          de: "Setzt die Textfeld-Abmessungen für automatischen Zeilenumbruch (x, y bleibt die linke obere Ecke; die Zeilen nutzen Breite − 20 px). null deaktiviert das Textfeld.",
        },
        example: "setSize(200, 100)",
      },
      setLineHeight: {
        name: "setLineHeight",
        info: {
          en: "Sets the line height factor (1.0 = single, 1.5 = one-and-a-half, 2.0 = double)",
          de: "Setzt den Zeilenabstandsfaktor (1.0 = einfach, 1.5 = anderthalbfach, 2.0 = doppelt)",
        },
        example: "setLineHeight(1.5)",
      },
      setLetterSpacing: {
        name: "setLetterSpacing",
        info: {
          en: "Sets the letter spacing in pixels",
          de: "Setzt den Zeichenabstand in Pixeln",
        },
        example: "setLetterSpacing(2)",
      },
      setHyphenation: {
        name: "setHyphenation",
        info: {
          en: "Switches automatic hyphenation on or off (only with a text box, see setSize). Language de or en (British); without it, the language of the page. Breaks follow the hyphenation patterns of the language, come after hyphens and at soft hyphens written as &shy; in the text; these take priority. Words under 5 letters are never split. Other languages: only hyphens and &shy;",
          de: "Schaltet die automatische Silbentrennung ein oder aus (nur mit Textbox, siehe setSize). Sprache de oder en (britisch); ohne Angabe die Sprache der Seite. Getrennt wird nach den Trennmustern der Sprache, hinter Bindestrichen und an weichen Trennstrichen, die als &shy; im Text stehen; diese haben Vorrang. Wörter unter 5 Buchstaben bleiben ganz. Andere Sprachen: nur Bindestriche und &shy;",
        },
        example: 'setHyphenation(true, "de")',
      },
      setVerticalAlign: {
        info: {
          en: "Vertical alignment relative to y: top (default, y = top edge of the text box), middle (y = centre) or bottom. With textAlign center and middle the text is centred on (x, y), e.g. a letter in a circle",
          de: "Senkrechte Ausrichtung zu y: top (Standard, y = Oberkante der Textbox), middle (y = Mitte) oder bottom. Mit textAlign center und middle steht der Text mittig auf (x, y), z. B. ein Buchstabe in einem Kreis",
        },
        example: 'setVerticalAlign("middle")',
      },
    },
  };
  constructor(
    text = "Text",
    font = "Arial",
    fontSize = 16,
    textColor = 0x000000,
    textAlign = "left",
  ) {
    super();
    this._text = text;
    this._font = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._textAlign = textAlign;
    this._lineHeightFactor = 1.2;
    this._letterSpacing = 0;
    this._hyphenate = false;
    this._hyphenLang = null;
    this._boxWidth = null;
    this._boxHeight = null;
    this._wrappedLines = null;
    this._instanceId = "text-" + Math.random().toString(36).substr(2, 9);
    this._cssTextColor = this._hexToCSS(textColor);
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-svg-text-container";
    this._svgElement = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    this._svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    this._calculateSvgSize();
    this._addStyles();
    this._createTextElements();
    this._applyAlignmentTransform();
    this._container.appendChild(this._svgElement);
    this._element = this._container;
  }
  _applyAlignmentTransform() {
    const tx =
      this._textAlign === "center"
        ? "translateX(-50%)"
        : this._textAlign === "right"
          ? "translateX(-100%)"
          : "";
    // 4.4.0: setVerticalAlign("middle") – y ist die Mitte, "bottom" – y ist unten
    const ty =
      this._verticalAlign === "middle"
        ? "translateY(-50%)"
        : this._verticalAlign === "bottom"
          ? "translateY(-100%)"
          : "";
    this._container.style.transform = [tx, ty].filter(Boolean).join(" ");
  }
  _calculateTextDimensions() {
    const lines = HtmlSvgEdu.Text.stripSoftHyphens(
      HtmlSvgEdu.Text.colorTags(HtmlSvgEdu.Text.brToNewline(this._text)),
    ).split("\\n");
    let maxLineWidth = 0;
    let totalHeight = 0;
    const formatState = { bold: 0, italic: 0, typeStack: [] };
    lines.forEach((line) => {
      const parsedLine = this._parseFormattedText(line, formatState);
      let lineWidth = 0;
      let lineHeight = this._fontSize;
      parsedLine.forEach((part) => {
        let charWidth, partHeight;
        if (part.type === "sub" || part.type === "sup") {
          const subSupSize = this._fontSize * 0.7;
          charWidth = part.text.length * (subSupSize * 0.6);
          partHeight = subSupSize;
        } else {
          charWidth = part.text.length * (this._fontSize * 0.6);
          partHeight = this._fontSize;
        }
        if (part.bold) charWidth *= HtmlSvgEdu.Text.BOLD_WIDTH_FACTOR;
        lineWidth += charWidth;
        lineHeight = Math.max(lineHeight, partHeight);
      });
      maxLineWidth = Math.max(maxLineWidth, lineWidth);
      totalHeight += lineHeight;
    });
    if (lines.length > 1) {
      totalHeight += (lines.length - 1) * (this._fontSize * (this._lineHeightFactor - 1.0));
    }
    totalHeight += this._fontSize * 0.4; // extra space for sub/sup characters
    return {
      width: maxLineWidth,
      height: totalHeight,
      lineCount: lines.length,
      lines: lines,
    };
  }
  _calculateSvgSize() {
    let svgWidth, svgHeight;
    if (this._boxWidth !== null) {
      this._wrappedLines = this._getWrappedLines();
      svgWidth = this._boxWidth;
      const lineHeight = this._fontSize * this._lineHeightFactor;
      const totalTextHeight = this._wrappedLines.length * lineHeight;
      svgHeight =
        this._boxHeight !== null ? this._boxHeight : totalTextHeight + 20;
      this._textDimensions = {
        width: svgWidth - 20,
        height: svgHeight - 20,
        lineCount: this._wrappedLines.length,
        lines: this._wrappedLines,
      };
    } else {
      this._wrappedLines = null;
      const textDimensions = this._calculateTextDimensions();
      const padding = 20;
      svgWidth = textDimensions.width + padding;
      svgHeight = textDimensions.height + padding;
      this._textDimensions = textDimensions;
    }
    this._svgElement.setAttribute("width", svgWidth);
    this._svgElement.setAttribute("height", svgHeight);
    this._svgElement.setAttribute(
      "viewBox",
      "0 0 " + svgWidth + " " + svgHeight,
    );
  }
  _estimateTextWidth(text) {
    text = HtmlSvgEdu.Text.stripSoftHyphens(text);
    const plainText = text.replace(/<[^>]+>/g, "");
    let width =
      plainText.length * (this._fontSize * 0.6) +
      Math.max(0, plainText.length - 1) * this._letterSpacing;
    if (/<b>/i.test(text)) {
      // Fett gesetzte Abschnitte sind etwas breiter
      this._parseFormattedText(text).forEach((part) => {
        if (part.bold) {
          const len = part.text.replace(/<[^>]+>/g, "").length;
          width +=
            len * this._fontSize * 0.6 * (HtmlSvgEdu.Text.BOLD_WIDTH_FACTOR - 1);
        }
      });
    }
    return width;
  }
  _measureTextWidth(text) {
    text = HtmlSvgEdu.Text.stripSoftHyphens(text);
    const plainText = text.replace(/<[^>]+>/g, "");
    if (!HtmlSvgEdu.Text._measureCtx) {
      const canvas = document.createElement("canvas");
      HtmlSvgEdu.Text._measureCtx = canvas.getContext("2d");
    }
    const ctx = HtmlSvgEdu.Text._measureCtx;
    ctx.font = this._fontSize + "px " + this._font;
    let width = ctx.measureText(plainText).width;
    if (/<(b|i)>/i.test(text)) {
      // Fett/kursiv gesetzte Abschnitte mit ihrer eigenen Schrift nachmessen
      this._parseFormattedText(text).forEach((part) => {
        if (!part.bold && !part.italic) return;
        const partText = part.text.replace(/<[^>]+>/g, "");
        ctx.font = this._fontSize + "px " + this._font;
        const normalWidth = ctx.measureText(partText).width;
        ctx.font =
          (part.italic ? "italic " : "") +
          (part.bold ? "bold " : "") +
          this._fontSize +
          "px " +
          this._font;
        width += ctx.measureText(partText).width - normalWidth;
      });
    }
    if (this._letterSpacing && plainText.length > 1) {
      width += (plainText.length - 1) * this._letterSpacing;
    }
    return width;
  }
  _getWrappedLines() {
    const hardLines = HtmlSvgEdu.Text.colorTags(HtmlSvgEdu.Text.brToNewline(this._text)).split("\\n");
    const result = [];
    for (const line of hardLines) {
      const wrapped = this._wrapLine(line);
      result.push(...wrapped);
    }
    return result;
  }
  // Zeilenumbruch in der Textbox. Mit Silbentrennung (K-015, 3.23.0) gibt es
  // nur drei Arten von Trennstellen: hinter einem Bindestrich (ohne neuen
  // Strich), an weichen Trennstrichen (&shy;) und nach den Trennmustern der
  // Sprache (Liang-Verfahren, HtmlSvgEdu.Hyphenator). Nur ein Wort, das nicht
  // einmal in eine leere Zeile passt, wird ohne Rücksicht auf Silben zerlegt.
  _wrapLine(text) {
    if (!text) return [""];
    const availWidth = this._boxWidth - 20;
    const words = text.split(" ");
    const lines = [];
    let currentLine = "";
    // Immer echt messen (Canvas), wie schon mit Silbentrennung. Die frühere
    // Schätzung 0,6 × Schriftgröße je Zeichen lag bei Arial rund ein Drittel
    // über der echten Breite – der Text brach zu früh um (3.26.1).
    // Die Schätzung bleibt nur als Rückfall, falls kein Canvas messen kann.
    const measure = (t) => {
      try {
        return this._measureTextWidth(t);
      } catch (err) {
        return this._estimateTextWidth(t);
      }
    };

    for (let i = 0; i < words.length; i++) {
      let word = words[i];
      // Trennstellen immer am ganzen Wort bestimmen, auch für seine Reste
      // (sonst trennt "Do-naudampf…" den Rest falsch: "dam-pfsc-hiff")
      const ctx = { cands: null, done: 0 };
      const testLine = currentLine ? currentLine + " " + word : word;

      if (measure(testLine) <= availWidth) {
        currentLine = testLine;
        continue;
      }

      if (!this._hyphenate) {
        // Ohne Silbentrennung: ganzes Wort in die nächste Zeile
        if (currentLine) {
          lines.push(currentLine);
        }
        currentLine = word;
        continue;
      }

      // 1. Restplatz der aktuellen Zeile mit dem Wortanfang füllen
      if (currentLine) {
        const prefix = currentLine + " ";
        const brk = this._findWordBreak(word, availWidth - measure(prefix), ctx);
        if (brk) {
          lines.push(prefix + brk.head);
          word = brk.tail;
        } else {
          lines.push(currentLine);
        }
        currentLine = "";
      }
      // 2. Was nicht in eine ganze Zeile passt, weiter trennen
      while (word && measure(word) > availWidth) {
        const brk =
          this._findWordBreak(word, availWidth, ctx) ||
          this._forceWordBreak(word, availWidth, ctx);
        if (!brk) break;
        lines.push(brk.head);
        word = brk.tail;
      }
      currentLine = word;
    }
    if (currentLine) {
      lines.push(currentLine);
    }
    return lines.length > 0 ? lines : [""];
  }
  // Zerlegt ein Wort in sichtbare Zeichen. Tags (<b>, <i>, <sub>, <sup>) und
  // weiche Trennstriche (&shy;) zählen nicht mit; after[k] = Rohtext-Index
  // direkt hinter dem (k+1)-ten sichtbaren Zeichen, soft = Trennvorschläge.
  _scanWord(word) {
    const tagRegex = /^<\/?(b|i|sub|sup|c)(?::[^>]*)?>/i;
    let plain = "";
    const after = [];
    const soft = new Set();
    let i = 0;
    while (i < word.length) {
      if (word[i] === "<") {
        const tag = word.substring(i).match(tagRegex);
        if (tag) {
          i += tag[0].length;
          continue;
        }
      }
      if (word.startsWith("&shy;", i)) {
        soft.add(plain.length);
        i += 5;
        continue;
      }
      if (word[i] === "­") {
        soft.add(plain.length);
        i++;
        continue;
      }
      plain += word[i];
      i++;
      after.push(i);
    }
    return { plain, after, soft };
  }
  // Rohtext-Index hinter k sichtbaren Zeichen. Schließende Tags direkt hinter
  // der Trennstelle bleiben in der ersten Zeile, öffnende wandern mit dem Rest.
  _rawIndex(word, info, k) {
    const closingRegex = /^<\/(b|i|sub|sup|c)>/i;
    let r = info.after[k - 1];
    let m;
    while ((m = word.substring(r).match(closingRegex))) {
      r += m[0].length;
    }
    return r;
  }
  // Erlaubte Trennstellen eines Wortes: [{ k, hyphen }], k = Anzahl sichtbarer
  // Zeichen vor der Trennstelle, hyphen = Trennstrich anfügen
  _breakCandidates(info) {
    const { plain, soft } = info;
    const cands = new Map();
    // Hinter einem vorhandenen Bindestrich ("Feder-Masse"), kein zweiter Strich
    for (let k = 2; k <= plain.length - 2; k++) {
      if (plain[k - 1] === "-") cands.set(k, false);
    }
    if (soft.size > 0) {
      // Weiche Trennstriche des Autors haben Vorrang vor den Trennmustern
      soft.forEach((k) => {
        if (k > 0 && k < plain.length && !cands.has(k)) cands.set(k, true);
      });
    } else {
      HtmlSvgEdu.Hyphenator.hyphenate(plain, this._hyphenFile()).forEach((k) => {
        if (!cands.has(k)) cands.set(k, true);
      });
    }
    return [...cands.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([k, hyphen]) => ({ k, hyphen }));
  }
  // Späteste erlaubte Trennstelle, deren Anfang (mit Strich) in maxWidth passt.
  // ctx merkt sich die Trennstellen des ganzen Wortes (cands) und wie viele
  // sichtbare Zeichen schon in früheren Zeilen stehen (done).
  _findWordBreak(word, maxWidth, ctx) {
    if (!(maxWidth > 0)) return null;
    const info = this._scanWord(word);
    if (!ctx.cands) ctx.cands = this._breakCandidates(info);
    for (let c = ctx.cands.length - 1; c >= 0; c--) {
      const k = ctx.cands[c].k - ctx.done;
      if (k < 1) break;
      if (k >= info.plain.length) continue;
      const raw = this._rawIndex(word, info, k);
      const head = word.substring(0, raw) + (ctx.cands[c].hyphen ? "-" : "");
      if (this._measureTextWidth(head) <= maxWidth) {
        ctx.done += k;
        return { head, tail: word.substring(raw) };
      }
    }
    return null;
  }
  // Notumbruch für Wörter, die länger als eine ganze Zeile sind
  _forceWordBreak(word, maxWidth, ctx) {
    const info = this._scanWord(word);
    for (let k = info.plain.length - 1; k >= 1; k--) {
      const raw = this._rawIndex(word, info, k);
      const head = word.substring(0, raw) + "-";
      if (this._measureTextWidth(head) <= maxWidth) {
        ctx.done += k;
        return { head, tail: word.substring(raw) };
      }
    }
    return null;
  }
  // Trennmuster-Datei zur gewählten Sprache (sonst Sprache der Seite)
  _hyphenFile() {
    const pageLang =
      typeof document !== "undefined" && document.documentElement
        ? document.documentElement.lang
        : "";
    return HtmlSvgEdu.Hyphenator.fileFor(this._hyphenLang || pageLang);
  }
  _addStyles() {
    const style = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "style",
    );
    style.textContent =
      "/* Text styles for instance " +
      this._instanceId +
      " */" +
      "." +
      this._instanceId +
      "-label {" +
      "font-family: " +
      this._font +
      ";" +
      "font-size: " +
      this._fontSize +
      "px;" +
      "fill: " +
      this._cssTextColor +
      ";" +
      "dominant-baseline: middle;" +
      "user-select: none;" +
      "letter-spacing: " +
      this._letterSpacing +
      "px;" +
      "}" +
      "." +
      this._instanceId +
      "-sub {" +
      "font-size: " +
      this._fontSize * 0.7 +
      "px;" +
      "}" +
      "." +
      this._instanceId +
      "-sup {" +
      "font-size: " +
      this._fontSize * 0.7 +
      "px;" +
      "}";
    this._svgElement.appendChild(style);
  }
  _createTextElements() {
    const textDimensions = this._textDimensions;
    const svgWidth = parseInt(this._svgElement.getAttribute("width"));
    const svgHeight = parseInt(this._svgElement.getAttribute("height"));
    this._textGroup = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    this._textGroup.setAttribute("class", "text-container");
    this._textGroup.setAttribute("id", this._instanceId);
    this._createStyledLabel(svgWidth, svgHeight);
    this._svgElement.appendChild(this._textGroup);
  }
  _createStyledLabel(svgWidth, svgHeight) {
    const lines =
      this._wrappedLines !== null
        ? this._wrappedLines
        : HtmlSvgEdu.Text.colorTags(HtmlSvgEdu.Text.brToNewline(this._text)).split("\\n");
    const lineHeight = this._fontSize * this._lineHeightFactor;
    const totalTextHeight = lines.length * lineHeight;
    const textStartY =
      this._wrappedLines !== null
        ? 0
        : svgHeight / 2 - totalTextHeight / 2;
    // Offene Tags (z. B. <b> über einen Zeilenumbruch hinweg) gelten weiter
    const formatState = { bold: 0, italic: 0, typeStack: [] };
    const baselineOffset = (type) =>
      type === "sub"
        ? this._fontSize * 0.25
        : type === "sup"
          ? -this._fontSize * 0.35
          : 0;
    lines.forEach((line, lineIndex) => {
      const textElement = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text",
      );
      textElement.setAttribute("class", this._instanceId + "-label");
      let textX;
      let textAnchor = "start";
      switch (this._textAlign) {
        case "center":
          textX = svgWidth / 2;
          textAnchor = "middle";
          break;
        case "right":
          textX = svgWidth - 10;
          textAnchor = "end";
          break;
        default:
          textX = 10;
          textAnchor = "start";
          break;
      }
      textElement.setAttribute("x", textX.toString());
      const baselineY = textStartY + (lineIndex + 0.5) * lineHeight;
      textElement.setAttribute("y", baselineY.toString());
      textElement.setAttribute("text-anchor", textAnchor);
      textElement.setAttribute("dominant-baseline", "middle");
      // Inline-Attribute als Fallback für Renderer, die SVG-<style>-Elemente
      // nicht verarbeiten (z.B. html2canvas, SVG-als-Image-Serialisierung).
      // Die <style>-Klassen bleiben für die normale Darstellung erhalten.
      textElement.setAttribute("font-family", this._font);
      textElement.setAttribute("font-size", this._fontSize + "px");
      textElement.setAttribute("fill", this._cssTextColor);
      if (this._letterSpacing) {
        textElement.setAttribute("letter-spacing", this._letterSpacing + "px");
      }
      const parsedLine = this._parseFormattedText(
        HtmlSvgEdu.Text.stripSoftHyphens(line),
        formatState,
      );
      if (
        parsedLine.length === 0 ||
        (parsedLine.length === 1 &&
          parsedLine[0].type === "normal" &&
          !parsedLine[0].bold &&
          !parsedLine[0].italic &&
          !parsedLine[0].color)
      ) {
        textElement.textContent = parsedLine.length ? parsedLine[0].text : "";
      } else {
        let prevOffset = 0;
        parsedLine.forEach((part, index) => {
          const tspan = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "tspan",
          );
          tspan.textContent = part.text;

          if (part.type === "sub") {
            tspan.setAttribute("class", this._instanceId + "-sub");
            tspan.setAttribute("font-size", (this._fontSize * 0.7) + "px"); // Inline-Fallback
          } else if (part.type === "sup") {
            tspan.setAttribute("class", this._instanceId + "-sup");
            tspan.setAttribute("font-size", (this._fontSize * 0.7) + "px"); // Inline-Fallback
          }
          // Grundlinie relativ zum vorherigen Abschnitt verschieben
          const offset = baselineOffset(part.type);
          if (offset !== prevOffset) {
            tspan.setAttribute("dy", (offset - prevOffset).toString());
          }
          prevOffset = offset;

          if (part.bold) tspan.setAttribute("font-weight", "bold");
          if (part.italic) tspan.setAttribute("font-style", "italic");
          if (part.color) tspan.setAttribute("fill", part.color);

          if (
            index > 0 &&
            (this._textAlign === "center" || this._textAlign === "right")
          ) {
            tspan.setAttribute("dx", "0");
          }

          textElement.appendChild(tspan);
        });
      }
      this._textGroup.appendChild(textElement);
    });
  }
  get text() {
    return this._text;
  }
  set text(value) {
    this._text = value;
    this._refreshText();
  }
  setText(text) {
    this._text = text;
    this._refreshText();
  }
  setFont(font) {
    this._font = font;
    this._updateStyles();
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._refreshText();
  }
  setTextColor(textColor) {
    this._textColor = textColor;
    this._cssTextColor = this._hexToCSS(textColor);
    this._updateStyles();
  }
  setTextAlign(textAlign) {
    this._textAlign = textAlign;
    this._refreshText();
  }
  // 4.4.0: senkrechte Ausrichtung zu y: "top" (Standard), "middle", "bottom".
  // Mit textAlign "center" und "middle" steht der Text mittig auf (x, y) –
  // z. B. ein Buchstabe in einem Kreis.
  setVerticalAlign(verticalAlign) {
    this._verticalAlign =
      verticalAlign === "middle" || verticalAlign === "bottom"
        ? verticalAlign
        : "top";
    this._applyAlignmentTransform();
    return this;
  }
  get width() {
    return this._boxWidth;
  }
  set width(value) {
    this._boxWidth = value;
    this._refreshText();
  }
  get height() {
    return this._boxHeight;
  }
  set height(value) {
    this._boxHeight = value;
    this._refreshText();
  }
  setSize(width, height = null) {
    this._boxWidth = width;
    this._boxHeight = height;
    this._refreshText();
  }
  setLineHeight(factor) {
    this._lineHeightFactor = factor;
    this._refreshText();
  }
  setLetterSpacing(px) {
    this._letterSpacing = px;
    this._refreshText();
  }
  setHyphenation(enabled, lang) {
    this._hyphenate = !!enabled;
    this._hyphenLang = this._hyphenate && lang ? lang : null;
    if (this._hyphenate) {
      // Trennmuster bei Bedarf nachladen; der Text zeichnet sich danach neu
      HtmlSvgEdu.Hyphenator.request(this._hyphenFile(), this);
    }
    if (this._boxWidth !== null) {
      this._refreshText();
    }
  }
  _updateStyles() {
    const oldStyle = this._svgElement.querySelector("style");
    if (oldStyle) {
      oldStyle.remove();
    }
    this._addStyles();
  }
  _refreshText() {
    if (this._textGroup) {
      this._textGroup.remove();
      this._calculateSvgSize();
      this._updateStyles();
      this._createTextElements();
      this._applyAlignmentTransform();
    }
  }
};

// Fett gesetzte Zeichen sind in Arial im Mittel etwa 10 % breiter
HtmlSvgEdu.Text.BOLD_WIDTH_FACTOR = 1.1;

// Weiche Trennstriche (&shy; oder U+00AD) sind nur Trennvorschläge –
// sie werden weder angezeigt noch mitgemessen
HtmlSvgEdu.Text.stripSoftHyphens = (s) =>
  typeof s === "string" ? s.replace(/&shy;|\u00AD/g, "") : s;

// Zeilenwechsel auch als <br>, <br/> oder <br /> (Groß/Klein egal) – wird
// intern zum gleichen Zeilenwechsel wie \n. Genutzt von Text, Checkbox und
// RadioButton; text.text liefert den Text, wie er gesetzt wurde. Zahlen und
// andere Werte werden zu Text (new Text(42) zeigt 42), null/undefined zu "".
HtmlSvgEdu.Text.brToNewline = (s) =>
  s === null || s === undefined
    ? ""
    : String(s).replace(/<br\s*\/?>/gi, "\\n");

// Farbiger Text (4.4.0): <span style="color:#c0392b">…</span> und
// <font color="red">…</font> werden intern zu <c:Farbe>…</c> (ohne Leerzeichen,
// damit der Zeilenumbruch das Tag nicht zerschneidet). <span> ohne Farbe
// verschwindet still, statt als Text zu erscheinen.
HtmlSvgEdu.Text.colorTags = (s) =>
  typeof s !== "string" || s.indexOf("<") === -1
    ? s
    : s
        .replace(
          /<span\s+style\s*=\s*["']?[^>]*?color\s*:\s*([^;"'>]+)[^>]*>/gi,
          (m, c) => "<c:" + c.replace(/\s+/g, "") + ">",
        )
        .replace(
          /<font\s+color\s*=\s*["']?([^"'\s>]+)["']?[^>]*>/gi,
          (m, c) => "<c:" + c + ">",
        )
        .replace(/<span[^>]*>/gi, "<c:>")
        .replace(/<\/(span|font)>/gi, "</c>");

HtmlSvgEdu.Preloader = class Preloader extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Ladeanzeige mit Spinner",
      en: "Loading indicator with spinner",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myPreloader = new Preloader("Loading...", true, 0xF5F5F5, 0x666666);',
    constructor: {
      text: {
        name: "text",
        info: {
          en: "Loading text to display",
          de: "Anzuzeigender Ladetext",
        },
      },
      showSpinner: {
        name: "showSpinner",
        info: {
          en: "Show animated spinner",
          de: "Animierten Spinner anzeigen",
        },
      },
      backgroundColor: {
        name: "backgroundColor",
        info: {
          en: "Background color (e.g. 0xF5F5F5)",
          de: "Hintergrundfarbe (z.B. 0xF5F5F5)",
        },
      },
      spinnerColor: {
        name: "spinnerColor",
        info: {
          en: "Spinner color (e.g. 0x666666)",
          de: "Spinner-Farbe (z.B. 0x666666)",
        },
      },
    },
    setter: {
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the preloader",
          de: "Sichtbarkeit des Preloaders",
        },
        example: "visible = false",
      },
    },
    methods: {
      show: {
        name: "show",
        info: {
          en: "Shows the preloader",
          de: "Zeigt den Preloader an",
        },
        example: "show()",
      },
      hide: {
        name: "hide",
        info: {
          en: "Hides the preloader with fade out",
          de: "Blendet den Preloader aus",
        },
        example: "hide()",
      },
      setText: {
        name: "setText",
        info: {
          en: "Changes the loading text",
          de: "Ändert den Ladetext",
        },
        example: 'setText("Loading assets...")',
      },
    },
  };
  constructor(
    text = "",
    showSpinner = true,
    backgroundColor = 0xf5f5f5,
    spinnerColor = 0x666666,
  ) {
    super();
    this._text = text;
    this._showSpinner = showSpinner;
    this._showText = text !== "";
    this._backgroundColor = backgroundColor;
    this._spinnerColor = spinnerColor;
    this._isAnimating = false;
    this._instanceId = "preloader-" + Math.random().toString(36).substr(2, 9);
    this._cssBackgroundColor = this._hexToCSS(backgroundColor);
    this._cssSpinnerColor = this._hexToCSS(spinnerColor);
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-preloader-overlay";
    this._container.id = this._instanceId;
    this._container.style.position = "absolute";
    this._container.style.top = "0";
    this._container.style.left = "0";
    this._container.style.width = "100%";
    this._container.style.height = "100%";
    this._container.style.backgroundColor = this._cssBackgroundColor;
    this._container.style.display = "flex";
    this._container.style.alignItems = "center";
    this._container.style.justifyContent = "center";
    this._container.style.flexDirection = "column";
    this._container.style.zIndex = "9999";
    this._container.style.transition = "opacity 0.3s ease-out";
    this._container.style.opacity = "1";
    this._addStyles();
    this._createContent();
    this._element = this._container;
    this.show();
  }
  _addStyles() {
    if (document.getElementById(this._instanceId + "-styles")) return;
    const styleElement = document.createElement("style");
    styleElement.id = this._instanceId + "-styles";
    styleElement.textContent =
      "#" +
      this._instanceId +
      ".hiding {" +
      "opacity: 0 !important;" +
      "pointer-events: none;" +
      "}" +
      "#" +
      this._instanceId +
      " .spinner {" +
      "width: 40px;" +
      "height: 40px;" +
      "border: 3px solid rgba(0, 0, 0, 0.1);" +
      "border-top-color: " +
      this._cssSpinnerColor +
      ";" +
      "border-radius: 50%;" +
      "animation: " +
      this._instanceId +
      "-spin 1s linear infinite;" +
      "margin-bottom: 15px;" +
      "}" +
      "@keyframes " +
      this._instanceId +
      "-spin {" +
      "to { transform: rotate(360deg); }" +
      "}" +
      "#" +
      this._instanceId +
      " .loading-text {" +
      "font-family: Arial, sans-serif;" +
      "font-size: 14px;" +
      "color: " +
      this._cssSpinnerColor +
      ";" +
      "display: flex;" +
      "align-items: center;" +
      "}" +
      "#" +
      this._instanceId +
      " .dots {" +
      "display: inline-block;" +
      "width: 20px;" +
      "margin-left: 2px;" +
      "}" +
      "#" +
      this._instanceId +
      " .dots::after {" +
      "content: '...';" +
      "animation: " +
      this._instanceId +
      "-dots 1.5s infinite;" +
      "}" +
      "@keyframes " +
      this._instanceId +
      "-dots {" +
      "0%, 20% { content: ''; }" +
      "40% { content: '.'; }" +
      "60% { content: '..'; }" +
      "80%, 100% { content: '...'; }" +
      "}";
    document.head.appendChild(styleElement);
  }
  _createContent() {
    if (this._showSpinner) {
      this._spinner = document.createElement("div");
      this._spinner.className = "spinner";
      this._container.appendChild(this._spinner);
    }
    if (this._showText && this._text) {
      const textContainer = document.createElement("div");
      textContainer.className = "loading-text";
      this._textElement = document.createElement("span");
      this._textElement.textContent = this._text;
      textContainer.appendChild(this._textElement);
      const dots = document.createElement("span");
      dots.className = "dots";
      textContainer.appendChild(dots);
      this._container.appendChild(textContainer);
    }
  }
  setDimensions(width, height) {
    if (this._container) {
      this._container.style.width = width + "px";
      this._container.style.height = height + "px";
    }
  }
  show() {
    this._container.classList.remove("hiding");
    this._container.style.display = "flex";
    this._isAnimating = false;
  }
  hide(duration = 300) {
    if (this._isAnimating) return;
    this._isAnimating = true;
    this._container.classList.add("hiding");
    setTimeout(() => {
      this._container.style.display = "none";
      this._isAnimating = false;
    }, duration);
  }
  setText(text) {
    this._text = text;
    this._showText = text !== "";
    const existingTextContainer =
      this._container.querySelector(".loading-text");
    if (existingTextContainer) {
      existingTextContainer.remove();
    }
    if (this._showText && this._text) {
      const textContainer = document.createElement("div");
      textContainer.className = "loading-text";
      this._textElement = document.createElement("span");
      this._textElement.textContent = this._text;
      textContainer.appendChild(this._textElement);
      const dots = document.createElement("span");
      dots.className = "dots";
      textContainer.appendChild(dots);
      this._container.appendChild(textContainer);
    } else {
      this._textElement = null;
    }
  }
  setSpinnerVisibility(visible) {
    this._showSpinner = visible;
    if (this._spinner) {
      this._spinner.style.display = visible ? "block" : "none";
    }
  }
  set visible(value) {
    if (value) {
      this.show();
    } else {
      this.hide();
    }
  }
  get visible() {
    return (
      this._container.style.display !== "none" &&
      !this._container.classList.contains("hiding")
    );
  }
  destroy() {
    const styleElement = document.getElementById(this._instanceId + "-styles");
    if (styleElement) {
      styleElement.remove();
    }
    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }
  }
};

HtmlSvgEdu.ParameterTable = class ParameterTable extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Parameter-Tabelle mit editierbaren Werten",
      en: "Parameter table with editable values",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myTable = new ParameterTable([{name: "Speed", value: 50}], 300);',
    constructor: {
      parameters: {
        name: "parameters",
        info: {
          en: "Array of parameter objects with name and value (list of objects with name and value, see example). Names support HTML tags: <b>, <i>, <sub>, <sup>",
          de: "Array von Parameter-Objekten mit Name und Wert (Liste von Objekten mit name und value, siehe Beispiel). Namen unterstützen HTML-Tags: <b>, <i>, <sub>, <sup>",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the table in pixels",
          de: "Breite der Tabelle in Pixeln",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      textColor: {
        name: "textColor",
        info: {
          en: "Text color (e.g. 0x000000)",
          de: "Textfarbe (z.B. 0x000000)",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setTitle: {
        name: "setTitle",
        info: {
          en: "Sets the table title/header. Supports HTML tags: <b>, <i>, <sub>, <sup>",
          de: "Setzt die Tabellenüberschrift. Unterstützt HTML-Tags: <b>, <i>, <sub>, <sup>",
        },
        example: 'setTitle("Configuration"); // or setTitle("v<sub>max</sub>")',
      },
      setValue: {
        name: "setValue",
        info: {
          en: "Sets the value of a parameter by name",
          de: "Setzt den Wert eines Parameters anhand des Namens",
        },
        example: 'setValue("Speed", 50)',
      },
      getValue: {
        name: "getValue",
        info: {
          en: "Gets the value of a parameter by name",
          de: "Gibt den Wert eines Parameters anhand des Namens zurück",
        },
        example: 'getValue("Speed")',
      },
      setValueLimits: {
        name: "setValueLimits",
        info: {
          en: "Sets min/max limits for a parameter value",
          de: "Setzt Min/Max-Grenzen für einen Parameterwert",
        },
        example: 'setValueLimits("Speed", 0, 100)',
      },
      setDecimalSeparator: {
        name: "setDecimalSeparator",
        info: {
          en: "Sets the decimal separator: point or comma. Default: comma in German, point in English animations",
          de: "Setzt das Dezimaltrennzeichen: Punkt oder Komma. Ohne Angabe: Komma in deutschen, Punkt in englischen Animationen",
        },
        example: 'setDecimalSeparator(",")',
      },
      setRounding: {
        name: "setRounding",
        info: {
          en: "Sets rounding precision for a parameter (e.g. 0.01 for 2 decimals, 1 for integers)",
          de: "Setzt die Rundungsgenauigkeit für einen Parameter (z.B. 0.01 für 2 Dezimalstellen, 1 für Ganzzahlen)",
        },
        example: 'setRounding("Speed", 0.01)',
      },
      addParameter: {
        name: "addParameter",
        info: {
          en: "Adds a new parameter to the table. Name supports HTML tags: <b>, <i>, <sub>, <sup>",
          de: "Fügt einen neuen Parameter zur Tabelle hinzu. Name unterstützt HTML-Tags: <b>, <i>, <sub>, <sup>",
        },
        example:
          'addParameter("New Param", 0); // or addParameter("F<sub>res</sub>", 100)',
      },
      removeParameter: {
        name: "removeParameter",
        info: {
          en: "Removes a parameter from the table",
          de: "Entfernt einen Parameter aus der Tabelle",
        },
        example: 'removeParameter("Speed")',
      },
      onChange: {
        name: "onChange",
        info: {
          en: "Adds an event listener for value changes",
          de: "Fügt einen Event-Listener für Wertänderungen hinzu",
        },
        example:
          "onChange(handleChange);\n\nfunction handleChange(event) { console.log(event.parameterName, event.newValue); }",
      },
    },
  };
  constructor(
    parameters = [],
    width = 300,
    font = "Arial",
    fontSize = 14,
    textColor = 0x000000,
  ) {
    super();
    this._parameters = parameters || [];
    this._width = width;
    this._font = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._title = "";
    this._decimalSeparator = HtmlSvgEdu.defaultDecimalSeparator();
    this._valueLimits = new Map();
    this._rounding = new Map();
    this._defaultRounding = 0.001;
    this._cssTextColor = this._hexToCSS(textColor);
    this._container = this._createElement("div");
    this._container.className = "pixi-html-ui pixi-parameter-table";
    this._addStyles();
    this._createTable();
    this._element = this._container;
    this._populateTable();
  }
  _addStyles() {
    if (document.getElementById("parameter-table-styles")) return;
    const styleElement = document.createElement("style");
    styleElement.id = "parameter-table-styles";
    styleElement.textContent =
      ".pixi-parameter-table {\n" +
      "    background-color: rgba(255, 255, 255, 0.95);\n" +
      "    border: 1px solid #ccc;\n" +
      "    border-radius: 4px;\n" +
      "    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);\n" +
      "    overflow: hidden;\n" +
      "}\n" +
      ".pixi-parameter-table table {\n" +
      "    width: 100%;\n" +
      "    border-collapse: collapse;\n" +
      "    margin: 0;\n" +
      "}\n" +
      ".pixi-parameter-table-title {\n" +
      "    background-color: #f0f0f0;\n" +
      "    padding: 8px 12px;\n" +
      "    font-weight: bold;\n" +
      "    text-align: center;\n" +
      "    border-bottom: 1px solid #ddd;\n" +
      "}\n" +
      ".pixi-parameter-table th,\n" +
      ".pixi-parameter-table td {\n" +
      "    padding: 6px 12px;\n" +
      "    text-align: left;\n" +
      "    border-bottom: 1px solid #eee;\n" +
      "}\n" +
      ".pixi-parameter-table th {\n" +
      "    background-color: #f8f8f8;\n" +
      "    font-weight: normal;\n" +
      "    width: 50%;\n" +
      "}\n" +
      ".pixi-parameter-table td {\n" +
      "    background-color: #fff;\n" +
      "}\n" +
      ".pixi-parameter-table tr:last-child th,\n" +
      ".pixi-parameter-table tr:last-child td {\n" +
      "    border-bottom: none;\n" +
      "}\n" +
      ".pixi-parameter-table input {\n" +
      "    width: 100%;\n" +
      "    padding: 4px 6px;\n" +
      "    border: 1px solid #ddd;\n" +
      "    border-radius: 3px;\n" +
      "    font-family: inherit;\n" +
      "    font-size: inherit;\n" +
      "    color: inherit;\n" +
      "    background-color: #fff;\n" +
      "    box-sizing: border-box;\n" +
      "    transition: border-color 0.2s;\n" +
      "}\n" +
      ".pixi-parameter-table input:focus {\n" +
      "    outline: none;\n" +
      "    border-color: #228B22;\n" +
      "}\n" +
      ".pixi-parameter-table input:hover {\n" +
      "    border-color: #999;\n" +
      "}\n" +
      ".pixi-parameter-table input.error {\n" +
      "    border-color: #ff4444;\n" +
      "    background-color: #fff5f5;\n" +
      "}\n";
    document.head.appendChild(styleElement);
  }
  _createTable() {
    this._titleElement = document.createElement("div");
    this._titleElement.className = "pixi-parameter-table-title";
    this._titleElement.style.display = "none";
    this._container.appendChild(this._titleElement);
    this._table = document.createElement("table");
    this._tableBody = document.createElement("tbody");
    this._table.appendChild(this._tableBody);
    this._container.appendChild(this._table);
    this._applyStyles();
  }
  _applyStyles() {
    if (!this._container) return;
    this._container.style.width = this._width + "px";
    if (this._titleElement) {
      this._titleElement.style.fontFamily = this._font;
      this._titleElement.style.fontSize = this._fontSize + 2 + "px";
      this._titleElement.style.color = this._cssTextColor;
    }
    if (this._table) {
      this._table.style.fontFamily = this._font;
      this._table.style.fontSize = this._fontSize + "px";
      this._table.style.color = this._cssTextColor;
    }
  }
  _populateTable() {
    this._tableBody.innerHTML = "";
    this._parameters.forEach((param, index) => {
      this._createParameterRow(param, index);
    });
  }

  _sanitizeAndParseHTML(text) {
    const allowedTags = ["sub", "sup", "i", "b"];

    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = text;

    const sanitizeNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const tagName = node.tagName.toLowerCase();

        if (allowedTags.includes(tagName)) {
          const newElement = document.createElement(tagName);
          for (let child of node.childNodes) {
            const sanitizedChild = sanitizeNode(child);
            if (typeof sanitizedChild === "string") {
              newElement.appendChild(document.createTextNode(sanitizedChild));
            } else {
              newElement.appendChild(sanitizedChild);
            }
          }
          return newElement;
        } else {
          return document.createTextNode(node.textContent);
        }
      }

      return "";
    };

    const fragment = document.createDocumentFragment();
    for (let child of tempDiv.childNodes) {
      const sanitized = sanitizeNode(child);
      if (typeof sanitized === "string") {
        fragment.appendChild(document.createTextNode(sanitized));
      } else if (sanitized) {
        fragment.appendChild(sanitized);
      }
    }

    return fragment;
  }

  _stripHTML(text) {
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = text;
    return tempDiv.textContent || tempDiv.innerText || "";
  }

  _createParameterRow(param, index) {
    const row = document.createElement("tr");
    const labelCell = document.createElement("th");

    const sanitizedHTML = this._sanitizeAndParseHTML(param.name);
    labelCell.innerHTML = "";
    labelCell.appendChild(sanitizedHTML);

    row.appendChild(labelCell);
    const valueCell = document.createElement("td");
    const input = document.createElement("input");
    input.type = "text";
    input.value = this._formatValue(
      this._roundValue(param.value, param.name),
      param.name,
    );
    input.dataset.parameterIndex = index;
    input.dataset.parameterName = param.name;
    input.dataset.parameterNameClean = this._stripHTML(param.name);

    input.addEventListener("input", (e) => this._handleInput(e));
    input.addEventListener("change", (e) => this._handleChange(e));
    input.addEventListener("blur", (e) => this._handleBlur(e));
    valueCell.appendChild(input);
    row.appendChild(valueCell);
    this._tableBody.appendChild(row);
  }

  _roundValue(value, parameterName) {
    const cleanName = this._stripHTML(parameterName);
    const rounding = this._rounding.has(cleanName)
      ? this._rounding.get(cleanName)
      : this._defaultRounding;
    if (rounding > 0) {
      return Math.round(value / rounding) * rounding;
    }
    return value;
  }

  _formatValue(value, parameterName) {
    const cleanName = parameterName ? this._stripHTML(parameterName) : "";
    const rounding =
      cleanName && this._rounding.has(cleanName)
        ? this._rounding.get(cleanName)
        : this._defaultRounding;
    let decimals = 0;
    if (rounding < 1) {
      decimals = Math.max(0, -Math.floor(Math.log10(rounding)));
    }
    let formattedValue = value.toFixed(decimals);
    if (formattedValue.includes(".")) {
      formattedValue = formattedValue.replace(/\.?0+$/, "");
    }
    if (this._decimalSeparator === ",") {
      formattedValue = formattedValue.replace(".", ",");
    }
    return formattedValue;
  }

  _parseValue(valueStr) {
    if (typeof valueStr !== "string") {
      valueStr = String(valueStr);
    }
    const normalizedValue = valueStr.replace(",", ".");
    return parseFloat(normalizedValue);
  }

  _handleInput(event) {
    const input = event.target;
    const parameterName = input.dataset.parameterName;
    const cleanName = this._stripHTML(parameterName);
    const value = this._parseValue(input.value);

    if (!isNaN(value)) {
      if (this._valueLimits.has(cleanName)) {
        const limits = this._valueLimits.get(cleanName);
        if (value < limits.min || value > limits.max) {
          input.classList.add("error");
        } else {
          input.classList.remove("error");
        }
      } else {
        input.classList.remove("error");
      }
    } else if (
      input.value !== "" &&
      input.value !== "-" &&
      input.value !== this._decimalSeparator
    ) {
      input.classList.add("error");
    }
  }

  _handleChange(event) {
    const input = event.target;
    const parameterIndex = parseInt(input.dataset.parameterIndex);
    const parameterName = input.dataset.parameterName;
    const cleanName = this._stripHTML(parameterName);
    const value = this._parseValue(input.value);

    if (!isNaN(value)) {
      let finalValue = value;
      if (this._valueLimits.has(cleanName)) {
        const limits = this._valueLimits.get(cleanName);
        finalValue = Math.max(limits.min, Math.min(limits.max, value));
      }
      finalValue = this._roundValue(finalValue, parameterName);
      this._parameters[parameterIndex].value = finalValue;
      input.value = this._formatValue(finalValue, parameterName);
      input.classList.remove("error");

      const customEvent = new CustomEvent("parameter-change", {
        detail: {
          component: this,
          parameterName: parameterName,
          parameterIndex: parameterIndex,
          oldValue: value,
          newValue: finalValue,
        },
      });
      customEvent.parameterName = parameterName;
      customEvent.newValue = finalValue;
      this._element.dispatchEvent(customEvent);
    } else {
      input.value = this._formatValue(
        this._parameters[parameterIndex].value,
        parameterName,
      );
      input.classList.remove("error");
    }
  }

  _handleBlur(event) {
    const input = event.target;
    const parameterIndex = parseInt(input.dataset.parameterIndex);
    if (input.classList.contains("error")) {
      const parameterName = input.dataset.parameterName;
      input.value = this._formatValue(
        this._parameters[parameterIndex].value,
        parameterName,
      );
      input.classList.remove("error");
    }
  }

  setTitle(title) {
    this._title = title;
    if (this._titleElement) {
      if (title) {
        this._titleElement.innerHTML = "";
        this._titleElement.appendChild(this._sanitizeAndParseHTML(title));
        this._titleElement.style.display = "block";
      } else {
        this._titleElement.style.display = "none";
      }
    }
  }

  setValue(parameterName, value) {
    const paramIndex = this._parameters.findIndex(
      (p) =>
        p.name === parameterName || this._stripHTML(p.name) === parameterName,
    );

    if (paramIndex !== -1) {
      const cleanName = this._stripHTML(this._parameters[paramIndex].name);
      let finalValue = value;

      if (this._valueLimits.has(cleanName)) {
        const limits = this._valueLimits.get(cleanName);
        finalValue = Math.max(limits.min, Math.min(limits.max, value));
      }

      finalValue = this._roundValue(
        finalValue,
        this._parameters[paramIndex].name,
      );
      this._parameters[paramIndex].value = finalValue;

      const input =
        this._tableBody.querySelector(
          'input[data-parameter-name="' +
            this._parameters[paramIndex].name +
            '"]',
        ) ||
        this._tableBody.querySelector(
          'input[data-parameter-name-clean="' + cleanName + '"]',
        );

      if (input) {
        input.value = this._formatValue(
          finalValue,
          this._parameters[paramIndex].name,
        );
      }
    }
  }

  getValue(parameterName) {
    const param = this._parameters.find(
      (p) =>
        p.name === parameterName || this._stripHTML(p.name) === parameterName,
    );
    return param ? param.value : null;
  }

  setValueLimits(parameterName, min, max) {
    const cleanName = this._stripHTML(parameterName);
    this._valueLimits.set(cleanName, { min: min, max: max });

    const paramIndex = this._parameters.findIndex(
      (p) =>
        p.name === parameterName || this._stripHTML(p.name) === parameterName,
    );

    if (paramIndex !== -1) {
      const currentValue = this._parameters[paramIndex].value;
      const limitedValue = Math.max(min, Math.min(max, currentValue));
      if (limitedValue !== currentValue) {
        this.setValue(this._parameters[paramIndex].name, limitedValue);
      }
    }
  }

  removeValueLimits(parameterName) {
    const cleanName = this._stripHTML(parameterName);
    this._valueLimits.delete(cleanName);
  }

  setRounding(parameterName, rounding) {
    const cleanName = this._stripHTML(parameterName);
    if (rounding > 0) {
      this._rounding.set(cleanName, rounding);

      const paramIndex = this._parameters.findIndex(
        (p) =>
          p.name === parameterName || this._stripHTML(p.name) === parameterName,
      );

      if (paramIndex !== -1) {
        const currentValue = this._parameters[paramIndex].value;
        const roundedValue = this._roundValue(
          currentValue,
          this._parameters[paramIndex].name,
        );
        if (roundedValue !== currentValue) {
          this.setValue(this._parameters[paramIndex].name, roundedValue);
        }
      }
    }
  }

  removeRounding(parameterName) {
    const cleanName = this._stripHTML(parameterName);
    this._rounding.delete(cleanName);
  }

  setDefaultRounding(rounding) {
    if (rounding > 0) {
      this._defaultRounding = rounding;
      this._parameters.forEach((param, index) => {
        const cleanName = this._stripHTML(param.name);
        if (!this._rounding.has(cleanName)) {
          const roundedValue = this._roundValue(param.value, param.name);
          if (roundedValue !== param.value) {
            this.setValue(param.name, roundedValue);
          }
        }
      });
    }
  }

  setDecimalSeparator(separator) {
    if (separator === "," || separator === ".") {
      this._decimalSeparator = separator;
      this._populateTable();
    }
  }

  setFont(font) {
    this._font = font;
    this._applyStyles();
  }

  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._applyStyles();
  }

  setTextColor(textColor) {
    this._textColor = textColor;
    this._cssTextColor = this._hexToCSS(textColor);
    this._applyStyles();
  }

  addParameter(name, value = 0) {
    const cleanName = this._stripHTML(name);
    if (this._parameters.find((p) => this._stripHTML(p.name) === cleanName)) {
      console.warn('Parameter "' + name + '" already exists');
      return;
    }

    const roundedValue = this._roundValue(value, name);
    this._parameters.push({ name: name, value: roundedValue });
    this._createParameterRow(
      { name: name, value: roundedValue },
      this._parameters.length - 1,
    );
  }

  removeParameter(name) {
    const index = this._parameters.findIndex(
      (p) => p.name === name || this._stripHTML(p.name) === name,
    );

    if (index !== -1) {
      const cleanName = this._stripHTML(this._parameters[index].name);
      this._parameters.splice(index, 1);
      this._valueLimits.delete(cleanName);
      this._rounding.delete(cleanName);
      this._populateTable();
    }
  }

  getAllParameters() {
    return this._parameters.map((p) => ({ name: p.name, value: p.value }));
  }

  onChange(callback) {
    if (this._element) {
      this._element.addEventListener("parameter-change", callback);
    }
  }

  get parameters() {
    return this._parameters;
  }

  get title() {
    return this._title;
  }

  get decimalSeparator() {
    return this._decimalSeparator;
  }

  get defaultRounding() {
    return this._defaultRounding;
  }

  getRounding(parameterName) {
    const cleanName = this._stripHTML(parameterName);
    return this._rounding.has(cleanName)
      ? this._rounding.get(cleanName)
      : this._defaultRounding;
  }
};
HtmlSvgEdu.Model3D = class Model3D extends HtmlSvgEdu.Component {
  static _instances = new Set();

  static serializationMap = {
    description: {
      de: "3D-Modell-Viewer als iframe mit postMessage-API",
      en: "3D model viewer as iframe with postMessage API",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myModel = new Model3D(1280, 720);',
    constructor: {
      url: {
        name: "url",
        info: {
          en: "Optional. Without an address: an empty scene (blank scene) for objects created in the code with addMesh, addSphere and so on. Otherwise the address of a 3D scene on the website, or local:Name for a scene of your own (open it with the 3D editor button). Your own scenes are saved with the code as a ZIP and go into the export, which then also runs offline",
          de: "Optional. Ohne Adresse: eine leere Szene (Blanko-Szene) für Objekte, die der Code mit addMesh, addSphere usw. selbst baut. Sonst die Adresse einer 3D-Szene der Website oder local:Name für eine eigene Szene (öffnen mit dem Knopf 3D-Editor). Eigene Szenen werden mit dem Code als ZIP gespeichert und kommen in den Export, der dann auch offline läuft",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the iframe in pixels",
          de: "Breite des iframes in Pixeln",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the iframe in pixels",
          de: "Höhe des iframes in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      width: {
        name: "width",
        info: {
          en: "Width of the iframe in pixels",
          de: "Breite des iframes in Pixeln",
        },
        example: "width = 600",
      },
      height: {
        name: "height",
        info: {
          en: "Height of the iframe in pixels",
          de: "Höhe des iframes in Pixeln",
        },
        example: "height = 400",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setProperty: {
        name: "setProperty",
        info: {
          en: "Sets a property of an object in the 3D scene, e.g. color, opacity, visible, clickable, surface (matte, plastic, gloss, metal, brushed, rubber – with lighting realistic)",
          de: "Setzt eine Eigenschaft eines Objekts in der 3D-Szene, z. B. color, opacity, visible, clickable, surface (matte, plastic, gloss, metal, brushed, rubber – bei lighting realistic)",
        },
        example: 'setProperty("Zahnrad_1", "color", "#ff0000")',
      },
      setTexture: {
        name: "setTexture",
        info: {
          en: "Puts an image (texture) on an object of the 3D scene, e.g. straw, wood or brick. size = how many model units one image is wide, then it repeats (default 10). The image is tinted with the object colour, white shows it unchanged. Built-in: /3d-scene-editor/textures/stroh.jpg. An empty address removes the image. Optional fourth value cylinder: once all the way round like a label (around the y axis, bottom to top; size is ignored), for cans, batteries, bottles",
          de: "Legt ein Bild (Textur) auf ein Objekt der 3D-Szene, z. B. Stroh, Holz oder Ziegel. size = so viele Modelleinheiten ist ein Bild breit, danach wiederholt es sich (Standard 10). Das Bild wird mit der Objektfarbe eingefärbt, Weiß zeigt es unverändert. Eingebaut: /3d-scene-editor/textures/stroh.jpg. Leere Adresse entfernt das Bild. Optionaler vierter Wert cylinder: einmal rundherum wie ein Etikett (um die y-Achse, von unten bis oben; size gilt dann nicht), für Dosen, Batterien, Flaschen",
        },
        example: 'setTexture("Dach", "/3d-scene-editor/textures/stroh.jpg", 12)',
      },
      fadeTo: {
        name: "fadeTo",
        info: {
          en: "Fades one or more objects (name or list of names) smoothly to an opacity from 0 to 1, in ms milliseconds (default 500). Hidden objects appear from 0; at 0 they are hidden at the end and get full opacity back, so a later setVisible(name, true) shows them fully. Runs inside the scene: no Timer needed",
          de: "Blendet ein oder mehrere Objekte (Name oder Liste von Namen) weich auf eine Deckkraft von 0 bis 1, in ms Millisekunden (Standard 500). Ausgeblendete Objekte erscheinen ab 0; bei 0 werden sie am Ende ausgeblendet und haben danach wieder volle Deckkraft, ein späteres setVisible(name, true) zeigt sie ganz. Läuft in der Szene: kein Timer nötig",
        },
        example: 'fadeTo(["Gehaeuse", "Deckel"], 0, 600)',
      },
      setExplode: {
        name: "setExplode",
        info: {
          en: "Exploded view: pulls the parts of the 3D scene apart, away from its centre. amount 0 = assembled, 1 = twice as far from the centre. Optional: ms for a smooth movement, then the axis x, y or z (only along this axis) or a list of names that stay where they are. View only, the positions do not change",
          de: "Explosionsansicht: zieht die Teile der 3D-Szene auseinander, weg von ihrer Mitte. amount 0 = zusammengebaut, 1 = doppelt so weit von der Mitte. Optional: ms für eine weiche Bewegung, danach die Achse x, y oder z (nur entlang dieser Achse) oder eine Liste von Namen, die stehen bleiben. Nur Ansicht, die Positionen ändern sich nicht",
        },
        example: 'setExplode(0.6, 800)',
      },
      setSection: {
        name: "setSection",
        info: {
          en: "Section view: cuts the 3D scene open across the axis x, y or z, like a technical drawing (cut faces hatched). position 0 to 1 = where along the scene (0.5 = middle); the side towards the positive axis is removed. An empty axis (empty text) switches the section off. Optional: ms for a smooth movement and options: flip true removes the other side, keep = list of names that stay whole (e.g. the rotor)",
          de: "Schnittansicht: schneidet die 3D-Szene quer zur Achse x, y oder z auf wie in einer technischen Zeichnung (Schnittflächen schraffiert). position 0 bis 1 = wo in der Szene (0,5 = Mitte); weggenommen wird die Seite zur positiven Achse. Eine leere Achse (leerer Text) schaltet den Schnitt aus. Optional: ms für eine weiche Bewegung und Optionen: flip true nimmt die andere Seite weg, keep = Liste von Namen, die ganz bleiben (z. B. der Läufer)",
        },
        example: 'setSection("x", 0.5)',
      },
      setBehindGraphics: {
        name: "setBehindGraphics",
        info: {
          en: "Puts the 3D window behind the drawn graphics (Plot, LinePath, Circle and so on), so a 3D scene can fill the whole stage and diagrams or labels are drawn on top of it. Where nothing is drawn you see and turn the 3D scene; the background colour of the board shows behind the scene. Components such as Text, Button or HtmlRectangle always stay on top. false puts the 3D window back on top. With the PixiJS renderer, drawn graphics can no longer be clicked",
          de: "Legt das 3D-Fenster unter die gezeichnete Grafik (Plot, LinePath, Circle usw.): So füllt eine 3D-Szene die ganze Bühne, und Diagramme oder Beschriftungen liegen darüber. Wo nichts gezeichnet ist, sieht und dreht man die 3D-Szene; die Hintergrundfarbe des Boards liegt hinter der Szene. Komponenten wie Text, Button oder HtmlRectangle bleiben immer oben. false legt das 3D-Fenster wieder nach oben. Mit dem Renderer PixiJS lässt sich gezeichnete Grafik dann nicht mehr anklicken",
        },
        example: "setBehindGraphics(true)",
      },
      setSceneSettings: {
        name: "setSceneSettings",
        info: {
          en: "Changes the look of the 3D scene: edgeColor, edgeOpacity, edgeThickness, edgeQuality (soft, clear, sharp, ultra), glossiness (0 to 100), lighting (classic; studio: light from above and in front, more depth; realistic: light from a photo studio, metal reflects, gaps get darker – choose the surface per object with setProperty(name, "surface", …)), backgroundColor, clickableHighlightColor. Only the values given change. Useful for the blank scene",
          de: "Ändert das Aussehen der 3D-Szene: edgeColor, edgeOpacity, edgeThickness, edgeQuality (soft, clear, sharp, ultra), glossiness (0 bis 100), lighting (classic; studio: Licht von oben und vorn, mehr Tiefe; realistic: Licht aus einem Fotostudio, Metall spiegelt, Ritzen werden dunkler – Oberfläche je Objekt mit setProperty(name, "surface", …)), backgroundColor, clickableHighlightColor. Nur die angegebenen Werte ändern sich. Nützlich für die Blanko-Szene",
        },
        example: 'setSceneSettings({ lighting: "studio", edgeColor: "#999999", edgeThickness: 1.5 })',
      },
      setCamera: {
        name: "setCamera",
        info: {
          en: "Moves the camera of the 3D scene. position = where the camera stands, target = the point it looks at, each as a list of x, y and z. duration = length of a smooth flight in milliseconds (900 works well); without duration the camera jumps. If the user turns the view by hand, the flight stops",
          de: "Bewegt die Kamera der 3D-Szene. position = wo die Kamera steht, target = der Punkt, auf den sie schaut, je als Liste aus x, y und z. duration = Dauer einer weichen Fahrt in Millisekunden (900 passt gut); ohne duration springt die Kamera. Dreht der Nutzer die Ansicht selbst, endet die Fahrt",
        },
        example: 'setCamera({ position: [6, 4, 9], target: [0, 2, 0], duration: 900 })',
      },
      setMode: {
        name: "setMode",
        info: {
          en: "Sets the viewer mode",
          de: "Setzt den Viewer-Modus",
        },
        example: 'setMode("wireframe")',
      },
      setBackground: {
        name: "setBackground",
        info: {
          en: "Sets the background of the 3D scene",
          de: "Setzt den Hintergrund der 3D-Szene",
        },
        example: 'setBackground("#ffffff")',
      },
      hideObject: {
        name: "hideObject",
        info: {
          en: "Hides an object in the 3D scene",
          de: "Versteckt ein Objekt in der 3D-Szene",
        },
        example: 'hideObject("Zahnrad_1")',
      },
      showObject: {
        name: "showObject",
        info: {
          en: "Shows a previously hidden object in the 3D scene",
          de: "Zeigt ein zuvor verstecktes Objekt in der 3D-Szene",
        },
        example: 'showObject("Zahnrad_1")',
      },
      selectObject: {
        name: "selectObject",
        info: {
          en: "Selects an object in the 3D scene",
          de: "Wählt ein Objekt in der 3D-Szene aus",
        },
        example: 'selectObject("Zahnrad_1")',
      },
      deselectAll: {
        name: "deselectAll",
        info: {
          en: "Deselects all objects in the 3D scene",
          de: "Hebt die Auswahl aller Objekte in der 3D-Szene auf",
        },
        example: "deselectAll()",
      },
      getSceneInfo: {
        name: "getSceneInfo",
        info: {
          en: "Requests scene information from the 3D viewer",
          de: "Fordert Szeneninformationen vom 3D-Viewer an",
        },
        example: "getSceneInfo()",
      },
      onMessage: {
        name: "onMessage",
        info: {
          en: "Registers a callback for messages from the 3D viewer (objectSelected, propertyChanged, etc.)",
          de: "Registriert einen Callback für Nachrichten vom 3D-Viewer (objectSelected, propertyChanged, usw.)",
        },
        example: "onMessage((data) => { console.log(data); })",
      },
      setLoadingText: {
        name: "setLoadingText",
        info: {
          en: "Text under the loading circle while the 3D scene loads. If the model is created at start, the start screen stays until the scene is ready. Default: One moment, please. Loading 3D models. An empty text shows only the circle",
          de: "Text unter dem Ladekreis, solange die 3D-Szene lädt. Wird das Modell beim Start erzeugt, bleibt der Startbildschirm stehen, bis die Szene bereit ist. Standard: Moment bitte. Lade 3D-Modelle. Leerer Text zeigt nur den Kreis",
        },
        example: 'setLoadingText("Lade Getriebe")',
      },
      onReady: {
        name: "onReady",
        info: {
          en: "Registers a callback that fires once the 3D viewer is fully loaded and ready to receive commands.",
          de: "Registriert einen Callback, der ausgelöst wird, sobald der 3D-Viewer vollständig geladen und bereit ist, Befehle zu empfangen.",
        },
        example: 'onReady(() => { myModel.setVisible("Deckel", false); })',
      },
      onObjectSelected: {
        name: "onObjectSelected",
        info: {
          en: "Registers a callback that fires when a clickable object in the 3D scene is clicked. The callback receives an event object with a value property containing the object name.",
          de: "Registriert einen Callback, der ausgelöst wird, wenn ein anklickbares Objekt in der 3D-Szene angeklickt wird. Der Callback erhält ein Event-Objekt mit der Eigenschaft value, die den Objektnamen enthält.",
        },
        example: "onObjectSelected((event) => { console.log(event.value); })",
      },
      addMesh: {
        name: "addMesh",
        info: {
          en: "Adds a mesh from a list of triangles as a single object to the 3D scene. Each triangle has vertices (three points of x, y and z) and color. Without shading it is drawn without light. shading smooth: lit, curves look smooth, edges sharper than smoothAngle (degrees, default 35) stay sharp. shading flat: lit, every face flat. gloss 0 to 100 sets its own shine. surface (only with lighting realistic): matte, plastic, gloss, metal, brushed, rubber. edges: auto, all, none",
          de: "Fügt ein Mesh aus einer Liste von Dreiecken als einzelnes Objekt zur 3D-Szene hinzu. Jedes Dreieck hat vertices (drei Punkte aus x, y und z) und color. Ohne shading wird es ohne Licht gezeichnet. shading smooth: beleuchtet, Rundungen wirken glatt, Kanten schärfer als smoothAngle (Grad, Standard 35) bleiben scharf. shading flat: beleuchtet, jede Fläche eben. gloss 0 bis 100 setzt einen eigenen Glanz. surface (nur bei lighting realistic): matte, plastic, gloss, metal, brushed, rubber. edges: auto, all, none",
        },
        example: 'addMesh("Flügel", { triangles: dreiecke, shading: "smooth", edges: "auto" })',
      },
      addSphere: {
        name: "addSphere",
        info: {
          en: "Adds a sphere primitive to the 3D scene. edges: false draws it without edge lines",
          de: "Fügt eine Kugel als Grundobjekt zur 3D-Szene hinzu. edges: false zeichnet sie ohne Kantenlinien",
        },
        example: 'addSphere("MeineKugel", { color: "#ff0000", radius: 0.5, position: [0, 1, 0] })',
      },
      addTriangle: {
        name: "addTriangle",
        info: {
          en: "Adds a triangle primitive to the 3D scene",
          de: "Fügt ein Dreieck als Grundobjekt zur 3D-Szene hinzu",
        },
        example: 'addTriangle("MeinDreieck", { vertices: [[-1,0,0],[1,0,0],[0,1,0]], color: "#00ff00" })',
      },
      addCylinder: {
        name: "addCylinder",
        info: {
          en: "Adds a cylinder primitive to the 3D scene",
          de: "Fügt einen Zylinder als Grundobjekt zur 3D-Szene hinzu",
        },
        example: 'addCylinder("MeinZylinder", { radiusTop: 0.3, radiusBottom: 0.3, height: 2 })',
      },
      removeObject: {
        name: "removeObject",
        info: {
          en: "Removes an object from the 3D scene by name",
          de: "Entfernt ein Objekt anhand seines Namens aus der 3D-Szene",
        },
        example: 'removeObject("MeineKugel")',
      },
      setPosition: {
        name: "setPosition",
        info: {
          en: "Sets the position of an object in the 3D scene",
          de: "Setzt die Position eines Objekts in der 3D-Szene",
        },
        example: 'setPosition("MeineKugel", 1, 2, 3)',
      },
      setRotation: {
        name: "setRotation",
        info: {
          en: "Sets the rotation of an object in the 3D scene (degrees)",
          de: "Setzt die Rotation eines Objekts in der 3D-Szene (Grad)",
        },
        example: 'setRotation("MeineKugel", 0, 90, 0)',
      },
      setScale: {
        name: "setScale",
        info: {
          en: "Sets the scale of an object in the 3D scene",
          de: "Setzt die Skalierung eines Objekts in der 3D-Szene",
        },
        example: 'setScale("MeineKugel", 2, 2, 2)',
      },
      setVisible: {
        name: "setVisible",
        info: {
          en: "Sets the visibility of an object in the 3D scene",
          de: "Setzt die Sichtbarkeit eines Objekts in der 3D-Szene",
        },
        example: 'setVisible("MeineKugel", false)',
      },
      enableBatching: {
        name: "enableBatching",
        info: {
          en: "Collects setPosition(), setRotation() and setScale() calls and sends them to the 3D scene once per frame as one message (faster). Switched on automatically as soon as the scene is ready",
          de: "Sammelt Aufrufe von setPosition(), setRotation() und setScale() und schickt sie einmal pro Frame als eine Nachricht an die 3D-Szene (schneller). Wird automatisch eingeschaltet, sobald die Szene bereit ist",
        },
        example: "enableBatching()",
      },
      disableBatching: {
        name: "disableBatching",
        info: {
          en: "Switches batching off: sends collected commands immediately, then every call is sent on its own",
          de: "Schaltet das Sammeln aus: Gesammelte Befehle werden sofort geschickt, danach jeder Aufruf einzeln",
        },
        example: "disableBatching()",
      },
      flushBatch: {
        name: "flushBatch",
        info: {
          en: "Sends the collected commands immediately instead of at the end of the frame",
          de: "Schickt die gesammelten Befehle sofort statt erst am Ende des Frames",
        },
        example: "flushBatch()",
      },
      flush: {
        name: "flush",
        info: {
          en: "Returns a Promise that resolves when all previously sent commands have been processed by the 3D editor",
          de: "Gibt ein Promise zurück, das erfüllt wird, sobald alle zuvor gesendeten Befehle vom 3D-Editor verarbeitet wurden",
        },
        example: 'flush().then(() => { console.log("Aufbau fertig"); })',
      },
    },
  };

  constructor(url, width = 600, height = 400) {
    super();
    // Ohne Adresse (4.5.2): new Model3D(1280, 720) oder new Model3D() bzw. ""
    // = Blanko-Szene – leere Szene mit festen Einstellungen, die Objekte baut
    // der Code selbst (addMesh …). Braucht keine Szene auf dem Server.
    if (typeof url === "number") {
      height = typeof width === "number" ? width : 400;
      width = url;
      url = "";
    } else if (url === undefined || url === null) {
      url = "";
    }
    this._blank = url === "";
    this._sceneSettings = null;       // setSceneSettings() vor dem Laden
    this._url = url;
    this._width = width;
    this._height = height;
    this._messageCallback = null;
    this._objectSelectedCallback = null;
    this._readyCallback = null;
    this._screenshotResolve = null;
    this._screenshotId = null;
    this._isReady = false;
    this._messageQueue = [];
    this._pendingPings = {};
    this._batchQueue = null;          // null = kein Batch aktiv, [] = Sammelmodus
    this._batchFlushId = 0;           // RAF-ID für automatisches Flush
    this._revealed = false;           // Szene schon sichtbar?
    this._loader = null;              // OAL-Ladekreis über der Szene
    this._loadingText = HtmlSvgEdu.SimpleMP3._lang() === "de"
      ? "Moment bitte. Lade 3D-Modelle"
      : "One moment, please. Loading 3D models";
    this._boundMessageHandler = this._handleMessage.bind(this);
    HtmlSvgEdu.Model3D._instances.add(this);

    const iframe = this._createElement("iframe");
    iframe.style.width = this._width + "px";
    iframe.style.height = this._height + "px";
    iframe.style.border = "none";
    // Szene erst zeigen, wenn der Startzustand aus dem Code gesetzt ist –
    // sonst blitzen beim Laden Objekte auf, die der Code gleich ausblendet.
    // (opacity statt display/visibility: das iframe rendert weiter, und
    // die Eigenschaft visible des Bausteins bleibt davon unberührt.)
    iframe.style.opacity = "0";
    this._revealTimeout = setTimeout(() => this._reveal(), 15000); // Notfall: nie ganz unsichtbar
    iframe.scrolling = "no";
    iframe.style.overflow = "hidden";
    iframe.style.pointerEvents = "auto";
    iframe.setAttribute("scrolling", "no");
    iframe.addEventListener("load", () => {
      if (window.logEvalMessage) window.logEvalMessage("[Model3D] iframe geladen: " + this._url, "log");
      // Ready-Callback wird NICHT hier ausgelöst – erst wenn der Editor
      // sein 'ready'-postMessage sendet (nach vollständigem Szene-Load).
    });
    // embed=oal: Der 3D-Scene-Editor blendet seinen eigenen Ladebalken aus,
    // stattdessen zeigt Model3D den Ladekreis des OAL (bis zum Einblenden).
    // "local:Name" (4.5.0): eigene Szene aus dem Browser bzw. aus dem Export –
    // der Editor fragt mit "needScene" danach (siehe _sendLocalScene).
    this._localName = HtmlSvgEdu.Model3D._localName(this._url);
    if (this._localName !== null || this._blank) {
      const embedded = HtmlSvgEdu.Model3D._embeddedData();
      if (embedded && embedded.viewer) {
        iframe.srcdoc = embedded.viewer; // Offline-Viewer aus dem Export
      } else {
        iframe.src = HtmlSvgEdu.Model3D._localViewerUrl();
      }
    } else {
      iframe.src = HtmlSvgEdu.Model3D._embedUrl(this._url);
    }
    if (window.logEvalMessage) window.logEvalMessage("[Model3D] iframe src gesetzt: " + iframe.src, "log");
    // Läuft der Start-Ladekreis des OAL noch (Modell gleich beim Start
    // erzeugt), bleibt er stehen, bis die Szene eingeblendet ist – dann
    // erscheint alles auf einmal. Sonst eigener Ladekreis über dem 3D-Fenster.
    this._boardHold = HtmlSvgEdu.Model3D._holdBoardPreloader(this._loadingText);
    if (!this._boardHold) this._createLoader();

    window.addEventListener("message", this._boundMessageHandler);
  }

  _handleMessage(event) {
    const data = event.data;
    if (!data || data.type !== "sceneEditor") return;
    // Modell aus einem früheren Lauf (iframe schon weg): still abmelden.
    // Sonst meldete jedes alte Modell beim "ready" des neuen
    // "Cannot read properties of null (reading 'postMessage')" (18.12.2026, Martin).
    if (!this._element || !this._element.contentWindow) {
      window.removeEventListener("message", this._boundMessageHandler);
      HtmlSvgEdu.Model3D._instances.delete(this);
      return;
    }
    // Nur Nachrichten des eigenen 3D-Fensters (mehrere Model3D auf einer Bühne)
    if (event.source !== this._element.contentWindow) return;
    if (data.action === "needScene") {
      if ((this._localName !== null || this._blank) && this._element && event.source === this._element.contentWindow) {
        this._sendLocalScene();
      }
      return;
    }
    if (data.action === "ready") {
      this._isReady = true;
      // Gepufferte Nachrichten absenden
      for (const queued of this._messageQueue) {
        this._element.contentWindow.postMessage(queued, "*");
      }
      this._messageQueue = [];
      // Batch-Modus automatisch aktivieren für optimale Performance
      this.enableBatching();
      if (this._readyCallback) this._readyCallback();
      this._revealWhenSettled();
    }
    if (data.action === "ping" && data.data && data.data.pingId) {
      const resolve = this._pendingPings[data.data.pingId];
      if (resolve) {
        delete this._pendingPings[data.data.pingId];
        resolve();
      }
      return;
    }
    if (data.action === "screenshotData" && data.data && data.data.screenshotId === this._screenshotId) {
      if (this._screenshotResolve) {
        this._screenshotResolve(data.data);
        this._screenshotResolve = null;
        this._screenshotId = null;
      }
      return;
    }
    if (this._messageCallback) {
      this._messageCallback(data);
    }
    // 4.5.1: unbekannter Objektname (Tippfehler) – im Lab als Hinweis, sonst Konsole
    if (data.action === "unknownObject" && data.data) {
      if (!this._element || event.source !== this._element.contentWindow) return;
      if (typeof window !== "undefined" && window.OAL3D && window.OAL3D.unknownObject) {
        window.OAL3D.unknownObject(data.data.name, data.data.available);
      } else {
        console.warn("[Model3D] Objekt nicht gefunden: " + data.data.name);
      }
      return;
    }
    if (this._objectSelectedCallback && data.action === "objectSelected") {
      this._objectSelectedCallback({ value: data.data.name });
    }
  }

  // Hängt embed=oal an Adressen des 3D-Scene-Editors (andere Adressen bleiben).
  // "local:Name" → "Name", sonst null (4.5.0)
  static _localName(url) {
    if (typeof url !== "string" || url.indexOf("local:") !== 0) return null;
    return url.slice(6);
  }

  // Im Export: Szenen und Offline-Viewer stehen in <script id="oal3d-data">
  static _embeddedData() {
    if (HtmlSvgEdu.Model3D._embeddedCache !== undefined) return HtmlSvgEdu.Model3D._embeddedCache;
    let data = null;
    try {
      const el = typeof document !== "undefined" && document.getElementById("oal3d-data");
      if (el) data = JSON.parse(el.textContent);
    } catch (e) {
      console.warn("[Model3D] Eingebettete 3D-Szenen nicht lesbar:", e.message);
    }
    HtmlSvgEdu.Model3D._embeddedCache = data;
    return data;
  }

  // Im Lab: Editor auf derselben Website im Ansichtsmodus, Szene per postMessage
  static _localViewerUrl() {
    const lang = HtmlSvgEdu.SimpleMP3._lang() === "de" ? "de" : "en";
    const params = "mode=view&embed=oal&inline=1&lang=" + lang;
    if (typeof window !== "undefined" && window.OAL3D && typeof window.OAL3D.editorUrl === "function") {
      return window.OAL3D.editorUrl(params);
    }
    return "https://www.educational-animation.org/3d-scene-editor/index.html?" + params;
  }

  static _base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  // Blanko-Szene (4.5.2): Einstellungen wie die bisherigen leeren Szenen
  // der Website, Kamera wie eine neue Szene im 3D-Editor
  static _blankScene() {
    return {
      name: "Blanko",
      settings: {
        backgroundColor: "#ffffff",
        edgeColor: "#555555",
        edgeOpacity: 1,
        edgeThickness: 0.5,
        glossiness: 35,
        showGrid: false,
        gridSize: 20,
        clickableHighlightColor: "#b9f8cf",
        defaultScale: 1,
        edgeQuality: "ultra",
      },
      camera: { position: [5, 4, 8], target: [0, 0, 0], fov: 50 },
      objects: [],
      poses: [],
    };
  }

  // Aussehen der Szene ändern (4.5.2). Vor dem Laden fließt es in die Szene
  // ein (kein Aufblitzen), danach geht es als Befehl an den Editor.
  setSceneSettings(settings) {
    if (!settings || typeof settings !== "object") return;
    this._sceneSettings = Object.assign(this._sceneSettings || {}, settings);
    this._postMessage({ action: "setSettings", settings });
  }

  // Szene an den Editor im iframe schicken (Antwort auf "needScene")
  async _sendLocalScene() {
    const name = this._localName;
    let pkg = null;
    const embedded = HtmlSvgEdu.Model3D._embeddedData();
    if (this._blank) {
      pkg = { scene: HtmlSvgEdu.Model3D._blankScene(), files: {} };
    } else if (embedded && embedded.scenes && embedded.scenes[name]) {
      const src = embedded.scenes[name];
      const files = {};
      for (const path of Object.keys(src.files || {})) {
        files[path] = HtmlSvgEdu.Model3D._base64ToBytes(src.files[path]);
      }
      pkg = { scene: src.scene, files };
    } else if (typeof window !== "undefined" && window.OAL3D && typeof window.OAL3D.getPackage === "function") {
      try {
        pkg = await window.OAL3D.getPackage(name);
      } catch (e) {
        console.warn("[Model3D] Szene nicht lesbar:", e.message);
      }
    }
    if (!pkg) {
      if (window.logEvalMessage) window.logEvalMessage("[Model3D] 3D-Szene fehlt: " + name, "error");
      pkg = { scene: { name, objects: [], poses: [] }, files: {} };
    }
    if (this._sceneSettings) {
      pkg.scene = Object.assign({}, pkg.scene, {
        settings: Object.assign({}, pkg.scene.settings || {}, this._sceneSettings),
      });
    }
    if (this._element && this._element.contentWindow) {
      this._element.contentWindow.postMessage({ action: "loadPackage", scene: pkg.scene, files: pkg.files }, "*");
    }
  }

  static _embedUrl(url) {
    if (typeof url !== "string" || url.indexOf("3d-scene-editor") === -1) return url;
    if (/[?&]embed=/.test(url)) return url;
    const hash = url.indexOf("#");
    const base = hash === -1 ? url : url.slice(0, hash);
    const rest = hash === -1 ? "" : url.slice(hash);
    return base + (base.indexOf("?") === -1 ? "?" : "&") + "embed=oal" + rest;
  }

  // Hält den Start-Ladekreis der Bühne fest, solange Szenen laden. Gibt die
  // Bühne zurück oder null, wenn der Ladekreis schon weg ist.
  static _holdBoardPreloader(text) {
    let b = null;
    try { b = Board[INSTANCE_KEY]; } catch (e) { b = null; }
    if (!b || typeof b.hidePreloader !== "function") return null;
    const pre = b.preloader;
    const box = pre && pre._container;
    if (!box || box.classList.contains("hiding") || box.style.display === "none") return null;
    if (!b._model3dHold) {
      const original = b.hidePreloader.bind(b);
      const hold = { count: 0, pending: false, original };
      b._model3dHold = hold;
      b.hidePreloader = function () {
        if (hold.count > 0) { hold.pending = true; return; }
        original();
      };
    }
    b._model3dHold.count++;
    if (typeof pre.setText === "function") pre.setText(text);
    return b;
  }

  _releaseBoardPreloader() {
    const b = this._boardHold;
    if (!b) return;
    this._boardHold = null;
    const hold = b._model3dHold;
    if (!hold) return;
    hold.count = Math.max(0, hold.count - 1);
    if (hold.count === 0 && hold.pending) {
      hold.pending = false;
      hold.original();
    }
  }

  // Ladekreis wie beim Start des OAL (gleiche Form und Farben), mit Text.
  _createLoader() {
    if (!document.getElementById("oal-model3d-loader-styles")) {
      const st = document.createElement("style");
      st.id = "oal-model3d-loader-styles";
      st.textContent =
        ".oal-model3d-loader{position:absolute;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;background:#ffffff;pointer-events:none;" +
        "transition:opacity 0.25s ease-out;}" +
        ".oal-model3d-loader .spinner{width:40px;height:40px;border:3px solid rgba(0, 0, 0, 0.1);" +
        "border-top-color:#666666;border-radius:50%;animation:oal-model3d-spin 1s linear infinite;}" +
        ".oal-model3d-loader .loading-text{margin-top:15px;font-family:Arial, sans-serif;" +
        "font-size:14px;color:#666666;text-align:center;padding:0 10px;}" +
        ".oal-model3d-loader .loading-text:empty{display:none;}" +
        "@keyframes oal-model3d-spin{to{transform:rotate(360deg);}}" +
        "@media (prefers-reduced-motion: reduce){.oal-model3d-loader .spinner{animation-duration:3s;}" +
        ".oal-model3d-loader{transition:none;}}";
      document.head.appendChild(st);
    }
    const box = document.createElement("div");
    box.className = "pixi-html-ui oal-model3d-loader";
    box.setAttribute("role", "status");
    const spinner = document.createElement("div");
    spinner.className = "spinner";
    const text = document.createElement("div");
    text.className = "loading-text";
    text.textContent = this._loadingText;
    box.appendChild(spinner);
    box.appendChild(text);
    this._loaderText = text;
    // direkt hinter das iframe, also darüber gezeichnet
    if (this._element && this._element.parentNode) {
      this._element.parentNode.insertBefore(box, this._element.nextSibling);
    }
    this._loader = box;
    this._syncLoader();
  }

  _syncLoader() {
    const box = this._loader;
    if (!box) return;
    box.style.left = this._x + "px";
    box.style.top = this._y + "px";
    box.style.width = this._width + "px";
    box.style.height = this._height + "px";
    box.style.display = this._visible ? "flex" : "none";
  }

  _removeLoader() {
    const box = this._loader;
    if (!box) return;
    this._loader = null;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      if (box.parentNode) box.parentNode.removeChild(box);
      return;
    }
    box.style.opacity = "0";
    setTimeout(() => { if (box.parentNode) box.parentNode.removeChild(box); }, 300);
  }

  setLoadingText(text) {
    this._loadingText = text === undefined || text === null ? "" : String(text);
    if (this._loaderText) this._loaderText.textContent = this._loadingText;
    const pre = this._boardHold && this._boardHold.preloader;
    if (pre && typeof pre.setText === "function") pre.setText(this._loadingText);
  }

  _applyPosition() {
    super._applyPosition();
    this._syncLoader();
  }

  set x(value) {
    super.x = value;
  }

  get x() {
    return this._x;
  }

  set y(value) {
    super.y = value;
  }

  get y() {
    return this._y;
  }

  set visible(value) {
    super.visible = value;
    this._syncLoader();
  }

  get visible() {
    return this._visible;
  }

  // Wartet, bis der Editor alle Startbefehle verarbeitet hat, und blendet
  // die Szene dann weich ein. Zwei Runden: Die erste fängt Befehle aus der
  // Warteschlange und aus onReady, die zweite die der ersten Bilder eines
  // Timers. postMessage ist geordnet – kommt der Ping zurück, ist alles
  // davor verarbeitet; zwei Bilder Pause, damit der Editor neu zeichnet.
  _revealWhenSettled() {
    if (this._revealed) return;
    const zweiBilder = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
    const runde = (fn) => {
      this.flushBatch();
      let fertig = false;
      const weiter = () => { if (!fertig) { fertig = true; zweiBilder(fn); } };
      this.flush().then(weiter);
      setTimeout(weiter, 1500); // Editor antwortet nicht auf Ping → trotzdem zeigen
    };
    runde(() => runde(() => this._reveal()));
  }

  _reveal() {
    if (this._revealed) return;
    this._revealed = true;
    clearTimeout(this._revealTimeout);
    this._removeLoader();
    this._releaseBoardPreloader();
    const el = this._element;
    if (!el) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.style.transition = reduce ? "none" : "opacity 0.25s ease-out";
    el.style.opacity = "1";
  }

  _postMessage(payload) {
    if (this._isReady && this._element && this._element.contentWindow) {
      this._element.contentWindow.postMessage(payload, "*");
    } else {
      this._messageQueue.push(payload);
    }
  }

  captureScreenshot() {
    // Direkter Canvas-Zugriff (same-origin)
    try {
      const win = this._element && this._element.contentWindow;
      const doc = this._element && this._element.contentDocument;
      if (win && doc) {
        const canvas = doc.querySelector("canvas");
        if (canvas) {
          if (win.sceneEditor && win.sceneEditor.sceneManager) {
            const sm = win.sceneEditor.sceneManager;
            sm.renderer.render(sm.scene, sm.camera);
          }
          const canvasLeft = canvas.offsetLeft || 0;
          const canvasTop = canvas.offsetTop || 0;
          const bcrInner = canvas.getBoundingClientRect();
          console.log("[3D-SVG] this._x:", this._x, "this._y:", this._y, "_width:", this._width, "_height:", this._height);
          console.log("[3D-SVG] iframe style.width:", this._element.style.width, "style.height:", this._element.style.height);
          console.log("[3D-SVG] canvas.clientWidth:", canvas.clientWidth, "canvas.clientHeight:", canvas.clientHeight);
          console.log("[3D-SVG] canvas.offsetLeft:", canvas.offsetLeft, "canvas.offsetTop:", canvas.offsetTop);
          console.log("[3D-SVG] getBoundingClientRect (inner):", JSON.stringify(bcrInner));
          console.log("[3D-SVG] canvas.width (physical):", canvas.width, "canvas.height:", canvas.height);
          return Promise.resolve({
            imageData: canvas.toDataURL("image/png"),
            x: this._x + canvasLeft,
            y: this._y + canvasTop,
            width: canvas.clientWidth,
            height: canvas.clientHeight,
          });
        }
      }
    } catch (e) {
      console.warn("[Model3D] Direkter Canvas-Zugriff fehlgeschlagen:", e.message);
    }
    // Fallback: postMessage (cross-origin)
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this._screenshotResolve = null;
        this._screenshotId = null;
        reject(new Error("Screenshot timeout"));
      }, 3000);
      this._screenshotId = Math.random().toString(36).slice(2);
      this._screenshotResolve = (responseData) => {
        clearTimeout(timeoutId);
        const cr = responseData.canvasRect;
        resolve({
          imageData: responseData.imageData,
          x: this._x + (cr ? cr.left : 0),
          y: this._y + (cr ? cr.top : 0),
          width: cr ? cr.width : this._width,
          height: cr ? cr.height : this._height,
        });
      };
      this._postMessage({ action: "requestScreenshot", screenshotId: this._screenshotId });
    });
  }

  set width(value) {
    this._width = value;
    if (this._element) this._element.style.width = value + "px";
    this._syncLoader();
  }

  get width() {
    return this._width;
  }

  set height(value) {
    this._height = value;
    if (this._element) this._element.style.height = value + "px";
    this._syncLoader();
  }

  get height() {
    return this._height;
  }

  setProperty(object, property, value) {
    this._postMessage({ action: "setProperty", object, property, value });
  }

  // Bild (Textur) auf ein Objekt legen (5.1.0): size = Bildbreite in Modelleinheiten, "" entfernt das Bild
  // 5.2.0: mapping "cylinder" = Etikett rundherum, "box" = Würfel, "" = automatisch
  setTexture(object, url, size, mapping) {
    if (size != null && size > 0) this._postMessage({ action: "setProperty", object, property: "textureScale", value: size });
    if (mapping != null) this._postMessage({ action: "setProperty", object, property: "textureMapping", value: String(mapping) });
    this._postMessage({ action: "setProperty", object, property: "texture", value: url || "" });
  }

  // Weich überblenden (5.2.0): objects = Name oder Liste, opacity 0–1, ms Dauer
  fadeTo(objects, opacity, ms = 500) {
    const list = Array.isArray(objects) ? objects.map(String) : [String(objects)];
    const op = Math.max(0, Math.min(1, Number(opacity)));
    if (!isFinite(op)) return;
    this._postMessage({ action: "fadeTo", objects: list, opacity: op, duration: Math.max(0, Number(ms) || 0) });
  }

  // Explosionsansicht (5.4.0): amount 0–1, ms Dauer, dritter Wert Achse ("x"|"y"|"z")
  // oder Liste von Namen, die stehen bleiben, oder { axis, keep }
  setExplode(amount, ms = 0, options) {
    const v = Number(amount);
    if (!isFinite(v)) return;
    const msg = { action: "setExplode", value: Math.max(0, Math.min(2, v)), duration: Math.max(0, Number(ms) || 0) };
    const o = HtmlSvgEdu.Model3D._viewOptions(options);
    if (o.axis !== undefined) msg.axis = o.axis;
    if (o.keep !== undefined) msg.keep = o.keep;
    this._postMessage(msg);
  }

  // Schnittansicht (5.4.0): axis "x"|"y"|"z" ("" = aus), position 0–1, ms Dauer,
  // options { flip, keep } (keep = Namen, die ganz bleiben)
  setSection(axis, position = 0.5, ms = 0, options) {
    const a = String(axis || "").toLowerCase();
    const msg = { action: "setSection", axis: ["x", "y", "z"].includes(a) ? a : "" };
    const p = Number(position);
    if (isFinite(p)) msg.position = Math.max(0, Math.min(1, p));
    msg.duration = Math.max(0, Number(ms) || 0);
    const o = HtmlSvgEdu.Model3D._viewOptions(options);
    if (o.flip !== undefined) msg.flip = !!o.flip;
    if (o.keep !== undefined) msg.keep = o.keep;
    this._postMessage(msg);
  }

  // 3D-Fenster unter die gezeichnete Grafik legen (5.6.0, Wunsch Sebastian 21.12.2026):
  // Die 3D-Szene füllt die Bühne, Plot und andere Grafik liegen darüber.
  // Aufbau im #canvas-container: Ebene "oal-model3d-underlay" (z 0, Hintergrundfarbe
  // des Boards, darin das iframe) · Grafik (SVG bzw. PixiJS-Canvas, z 1, ohne
  // Hintergrund, durchlässig für die Maus außer auf Gezeichnetem) · Komponenten (z 10).
  // Beim nächsten Lauf leert das Board den canvas-container – die Ebene verschwindet mit.
  setBehindGraphics(on = true) {
    this._behind = on !== false;
    this._applyBehind(0);
  }

  _applyBehind(versuch) {
    const el = this._element;
    const cc = document.getElementById("canvas-container");
    const board = Board[INSTANCE_KEY];
    if (!el || !cc || !board) return;
    const over = document.getElementById("pixi-ui-overlay");
    if (!this._behind) {
      if (over && el.parentNode !== over) over.insertBefore(el, over.firstChild);
      return;
    }
    let under = document.getElementById("oal-model3d-underlay");
    if (!under || under.parentNode !== cc) {
      under = document.createElement("div");
      under.id = "oal-model3d-underlay";
      Object.assign(under.style, {
        position: "absolute", left: "0", top: "0", width: board.width + "px", height: board.height + "px",
        zIndex: "0", pointerEvents: "none", transformOrigin: "top left",
        overflow: "hidden",                     // ein breiteres 3D-Fenster endet am Bühnenrand
      });
      cc.insertBefore(under, cc.firstChild);
    }
    if (over) under.style.transform = over.style.transform;
    const farbe = Number(board.backgroundColor);
    under.style.background = isFinite(farbe) ? "#" + (farbe & 0xffffff).toString(16).padStart(6, "0") : "#ffffff";
    if (el.parentNode !== under) under.appendChild(el);
    // SVG: Hintergrund durchsichtig, Maus nur auf Gezeichnetem
    if (board._bgRect && board.svgRoot) {
      board._bgRect.attr({ "fill-opacity": 0 });
      const svg = board.svgRoot.node;
      svg.style.position = "relative";
      svg.style.zIndex = "1";
      svg.style.pointerEvents = "none";
      if (board._mainGroup) board._mainGroup.node.style.pointerEvents = "visiblePainted";
      return;
    }
    // PixiJS: Leinwand durchsichtig; sie ist ein einziges Bild, deshalb ganz durchlässig
    const app = window.app;
    const canvas = app && (app.canvas || app.view);
    if (canvas && app.renderer && board.world) {
      if (app.renderer.background) app.renderer.background.alpha = 0;
      if (board.world.children[0]) board.world.children[0].alpha = 0;
      canvas.style.position = "relative";
      canvas.style.zIndex = "1";
      canvas.style.pointerEvents = "none";
      return;
    }
    // PixiJS startet asynchron: kurz warten
    if (versuch < 100) setTimeout(() => this._applyBehind(versuch + 1), 50);
  }

  // Optionen für setExplode/setSection: Achse als Text, Namen als Liste oder Objekt
  static _viewOptions(options) {
    const out = {};
    if (typeof options === "string") out.axis = options;
    else if (Array.isArray(options)) out.keep = options.map(String);
    else if (options && typeof options === "object") {
      if (options.axis !== undefined) out.axis = String(options.axis);
      if (options.flip !== undefined) out.flip = !!options.flip;
      if (options.keep !== undefined) out.keep = (Array.isArray(options.keep) ? options.keep : [options.keep]).map(String);
    }
    return out;
  }

  setCamera(cameraData) {
    this._postMessage({ action: "setCamera", ...cameraData });
  }

  setMode(mode) {
    this._postMessage({ action: "setMode", mode });
  }

  setBackground(color) {
    this._postMessage({ action: "setBackground", color });
  }

  hideObject(object) {
    this._postMessage({ action: "hideObject", object });
  }

  showObject(object) {
    this._postMessage({ action: "showObject", object });
  }

  selectObject(object) {
    this._postMessage({ action: "selectObject", object });
  }

  deselectAll() {
    this._postMessage({ action: "deselectAll" });
  }

  getSceneInfo() {
    this._postMessage({ action: "getSceneInfo" });
  }

  onReady(callback) {
    this._readyCallback = callback;
  }

  onMessage(callback) {
    this._messageCallback = callback;
  }

  onObjectSelected(callback) {
    this._objectSelectedCallback = callback;
  }

  addMesh(name, options = {}) {
    this._postMessage({ action: "addMesh", name, options });
  }

  addSphere(name, options = {}) {
    this._postMessage({ action: "addPrimitive", type: "sphere", name, options });
  }

  addTriangle(name, options = {}) {
    this._postMessage({ action: "addPrimitive", type: "triangle", name, options });
  }

  addCylinder(name, options = {}) {
    this._postMessage({ action: "addPrimitive", type: "cylinder", name, options });
  }

  removeObject(name) {
    this._postMessage({ action: "removeObject", object: name });
  }

  setPosition(object, x, y, z) {
    const cmd = { action: "setPosition", object, x, y, z };
    if (this._batchQueue) {
      this._batchQueue.push(cmd);
      this._scheduleBatchFlush();
    } else {
      this._postMessage(cmd);
    }
  }

  setRotation(object, x, y, z) {
    const cmd = { action: "setRotation", object, x, y, z };
    if (this._batchQueue) {
      this._batchQueue.push(cmd);
      this._scheduleBatchFlush();
    } else {
      this._postMessage(cmd);
    }
  }

  setScale(object, x, y, z) {
    const cmd = { action: "setScale", object, x, y, z };
    if (this._batchQueue) {
      this._batchQueue.push(cmd);
      this._scheduleBatchFlush();
    } else {
      this._postMessage(cmd);
    }
  }

  /**
   * Aktiviert den Batch-Modus: Nachfolgende setPosition/setRotation/setScale-
   * Aufrufe werden gesammelt und am Ende des aktuellen Frames als ein einziger
   * postMessage-Aufruf verschickt. Das reduziert den Overhead drastisch.
   * Kann auch manuell mit flushBatch() ausgelöst werden.
   */
  enableBatching() {
    if (!this._batchQueue) this._batchQueue = [];
  }

  disableBatching() {
    if (this._batchQueue && this._batchQueue.length) this.flushBatch();
    this._batchQueue = null;
    if (this._batchFlushId) {
      cancelAnimationFrame(this._batchFlushId);
      this._batchFlushId = 0;
    }
  }

  flushBatch() {
    if (!this._batchQueue || !this._batchQueue.length) return;
    this._postMessage({ action: "batch", commands: this._batchQueue });
    this._batchQueue = [];
    if (this._batchFlushId) {
      cancelAnimationFrame(this._batchFlushId);
      this._batchFlushId = 0;
    }
  }

  _scheduleBatchFlush() {
    if (this._batchFlushId) return;
    this._batchFlushId = requestAnimationFrame(() => {
      this._batchFlushId = 0;
      this.flushBatch();
    });
  }

  setVisible(object, visible) {
    this._postMessage({ action: "setProperty", object, property: "visible", value: visible });
  }

  /**
   * Gibt ein Promise zurück, das erfüllt wird, sobald alle zuvor gesendeten
   * Befehle vom 3D-Editor verarbeitet wurden. Nutzt intern einen Ping:
   * postMessage ist geordnet, d.h. wenn der Ping zurückkommt, sind alle
   * vorherigen Nachrichten bereits verarbeitet.
   */
  flush() {
    return new Promise((resolve) => {
      const pingId = "ping_" + Math.random().toString(36).slice(2);
      this._pendingPings[pingId] = resolve;
      this._postMessage({ action: "ping", pingId });
    });
  }

  remove() {
    clearTimeout(this._revealTimeout);
    if (this._loader && this._loader.parentNode) this._loader.parentNode.removeChild(this._loader);
    this._loader = null;
    this._releaseBoardPreloader();
    window.removeEventListener("message", this._boundMessageHandler);
    HtmlSvgEdu.Model3D._instances.delete(this);
    super.remove();
  }
};

// ============================================================================
// HtmlRectangle
// ============================================================================

HtmlSvgEdu.HtmlRectangle = class HtmlRectangle extends HtmlSvgEdu.Component {
  static serializationMap = {
    description: {
      de: "Rechteckiges grafisches Element (HTML/CSS-basiert)",
      en: "Rectangular graphic element (HTML/CSS-based)",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myRectangle = new HtmlRectangle(100, 50, 0xff0000, 0x000000, 2);",
    constructor: {
      width: {
        name: "width",
        info: { en: "Width of the rectangle", de: "Breite des Rechtecks" },
      },
      height: {
        name: "height",
        info: { en: "Height of the rectangle", de: "Höhe des Rechtecks" },
      },
      fillColor: {
        name: "fillColor",
        info: {
          en: "Fill color in hexadecimal format (e.g. 0xff0000)",
          de: "Füllfarbe im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      lineColor: {
        name: "lineColor",
        info: {
          en: "Line color in hexadecimal format",
          de: "Linienfarbe im Hexadezimalformat",
        },
      },
      lineThickness: {
        name: "lineThickness",
        info: {
          en: "Line thickness in pixels",
          de: "Linienstärke in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element in pixels",
          de: "Horizontale Position des Elements in Pixeln",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element in pixels",
          de: "Vertikale Position des Elements in Pixeln",
        },
        example: "y = 200",
      },
      rotation: {
        name: "rotation",
        info: {
          en: "Rotation of the element in degrees",
          de: "Drehung des Elements in Grad",
        },
        example: "rotation = 45",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = true",
      },
    },
    methods: {
      setTooltip: {
        name: "setTooltip",
        info: {
          en: "Shows a short hint when the mouse rests on the element, when it is selected with the Tab key or after a long tap. Optional position: top, bottom, left or right. An empty text removes the hint (<br> or backslash-n for a line break)",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht, wenn es mit der Tab-Taste ausgewählt oder lange angetippt wird. Optionale Position: top, bottom, left oder right. Leerer Text entfernt den Hinweis (<br> oder Backslash-n für Zeilenwechsel)",
        },
        example: 'setTooltip("Startet die Animation")',
      },
      setFillColor: {
        example: "setFillColor(0xff0000)",
        info: {
          en: "Sets the fill color of the rectangle",
          de: "Setzt die Füllfarbe des Rechtecks",
        },
      },
      setLineColor: {
        example: "setLineColor(0x000000)",
        info: {
          en: "Sets the line color of the rectangle",
          de: "Setzt die Linienfarbe des Rechtecks",
        },
      },
      setLineThickness: {
        example: "setLineThickness(2)",
        info: {
          en: "Sets the line thickness",
          de: "Setzt die Linienstärke",
        },
      },
      setBorder: {
        example: "setBorder(0xff0000, 2)",
        info: {
          en: "Sets a border (color in hexadecimal format, thickness in pixels)",
          de: "Setzt einen Rahmen (Farbe im Hexadezimalformat, Dicke in Pixeln)",
        },
      },
      setWidth: {
        example: "setWidth(200)",
        info: {
          en: "Sets the width of the rectangle",
          de: "Setzt die Breite des Rechtecks",
        },
      },
      setHeight: {
        example: "setHeight(100)",
        info: {
          en: "Sets the height of the rectangle",
          de: "Setzt die Höhe des Rechtecks",
        },
      },
      setCornerRadius: {
        example: "setCornerRadius(10)",
        info: {
          en: "Sets the corner radius for rounded rectangles",
          de: "Setzt den Eckenradius für abgerundete Rechtecke",
        },
      },
      setRoundedCorners: {
        example: "setRoundedCorners(10, true, true, false, false)",
        info: {
          en: "Sets rounded corners with radius. Optional: specify which corners (topLeft, topRight, bottomRight, bottomLeft)",
          de: "Setzt abgerundete Ecken mit Radius. Optional: einzelne Ecken angeben (obenLinks, obenRechts, untenRechts, untenLinks)",
        },
      },
      setTransformationPoint: {
        example: "setTransformationPoint(0, 0)",
        info: {
          en: "Sets the anchor point for positioning (x, y in pixels relative to the element)",
          de: "Setzt den Ankerpunkt für die Positionierung (x, y in Pixeln relativ zum Element)",
        },
      },
      setRotationPoint: {
        example: "setRotationPoint(0, 0)",
        info: {
          en: "Sets the rotation pivot point (x, y in pixels relative to the element’s origin)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setGradient: {
        example:
          'setGradient("linear", [{offset:0,color:"#fff"},{offset:1,color:"#000"}])',
        info: {
          en: "Creates a linear or radial colour gradient. Parameters: type (linear or radial), a list of colour stops, each with offset (0 to 1) and color (#hex), optional angle in degrees for linear gradients",
          de: "Erstellt einen linearen oder radialen Farbverlauf. Parameter: Typ (linear oder radial), eine Liste von Farbstopps mit offset (0 bis 1) und color (#hex), optional der Winkel in Grad für lineare Verläufe",
        },
      },
      setScale: {
        example: "setScale(1.5, 1.5)",
        info: {
          en: "Scales the element (scaleX, scaleY). Use equal values for proportional scaling (1.0 = original size). Strokes are not scaled by default. Pass true as last parameter to scale strokes too.",
          de: "Skaliert das Element (scaleX, scaleY). Gleiche Werte für proportionale Skalierung verwenden (1.0 = Originalgröße). Konturen werden standardmäßig nicht mitskaliert. Übergebe true als letzten Parameter, um Konturen mitzuskalieren.",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hallo World"); }',
        info: {
          en: "Defines a function to execute when the element is clicked.",
          de: "Legt fest, welche Funktion beim Klick auf das Element ausgeführt wird.",
        },
      },
      onMouseDown: {
        example:
          'onMouseDown(handleMouseDown); \n\nfunction handleMouseDown() { console.log("Mouse button pressed"); }',
        info: {
          en: "Defines a function to execute when the mouse button is pressed down on the element.",
          de: "Legt fest, welche Funktion beim Drücken der Maustaste auf dem Element ausgeführt wird.",
        },
      },
      onMouseUp: {
        example:
          'onMouseUp(handleMouseUp); \n\nfunction handleMouseUp() { console.log("Mouse button released"); }',
        info: {
          en: "Defines a function to execute when the mouse button is released on the element.",
          de: "Legt fest, welche Funktion beim Loslassen der Maustaste auf dem Element ausgeführt wird.",
        },
      },
      onMouseOver: {
        example:
          'onMouseOver(handleMouseOver); \n\nfunction handleMouseOver() { console.log("Mouse entered element"); }',
        info: {
          en: "Defines a function to execute when the mouse cursor enters the element.",
          de: "Legt fest, welche Funktion beim Überfahren des Elements mit der Maus ausgeführt wird.",
        },
      },
      onMouseOut: {
        example:
          'onMouseOut(handleMouseOut); \n\nfunction handleMouseOut() { console.log("Mouse left element"); }',
        info: {
          en: "Defines a function to execute when the mouse cursor leaves the element.",
          de: "Legt fest, welche Funktion beim Verlassen des Elements mit der Maus ausgeführt wird.",
        },
      },
      setDragging: {
        example: "setDragging(0, 0, 1280, 720)",
        info: {
          en: "Enables dragging within the specified bounds (x1, y1, x2, y2 in pixels)",
          de: "Ermöglicht das Ziehen innerhalb der angegebenen Grenzen (x1, y1, x2, y2 in Pixeln)",
        },
      },
      onDragStart: {
        example:
          'onDragStart(handleDragStart); \n\nfunction handleDragStart() { console.log("Started dragging element"); }',
        info: {
          en: "Sets a callback function that is executed when dragging starts",
          de: "Setzt eine Callback-Funktion, die beim Start des Ziehens ausgeführt wird",
        },
      },
      onDrag: {
        example:
          'onDrag(handleDrag); \n\nfunction handleDrag() { console.log("Element is being dragged"); }',
        info: {
          en: "Sets a callback function that is executed while the element is being dragged",
          de: "Setzt eine Callback-Funktion, die während des Ziehens des Elements ausgeführt wird",
        },
      },
      onDragEnd: {
        example:
          'onDragEnd(handleDragEnd); \n\nfunction handleDragEnd() { console.log("Stopped dragging element"); }',
        info: {
          en: "Sets a callback function that is executed when dragging ends",
          de: "Setzt eine Callback-Funktion, die beim Ende des Ziehens ausgeführt wird",
        },
      },
    },
  };

  constructor(
    width = 100,
    height = 50,
    fillColor = null,
    lineColor = null,
    lineThickness = 0,
  ) {
    super();
    this._width = width;
    this._height = height;
    this._fillColor = fillColor;
    this._lineColor = lineColor;
    this._lineThickness = lineThickness;
    this._cornerRadius = 0;
    this._roundedCorners = {
      topLeft: true,
      topRight: true,
      bottomRight: true,
      bottomLeft: true,
    };
    this._gradientType = null;
    this._gradientStops = null;
    this._gradientAngle = 0;
    this._alpha = 1.0;
    this._scaleX = 1;
    this._scaleY = 1;
    this._scaleStrokes = false;
    this._rotationDegrees = 0;
    this._pivotX = 0;
    this._pivotY = 0;
    this._rotationPivotX = 0;
    this._rotationPivotY = 0;

    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;

    this._draggable = false;
    this._dragConstraints = null;
    this._isDragging = false;
    this._dragData = null;
    this._dragStartCallback = null;
    this._dragCallback = null;
    this._dragEndCallback = null;
    this._boundDragMove = null;
    this._boundDragEnd = null;

    this._createElement("div");
    this._element.style.boxSizing = "border-box";
    this._element.style.pointerEvents = "auto";
    this._draw();
  }

  // ---------- Internal rendering ----------

  _draw() {
    if (!this._element) return;
    const el = this._element;

    el.style.width = this._width + "px";
    el.style.height = this._height + "px";

    // Fill / Gradient
    if (this._gradientStops) {
      el.style.background = this._buildCssGradient();
    } else if (this._fillColor !== null && this._fillColor !== undefined) {
      el.style.background = this._hexToCSS(this._fillColor);
    } else {
      el.style.background = "none";
    }

    // Border
    if (this._lineColor !== null && this._lineThickness > 0) {
      const effectiveWidth = this._scaleStrokes
        ? this._lineThickness
        : this._lineThickness;
      el.style.border =
        effectiveWidth + "px solid " + this._hexToCSS(this._lineColor);
    } else {
      el.style.border = "none";
    }

    // Corner radius
    this._applyCornerRadius();

    // Alpha
    el.style.opacity = this._alpha;

    // Transform
    this._updateTransform();
  }

  _buildCssGradient() {
    if (!this._gradientStops) return "none";
    const stops = this._gradientStops
      .map((s) => s.color + " " + (s.offset * 100) + "%")
      .join(", ");
    if (this._gradientType === "radial") {
      return "radial-gradient(circle, " + stops + ")";
    }
    const angle = (this._gradientAngle || 0) + 90;
    return "linear-gradient(" + angle + "deg, " + stops + ")";
  }

  _applyCornerRadius() {
    if (!this._element) return;
    if (this._cornerRadius <= 0) {
      this._element.style.borderRadius = "0";
      return;
    }
    const r = this._cornerRadius + "px";
    const tl = this._roundedCorners.topLeft ? r : "0";
    const tr = this._roundedCorners.topRight ? r : "0";
    const br = this._roundedCorners.bottomRight ? r : "0";
    const bl = this._roundedCorners.bottomLeft ? r : "0";
    this._element.style.borderRadius = tl + " " + tr + " " + br + " " + bl;
  }

  _updateTransform() {
    if (!this._element) return;

    const scaledPivotX = this._rotationPivotX * this._scaleX;
    const scaledPivotY = this._rotationPivotY * this._scaleY;

    this._element.style.transformOrigin =
      this._rotationPivotX + "px " + this._rotationPivotY + "px";

    let transform = "";
    if (this._scaleX !== 1 || this._scaleY !== 1) {
      transform += "scale(" + this._scaleX + ", " + this._scaleY + ") ";
    }
    if (this._rotationDegrees !== 0) {
      transform += "rotate(" + this._rotationDegrees + "deg) ";
    }
    this._element.style.transform = transform || "none";

    // Non-scaling strokes
    if (!this._scaleStrokes && this._lineColor !== null && this._lineThickness > 0) {
      const avgScale = (Math.abs(this._scaleX) + Math.abs(this._scaleY)) / 2;
      if (avgScale !== 0) {
        const effectiveWidth = this._lineThickness / avgScale;
        this._element.style.borderWidth = effectiveWidth + "px";
      }
    }
  }

  _applyPosition() {
    if (!this._element) return;
    this._element.style.position = "absolute";
    this._element.style.left = (this._x - this._pivotX) + "px";
    this._element.style.top = (this._y - this._pivotY) + "px";
  }

  // ---------- Position (override setters to include pivot) ----------

  set x(value) {
    this._x = value;
    this._applyPosition();
  }

  get x() {
    return this._x;
  }

  set y(value) {
    this._y = value;
    this._applyPosition();
  }

  get y() {
    return this._y;
  }

  // ---------- Rotation ----------

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    this._updateTransform();
  }

  get rotation() {
    return this._rotationDegrees;
  }

  // ---------- Dimensions ----------

  setWidth(w) {
    this._width = w;
    this._draw();
    return this;
  }

  setHeight(h) {
    this._height = h;
    this._draw();
    return this;
  }

  getWidth() {
    return this._width;
  }

  getHeight() {
    return this._height;
  }

  set width(value) {
    this._width = value;
    this._draw();
  }

  get width() {
    return this._width;
  }

  set height(value) {
    this._height = value;
    this._draw();
  }

  get height() {
    return this._height;
  }

  // ---------- Colors ----------

  setFillColor(color) {
    this._fillColor = color;
    this._gradientStops = null;
    this._gradientType = null;
    if (this._element) {
      if (color !== null && color !== undefined) {
        this._element.style.background = this._hexToCSS(color);
      } else {
        this._element.style.background = "none";
      }
    }
    return this;
  }

  setLineColor(color) {
    this._lineColor = color;
    this._draw();
    return this;
  }

  setLineThickness(thickness) {
    this._lineThickness = thickness;
    this._draw();
    return this;
  }

  setBorder(borderColor, borderLine) {
    this._lineColor = borderColor;
    this._lineThickness = borderLine;
    this._draw();
    return this;
  }

  // ---------- Corners ----------

  setCornerRadius(r) {
    this._cornerRadius = r;
    this._applyCornerRadius();
    return this;
  }

  setRoundedCorners(
    radius,
    topLeft = true,
    topRight = true,
    bottomRight = true,
    bottomLeft = true,
  ) {
    this._cornerRadius = radius;
    this._roundedCorners = {
      topLeft: topLeft,
      topRight: topRight,
      bottomRight: bottomRight,
      bottomLeft: bottomLeft,
    };
    this._applyCornerRadius();
    return this;
  }

  // ---------- Gradient ----------

  setGradient(
    type = "linear",
    colorStops = [
      { offset: 0, color: "#fff" },
      { offset: 1, color: "#000" },
    ],
    angle = 0,
  ) {
    this._gradientType = type;
    this._gradientStops = colorStops;
    this._gradientAngle = angle;
    if (this._element) {
      this._element.style.background = this._buildCssGradient();
    }
    return this;
  }

  // ---------- Alpha ----------

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    if (this._element) {
      this._element.style.opacity = this._alpha;
    }
    return this;
  }

  // ---------- Scale ----------

  setScale(scaleX, scaleY, scaleStrokes = false) {
    this._scaleX = scaleX;
    this._scaleY = scaleY !== undefined ? scaleY : scaleX;
    this._scaleStrokes = scaleStrokes;
    this._updateTransform();
    return this;
  }

  // ---------- Transformation points ----------

  setTransformationPoint(offsetX = 0, offsetY = 0) {
    this._pivotX = offsetX;
    this._pivotY = offsetY;
    this._applyPosition();
    return this;
  }

  setRotationPoint(offsetX = 0, offsetY = 0) {
    this._rotationPivotX = offsetX;
    this._rotationPivotY = offsetY;
    this._updateTransform();
    return this;
  }

  // ---------- Events ----------

  onClick(handler) {
    if (typeof handler !== "function") {
      console.error("onClick erwartet eine Funktion als Parameter");
      return this;
    }
    if (this._clickHandler) {
      this._element.removeEventListener("click", this._clickHandler);
    }
    this._clickHandler = (e) => {
      if (!this._isDragging) handler(e);
    };
    this._element.style.cursor = "pointer";
    this._element.addEventListener("click", this._clickHandler);
    return this;
  }

  onMouseDown(handler) {
    if (typeof handler !== "function") return this;
    if (this._mouseDownHandler) {
      this._element.removeEventListener("mousedown", this._mouseDownHandler);
      this._element.removeEventListener("touchstart", this._mouseDownHandler);
    }
    this._mouseDownHandler = handler;
    this._element.addEventListener("mousedown", handler);
    this._element.addEventListener("touchstart", handler);
    return this;
  }

  onMouseUp(handler) {
    if (typeof handler !== "function") return this;
    if (this._mouseUpHandler) {
      this._element.removeEventListener("mouseup", this._mouseUpHandler);
      this._element.removeEventListener("touchend", this._mouseUpHandler);
    }
    this._mouseUpHandler = handler;
    this._element.addEventListener("mouseup", handler);
    this._element.addEventListener("touchend", handler);
    return this;
  }

  onMouseOver(handler) {
    if (typeof handler !== "function") return this;
    if (this._mouseOverHandler) {
      this._element.removeEventListener("mouseover", this._mouseOverHandler);
    }
    this._mouseOverHandler = handler;
    this._element.addEventListener("mouseover", handler);
    return this;
  }

  onMouseOut(handler) {
    if (typeof handler !== "function") return this;
    if (this._mouseOutHandler) {
      this._element.removeEventListener("mouseout", this._mouseOutHandler);
    }
    this._mouseOutHandler = handler;
    this._element.addEventListener("mouseout", handler);
    return this;
  }

  // ---------- Drag & Drop ----------

  setDragging(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    this._dragConstraints = { minX, maxX, minY, maxY };
    this._draggable = true;
    this._setupDrag();
    return this;
  }

  _setupDrag() {
    if (!this._element) return;

    const onDragStart = (e) => {
      e.preventDefault();
      this._isDragging = true;

      const pt = this._getPointerPos(e);
      this._dragData = {
        startMouseX: pt.x,
        startMouseY: pt.y,
        startElemX: this._x,
        startElemY: this._y,
      };

      if (this._dragStartCallback) this._dragStartCallback(this);

      this._boundDragMove = (ev) => {
        if (!this._isDragging) return;
        ev.preventDefault();
        const p = this._getPointerPos(ev);
        let newX = this._dragData.startElemX + (p.x - this._dragData.startMouseX);
        let newY = this._dragData.startElemY + (p.y - this._dragData.startMouseY);

        if (this._dragConstraints) {
          newX = Math.max(
            this._dragConstraints.minX,
            Math.min(this._dragConstraints.maxX, newX),
          );
          newY = Math.max(
            this._dragConstraints.minY,
            Math.min(this._dragConstraints.maxY, newY),
          );
        }

        this.x = newX;
        this.y = newY;

        if (this._dragCallback) this._dragCallback(this);
      };

      this._boundDragEnd = () => {
        this._isDragging = false;
        document.removeEventListener("mousemove", this._boundDragMove);
        document.removeEventListener("mouseup", this._boundDragEnd);
        document.removeEventListener("touchmove", this._boundDragMove);
        document.removeEventListener("touchend", this._boundDragEnd);
        if (this._dragEndCallback) this._dragEndCallback(this);
      };

      document.addEventListener("mousemove", this._boundDragMove);
      document.addEventListener("mouseup", this._boundDragEnd);
      document.addEventListener("touchmove", this._boundDragMove, {
        passive: false,
      });
      document.addEventListener("touchend", this._boundDragEnd);
    };

    this._element.addEventListener("mousedown", onDragStart);
    this._element.addEventListener("touchstart", onDragStart, {
      passive: false,
    });
  }

  _getPointerPos(e) {
    const container = document.getElementById("pixi-ui-overlay");
    const rect = container
      ? container.getBoundingClientRect()
      : { left: 0, top: 0 };
    const scaleMatch = container
      ? container.style.transform.match(/scale\(([\d.]+)\)/)
      : null;
    const scale = scaleMatch ? parseFloat(scaleMatch[1]) : 1;
    if (e.touches && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) / scale,
        y: (e.touches[0].clientY - rect.top) / scale,
      };
    }
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  }

  onDragStart(handler) {
    this._dragStartCallback = handler;
    return this;
  }

  onDrag(handler) {
    this._dragCallback = handler;
    return this;
  }

  onDragEnd(handler) {
    this._dragEndCallback = handler;
    return this;
  }

  // ---------- Serialization ----------

  getSerializableMethods() {
    const methods = {};
    if (this._gradientStops && this._gradientType) {
      methods.setGradient =
        'setGradient("' +
        this._gradientType +
        '", ' +
        JSON.stringify(this._gradientStops) +
        ", " +
        (this._gradientAngle || 0) +
        ")";
    }
    if (this._alpha !== 1) {
      methods.setAlpha = "setAlpha(" + this._alpha + ")";
    }
    if (this._cornerRadius !== 0) {
      const allCorners =
        this._roundedCorners.topLeft &&
        this._roundedCorners.topRight &&
        this._roundedCorners.bottomRight &&
        this._roundedCorners.bottomLeft;

      if (allCorners) {
        methods.setCornerRadius =
          "setCornerRadius(" + this._cornerRadius + ")";
      } else {
        methods.setRoundedCorners =
          "setRoundedCorners(" +
          this._cornerRadius +
          ", " +
          this._roundedCorners.topLeft +
          ", " +
          this._roundedCorners.topRight +
          ", " +
          this._roundedCorners.bottomRight +
          ", " +
          this._roundedCorners.bottomLeft +
          ")";
      }
    }
    return methods;
  }

  // ---------- Destroy ----------

  destroy() {
    if (this._boundDragMove) {
      document.removeEventListener("mousemove", this._boundDragMove);
    }
    if (this._boundDragEnd) {
      document.removeEventListener("mouseup", this._boundDragEnd);
      document.removeEventListener("touchmove", this._boundDragMove);
      document.removeEventListener("touchend", this._boundDragEnd);
    }
    this.remove();
  }
};

// ============================================================================
// SimpleMP3 – Ton (MP3) als Objekt, seit 3.21.0 (E-012)
// ----------------------------------------------------------------------------
// Unsichtbar, darum hier bei den Komponenten und nicht in SvgJSEdu/PixiJSEdu:
// funktioniert mit beiden Renderern gleich. Die MP3 steht wie bei SimplePNG
// als Base64 im Code (grünes i → MP3-Datei auswählen) – Exporte brauchen
// keine Zusatzdatei. Browser spielen Ton erst nach dem ersten Klick oder
// Tastendruck auf der Seite (Autoplay-Regel); play() meldet das im Editor.
// ============================================================================

HtmlSvgEdu.SimpleMP3 = class SimpleMP3 extends HtmlSvgEdu.Component {
  static _instances = new Set();
  // Ab dieser Größe (KB) gibt es im Editor einen Hinweis.
  static LARGE_FILE_KB = 300;

  static serializationMap = {
    description: {
      de: "Ton (MP3) als Objekt: Geräusche und kurze Klänge für Animationen und Spiele",
      en: "Sound (MP3) as object: noises and short sounds for animations and games",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let mySound = new SimpleMP3("data:audio/mpeg;base64,...");',
    constructor: {
      mp3Content: {
        name: "mp3Content",
        info: {
          en: "Source of the MP3 sound (Base64 or URL). Easiest: click the green i and select an MP3 file",
          de: "Quelle des MP3-Tons (Base64 oder URL). Am einfachsten: grünes i anklicken und eine MP3-Datei auswählen",
        },
      },
    },
    setter: {
      volume: {
        name: "volume",
        info: {
          en: "Volume from 0 (silent) to 1 (full)",
          de: "Lautstärke von 0 (stumm) bis 1 (voll)",
        },
        example: "volume = 0.5",
      },
      loop: {
        name: "loop",
        info: {
          en: "Repeat the sound endlessly (true/false)",
          de: "Ton endlos wiederholen (true/false)",
        },
        example: "loop = true",
      },
      muted: {
        name: "muted",
        info: {
          en: "Mute the sound (true/false); the sound keeps running silently",
          de: "Ton stummschalten (true/false); der Ton läuft lautlos weiter",
        },
        example: "muted = true",
      },
      playbackRate: {
        name: "playbackRate",
        info: {
          en: "Playback speed (1 = normal, 2 = double speed and higher pitch, 0.5 = half speed and lower pitch)",
          de: "Abspielgeschwindigkeit (1 = normal, 2 = doppelt so schnell und höher, 0.5 = halb so schnell und tiefer)",
        },
        example: "playbackRate = 1.5",
      },
      currentTime: {
        name: "currentTime",
        info: {
          en: "Current position in the sound in seconds",
          de: "Aktuelle Stelle im Ton in Sekunden",
        },
        example: "currentTime = 0",
      },
    },
    methods: {
      play: {
        name: "play",
        example: "play()",
        info: {
          en: "Plays the sound; after pause() it continues where it stopped. Browsers only play sound after the first click or key press on the page",
          de: "Spielt den Ton ab; nach pause() geht es an derselben Stelle weiter. Browser spielen Ton erst nach dem ersten Klick oder Tastendruck auf der Seite",
        },
      },
      restart: {
        name: "restart",
        example: "restart()",
        info: {
          en: "Plays the sound from the beginning, even if it is still playing. Good for game sounds",
          de: "Spielt den Ton von vorn, auch wenn er gerade läuft. Gut für Spielgeräusche",
        },
      },
      pause: {
        name: "pause",
        example: "pause()",
        info: {
          en: "Pauses the sound at the current position",
          de: "Hält den Ton an der aktuellen Stelle an",
        },
      },
      stop: {
        name: "stop",
        example: "stop()",
        info: {
          en: "Stops the sound and goes back to the beginning",
          de: "Beendet den Ton und springt an den Anfang zurück",
        },
      },
      onEnded: {
        name: "onEnded",
        example:
          'onEnded(soundEnded); \n\nfunction soundEnded() { console.log("Fertig"); }',
        info: {
          en: "Defines a function to execute when the sound has ended (not with loop = true)",
          de: "Legt fest, welche Funktion ausgeführt wird, wenn der Ton zu Ende ist (nicht bei loop = true)",
        },
      },
      isPlaying: {
        name: "isPlaying",
        example: "isPlaying()",
        info: {
          en: "Returns true while the sound is playing",
          de: "Gibt true zurück, solange der Ton läuft",
        },
      },
      getDuration: {
        name: "getDuration",
        example: "getDuration()",
        info: {
          en: "Returns the length of the sound in seconds (0 while it is still loading)",
          de: "Gibt die Länge des Tons in Sekunden zurück (0, solange er noch lädt)",
        },
      },
    },
  };

  constructor(mp3Content = "") {
    super();
    this._src = typeof mp3Content === "string" ? mp3Content.trim() : "";
    this._volume = 1;
    this._loop = false;
    this._muted = false;
    this._playbackRate = 1;
    this._endedCallback = null;
    this._released = false;
    this._audio = null;
    this._noSourceHintShown = false;
    // Tab des Editors, in dem der Code lief – beim Schließen dieses Tabs
    // endet der Ton (closeTab → SimpleMP3.destroyForTab). In Exporten null.
    this._tabName = SimpleMP3._activeTabName();

    if (this._src && typeof Audio !== "undefined") {
      this._audio = new Audio();
      this._audio.preload = "auto";
      // Bei playbackRate ≠ 1 soll sich die Tonhöhe mit ändern (Dopplereffekt,
      // Motor dreht hoch) – darum preservesPitch aus.
      this._setPreservesPitch(false);
      this._audio.addEventListener("ended", () => {
        if (typeof this._endedCallback === "function") {
          try {
            this._endedCallback();
          } catch (e) {
            console.error(e);
          }
        }
      });
      this._audio.addEventListener("error", () => {
        if (this._released) return;
        SimpleMP3._hint(
          "SimpleMP3: Die Tondatei konnte nicht geladen werden. Bitte über das grüne i eine MP3-Datei auswählen.",
          "SimpleMP3: The sound file could not be loaded. Please select an MP3 file via the green i.",
          "error",
        );
      });
      this._audio.src = this._src;
      this._checkSize();
    }

    SimpleMP3._instances.add(this);
    this._registerWithBoard();
  }

  // ---------- intern ----------

  static _lang() {
    try {
      if (
        typeof window !== "undefined" &&
        window.i18n &&
        typeof window.i18n.getCurrentLanguage === "function"
      ) {
        return window.i18n.getCurrentLanguage() === "de" ? "de" : "en";
      }
    } catch (e) {
      // ignorieren
    }
    const htmlLang =
      typeof document !== "undefined" && document.documentElement
        ? document.documentElement.lang || ""
        : "";
    return htmlLang.toLowerCase().startsWith("de") ? "de" : "en";
  }

  // Hinweise erscheinen nur im Editor (Meldungsfenster), nicht in Exporten.
  static _hint(de, en, type = "info") {
    if (
      typeof window !== "undefined" &&
      typeof window.logEvalMessage === "function"
    ) {
      window.logEvalMessage(SimpleMP3._lang() === "de" ? de : en, type);
    }
  }

  static stopAll() {
    SimpleMP3._instances.forEach((sound) => sound.stop());
  }

  static _activeTabName() {
    try {
      if (typeof document === "undefined" || !document.querySelector) {
        return null;
      }
      const activeTab = document.querySelector(".tab.active");
      return activeTab ? activeTab.getAttribute("data-tab") : null;
    } catch (e) {
      return null;
    }
  }

  // Beendet und entfernt alle Töne, die im angegebenen Editor-Tab gestartet
  // wurden (Aufruf aus closeTab in TabFunctions.js).
  static destroyForTab(tabName) {
    [...SimpleMP3._instances].forEach((sound) => {
      if (sound._tabName === tabName) sound.destroy();
    });
  }

  _registerWithBoard() {
    try {
      if (
        typeof Board !== "undefined" &&
        typeof INSTANCE_KEY !== "undefined" &&
        Board[INSTANCE_KEY] &&
        typeof Board[INSTANCE_KEY].addChild === "function"
      ) {
        // Damit beim erneuten Ausführen (Board.destroy) der Ton endet
        Board[INSTANCE_KEY].addChild(this);
      }
    } catch (e) {
      // ohne Board läuft der Ton trotzdem
    }
  }

  _setPreservesPitch(value) {
    if (!this._audio) return;
    this._audio.preservesPitch = value;
    this._audio.mozPreservesPitch = value;
    this._audio.webkitPreservesPitch = value;
  }

  _checkSize() {
    if (!this._src.startsWith("data:")) return;
    const commaPos = this._src.indexOf(",");
    const base64Length = commaPos >= 0 ? this._src.length - commaPos - 1 : 0;
    const sizeKB = Math.round((base64Length * 0.75) / 1024);
    if (sizeKB > SimpleMP3.LARGE_FILE_KB) {
      SimpleMP3._hint(
        "SimpleMP3: Die MP3 ist " +
          sizeKB +
          " KB groß. Kurze Geräusche (unter " +
          SimpleMP3.LARGE_FILE_KB +
          " KB) laden schneller – lange Musik macht den Code und den Export groß.",
        "SimpleMP3: The MP3 is " +
          sizeKB +
          " KB. Short sounds (under " +
          SimpleMP3.LARGE_FILE_KB +
          " KB) load faster – long music makes the code and the export large.",
        "info",
      );
    }
  }

  _canPlay() {
    if (this._released) return false;
    if (!this._audio) {
      if (!this._noSourceHintShown) {
        this._noSourceHintShown = true;
        SimpleMP3._hint(
          "SimpleMP3: Noch kein Ton ausgewählt. Klicken Sie auf das grüne i vor der Zeile mit new SimpleMP3 und wählen Sie eine MP3-Datei.",
          "SimpleMP3: No sound selected yet. Click the green i in front of the line with new SimpleMP3 and select an MP3 file.",
          "info",
        );
      }
      return false;
    }
    return true;
  }

  _startPlayback() {
    const result = this._audio.play();
    if (result && typeof result.catch === "function") {
      result.catch((error) => {
        if (this._released) return;
        if (error && error.name === "NotAllowedError") {
          if (!SimpleMP3._autoplayHintShown) {
            SimpleMP3._autoplayHintShown = true;
            SimpleMP3._hint(
              "SimpleMP3: Der Browser spielt Ton erst nach einem Klick oder Tastendruck auf der Seite. Tipp: Ton über einen Button starten (onClick).",
              "SimpleMP3: The browser only plays sound after a click or key press on the page. Tip: start the sound with a button (onClick).",
              "info",
            );
          }
        } else if (error && error.name !== "AbortError") {
          console.warn("SimpleMP3:", error);
        }
      });
    }
    return this;
  }

  // ---------- Abspielen ----------

  play() {
    if (!this._canPlay()) return this;
    if (this._audio.ended) this._audio.currentTime = 0;
    return this._startPlayback();
  }

  restart() {
    if (!this._canPlay()) return this;
    try {
      this._audio.currentTime = 0;
    } catch (e) {
      // noch nicht geladen – startet ohnehin am Anfang
    }
    return this._startPlayback();
  }

  pause() {
    if (this._audio) this._audio.pause();
    return this;
  }

  stop() {
    if (this._audio) {
      this._audio.pause();
      try {
        this._audio.currentTime = 0;
      } catch (e) {
        // ignorieren
      }
    }
    return this;
  }

  isPlaying() {
    return !!(this._audio && !this._audio.paused && !this._audio.ended);
  }

  getDuration() {
    if (!this._audio) return 0;
    const d = this._audio.duration;
    return isFinite(d) ? d : 0;
  }

  onEnded(callback) {
    this._endedCallback = callback;
    return this;
  }

  // ---------- Eigenschaften ----------

  set volume(value) {
    const v = Number(value);
    this._volume = isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    if (this._audio) this._audio.volume = this._volume;
  }
  get volume() {
    return this._volume;
  }

  set loop(value) {
    this._loop = !!value;
    if (this._audio) this._audio.loop = this._loop;
  }
  get loop() {
    return this._loop;
  }

  set muted(value) {
    this._muted = !!value;
    if (this._audio) this._audio.muted = this._muted;
  }
  get muted() {
    return this._muted;
  }

  set playbackRate(value) {
    const r = Number(value);
    // Browser erlauben etwa 0.0625 bis 16; sinnvoll und überall sicher: 0.25 bis 4
    this._playbackRate = isFinite(r) && r > 0 ? Math.max(0.25, Math.min(4, r)) : 1;
    if (this._audio) this._audio.playbackRate = this._playbackRate;
  }
  get playbackRate() {
    return this._playbackRate;
  }

  set currentTime(value) {
    const t = Number(value);
    if (!this._audio || !isFinite(t)) return;
    try {
      this._audio.currentTime = Math.max(0, t);
    } catch (e) {
      // noch nicht geladen
    }
  }
  get currentTime() {
    return this._audio ? this._audio.currentTime : 0;
  }

  // Ton hat keine Fläche – visible schaltet ihn stumm bzw. wieder hörbar
  set visible(value) {
    this._visible = !!value;
    if (this._audio) this._audio.muted = this._muted || !this._visible;
  }
  get visible() {
    return this._visible;
  }

  // ---------- Aufräumen ----------

  remove() {
    this.destroy();
  }

  destroy() {
    if (this._released) return;
    this._released = true;
    if (this._audio) {
      try {
        this._audio.pause();
        this._audio.removeAttribute("src");
        this._audio.load();
      } catch (e) {
        // ignorieren
      }
      this._audio = null;
    }
    SimpleMP3._instances.delete(this);
  }
};

// ============================================================================
// Calc – Hilfsfunktionen für Zahlen und Farben (3.27.0)
// Statische Klasse: Calc.format(…), Calc.clamp(…) … – kein "new".
// ============================================================================

HtmlSvgEdu.Calc = class Calc {
  static serializationMap = {
    description: {
      de: "Hilfsfunktionen für Zahlen und Farben: Zahlen mit Dezimalkomma ausgeben, Werte begrenzen, umrechnen und mischen. Aufruf ohne new, zum Beispiel Calc.format(3.14159, 2)",
      en: "Helper functions for numbers and colours: format numbers with the right decimal separator, limit, convert and blend values. Call without new, for example Calc.format(3.14159, 2)",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let text = Calc.format(9.81, 2, "m/s²");',
    constructor: {},
    methods: {
      format: {
        info: {
          en: "Returns a number as text with the given number of decimal places and an optional unit. German animations get a decimal comma, English ones a decimal point. Negative numbers get a real minus sign, between number and unit there is a non-breaking space (not for ° and, in English, not for %)",
          de: "Gibt eine Zahl als Text mit der angegebenen Zahl an Nachkommastellen und optionaler Einheit zurück. Deutsche Animationen erhalten ein Dezimalkomma, englische einen Dezimalpunkt. Negative Zahlen erhalten ein echtes Minuszeichen, zwischen Zahl und Einheit steht ein geschütztes Leerzeichen (nicht bei ° und im Englischen nicht bei %)",
        },
        example: 'Calc.format(3.14159, 2, "m")',
      },
      setLanguage: {
        info: {
          en: "Sets the language for Calc.format: de (decimal comma) or en (decimal point). Without this call the language of the animation is used",
          de: "Legt die Sprache für Calc.format fest: de (Dezimalkomma) oder en (Dezimalpunkt). Ohne diesen Aufruf gilt die Sprache der Animation",
        },
        example: 'Calc.setLanguage("de")',
      },
      getLanguage: {
        info: {
          en: "Returns the language used by Calc.format (de or en)",
          de: "Gibt die Sprache zurück, die Calc.format verwendet (de oder en)",
        },
        example: "Calc.getLanguage()",
      },
      round: {
        info: {
          en: "Rounds a number to the given number of decimal places",
          de: "Rundet eine Zahl auf die angegebene Zahl an Nachkommastellen",
        },
        example: "Calc.round(2.345, 1)",
      },
      clamp: {
        info: {
          en: "Limits a value to the range from min to max",
          de: "Begrenzt einen Wert auf den Bereich von min bis max",
        },
        example: "Calc.clamp(value, 0, 100)",
      },
      lerp: {
        info: {
          en: "Linear interpolation: returns the value between a and b for t from 0 to 1 (t = 0.5 is the middle)",
          de: "Lineare Interpolation: gibt den Wert zwischen a und b für t von 0 bis 1 zurück (t = 0.5 ist die Mitte)",
        },
        example: "Calc.lerp(100, 300, 0.5)",
      },
      map: {
        info: {
          en: "Converts a value from one range to another, for example a temperature from 0 to 100 °C into a height from 600 to 100 pixels",
          de: "Rechnet einen Wert von einem Bereich in einen anderen um, zum Beispiel eine Temperatur von 0 bis 100 °C in eine Höhe von 600 bis 100 Pixeln",
        },
        example: "Calc.map(temperature, 0, 100, 600, 100)",
      },
      rad: {
        info: {
          en: "Converts degrees to radians (for Math.sin and Math.cos)",
          de: "Rechnet Grad in Bogenmaß um (für Math.sin und Math.cos)",
        },
        example: "Math.sin(Calc.rad(30))",
      },
      deg: {
        info: {
          en: "Converts radians to degrees",
          de: "Rechnet Bogenmaß in Grad um",
        },
        example: "Calc.deg(Math.PI)",
      },
      mixColor: {
        info: {
          en: "Blends two colours: t = 0 gives the first, t = 1 the second colour, t = 0.5 the mixture. Returns a colour such as 0x7f007f",
          de: "Mischt zwei Farben: t = 0 ergibt die erste, t = 1 die zweite Farbe, t = 0.5 die Mischung. Gibt eine Farbe wie 0x7f007f zurück",
        },
        example: "Calc.mixColor(0x3366cc, 0xcc3333, 0.5)",
      },
    },
  };

  static _lang = null;
  static _autoLang = null;

  static setLanguage(lang) {
    const l = String(lang || "").toLowerCase().slice(0, 2);
    Calc._lang = l === "de" || l === "en" ? l : null;
  }

  static getLanguage() {
    if (Calc._lang) return Calc._lang;
    if (Calc._autoLang) return Calc._autoLang;
    try {
      const l = String(document.documentElement.lang || "").toLowerCase().slice(0, 2);
      if (l === "en") return "en";
    } catch (e) {
      // kein document
    }
    return "de";
  }

  static format(value, digits = 2, unit = "") {
    const n = Number(value);
    if (!isFinite(n)) return "\u2013";
    let d = Math.round(Number(digits));
    if (!isFinite(d) || d < 0) d = 0;
    if (d > 10) d = 10;
    let s = n.toFixed(d);
    let negative = s.charAt(0) === "-";
    if (negative) s = s.slice(1);
    // -0, -0,00 … ohne Vorzeichen
    if (negative && Number(s) === 0) negative = false;
    const lang = Calc.getLanguage();
    if (lang === "de") s = s.replace(".", ",");
    if (negative) s = "\u2212" + s;
    const u = unit === undefined || unit === null ? "" : String(unit).trim();
    if (u === "") return s;
    const noSpace =
      (u.charAt(0) === "\u00B0" && u !== "\u00B0C" && u !== "\u00B0F") ||
      (u === "%" && lang === "en");
    return s + (noSpace ? "" : "\u00A0") + u;
  }

  static round(value, digits = 0) {
    const f = Math.pow(10, Math.max(0, Math.min(10, Math.round(digits) || 0)));
    return Math.round(Number(value) * f) / f;
  }

  static clamp(value, min, max) {
    let lo = Number(min);
    let hi = Number(max);
    if (lo > hi) {
      const t = lo;
      lo = hi;
      hi = t;
    }
    return Math.min(hi, Math.max(lo, Number(value)));
  }

  static lerp(a, b, t) {
    return Number(a) + (Number(b) - Number(a)) * Number(t);
  }

  static map(value, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return Number(outMin);
    return (
      Number(outMin) +
      ((Number(value) - inMin) / (inMax - inMin)) * (outMax - outMin)
    );
  }

  static rad(degrees) {
    return (Number(degrees) * Math.PI) / 180;
  }

  static deg(radians) {
    return (Number(radians) * 180) / Math.PI;
  }

  static mixColor(color1, color2, t) {
    const k = Calc.clamp(Number(t), 0, 1);
    const toNum = (c) =>
      typeof c === "string" ? parseInt(c.replace("#", ""), 16) : Number(c);
    const a = toNum(color1) & 0xffffff;
    const b = toNum(color2) & 0xffffff;
    const mix = (shift) =>
      Math.round(((a >> shift) & 0xff) + ((((b >> shift) & 0xff) - ((a >> shift) & 0xff)) * k));
    return (mix(16) << 16) | (mix(8) << 8) | mix(0);
  }
};

// 4.4.0: Hinweis im Meldungsfenster des Lab (nicht im Export), Sprache der
// Oberfläche. Für Fehler, die sonst still bleiben (z. B. Text in einer Group).
HtmlSvgEdu.editorHint = (de, en, type = "error") => {
  if (typeof window === "undefined" || typeof window.logEvalMessage !== "function") return;
  let lang = "de";
  try {
    if (window.i18n && typeof window.i18n.getCurrentLanguage === "function") {
      lang = window.i18n.getCurrentLanguage() === "de" ? "de" : "en";
    }
  } catch (e) {
    // ignore
  }
  const text = lang === "de" ? de : en;
  // Gleiche Meldung pro Lauf nur einmal
  try {
    if (typeof systemMessages !== "undefined" && systemMessages.some((m) => m.message === text)) return;
  } catch (e) {
    // ignore
  }
  window.logEvalMessage(text, type);
};

// 4.4.0: Dezimaltrennzeichen für Regler, Zahlenfeld und Parametertabelle aus der
// Sprache der Animation (wie Calc.format): Deutsch Komma, Englisch Punkt.
// setDecimalSeparator() überschreibt das wie bisher.
HtmlSvgEdu.defaultDecimalSeparator = () => {
  try {
    return HtmlSvgEdu.Calc.getLanguage() === "en" ? "." : ",";
  } catch (e) {
    return ".";
  }
};

// ============================================================================
// PlayButton – Start/Pause-Knopf, der einen Timer steuert (3.27.0)
// ============================================================================

HtmlSvgEdu.PlayButton = class PlayButton extends HtmlSvgEdu.Button {
  static serializationMap = {
    description: {
      de: "Start-/Pause-Knopf: startet, pausiert und setzt einen Timer fort und zeigt dabei ▶ Start oder ❚❚ Pause (englisch ▶ Play)",
      en: "Play/pause button: starts, pauses and resumes a timer and shows ▶ Play or ❚❚ Pause (German ▶ Start)",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myPlayButton = new PlayButton(myTimer, 130, 40);",
    constructor: {
      timer: {
        name: "timer",
        info: {
          en: "Timer that the button controls. Without a timer (null) the button only switches between play and pause, ask it with isPlaying()",
          de: "Timer, den der Knopf steuert. Ohne Timer (null) wechselt der Knopf nur zwischen Start und Pause, abfragen mit isPlaying()",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the button in pixels",
          de: "Breite des Knopfs in Pixeln",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the button in pixels",
          de: "Höhe des Knopfs in Pixeln",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family of the text",
          de: "Schriftart des Textes",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the element",
          de: "Horizontale Position des Elements",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the element",
          de: "Vertikale Position des Elements",
        },
        example: "y = 200",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
    },
    methods: {
      onChange: {
        info: {
          en: "Registers a function that is called when the button is clicked. e.value is true when the animation is playing",
          de: "Registriert eine Funktion, die beim Klick aufgerufen wird. e.value ist true, wenn die Animation läuft",
        },
        example:
          "onChange(changed); \n\nfunction changed(e) { console.log(e.value); }",
      },
      isPlaying: {
        info: {
          en: "Returns true when the animation is playing",
          de: "Gibt true zurück, wenn die Animation läuft",
        },
        example: "isPlaying()",
      },
      setPlaying: {
        info: {
          en: "Starts (true) or pauses (false) the animation from the code. Does not call onChange",
          de: "Startet (true) oder pausiert (false) die Animation aus dem Code. Ruft onChange nicht auf",
        },
        example: "setPlaying(true)",
      },
      setLabels: {
        info: {
          en: "Sets the two labels: shown while paused and shown while playing",
          de: "Setzt die beiden Beschriftungen: angezeigt in der Pause und angezeigt, während die Animation läuft",
        },
        example: 'setLabels("▶ Los", "❚❚ Halt")',
      },
      setTimer: {
        info: {
          en: "Connects the button to another timer",
          de: "Verbindet den Knopf mit einem anderen Timer",
        },
        example: "setTimer(myTimer)",
      },
      setTooltip: {
        info: {
          en: "Shows a short hint when the mouse rests on the element. Optional position: top, bottom, left or right",
          de: "Zeigt einen kurzen Hinweistext, wenn die Maus auf dem Element ruht. Optionale Position: top, bottom, left oder right",
        },
        example: 'setTooltip("Startet die Animation")',
      },
    },
  };

  constructor(timer = null, width = 130, height = 40, font = "Arial", fontSize = 18) {
    super("", width, height, font, fontSize);
    this._timer = null;
    this._labels = null;
    this._changeHandler = null;
    this._userClickHandler = null;
    this._playing = false;
    this._wasConnected = false;
    // Der Klick schaltet um; eigene onClick-Funktionen laufen danach
    this._clickHandler = () => this._toggle();
    this.setTimer(timer);
    this._startSync();
  }

  _defaultLabels() {
    const en = HtmlSvgEdu.Calc.getLanguage() === "en";
    // U+FE0E: Pfeil als Schriftzeichen, nicht als farbiges Emoji
    return [en ? "\u25B6\uFE0E Play" : "\u25B6\uFE0E Start", "\u275A\u275A Pause"];
  }

  _updateLabel() {
    const labels = this._labels || this._defaultLabels();
    this._renderLabel(this._playing ? labels[1] : labels[0]);
  }

  _timerPlaying() {
    const t = this._timer;
    if (!t || typeof t.isRunning !== "function") return this._playing;
    return !!t.isRunning() && !(typeof t.isPaused === "function" && t.isPaused());
  }

  // Zeigt den Zustand des Timers, auch wenn der Code ihn startet oder er endet
  _startSync() {
    const step = () => {
      if (!this._element) return;
      if (this._element.isConnected) {
        this._wasConnected = true;
      } else if (this._wasConnected) {
        return;
      }
      if (this._timer) {
        const p = this._timerPlaying();
        if (p !== this._playing) {
          this._playing = p;
          this._updateLabel();
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _toggle() {
    this.setPlaying(!this._playing);
    const e = { value: this._playing, playing: this._playing, target: this };
    if (typeof this._changeHandler === "function") this._changeHandler(e);
    if (typeof this._userClickHandler === "function") this._userClickHandler(e);
  }

  setTimer(timer) {
    this._timer = timer && typeof timer.start === "function" ? timer : null;
    if (this._timer) this._playing = this._timerPlaying();
    this._updateLabel();
  }

  setPlaying(playing) {
    const p = !!playing;
    const t = this._timer;
    if (t) {
      if (p) {
        if (typeof t.isPaused === "function" && t.isPaused() && typeof t.resume === "function") {
          t.resume();
        } else {
          t.start();
        }
      } else if (typeof t.pause === "function") {
        t.pause();
      }
    }
    this._playing = p;
    this._updateLabel();
  }

  isPlaying() {
    return this._playing;
  }

  setLabels(playLabel, pauseLabel) {
    this._labels = [
      playLabel === undefined || playLabel === null ? "" : String(playLabel),
      pauseLabel === undefined || pauseLabel === null ? "" : String(pauseLabel),
    ];
    this._updateLabel();
  }

  setText(label) {
    // Beschriftungen gehören setLabels; setText ändert beide gleich
    this.setLabels(label, label);
  }

  onChange(handler) {
    this._changeHandler = handler;
  }

  onClick(handler) {
    this._userClickHandler = handler;
  }
};
