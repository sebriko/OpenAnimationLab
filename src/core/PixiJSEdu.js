/**
 * PixiJSEdu - Educational Animation Library
 * Version: 1.0.5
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
 *
 * This library is built on top of PixiJS (https://pixijs.com/)
 * PixiJS is licensed under the MIT License
 */

var PixiJSEdu = PixiJSEdu || {};

// ---------------------------------------------------------------------------
// Fix for PixiJS 8: Graphics.lineStyle() (legacy API) ignores all "falsy"
// arguments (width && ..., color && ..., alpha && ...). Black (0x000000),
// width 0 and alpha 0 are therefore dropped and replaced by PixiJS defaults
// (white, width 1, alpha 1). Result: black contours become invisible on
// white parts (e.g. rotor, ring gear and eccentric in wankelmotor.js).
// Here only arguments that are actually missing (undefined) are skipped.
// ---------------------------------------------------------------------------
(function () {
  const proto = PIXI.Graphics && PIXI.Graphics.prototype;
  if (!proto || typeof proto.lineStyle !== "function" || proto.__oalLineStyleFix) return;
  proto.lineStyle = function (width, color, alpha) {
    const style = {};
    if (width !== undefined && width !== null) style.width = width;
    if (color !== undefined && color !== null) style.color = color;
    if (alpha !== undefined && alpha !== null) style.alpha = alpha;
    this.context.strokeStyle = style;
    return this;
  };
  proto.__oalLineStyleFix = true;
})();

// ---------------------------------------------------------------------------
// Konturen beim Skalieren
// setScale(sx, sy, scaleStrokes) merkt sich in _strokeMode, ob Konturen ihre
// Stärke behalten ("fixed", Standard) oder mitskaliert werden ("scale").
// Maßgeblich ist das nächste Objekt (das Objekt selbst oder eine Gruppe darüber),
// bei dem setScale() aufgerufen wurde. Bei "fixed" wird die Linienstärke durch die
// Gesamtskalierung aller Ebenen bis zur Bühne geteilt – so bleibt sie auch in
// skalierten (gezoomten) Gruppen gleich dick, wie im SVG-Renderer.
// ---------------------------------------------------------------------------
function pixiEffectiveStrokeWidth(obj, width) {
  if (!width) return width || 0;
  const stage = typeof app !== "undefined" && app ? app.stage : null;
  let mode = null;
  let s = 1;
  let p = obj;
  while (p && p !== stage) {
    if (mode === null && p._strokeMode) mode = p._strokeMode;
    if (p.scale) s *= Math.sqrt(Math.abs(p.scale.x * p.scale.y));
    p = p.parent;
  }
  if (mode !== "fixed" || !(s > 0)) return width;
  return width / s;
}

// Alle Objekte in einer Gruppe (auch in Untergruppen) neu zeichnen,
// damit ihre Linienstärken zur neuen Skalierung passen.
function pixiRedrawStrokeObject(obj) {
  if (!obj) return;
  if (obj instanceof PixiJSEdu.Group) {
    pixiRedrawStrokes(obj);
  } else if (typeof obj._redrawStrokes === "function") {
    obj._redrawStrokes();
  } else if (typeof obj._draw === "function") {
    obj._draw();
  }
}

function pixiRedrawStrokes(container) {
  if (!container || !container.children) return;
  container.children.forEach(pixiRedrawStrokeObject);
}

PixiJSEdu.BoardGUI = class BoardGUI extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Dieses Objekt repräsentiert die gesamte Animation",
      en: "This object represents the entire animation",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myBoard = new Board(1280, 720);",
    constructor: {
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
      color: {
        name: "color",
        info: {
          en: "Color in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
    },
    setter: {},
    methods: {
      setFramerate: {
        example: "setFramerate(50)",
        info: {
          en: "Sets the frame rate of the animation. Default value is 60 without specific setting.",
          de: "Setzt die Bildrate der Animation. Ohne gesonderte Einstellung ist der Wert 60.",
        },
      },
      setAdaptiveFramerate: {
        example: "setAdaptiveFramerate(true)",
        info: {
          en: "Frame rate adapts optimally to performance with the set frame rate as target value.",
          de: "Bildrate passt sich der Leistungsfähigkeit optimal an mit der eingestellten Bildrate als Soll-Wert.",
        },
      },
    },
  };
};

// Base class for all PixiJS shape elements with shared position, rotation, scale, and event logic
class PixiJSElement extends PIXI.Container {
  constructor() {
    super();
    this._visualX = 0;
    this._visualY = 0;
    this._pivotX = 0;
    this._pivotY = 0;
    this._rotationPivotX = 0;
    this._rotationPivotY = 0;
    this._rotationDegrees = 0;
    this._alpha = 1;
    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;
    this._scaleStrokes = false;
  }

  _effectiveStrokeWidth(width) {
    return pixiEffectiveStrokeWidth(this, width);
  }

  _redrawStrokes() {
    if (typeof this._draw === "function") {
      this._draw();
    }
  }

  _updatePosition() {
    const sx = this.scale?.x ?? 1;
    const sy = this.scale?.y ?? 1;
    super.x = this._visualX + this._rotationPivotX * sx - this._pivotX;
    super.y = this._visualY + this._rotationPivotY * sy - this._pivotY;
  }

  _updateRotationPivot() {
    this.pivot.set(this._rotationPivotX, this._rotationPivotY);
    this._updatePosition();
  }

  set x(value) {
    this._visualX = value;
    this._updatePosition();
  }
  get x() {
    return this._visualX;
  }
  set y(value) {
    this._visualY = value;
    this._updatePosition();
  }
  get y() {
    return this._visualY;
  }

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    super.rotation = degrees * (Math.PI / 180);
  }
  get rotation() {
    return this._rotationDegrees || 0;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }

  setTransformationPoint(offsetX = 0, offsetY = 0) {
    this._pivotX = offsetX;
    this._pivotY = offsetY;
    this._updatePosition();
    return this;
  }

  setRotationPoint(offsetX = 0, offsetY = 0) {
    this._rotationPivotX = offsetX;
    this._rotationPivotY = offsetY;
    this._updateRotationPivot();
    return this;
  }

  setScale(scaleX, scaleY, scaleStrokes = false) {
    if (typeof scaleY === "boolean") {
      scaleStrokes = scaleY;
      scaleY = scaleX;
    } else if (scaleY === undefined) {
      scaleY = scaleX;
    }
    this._scaleStrokes = scaleStrokes;
    this._strokeMode = scaleStrokes ? "scale" : "fixed";
    this.scale.set(scaleX, scaleY);
    this._updatePosition();
    if (typeof this._draw === "function") {
      this._draw();
    }
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this.alpha = this._alpha;
  }

  setBorder(borderColor, borderLine) {
    this._borderLine = borderLine;
    this._borderColor = borderColor;
    this._draw();
  }

  _unregisterEventHandlers() {
    if (this._clickHandler) this.off("pointerdown", this._clickHandler);
    if (this._mouseDownHandler) this.off("pointerdown", this._mouseDownHandler);
    if (this._mouseUpHandler) this.off("pointerup", this._mouseUpHandler);
    if (this._mouseOverHandler) this.off("pointerover", this._mouseOverHandler);
    if (this._mouseOutHandler) this.off("pointerout", this._mouseOutHandler);
  }
}

PixiJSEdu.Group = class Group extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Gruppe von grafischen Objekten",
      en: "Group of graphic objects",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myGroup = new Group();",
    constructor: {},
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
          en: "Rotation of the group in degrees",
          de: "Drehung der Gruppe in Grad",
        },
        example: "rotation = 45",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
    },
    methods: {
      addChild: {
        example: "addChild(rectangle)",
        info: {
          en: "Adds an object to the group",
          de: "Fügt ein Objekt zur Gruppe hinzu",
        },
      },
      removeChild: {
        example: "removeChild(rectangle)",
        info: {
          en: "Detaches an object from the group. It stays visible on the board; to remove it completely use board.removeChild(object)",
          de: "Löst ein Objekt aus der Gruppe. Es bleibt auf der Zeichenfläche sichtbar; ganz entfernen mit board.removeChild(object)",
        },
      },
      setTransformationPoint: {
        example: "setTransformationPoint(50, 50)",
        info: {
          en: "Sets the anchor point for positioning (x, y in pixels relative to the element)",
          de: "Setzt den Ankerpunkt für die Positionierung (x, y in Pixeln relativ zum Element)",
        },
      },
      setRotationPoint: {
        example: "setRotationPoint(25, 25)",
        info: {
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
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
      getBounds: {
        example: "getBounds()",
        info: {
          en: "Returns the bounding box of the group",
          de: "Gibt die Begrenzungsbox der Gruppe zurück",
        },
      },
      setMask: {
        example: "setMask(10, 20, 100, 80)",
        info: {
          en: "Sets a rectangular mask for the group",
          de: "Setzt eine rechteckige Maske für die Gruppe",
        },
      },
      removeMask: {
        example: "removeMask()",
        info: {
          en: "Removes the mask from the group",
          de: "Entfernt die Maske von der Gruppe",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  constructor() {
    super();
    this._visualX = 0;
    this._visualY = 0;
    this._pivotX = 0;
    this._pivotY = 0;
    this._rotationPivotX = 0;
    this._rotationPivotY = 0;
    this._rotationDegrees = 0;
    this._visible = true;
    this._alpha = 1;
    this._maskGraphics = null;
    this._hasMask = false;

    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _updatePosition() {
    const sx = this.scale?.x ?? 1;
    const sy = this.scale?.y ?? 1;
    super.x = this._visualX + this._rotationPivotX * sx - this._pivotX;
    super.y = this._visualY + this._rotationPivotY * sy - this._pivotY;
  }

  _updateRotationPivot() {
    this.pivot.set(this._rotationPivotX, this._rotationPivotY);
    this._updatePosition();
  }

  set x(value) {
    this._visualX = value;
    this._updatePosition();
    if (this._hasMask && this._maskGraphics) {
      this._updateMaskPosition();
    }
  }

  get x() {
    return this._visualX;
  }

  set y(value) {
    this._visualY = value;
    this._updatePosition();
    if (this._hasMask && this._maskGraphics) {
      this._updateMaskPosition();
    }
  }

  get y() {
    return this._visualY;
  }

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    super.rotation = degrees * (Math.PI / 180);
  }

  get rotation() {
    return this._rotationDegrees || 0;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  setMask(x, y, width, height) {
    this.removeMask();
    this._maskGraphics = new PIXI.Graphics();
    this._maskGraphics.beginFill(0xffffff);
    this._maskGraphics.drawRect(x, y, width, height);
    this._maskGraphics.endFill();
    this._maskX = x;
    this._maskY = y;
    this._maskWidth = width;
    this._maskHeight = height;
    this.addChild(this._maskGraphics);
    this.mask = this._maskGraphics;
    this._hasMask = true;
    return this;
  }

  _updateMaskPosition() {
    if (this._maskGraphics && this._hasMask) {
      // Mask position update logic if needed
    }
  }

  removeMask() {
    if (this._hasMask && this._maskGraphics) {
      this.mask = null;
      this.removeChild(this._maskGraphics);
      this._maskGraphics.destroy();
      this._maskGraphics = null;
      this._hasMask = false;
    }
    return this;
  }

  hasMask() {
    return this._hasMask;
  }

  getMaskBounds() {
    if (this._hasMask) {
      return {
        x: this._maskX,
        y: this._maskY,
        width: this._maskWidth,
        height: this._maskHeight,
      };
    }
    return null;
  }

  addChild(child) {
    if (
      typeof HtmlSvgEdu !== "undefined" &&
      HtmlSvgEdu.Component &&
      child instanceof HtmlSvgEdu.Component
    ) {
      HtmlSvgEdu.editorHint("Text, Button, Regler und andere Bedienelemente können nicht in eine Group – sie liegen immer über den Grafiken. Position mit .x und .y selbst mitführen.", "Text, buttons, sliders and other UI components cannot be put into a Group – they always lie above the graphics. Move them yourself with .x and .y.", "info");
      return this;
    }
    if (child.parent === app.stage) {
      app.stage.removeChild(child);
    }
    if (child.parent === Board[INSTANCE_KEY]) {
      Board[INSTANCE_KEY].removeChild(child);
    }
    super.addChild(child);
    // Linienstärke an eine bereits skalierte Gruppe anpassen
    if (pixiEffectiveStrokeWidth(child, 1) !== 1) {
      pixiRedrawStrokeObject(child);
    }
    return this;
  }

  removeChild(child) {
    super.removeChild(child);
    app.stage.addChild(child);
    Board[INSTANCE_KEY].addChild(child);
    return this;
  }

  setTransformationPoint(offsetX = 0, offsetY = 0) {
    this._pivotX = offsetX;
    this._pivotY = offsetY;
    this._updatePosition();
    return this;
  }

  setRotationPoint(offsetX = 0, offsetY = 0) {
    this._rotationPivotX = offsetX;
    this._rotationPivotY = offsetY;
    this._updateRotationPivot();
    return this;
  }

  setScale(scaleX, scaleY, scaleStrokes = false) {
    if (typeof scaleY === "boolean") {
      scaleStrokes = scaleY;
      scaleY = scaleX;
    } else if (scaleY === undefined) {
      scaleY = scaleX;
    }
    const mode = scaleStrokes ? "scale" : "fixed";
    const changed =
      this._strokeMode !== mode ||
      this.scale.x !== scaleX ||
      this.scale.y !== scaleY;
    this._scaleStrokes = scaleStrokes;
    this._strokeMode = mode;
    this.scale.set(scaleX, scaleY);
    this._updatePosition();
    if (changed) {
      pixiRedrawStrokes(this);
    }
    return this;
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this.alpha = this._alpha;
    return this;
  }

  getBounds() {
    return super.getBounds();
  }

  getChildCount() {
    return this.children.length;
  }

  removeAllChildren() {
    const childrenCopy = [...this.children];
    childrenCopy.forEach((child) => {
      if (child !== this._maskGraphics) {
        this.removeChild(child);
      }
    });
    return this;
  }

  getChildren() {
    return this.children.filter((child) => child !== this._maskGraphics);
  }

  hasChild(child) {
    return this.children.includes(child) && child !== this._maskGraphics;
  }

  getChildAt(index) {
    const realChildren = this.getChildren();
    if (index >= 0 && index < realChildren.length) {
      return realChildren[index];
    }
    return null;
  }

  destroy() {
    if (this._clickHandler) {
      this.off("pointerdown", this._clickHandler);
    }
    if (this._mouseDownHandler) {
      this.off("pointerdown", this._mouseDownHandler);
    }
    if (this._mouseUpHandler) {
      this.off("pointerup", this._mouseUpHandler);
    }
    if (this._mouseOverHandler) {
      this.off("pointerover", this._mouseOverHandler);
    }
    if (this._mouseOutHandler) {
      this.off("pointerout", this._mouseOutHandler);
    }

    this.removeMask();
    if (this.parent === app.stage) {
      app.stage.removeChild(this);
    }
    if (this.parent === Board[INSTANCE_KEY]) {
      Board[INSTANCE_KEY].removeChild(this);
    }
    this.children.forEach((child) => {
      if (child.destroy) {
        child.destroy();
      }
    });
    super.destroy();
  }
};

PixiJSEdu.Rectangle = class Rectangle extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Rechteckiges grafisches Element",
      en: "Rectangular graphic element",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myRectangle = new Rectangle(200, 100, 0xff0000);",
    constructor: {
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
      color: {
        name: "color",
        info: {
          en: "Color in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe im Hexadezimalformat (z.B. 0xff0000)",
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
        example: "visible = false",
      },
    },
    methods: {
      setFillColor: {
        example: "setFillColor(0xff0000)",
        info: {
          en: "Sets the fill colour of the rectangle",
          de: "Setzt die Füllfarbe des Rechtecks",
        },
      },
      setBorder: {
        example: "setBorder(0xff0000, 2)",
        info: {
          en: "Sets a border (color in hexadecimal format, thickness in pixels)",
          de: "Setzt einen Rahmen (Farbe im Hexadezimalformat, Dicke in Pixeln)",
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
        example: "setRotationPoint(50, 50)",
        info: {
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setGradient: {
        example:
          'setGradient("linear", [{offset:0,color:"#ff0"},{offset:1,color:"#f00"}], 90)',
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
      setCornerRadius: {
        example: "setCornerRadius(10)",
        info: {
          en: "Sets the corner radius for rounded rectangles",
          de: "Setzt den Eckenradius für abgerundete Rechtecke",
        },
      },
      setRoundedCorners: {
        example: "setRoundedCorners(10);",
        info: {
          en: "Sets rounded corners with radius. Optional: specify which corners (topLeft, topRight, bottomRight, bottomLeft)",
          de: "Setzt abgerundete Ecken mit Radius. Optional: einzelne Ecken angeben (obenLinks, obenRechts, untenRechts, untenLinks)",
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
        example: "setHeight(150)",
        info: {
          en: "Sets the height of the rectangle",
          de: "Setzt die Höhe des Rechtecks",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  constructor(width, height, color = null) {
    super();
    this._width = width;
    this._height = height;
    this._color = color;
    this._cornerRadius = 0;
    this._roundedCorners = {
      topLeft: true,
      topRight: true,
      bottomRight: true,
      bottomLeft: true,
    };

    this.rectGraphics = new PIXI.Graphics();
    this.gradientSprite = null;
    this.addChild(this.rectGraphics);
    this._draw();

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    const effectiveBorder = this._effectiveStrokeWidth(this._borderLine);
    if (!this._gradientStops) {
      this.rectGraphics.clear();
      this.rectGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      if (this._color !== null) {
        this.rectGraphics.beginFill(this._color);
      } else {
        this.rectGraphics.beginFill(0x000000, 0);
      }
      if (this._cornerRadius > 0) {
        this._drawRoundedRect();
      } else {
        this.rectGraphics.drawRect(0, 0, this._width, this._height);
      }
      this.rectGraphics.endFill();
      this.rectGraphics.visible = true;
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
        this.gradientSprite = null;
      }
    } else {
      const canvas = document.createElement("canvas");
      canvas.width = this._width;
      canvas.height = this._height;
      const ctx = canvas.getContext("2d");
      let gradient;
      if (this._gradientType === "radial") {
        const cx = this._width / 2;
        const cy = this._height / 2;
        const r = Math.max(this._width, this._height) / 2;
        gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      } else {
        const angleRad = ((this._gradientAngle || 0) * Math.PI) / 180;
        const cx = this._width / 2;
        const cy = this._height / 2;
        // Calculate the gradient line endpoints to cover the entire rectangle at the given angle
        const diagLength =
          Math.abs(this._width * Math.cos(angleRad)) +
          Math.abs(this._height * Math.sin(angleRad));
        const halfDiag = diagLength / 2;
        const x0 = cx - halfDiag * Math.cos(angleRad);
        const y0 = cy - halfDiag * Math.sin(angleRad);
        const x1 = cx + halfDiag * Math.cos(angleRad);
        const y1 = cy + halfDiag * Math.sin(angleRad);
        gradient = ctx.createLinearGradient(x0, y0, x1, y1);
      }
      this._gradientStops.forEach((stop) => {
        gradient.addColorStop(stop.offset, stop.color);
      });
      ctx.fillStyle = gradient;
      if (this._cornerRadius > 0) {
        this._drawRoundedRectCanvas(ctx);
      } else {
        ctx.fillRect(0, 0, this._width, this._height);
      }
      ctx.fill();
      const texture = PIXI.Texture.from(canvas);
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
      }
      this.gradientSprite = new PIXI.Sprite(texture);
      this.gradientSprite.x = 0;
      this.gradientSprite.y = 0;
      this.rectGraphics.visible = false;
      this.addChildAt(this.gradientSprite, 0);
      this.rectGraphics.clear();
      this.rectGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      this.rectGraphics.beginFill(this._color, 0);
      if (this._cornerRadius > 0) {
        this._drawRoundedRect();
      } else {
        this.rectGraphics.drawRect(0, 0, this._width, this._height);
      }
      this.rectGraphics.endFill();
      this.rectGraphics.visible = true;
    }
  }

  _drawRoundedRect() {
    const x = 0;
    const y = 0;
    const width = this._width;
    const height = this._height;
    const radius = Math.min(this._cornerRadius, Math.min(width, height) / 2);
    this.rectGraphics.moveTo(x + radius, y);
    if (this._roundedCorners.topRight) {
      this.rectGraphics.lineTo(x + width - radius, y);
      this.rectGraphics.arcTo(x + width, y, x + width, y + radius, radius);
    } else {
      this.rectGraphics.lineTo(x + width, y);
    }
    if (this._roundedCorners.bottomRight) {
      this.rectGraphics.lineTo(x + width, y + height - radius);
      this.rectGraphics.arcTo(
        x + width,
        y + height,
        x + width - radius,
        y + height,
        radius,
      );
    } else {
      this.rectGraphics.lineTo(x + width, y + height);
    }
    if (this._roundedCorners.bottomLeft) {
      this.rectGraphics.lineTo(x + radius, y + height);
      this.rectGraphics.arcTo(x, y + height, x, y + height - radius, radius);
    } else {
      this.rectGraphics.lineTo(x, y + height);
    }
    if (this._roundedCorners.topLeft) {
      this.rectGraphics.lineTo(x, y + radius);
      this.rectGraphics.arcTo(x, y, x + radius, y, radius);
    } else {
      this.rectGraphics.lineTo(x, y);
    }
    this.rectGraphics.closePath();
  }

  _drawRoundedRectCanvas(ctx) {
    const x = 0;
    const y = 0;
    const width = this._width;
    const height = this._height;
    const radius = Math.min(this._cornerRadius, Math.min(width, height) / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    if (this._roundedCorners.topRight) {
      ctx.lineTo(x + width - radius, y);
      ctx.arcTo(x + width, y, x + width, y + radius, radius);
    } else {
      ctx.lineTo(x + width, y);
    }
    if (this._roundedCorners.bottomRight) {
      ctx.lineTo(x + width, y + height - radius);
      ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
    } else {
      ctx.lineTo(x + width, y + height);
    }
    if (this._roundedCorners.bottomLeft) {
      ctx.lineTo(x + radius, y + height);
      ctx.arcTo(x, y + height, x, y + height - radius, radius);
    } else {
      ctx.lineTo(x, y + height);
    }
    if (this._roundedCorners.topLeft) {
      ctx.lineTo(x, y + radius);
      ctx.arcTo(x, y, x + radius, y, radius);
    } else {
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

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
    this._draw();
  }

  setCornerRadius(r) {
    this._cornerRadius = r;
    this._draw();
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
    this._draw();
  }

  // 3.27.0: wie Circle.setFillColor (fehlte im PixiJS-Renderer)
  setFillColor(color) {
    this._color = color;
    this._gradientStops = null;
    this._gradientType = null;
    this._draw();
    return this;
  }

  setWidth(width) {
    this._width = width;
    this._draw();
  }

  setHeight(height) {
    this._height = height;
    this._draw();
  }

  getSerializableMethods() {
    const methods = {};
    if (this._gradientStops && this._gradientType) {
      methods.setGradient =
        'setGradient("' +
        this._gradientType +
        '", ' +
        JSON.stringify(this._gradientStops) +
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
        methods.setCornerRadius = "setCornerRadius(" + this._cornerRadius + ")";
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

  destroy() {
    this._unregisterEventHandlers();
    if (this.gradientSprite) {
      this.gradientSprite.destroy();
    }
    this.rectGraphics.destroy();
    super.destroy();
  }
};

PixiJSEdu.Circle = class Circle extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Kreisförmiges grafisches Element",
      en: "Circular graphic element",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myCircle = new Circle(50, 0x00ff00);",
    constructor: {
      radius: {
        name: "radius",
        info: {
          en: "Radius of the circle in pixels",
          de: "Radius des Kreises in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe im Hexadezimalformat (z.B. 0xff0000)",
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
        example: "visible = false",
      },
    },
    methods: {
      setFillColor: {
        example: "setFillColor(0xff0000)",
        info: {
          en: "Sets the fill color of the circle",
          de: "Setzt die Füllfarbe des Kreises",
        },
      },
      setBorder: {
        example: "setBorder(0xff0000, 2)",
        info: {
          en: "Sets a border (color in hexadecimal format, thickness in pixels)",
          de: "Setzt einen Rahmen (Farbe im Hexadezimalformat, Dicke in Pixeln)",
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
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setGradient: {
        example:
          'setGradient("radial", [{offset:0,color:"#fff"},{offset:1,color:"#000"}])',
        info: {
          en: "Creates a linear or radial colour gradient. Parameters: type (radial), a list of colour stops, each with offset (0 to 1) and color (#hex), optional angle in degrees for linear gradients",
          de: "Erstellt einen linearen oder radialen Farbverlauf. Parameter: Typ (radial), eine Liste von Farbstopps mit offset (0 bis 1) und color (#hex), optional der Winkel in Grad für lineare Verläufe",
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
      setRadius: {
        example: "setRadius(50)",
        info: {
          en: "Sets the radius of the circle",
          de: "Setzt den Radius des Kreises",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  constructor(radius, color = null) {
    super();
    this._radius = radius;
    this._color = color;

    this.circleGraphics = new PIXI.Graphics();
    this.gradientSprite = null;
    this.addChild(this.circleGraphics);
    this._draw();
    this.drawing = false;

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    const effectiveBorder = this._effectiveStrokeWidth(this._borderLine);
    if (!this._gradientStops) {
      this.circleGraphics.clear();
      this.circleGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      if (this._color !== null) {
        this.circleGraphics.beginFill(this._color);
      } else {
        this.circleGraphics.beginFill(0x000000, 0);
      }
      this.circleGraphics.drawCircle(0, 0, this._radius);
      this.circleGraphics.endFill();
      this.circleGraphics.visible = true;
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
        this.gradientSprite = null;
      }
    } else {
      const canvas = document.createElement("canvas");
      const diameter = this._radius * 2;
      canvas.width = diameter;
      canvas.height = diameter;
      const ctx = canvas.getContext("2d");
      let gradient;
      if (this._gradientType === "radial") {
        gradient = ctx.createRadialGradient(
          this._radius,
          this._radius,
          0,
          this._radius,
          this._radius,
          this._radius,
        );
      } else {
        gradient = ctx.createLinearGradient(
          0,
          this._radius,
          diameter,
          this._radius,
        );
      }
      this._gradientStops.forEach((stop) => {
        gradient.addColorStop(stop.offset, stop.color);
      });
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(this._radius, this._radius, this._radius, 0, Math.PI * 2);
      ctx.fill();
      if (this._borderLine) {
        ctx.lineWidth = effectiveBorder;
        ctx.strokeStyle = "#" + this._borderColor.toString(16).padStart(6, "0");
        ctx.stroke();
      }
      const texture = PIXI.Texture.from(canvas);
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
      }
      this.gradientSprite = new PIXI.Sprite(texture);
      this.gradientSprite.x = -this._radius;
      this.gradientSprite.y = -this._radius;
      this.circleGraphics.visible = false;
      this.addChildAt(this.gradientSprite, 0);
      this.circleGraphics.clear();
      this.circleGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      this.circleGraphics.beginFill(this._color, 0);
      this.circleGraphics.drawCircle(0, 0, this._radius);
      this.circleGraphics.endFill();
      this.circleGraphics.visible = true;
    }
  }

  setGradient(
    type = "radial",
    colorStops = [
      { offset: 0, color: "#fff" },
      { offset: 1, color: "#000" },
    ],
  ) {
    this._gradientType = type;
    this._gradientStops = colorStops;
    this._draw();
  }

  setFillColor(color) {
    this._color = color;
    this._gradientStops = null;
    this._gradientType = null;
    this._draw();
    return this;
  }

  setRadius(radius) {
    this._radius = radius;
    this._draw();
  }

  getSerializableMethods() {
    const methods = {};
    if (this._gradientStops && this._gradientType) {
      methods.setGradient =
        'setGradient("' +
        this._gradientType +
        '", ' +
        JSON.stringify(this._gradientStops) +
        ")";
    }
    if (this._alpha !== 1) {
      methods.setAlpha = "setAlpha(" + this._alpha + ")";
    }
    return methods;
  }

  destroy() {
    this._unregisterEventHandlers();
    if (this.gradientSprite) {
      this.gradientSprite.destroy();
    }
    this.circleGraphics.destroy();
    super.destroy();
  }
};

PixiJSEdu.Ellipse = class Ellipse extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Ellipsenförmiges grafisches Element",
      en: "Elliptical graphic element",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myEllipse = new Ellipse(80, 50, 0x00ff00);",
    constructor: {
      radiusX: {
        name: "radiusX",
        info: {
          en: "Horizontal radius of the ellipse in pixels",
          de: "Horizontaler Radius der Ellipse in Pixeln",
        },
      },
      radiusY: {
        name: "radiusY",
        info: {
          en: "Vertical radius of the ellipse in pixels",
          de: "Vertikaler Radius der Ellipse in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe im Hexadezimalformat (z.B. 0xff0000)",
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
        example: "visible = false",
      },
    },
    methods: {
      setBorder: {
        example: "setBorder(0xff0000, 2)",
        info: {
          en: "Sets a border (color in hexadecimal format, thickness in pixels)",
          de: "Setzt einen Rahmen (Farbe im Hexadezimalformat, Dicke in Pixeln)",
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
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setGradient: {
        example:
          'setGradient("radial", [{offset:0,color:"#fff"},{offset:1,color:"#000"}])',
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
      setRadiusX: {
        example: "setRadiusX(100)",
        info: {
          en: "Sets the horizontal radius of the ellipse",
          de: "Setzt den horizontalen Radius der Ellipse",
        },
      },
      setRadiusY: {
        example: "setRadiusY(60)",
        info: {
          en: "Sets the vertical radius of the ellipse",
          de: "Setzt den vertikalen Radius der Ellipse",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  constructor(radiusX, radiusY, color = null) {
    super();
    this._radiusX = radiusX;
    this._radiusY = radiusY;
    this._color = color;

    this.ellipseGraphics = new PIXI.Graphics();
    this.gradientSprite = null;
    this.addChild(this.ellipseGraphics);
    this._draw();
    this.drawing = false;

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    const effectiveBorder = this._effectiveStrokeWidth(this._borderLine);
    if (!this._gradientStops) {
      this.ellipseGraphics.clear();
      this.ellipseGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      if (this._color !== null) {
        this.ellipseGraphics.beginFill(this._color);
      } else {
        this.ellipseGraphics.beginFill(0x000000, 0);
      }
      this.ellipseGraphics.drawEllipse(0, 0, this._radiusX, this._radiusY);
      this.ellipseGraphics.endFill();
      this.ellipseGraphics.visible = true;
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
        this.gradientSprite = null;
      }
    } else {
      const canvas = document.createElement("canvas");
      const w = this._radiusX * 2;
      const h = this._radiusY * 2;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      let gradient;
      if (this._gradientType === "radial") {
        gradient = ctx.createRadialGradient(
          this._radiusX,
          this._radiusY,
          0,
          this._radiusX,
          this._radiusY,
          Math.max(this._radiusX, this._radiusY),
        );
      } else {
        gradient = ctx.createLinearGradient(
          0,
          this._radiusY,
          w,
          this._radiusY,
        );
      }
      this._gradientStops.forEach((stop) => {
        gradient.addColorStop(stop.offset, stop.color);
      });
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(
        this._radiusX,
        this._radiusY,
        this._radiusX,
        this._radiusY,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      if (this._borderLine) {
        ctx.lineWidth = effectiveBorder;
        ctx.strokeStyle =
          "#" + this._borderColor.toString(16).padStart(6, "0");
        ctx.stroke();
      }
      const texture = PIXI.Texture.from(canvas);
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
      }
      this.gradientSprite = new PIXI.Sprite(texture);
      this.gradientSprite.x = -this._radiusX;
      this.gradientSprite.y = -this._radiusY;
      this.ellipseGraphics.visible = false;
      this.addChildAt(this.gradientSprite, 0);
      this.ellipseGraphics.clear();
      this.ellipseGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      this.ellipseGraphics.beginFill(this._color, 0);
      this.ellipseGraphics.drawEllipse(0, 0, this._radiusX, this._radiusY);
      this.ellipseGraphics.endFill();
      this.ellipseGraphics.visible = true;
    }
  }

  setGradient(
    type = "radial",
    colorStops = [
      { offset: 0, color: "#fff" },
      { offset: 1, color: "#000" },
    ],
  ) {
    this._gradientType = type;
    this._gradientStops = colorStops;
    this._draw();
  }

  setRadiusX(radiusX) {
    this._radiusX = radiusX;
    this._draw();
  }

  setRadiusY(radiusY) {
    this._radiusY = radiusY;
    this._draw();
  }

  getSerializableMethods() {
    const methods = {};
    if (this._gradientStops && this._gradientType) {
      methods.setGradient =
        'setGradient("' +
        this._gradientType +
        '", ' +
        JSON.stringify(this._gradientStops) +
        ")";
    }
    if (this._alpha !== 1) {
      methods.setAlpha = "setAlpha(" + this._alpha + ")";
    }
    return methods;
  }

  destroy() {
    this._unregisterEventHandlers();
    if (this.gradientSprite) {
      this.gradientSprite.destroy();
    }
    this.ellipseGraphics.destroy();
    super.destroy();
  }
};

PixiJSEdu.Polygon = class Polygon extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Vieleckiges grafisches Element",
      en: "Polygon graphic element",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myPolygon = new Polygon(6, 60, 0x0000ff);",
    constructor: {
      sides: {
        name: "sides",
        info: {
          en: "Number of sides (3 for triangle, 4 for square, etc.)",
          de: "Anzahl der Seiten (3 für Dreieck, 4 für Quadrat, usw.)",
        },
      },
      radius: {
        name: "radius",
        info: {
          en: "Radius of the polygon in pixels",
          de: "Radius des Vielecks in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe im Hexadezimalformat (z.B. 0xff0000)",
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
        example: "visible = false",
      },
    },
    methods: {
      setFillColor: {
        example: "setFillColor(0xff0000)",
        info: {
          en: "Sets the fill color of the polygon",
          de: "Setzt die Füllfarbe des Vielecks",
        },
      },
      setBorder: {
        example: "setBorder(0xff0000, 2)",
        info: {
          en: "Sets a border (color in hexadecimal format, thickness in pixels)",
          de: "Setzt einen Rahmen (Farbe im Hexadezimalformat, Dicke in Pixeln)",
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
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setGradient: {
        example:
          'setGradient("radial", [{offset:0,color:"#fff"},{offset:1,color:"#000"}])',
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
      setStartAngle: {
        example: "setStartAngle(90)",
        info: {
          en: "Sets the starting angle for drawing the polygon in degrees",
          de: "Setzt den Startwinkel für das Zeichnen des Vielecks in Grad",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
  constructor(sides, radius, color = null) {
    super();
    this._sides = Math.max(3, Math.floor(sides));
    this._radius = radius;
    this._color = color;
    this._startAngle = -90;

    this.polygonGraphics = new PIXI.Graphics();
    this.gradientSprite = null;
    this.addChild(this.polygonGraphics);
    this._draw();
    this.drawing = false;

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  _calculatePolygonPoints() {
    const points = [];
    const angleStep = (Math.PI * 2) / this._sides;
    const startAngleRad = this._startAngle * (Math.PI / 180);
    for (let i = 0; i < this._sides; i++) {
      const angle = startAngleRad + i * angleStep;
      const x = Math.cos(angle) * this._radius;
      const y = Math.sin(angle) * this._radius;
      points.push(x, y);
    }
    return points;
  }
  _draw() {
    const effectiveBorder = this._effectiveStrokeWidth(this._borderLine);
    const points = this._calculatePolygonPoints();
    if (!this._gradientStops) {
      this.polygonGraphics.clear();
      this.polygonGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      if (this._color !== null) {
        this.polygonGraphics.beginFill(this._color);
      } else {
        this.polygonGraphics.beginFill(0x000000, 0);
      }
      this.polygonGraphics.drawPolygon(points);
      this.polygonGraphics.endFill();
      this.polygonGraphics.visible = true;
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
        this.gradientSprite = null;
      }
    } else {
      const canvas = document.createElement("canvas");
      const diameter = this._radius * 2;
      const padding = effectiveBorder || 0;
      canvas.width = diameter + padding * 2;
      canvas.height = diameter + padding * 2;
      const ctx = canvas.getContext("2d");
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      let gradient;
      if (this._gradientType === "radial") {
        gradient = ctx.createRadialGradient(
          centerX,
          centerY,
          0,
          centerX,
          centerY,
          this._radius,
        );
      } else {
        gradient = ctx.createLinearGradient(
          centerX - this._radius,
          centerY,
          centerX + this._radius,
          centerY,
        );
      }
      this._gradientStops.forEach((stop) => {
        gradient.addColorStop(stop.offset, stop.color);
      });
      ctx.fillStyle = gradient;
      ctx.beginPath();
      const angleStep = (Math.PI * 2) / this._sides;
      const startAngleRad = this._startAngle * (Math.PI / 180);
      for (let i = 0; i < this._sides; i++) {
        const angle = startAngleRad + i * angleStep;
        const x = centerX + Math.cos(angle) * this._radius;
        const y = centerY + Math.sin(angle) * this._radius;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.fill();
      if (this._borderLine) {
        ctx.lineWidth = effectiveBorder;
        ctx.strokeStyle = "#" + this._borderColor.toString(16).padStart(6, "0");
        ctx.stroke();
      }
      const texture = PIXI.Texture.from(canvas);
      if (this.gradientSprite) {
        this.removeChild(this.gradientSprite);
      }
      this.gradientSprite = new PIXI.Sprite(texture);
      this.gradientSprite.x = -centerX;
      this.gradientSprite.y = -centerY;
      this.polygonGraphics.visible = false;
      this.addChildAt(this.gradientSprite, 0);
      this.polygonGraphics.clear();
      this.polygonGraphics.lineStyle(
        effectiveBorder || 0,
        this._borderColor || 0,
      );
      this.polygonGraphics.beginFill(this._color, 0);
      this.polygonGraphics.drawPolygon(points);
      this.polygonGraphics.endFill();
      this.polygonGraphics.visible = true;
    }
  }

  setGradient(
    type = "radial",
    colorStops = [
      { offset: 0, color: "#fff" },
      { offset: 1, color: "#000" },
    ],
  ) {
    this._gradientType = type;
    this._gradientStops = colorStops;
    this._draw();
  }
  setStartAngle(degrees) {
    this._startAngle = degrees;
    this._draw();
  }

  // 4.4.0: Füllfarbe nachträglich ändern (wie bei Rectangle und Circle)
  setFillColor(color) {
    this._color = color;
    this._gradientType = null;
    this._gradientStops = null;
    this._draw();
    return this;
  }

  getSerializableMethods() {
    const methods = {};
    if (this._gradientStops && this._gradientType) {
      methods.setGradient =
        'setGradient("' +
        this._gradientType +
        '", ' +
        JSON.stringify(this._gradientStops) +
        ")";
    }
    if (this._alpha !== 1) {
      methods.setAlpha = "setAlpha(" + this._alpha + ")";
    }
    if (this._startAngle !== -90) {
      methods.setStartAngle = "setStartAngle(" + this._startAngle + ")";
    }
    return methods;
  }

  destroy() {
    this._unregisterEventHandlers();
    if (this.gradientSprite) {
      this.gradientSprite.destroy();
    }
    this.polygonGraphics.destroy();
    super.destroy();
  }
};
PixiJSEdu.LinePath = class LinePath extends PIXI.Container {
  static serializationMap = {
    description: { de: "Linienpfad aus Punkten", en: "Line path from points" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      "let myLinePath = new LinePath([[0,0], [100,50], [200,100]], 0xff0000, 3);",
    constructor: {
      points: {
        name: "points",
        info: {
          en: "Array of coordinate pairs [[x1,y1], [x2,y2], ...] in pixels",
          de: "Array von Koordinatenpaaren [[x1,y1], [x2,y2], ...] in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Line color in hexadecimal format (e.g. 0xff0000)",
          de: "Linienfarbe im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
        info: {
          en: "Line thickness in pixels",
          de: "Linienstärke in Pixeln",
        },
      },
    },
    setter: {
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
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
    },
    methods: {
      setFillColor: {
        name: "setFillColor",
        info: {
          en: "Sets the fill color for closed line shapes",
          de: "Setzt die Füllfarbe für geschlossene Linienformen",
        },
        example: "setFillColor(0xff0000)",
      },
      setAlpha: {
        name: "setAlpha",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "setAlpha(0.5)",
      },
      setPoints: {
        name: "setPoints",
        info: {
          en: "Replaces the entire point array with a new array. If the path was closed, it will be automatically closed again.",
          de: "Ersetzt das gesamte Punktearray durch ein neues Array. War der Pfad geschlossen, wird er automatisch erneut geschlossen.",
        },
        example: "setPoints([[0,0], [100,50], [200,100]])",
      },
      addPointEnd: {
        name: "addPointEnd",
        info: {
          en: "Adds a point at the end of the line",
          de: "Fügt einen Punkt am Ende der Linie hinzu",
        },
        example: "addPointEnd(150, 75)",
      },
      addPointStart: {
        name: "addPointStart",
        info: {
          en: "Adds a point at the beginning of the line",
          de: "Fügt einen Punkt am Anfang der Linie hinzu",
        },
        example: "addPointStart(25, 25)",
      },
      removePointEnd: {
        name: "removePointEnd",
        info: {
          en: "Removes the last point of the line",
          de: "Entfernt den letzten Punkt der Linie",
        },
        example: "removePointEnd()",
      },
      removePointStart: {
        name: "removePointStart",
        info: {
          en: "Removes the first point of the line",
          de: "Entfernt den ersten Punkt der Linie",
        },
        example: "removePointStart()",
      },
      shiftX: {
        name: "shiftX",
        info: {
          en: "Shifts the entire line by a delta value in X direction",
          de: "Verschiebt die gesamte Linie um einen Delta-Wert in X-Richtung",
        },
        example: "shiftX(50)",
      },
      closePath: {
        name: "closePath",
        info: {
          en: "Closes the path by connecting the first and last point. The path remains closed after setPoints() calls.",
          de: "Schließt den Pfad durch Verbindung des ersten und letzten Punktes. Der Pfad bleibt auch nach setPoints()-Aufrufen geschlossen.",
        },
        example: "closePath()",
      },
      openPath: {
        name: "openPath",
        info: {
          en: "Opens a closed path by removing the closing point and disabling auto-close.",
          de: "Öffnet einen geschlossenen Pfad, indem der Schließpunkt entfernt und Auto-Close deaktiviert wird.",
        },
        example: "openPath()",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  constructor(points = [], color = 0x000000, thickness = 2) {
    super();
    this.points = points;
    this._color = color;
    this._thickness = thickness;
    this._fillColor = null;
    this._isClosed = false;
    this._x = 0;
    this._y = 0;
    this.markedX = 0;
    this.markerInitialized = false;
    this.markColor = 0x000000;
    this.markRadius = 3;

    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;

    this.segmentsContainer = new PIXI.Container();
    this.addChild(this.segmentsContainer);
    this.segments = [];
    this.fillGraphics = new PIXI.Graphics();
    this.segmentsContainer.addChild(this.fillGraphics);
    this.markedCircle = new PIXI.Graphics();
    this.addChild(this.markedCircle);
    this.vGuideLine = new PIXI.Graphics();
    this.addChild(this.vGuideLine);
    this.hGuideLine = new PIXI.Graphics();
    this.addChild(this.hGuideLine);
    this._rebuildSegments();

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  set x(value) {
    this._x = value;
    this.position.x = this._x;
  }

  get x() {
    return this._x;
  }

  set y(value) {
    this._y = value;
    this.position.y = this._y;
  }

  get y() {
    return this._y;
  }

  setFillColor(fillColor) {
    this._fillColor = fillColor;
    this._updateFill();
  }

  setAlpha(alpha) {
    this.alpha = Math.max(0, Math.min(1, alpha));
  }

  setPoints(newPoints) {
    this.points = [...newPoints];
    if (this._isClosed) {
      this._closePathInternal();
    }
    this._rebuildSegments();
  }

  addPointEnd(x, y) {
    if (this._isClosed && this.points.length >= 2) {
      this.points.splice(this.points.length - 1, 0, [x, y]);
      this._rebuildSegments();
    } else {
      this.points.push([x, y]);
      if (this.points.length >= 2) {
        this._addSegment(this.points.length - 2, this.points.length - 1);
      }
      this._updateFill();
    }
  }

  addPointStart(x, y) {
    this.points.unshift([x, y]);
    if (this._isClosed && this.points.length >= 2) {
      this.points[this.points.length - 1] = [x, y];
    }
    this._rebuildSegments();
  }

  removePointEnd() {
    if (this.points.length > 0) {
      if (this._isClosed && this.points.length > 2) {
        this.points.splice(this.points.length - 2, 1);
        this._rebuildSegments();
      } else if (!this._isClosed) {
        this.points.pop();
        if (this.segments.length > 0) {
          const lastSegment = this.segments.pop();
          this.segmentsContainer.removeChild(lastSegment);
          lastSegment.destroy();
        }
        this._updateFill();
      }
    }
  }

  removePointStart() {
    if (this.points.length > 0) {
      this.points.shift();
      if (this._isClosed && this.points.length >= 1) {
        this.points[this.points.length - 1] = [
          this.points[0][0],
          this.points[0][1],
        ];
      }
      this._rebuildSegments();
    }
  }

  shiftX(deltaX) {
    this.segmentsContainer.x += deltaX;
    if (this.markerInitialized) {
      this.markAt(this.markedX - deltaX, this.markColor, this.markRadius);
    }
  }

  _closePathInternal() {
    if (this.points.length < 2) return;
    const firstPoint = this.points[0];
    const lastPoint = this.points[this.points.length - 1];
    if (firstPoint[0] !== lastPoint[0] || firstPoint[1] !== lastPoint[1]) {
      this.points.push([firstPoint[0], firstPoint[1]]);
    }
  }

  closePath() {
    if (this.points.length < 2) return;
    if (this._isClosed) return;

    this._isClosed = true;
    this._closePathInternal();
    this._rebuildSegments();
  }

  openPath() {
    if (!this._isClosed) return;
    if (this.points.length < 2) return;

    this._isClosed = false;

    const firstPoint = this.points[0];
    const lastPoint = this.points[this.points.length - 1];
    if (firstPoint[0] === lastPoint[0] && firstPoint[1] === lastPoint[1]) {
      this.points.pop();
    }

    this._rebuildSegments();
  }

  addPoint(x, y) {
    this.addPointEnd(x, y);
  }

  removePoint(index) {
    if (index >= 0 && index < this.points.length) {
      this.points.splice(index, 1);
      if (this._isClosed && index === 0 && this.points.length >= 1) {
        this.points[this.points.length - 1] = [
          this.points[0][0],
          this.points[0][1],
        ];
      }
      this._rebuildSegments();
    }
  }

  updatePoint(index, x, y) {
    if (index >= 0 && index < this.points.length) {
      this.points[index] = [x, y];
      if (this._isClosed) {
        if (index === 0) {
          this.points[this.points.length - 1] = [x, y];
        } else if (index === this.points.length - 1) {
          this.points[0] = [x, y];
        }
      }
      this._updateSegmentsForPoint(index);
      this._updateFill();
    }
  }

  updatePoints(newPoints) {
    this.setPoints(newPoints);
  }

  get isClosed() {
    return this._isClosed;
  }

  _redrawStrokes() {
    this._rebuildSegments();
  }

  _rebuildSegments() {
    this._clearSegments();
    for (let i = 0; i < this.points.length - 1; i++) {
      this._addSegment(i, i + 1);
    }
    this._updateFill();
  }

  _clearSegments() {
    this.segments.forEach((segment) => {
      this.segmentsContainer.removeChild(segment);
      segment.destroy();
    });
    this.segments = [];
  }

  _addSegment(startIndex, endIndex) {
    if (startIndex >= this.points.length || endIndex >= this.points.length)
      return;
    const segment = new PIXI.Graphics();
    segment.beginFill();
    segment.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    const [x1, y1] = this.points[startIndex];
    const [x2, y2] = this.points[endIndex];
    segment.moveTo(x1, y1);
    segment.lineTo(x2, y2);
    segment.endFill();
    this.segments.push(segment);
    this.segmentsContainer.addChild(segment);
  }

  _updateSegmentsForPoint(pointIndex) {
    if (pointIndex > 0) {
      this._updateSegment(pointIndex - 1, pointIndex - 1, pointIndex);
    }
    if (pointIndex < this.points.length - 1) {
      this._updateSegment(pointIndex, pointIndex, pointIndex + 1);
    }
  }

  _updateSegment(segmentIndex, startPointIndex, endPointIndex) {
    if (segmentIndex >= this.segments.length) return;
    const segment = this.segments[segmentIndex];
    segment.clear();
    segment.beginFill();
    segment.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    const [x1, y1] = this.points[startPointIndex];
    const [x2, y2] = this.points[endPointIndex];
    segment.moveTo(x1, y1);
    segment.lineTo(x2, y2);
    segment.endFill();
  }

  _updateFill() {
    this.fillGraphics.clear();
    if (this._holeSprite) {
      this.segmentsContainer.removeChild(this._holeSprite);
      this._holeSprite.destroy({ texture: true });
      this._holeSprite = null;
      this.fillGraphics.visible = true;
    }
    if (this._fillColor !== null && this.points.length >= 3) {
      const [x0, y0] = this.points[0];
      const [xn, yn] = this.points[this.points.length - 1];
      if (x0 === xn && y0 === yn) {
        const contours = this._extractHoleContours();
        if (contours) {
          this._fillWithHoles(contours);
        } else {
          this.fillGraphics.beginFill(this._fillColor);
          this.fillGraphics.moveTo(x0, y0);
          for (let i = 1; i < this.points.length; i++) {
            const [x, y] = this.points[i];
            this.fillGraphics.lineTo(x, y);
          }
          this.fillGraphics.closePath();
          this.fillGraphics.endFill();
        }
      }
    }
    this.segmentsContainer.setChildIndex(this.fillGraphics, 0);
  }

  _extractHoleContours() {
    if (this.points.length < 6) return null;
    const x0 = this.points[0][0];
    const y0 = this.points[0][1];
    const anchors = [0];
    for (let i = 1; i < this.points.length; i++) {
      if (this.points[i][0] === x0 && this.points[i][1] === y0) {
        anchors.push(i);
      }
    }
    if (anchors.length < 3) return null;
    const outer = this.points.slice(anchors[0], anchors[1] + 1);
    const holes = [];
    for (let k = 1; k < anchors.length - 1; k++) {
      const start = anchors[k] + 1;
      const end = anchors[k + 1];
      const holePoints = this.points.slice(start, end);
      if (holePoints.length >= 2) {
        const first = holePoints[0];
        const last = holePoints[holePoints.length - 1];
        if (first[0] === last[0] && first[1] === last[1]) {
          holePoints.pop();
        }
      }
      if (holePoints.length >= 3) {
        holes.push(holePoints);
      }
    }
    if (holes.length === 0) return null;
    return { outer, holes };
  }

  _fillWithHoles(contours) {
    this._fillWithHolesCanvas(contours);
  }

  _fillWithHolesCanvas(contours) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const allContours = [contours.outer, ...contours.holes];
    for (let c = 0; c < allContours.length; c++) {
      for (let i = 0; i < allContours[c].length; i++) {
        const px = allContours[c][i][0], py = allContours[c][i][1];
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(maxX - minX) + 2;
    canvas.height = Math.ceil(maxY - minY) + 2;
    const ctx = canvas.getContext("2d");
    ctx.translate(-minX + 1, -minY + 1);
    ctx.fillStyle = "#" + this._fillColor.toString(16).padStart(6, "0");
    ctx.beginPath();
    ctx.moveTo(contours.outer[0][0], contours.outer[0][1]);
    for (let i = 1; i < contours.outer.length; i++) {
      ctx.lineTo(contours.outer[i][0], contours.outer[i][1]);
    }
    ctx.closePath();
    for (let h = 0; h < contours.holes.length; h++) {
      const hole = contours.holes[h];
      ctx.moveTo(hole[0][0], hole[0][1]);
      for (let i = 1; i < hole.length; i++) {
        ctx.lineTo(hole[i][0], hole[i][1]);
      }
      ctx.closePath();
    }
    ctx.fill("evenodd");
    const texture = PIXI.Texture.from(canvas);
    if (this._holeSprite) {
      this.segmentsContainer.removeChild(this._holeSprite);
      this._holeSprite.destroy({ texture: true });
    }
    this._holeSprite = new PIXI.Sprite(texture);
    this._holeSprite.x = minX - 1;
    this._holeSprite.y = minY - 1;
    this.segmentsContainer.addChildAt(this._holeSprite, 0);
    this.fillGraphics.visible = false;
  }

  getY(x) {
    if (this.points.length < 2) return null;
    const adjustedX = x - this.segmentsContainer.x;
    const sortedPoints = [...this.points].sort((a, b) => a[0] - b[0]);
    if (
      adjustedX < sortedPoints[0][0] ||
      adjustedX > sortedPoints[sortedPoints.length - 1][0]
    ) {
      return null;
    }
    for (let i = 0; i < sortedPoints.length - 1; i++) {
      const p1 = sortedPoints[i];
      const p2 = sortedPoints[i + 1];
      if (p1[0] <= adjustedX && adjustedX <= p2[0]) {
        const ratio = (adjustedX - p1[0]) / (p2[0] - p1[0]);
        return p1[1] + ratio * (p2[1] - p1[1]);
      }
    }
    return null;
  }

  markAt(x, color = null, radius = null) {
    this.markedX = x;
    if (color !== null) this.markColor = color;
    if (radius !== null) this.markRadius = radius;
    this.markerInitialized = true;
    const y = this.getY(x);
    if (y !== null) {
      this.markedCircle.clear();
      this.markedCircle.beginFill(this.markColor);
      this.markedCircle.drawCircle(x, y, this.markRadius);
      this.markedCircle.endFill();
      this.vGuideLine.clear();
      this.vGuideLine.lineStyle(1, this.markColor, 0.5);
      this.vGuideLine.moveTo(x, 0);
      this.vGuideLine.lineTo(x, y);
      this.hGuideLine.clear();
      this.hGuideLine.lineStyle(1, this.markColor, 0.5);
      this.hGuideLine.moveTo(0, y);
      this.hGuideLine.lineTo(x, y);
    } else {
      this.markedCircle.clear();
      this.vGuideLine.clear();
      this.hGuideLine.clear();
    }
  }

  removeMark() {
    this.markerInitialized = false;
    this.markedCircle.clear();
    this.vGuideLine.clear();
    this.hGuideLine.clear();
  }

  setColor(color) {
    this._color = color;
    this._rebuildSegments();
  }

  setThickness(thickness) {
    this._thickness = thickness;
    this._rebuildSegments();
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  destroy(options) {
    if (this._clickHandler) {
      this.off("pointerdown", this._clickHandler);
    }
    if (this._mouseDownHandler) {
      this.off("pointerdown", this._mouseDownHandler);
    }
    if (this._mouseUpHandler) {
      this.off("pointerup", this._mouseUpHandler);
    }
    if (this._mouseOverHandler) {
      this.off("pointerover", this._mouseOverHandler);
    }
    if (this._mouseOutHandler) {
      this.off("pointerout", this._mouseOutHandler);
    }
    this._clearSegments();
    this.fillGraphics.destroy();
    super.destroy(options);
  }
};

PixiJSEdu.BezierPath = class BezierPath extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Bezierkurve mit Kontrollpunkten",
      en: "Bezier curve with control points",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      "let myBezierPath = new BezierPath([[0,0,10,-10], [100,50,120,30], [200,100,180,120]], 0xff0000, 3);",
    constructor: {
      points: {
        name: "points",
        info: {
          en: "Array of points with control points [[x, y, cx, cy], ...]",
          de: "Array von Punkten mit Steuerpunkten [[x, y, cx, cy], ...]",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Line color in hexadecimal format (e.g. 0xff0000)",
          de: "Linienfarbe im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
        info: {
          en: "Line thickness in pixels",
          de: "Linienstärke in Pixeln",
        },
      },
    },
    setter: {
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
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
    },
    methods: {
      setFillColor: {
        name: "setFillColor",
        info: {
          en: "Sets the fill color for closed bezier shapes",
          de: "Setzt die Füllfarbe für geschlossene Bezier-Formen",
        },
        example: "setFillColor(0xff0000)",
      },
      setAlpha: {
        name: "setAlpha",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "setAlpha(0.5)",
      },
      setPoints: {
        name: "setPoints",
        info: {
          en: "Replaces the entire point array with a new array",
          de: "Ersetzt das gesamte Punktearray durch ein neues Array",
        },
        example:
          "setPoints([[0,0,10,-10], [100,50,120,30], [200,100,180,120]])",
      },
      addPointEnd: {
        name: "addPointEnd",
        info: {
          en: "Adds a point with control point at the end of the bezier path",
          de: "Fügt einen Punkt mit Steuerpunkt am Ende des Bezier-Pfads hinzu",
        },
        example: "addPointEnd(150, 75, 160, 60)",
      },
      addPointStart: {
        name: "addPointStart",
        info: {
          en: "Adds a point with control point at the beginning of the bezier path",
          de: "Fügt einen Punkt mit Steuerpunkt am Anfang des Bezier-Pfads hinzu",
        },
        example: "addPointStart(25, 25, 30, 20)",
      },
      removePointEnd: {
        name: "removePointEnd",
        info: {
          en: "Removes the last point of the bezier path",
          de: "Entfernt den letzten Punkt des Bezier-Pfads",
        },
        example: "removePointEnd()",
      },
      removePointStart: {
        name: "removePointStart",
        info: {
          en: "Removes the first point of the bezier path",
          de: "Entfernt den ersten Punkt des Bezier-Pfads",
        },
        example: "removePointStart()",
      },
      shiftX: {
        name: "shiftX",
        info: {
          en: "Shifts the entire bezier path by a delta value in X direction",
          de: "Verschiebt den gesamten Bezier-Pfad um einen Delta-Wert in X-Richtung",
        },
        example: "shiftX(50)",
      },
      getY: {
        name: "getY",
        info: {
          en: "Returns the y-coordinate for a given x-coordinate on the curve",
          de: "Gibt die y-Koordinate für eine gegebene x-Koordinate auf der Kurve zurück",
        },
        example: "getY(100)",
      },
      getX: {
        name: "getX",
        info: {
          en: "Returns the x-coordinate for a given y-coordinate on the curve",
          de: "Gibt die x-Koordinate für eine gegebene y-Koordinate auf der Kurve zurück",
        },
        example: "getX(150)",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
  constructor(points = [], color = 0x000000, thickness = 2) {
    super();
    this.points = points;
    this._color = color;
    this._thickness = thickness;
    this._fillColor = null;
    this._x = 0;
    this._y = 0;
    this.markedX = 0;
    this.markerInitialized = false;
    this.markColor = 0x000000;
    this.markRadius = 3;

    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;

    this.segmentsContainer = new PIXI.Container();
    this.addChild(this.segmentsContainer);
    this.fillGraphics = new PIXI.Graphics();
    this.segmentsContainer.addChild(this.fillGraphics);
    this.lineGraphics = new PIXI.Graphics();
    this.segmentsContainer.addChild(this.lineGraphics);
    this.markedCircle = new PIXI.Graphics();
    this.addChild(this.markedCircle);
    this.vGuideLine = new PIXI.Graphics();
    this.addChild(this.vGuideLine);
    this.hGuideLine = new PIXI.Graphics();
    this.addChild(this.hGuideLine);
    this._redrawAll();

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  set x(value) {
    this._x = value;
    this.position.x = this._x;
  }
  get x() {
    return this._x;
  }
  set y(value) {
    this._y = value;
    this.position.y = this._y;
  }
  get y() {
    return this._y;
  }
  setFillColor(fillColor) {
    this._fillColor = fillColor;
    this._redrawAll();
  }
  setAlpha(alpha) {
    this.alpha = Math.max(0, Math.min(1, alpha));
  }
  setPoints(newPoints) {
    this.points = [...newPoints];
    this._redrawAll();
  }
  addPointEnd(x, y, cx, cy) {
    const point = [x, y, cx, cy];
    this.points.push(point);
    this._redrawAll();
  }
  addPointStart(x, y, cx, cy) {
    const point = [x, y, cx, cy];
    this.points.unshift(point);
    this._redrawAll();
  }
  removePointEnd() {
    if (this.points.length > 0) {
      this.points.pop();
      this._redrawAll();
    }
  }
  removePointStart() {
    if (this.points.length > 0) {
      this.points.shift();
      this._redrawAll();
    }
  }
  shiftX(deltaX) {
    this.segmentsContainer.x += deltaX;
    if (this.markerInitialized) {
      this.markAt(this.markedX - deltaX, this.markColor, this.markRadius);
    }
  }
  addPoint(x, y, cx, cy) {
    this.addPointEnd(x, y, cx, cy);
  }
  removePoint(index) {
    if (index >= 0 && index < this.points.length) {
      this.points.splice(index, 1);
      this._redrawAll();
    }
  }
  updatePoint(index, x, y, cx, cy) {
    if (index >= 0 && index < this.points.length) {
      this.points[index] = [x, y, cx, cy];
      this._redrawAll();
    }
  }
  updatePoints(newPoints) {
    this.setPoints(newPoints);
  }
  _redrawAll() {
    this.fillGraphics.clear();
    this.lineGraphics.clear();
    if (this._fillColor !== null && this.points.length >= 2) {
      this._drawFill();
    }
    if (this.points.length >= 2) {
      this._drawLines();
    }
  }
  _drawFill() {
    this.fillGraphics.beginFill(this._fillColor);
    const startPoint = this.points[0];
    this.fillGraphics.moveTo(startPoint[0], startPoint[1]);
    for (let i = 0; i < this.points.length - 1; i++) {
      const startPoint = this.points[i];
      const endPoint = this.points[i + 1];
      const [x0, y0, cx0, cy0] = startPoint;
      const [x3, y3, cx3, cy3] = endPoint;
      this.fillGraphics.bezierCurveTo(cx0, cy0, cx3, cy3, x3, y3);
    }
    this.fillGraphics.closePath();
    this.fillGraphics.endFill();
  }
  _redrawStrokes() {
    this._redrawAll();
  }
  _drawLines() {
    this.lineGraphics.beginFill(0x000000, 0);
    this.lineGraphics.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    const startPoint = this.points[0];
    this.lineGraphics.moveTo(startPoint[0], startPoint[1]);
    for (let i = 0; i < this.points.length - 1; i++) {
      const startPoint = this.points[i];
      const endPoint = this.points[i + 1];
      const [x0, y0, cx0, cy0] = startPoint;
      const [x3, y3, cx3, cy3] = endPoint;
      this.lineGraphics.bezierCurveTo(cx0, cy0, cx3, cy3, x3, y3);
    }
    if (this._fillColor !== null && this.points.length >= 3) {
      const firstPoint = this.points[0];
      this.lineGraphics.lineTo(firstPoint[0], firstPoint[1]);
    }
    this.lineGraphics.endFill();
  }
  _getYOnCubicBezier(x, p0, p1, p2, p3) {
    let t = 0.5;
    const epsilon = 0.0001;
    const maxIterations = 20;
    for (let i = 0; i < maxIterations; i++) {
      const t2 = t * t;
      const t3 = t2 * t;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const mt3 = mt2 * mt;
      const xt =
        mt3 * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t3 * p3[0];
      const dx = xt - x;
      if (Math.abs(dx) < epsilon) {
        const yt =
          mt3 * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t3 * p3[1];
        return yt;
      }
      const dxdt =
        -3 * mt2 * p0[0] +
        3 * mt2 * p1[0] -
        6 * mt * t * p1[0] +
        6 * mt * t * p2[0] -
        3 * t2 * p2[0] +
        3 * t2 * p3[0];
      if (Math.abs(dxdt) < epsilon) break;
      t = t - dx / dxdt;
      t = Math.max(0, Math.min(1, t));
    }
    return null;
  }
  getY(x) {
    if (this.points.length < 2) return null;
    const adjustedX = x - this.segmentsContainer.x;
    for (let i = 0; i < this.points.length - 1; i++) {
      const startPoint = this.points[i];
      const endPoint = this.points[i + 1];
      const [x0, y0, cx0, cy0] = startPoint;
      const [x3, y3, cx3, cy3] = endPoint;
      const minX = Math.min(x0, x3, cx0, cx3);
      const maxX = Math.max(x0, x3, cx0, cx3);
      if (adjustedX >= minX && adjustedX <= maxX) {
        const y = this._getYOnCubicBezier(
          adjustedX,
          [x0, y0],
          [cx0, cy0],
          [cx3, cy3],
          [x3, y3],
        );
        if (y !== null) return y;
      }
    }
    return null;
  }
  getX(y) {
    if (this.points.length < 2) return null;
    const results = [];
    for (let i = 0; i < this.points.length - 1; i++) {
      const [x0, y0, cx0, cy0] = this.points[i];
      const [x3, y3, cx3, cy3] = this.points[i + 1];
      const minY = Math.min(y0, y3, cy0, cy3);
      const maxY = Math.max(y0, y3, cy0, cy3);
      if (y >= minY && y <= maxY) {
        const startPoints = [0, 0.25, 0.5, 0.75, 1];
        const foundTValues = new Set();
        for (const startT of startPoints) {
          let t = startT;
          const tolerance = 0.0001;
          let iterations = 0;
          const maxIterations = 50;
          while (iterations < maxIterations) {
            const t2 = t * t;
            const t3 = t2 * t;
            const mt = 1 - t;
            const mt2 = mt * mt;
            const mt3 = mt2 * mt;
            const currentY =
              mt3 * y0 + 3 * mt2 * t * cy0 + 3 * mt * t2 * cy3 + t3 * y3;
            const error = Math.abs(currentY - y);
            if (error < tolerance) {
              let isNew = true;
              for (const existingT of foundTValues) {
                if (Math.abs(existingT - t) < 0.01) {
                  isNew = false;
                  break;
                }
              }
              if (isNew && t >= 0 && t <= 1) {
                foundTValues.add(t);
                const x =
                  mt3 * x0 + 3 * mt2 * t * cx0 + 3 * mt * t2 * cx3 + t3 * x3;
                results.push(x);
              }
              break;
            }
            const dydt =
              -3 * mt2 * y0 +
              3 * mt2 * cy0 -
              6 * mt * t * cy0 +
              6 * mt * t * cy3 -
              3 * t2 * cy3 +
              3 * t2 * y3;
            if (Math.abs(dydt) < 0.0001) {
              let lower = 0,
                upper = 1;
              let binaryT = 0.5;
              for (let j = 0; j < 20; j++) {
                const bt2 = binaryT * binaryT;
                const bt3 = bt2 * binaryT;
                const bmt = 1 - binaryT;
                const bmt2 = bmt * bmt;
                const bmt3 = bmt2 * bmt;
                const binaryY =
                  bmt3 * y0 + 3 * bmt2 * binaryT * cy0 + 3 * bmt * bt2 * cy3 + bt3 * y3;
                if (binaryY < y) {
                  lower = binaryT;
                } else {
                  upper = binaryT;
                }
                binaryT = (lower + upper) / 2;
              }
              t = binaryT;
            } else {
              t = t - (currentY - y) / dydt;
              t = Math.max(0, Math.min(1, t));
            }
            iterations++;
          }
        }
      }
    }
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    results.sort((a, b) => a - b);
    const uniqueResults = [];
    for (let i = 0; i < results.length; i++) {
      if (i === 0 || Math.abs(results[i] - results[i - 1]) > 1) {
        uniqueResults.push(results[i]);
      }
    }
    return uniqueResults.length === 1 ? uniqueResults[0] : uniqueResults;
  }
  markAt(x, color = null, radius = null) {
    this.markedX = x;
    if (color !== null) this.markColor = color;
    if (radius !== null) this.markRadius = radius;
    this.markerInitialized = true;
    const y = this.getY(x);
    if (y !== null) {
      this.markedCircle.clear();
      this.markedCircle.beginFill(this.markColor);
      this.markedCircle.drawCircle(x, y, this.markRadius);
      this.markedCircle.endFill();
      this.vGuideLine.clear();
      this.vGuideLine.lineStyle(1, this.markColor, 0.5);
      this.vGuideLine.moveTo(x, 0);
      this.vGuideLine.lineTo(x, y);
      this.hGuideLine.clear();
      this.hGuideLine.lineStyle(1, this.markColor, 0.5);
      this.hGuideLine.moveTo(0, y);
      this.hGuideLine.lineTo(x, y);
    } else {
      this.markedCircle.clear();
      this.vGuideLine.clear();
      this.hGuideLine.clear();
    }
  }
  removeMark() {
    this.markerInitialized = false;
    this.markedCircle.clear();
    this.vGuideLine.clear();
    this.hGuideLine.clear();
  }
  setColor(color) {
    this._color = color;
    this._redrawAll();
  }
  setThickness(thickness) {
    this._thickness = thickness;
    this._redrawAll();
  }
  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  destroy(options) {
    if (this._clickHandler) {
      this.off("pointerdown", this._clickHandler);
    }
    if (this._mouseDownHandler) {
      this.off("pointerdown", this._mouseDownHandler);
    }
    if (this._mouseUpHandler) {
      this.off("pointerup", this._mouseUpHandler);
    }
    if (this._mouseOverHandler) {
      this.off("pointerover", this._mouseOverHandler);
    }
    if (this._mouseOutHandler) {
      this.off("pointerout", this._mouseOutHandler);
    }
    this.fillGraphics.destroy();
    this.lineGraphics.destroy();
    this.markedCircle.destroy();
    this.vGuideLine.destroy();
    this.hGuideLine.destroy();
    super.destroy(options);
  }
};
PixiJSEdu.SplinePath = class SplinePath extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Spline-Kurve aus Punkten",
      en: "Spline curve from points",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      "let mySplinePath = new SplinePath([[0,0], [100,50], [200,100]], 0xff0000, 3, 0);",
    constructor: {
      points: {
        name: "points",
        info: {
          en: "Array of coordinate pairs [[x1,y1], [x2,y2], ...] in pixels",
          de: "Array von Koordinatenpaaren [[x1,y1], [x2,y2], ...] in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Line color in hexadecimal format (e.g. 0xff0000)",
          de: "Linienfarbe im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
        info: {
          en: "Line thickness in pixels",
          de: "Linienstärke in Pixeln",
        },
      },
      tension: {
        name: "tension",
        info: {
          en: "Tension of the spline curve (0 = smooth, 1 = straight lines)",
          de: "Spannung der Spline-Kurve (0 = glatt, 1 = gerade Linien)",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
    },
    methods: {
      setFillColor: {
        name: "setFillColor",
        example: "setFillColor(0xff0000)",
        info: {
          en: "Sets the fill color of the shape",
          de: "Setzt die Füllfarbe der Form",
        },
      },
      setAlpha: {
        name: "setAlpha",
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      setPoints: {
        name: "setPoints",
        info: {
          en: "Replaces the entire point array with a new array",
          de: "Ersetzt das gesamte Punktearray durch ein neues Array",
        },
        example: "setPoints([[0,0], [100,50], [200,100]])",
      },
      addPointEnd: {
        name: "addPointEnd",
        info: {
          en: "Adds a point at the end of the spline",
          de: "Fügt einen Punkt am Ende der Spline hinzu",
        },
        example: "addPointEnd(150, 75)",
      },
      addPointStart: {
        name: "addPointStart",
        info: {
          en: "Adds a point at the beginning of the spline",
          de: "Fügt einen Punkt am Anfang der Spline hinzu",
        },
        example: "addPointStart(25, 25)",
      },
      removePointEnd: {
        name: "removePointEnd",
        info: {
          en: "Removes the last point of the spline",
          de: "Entfernt den letzten Punkt der Spline",
        },
        example: "removePointEnd()",
      },
      removePointStart: {
        name: "removePointStart",
        info: {
          en: "Removes the first point of the spline",
          de: "Entfernt den ersten Punkt der Spline",
        },
        example: "removePointStart()",
      },
      setColor: {
        name: "setColor",
        info: {
          en: "Sets the line color of the spline",
          de: "Setzt die Linienfarbe der Spline",
        },
        example: "setColor(0x00ff00)",
      },
      setThickness: {
        name: "setThickness",
        info: {
          en: "Sets the line thickness of the spline",
          de: "Setzt die Linienstärke der Spline",
        },
        example: "setThickness(5)",
      },
      setTension: {
        name: "setTension",
        example: "setTension(0.5)",
        info: {
          en: "Sets the tension of the spline curve (0 = smooth, 1 = straight lines)",
          de: "Setzt die Spannung der Spline-Kurve (0 = glatt, 1 = gerade Linien)",
        },
      },
      markAt: {
        name: "markAt",
        info: {
          en: "Marks a point on the spline at given x-coordinate with optional color and radius",
          de: "Markiert einen Punkt auf der Spline bei gegebener x-Koordinate mit optionaler Farbe und Radius",
        },
        example: "markAt(100, 0xff0000, 5)",
      },
      markAtXY: {
        name: "markAtXY",
        info: {
          en: "Marks a point at given x and y coordinates with optional color and radius",
          de: "Markiert einen Punkt bei gegebenen x- und y-Koordinaten mit optionaler Farbe und Radius",
        },
        example: "markAtXY(100, 50, 0xff0000, 5)",
      },
      removeMark: {
        name: "removeMark",
        info: {
          en: "Removes the marker from the spline",
          de: "Entfernt die Markierung von der Spline",
        },
        example: "removeMark()",
      },
      showGuideLines: {
        name: "showGuideLines",
        info: {
          en: "Shows guide lines at specified x-coordinate with customizable appearance",
          de: "Zeigt Führungslinien bei angegebener x-Koordinate mit anpassbarem Aussehen",
        },
        example: "showGuideLines(100, 0x00ff00, 2, 0.7)",
      },
      showGuideLinesAtXY: {
        name: "showGuideLinesAtXY",
        info: {
          en: "Shows guide lines at specified x and y coordinates with customizable appearance",
          de: "Zeigt Führungslinien bei angegebenen x- und y-Koordinaten mit anpassbarem Aussehen",
        },
        example: "showGuideLinesAtXY(100, 50, 0x00ff00, 2, 0.7)",
      },
      hideGuideLines: {
        name: "hideGuideLines",
        info: {
          en: "Hides the guide lines",
          de: "Versteckt die Führungslinien",
        },
        example: "hideGuideLines()",
      },
      updateGuideLines: {
        name: "updateGuideLines",
        info: {
          en: "Updates the x-position of existing guide lines",
          de: "Aktualisiert die x-Position der bestehenden Führungslinien",
        },
        example: "updateGuideLines(150)",
      },
      getY: {
        name: "getY",
        info: {
          en: "Returns the y-coordinate for a given x-coordinate on the curve",
          de: "Gibt die y-Koordinate für eine gegebene x-Koordinate auf der Kurve zurück",
        },
        example: "getY(100)",
      },
      getX: {
        name: "getX",
        info: {
          en: "Returns the x-coordinate for a given y-coordinate on the curve",
          de: "Gibt die x-Koordinate für eine gegebene y-Koordinate auf der Kurve zurück",
        },
        example: "getX(150)",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
  constructor(points = [], color = 0x000000, thickness = 2, tension = 0) {
    super();
    this.points = points;
    this._color = color;
    this._thickness = thickness;
    this._tension = tension;
    this.markedX = 0;
    this.markedY = 0;
    this.markerInitialized = false;
    this.markColor = 0x000000;
    this.markRadius = 3;
    this._fillColor = null;
    this._x = 0;
    this._y = 0;
    this._visible = true;
    this._alpha = 1.0;
    this.guideLineInitialized = false;
    this.guideX = 0;
    this.guideY = 0;
    this.guideLineColor = 0x888888;
    this.guideLineThickness = 1;
    this.guideLineAlpha = 0.8;

    this._clickHandler = null;
    this._mouseDownHandler = null;
    this._mouseUpHandler = null;
    this._mouseOverHandler = null;
    this._mouseOutHandler = null;

    this.curveShape = new PIXI.Graphics();
    this.addChild(this.curveShape);
    this.markedCircle = new PIXI.Graphics();
    this.addChild(this.markedCircle);
    this.vGuideLine = new PIXI.Graphics();
    this.addChild(this.vGuideLine);
    this.hGuideLine = new PIXI.Graphics();
    this.addChild(this.hGuideLine);
    this.guideVLine = new PIXI.Graphics();
    this.addChild(this.guideVLine);
    this.guideHLine = new PIXI.Graphics();
    this.addChild(this.guideHLine);
    this._draw();

    this.eventMode = "static";
    this.cursor = "pointer";

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  addPoint(x, y) {
    this.addPointEnd(x, y);
  }
  addPointEnd(x, y) {
    this.points.push([x, y]);
    this._draw();
  }
  addPointStart(x, y) {
    this.points.unshift([x, y]);
    this._draw();
  }
  removePoint(index) {
    if (index >= 0 && index < this.points.length) {
      this.points.splice(index, 1);
      this._draw();
    }
  }
  removePointEnd() {
    if (this.points.length > 0) {
      this.points.pop();
      this._draw();
    }
  }
  removePointStart() {
    if (this.points.length > 0) {
      this.points.shift();
      this._draw();
    }
  }
  updatePoint(index, x, y) {
    if (index >= 0 && index < this.points.length) {
      this.points[index] = [x, y];
      this._draw();
    }
  }
  updatePoints(newPoints) {
    this.setPoints(newPoints);
  }
  setPoints(newPoints) {
    this.points = [...newPoints];
    this._draw();
  }
  setFillColor(fillColor) {
    this._fillColor = fillColor;
    this._draw();
  }
  setColor(color) {
    this._color = color;
    this._draw();
  }
  setTension(tension) {
    this._tension = tension;
    this._draw();
  }
  setThickness(thickness) {
    this._thickness = thickness;
    this._draw();
  }
  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this.alpha = this._alpha;
  }
  get alphaValue() {
    return this._alpha;
  }
  set x(value) {
    this._x = value;
    this.position.x = this._x;
    this._draw();
  }
  get x() {
    return this._x;
  }
  set y(value) {
    this._y = value;
    this.position.y = this._y;
    this._draw();
  }
  get y() {
    return this._y;
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  markAt(x, color = null, radius = null) {
    this.markedX = x;
    if (color !== null) this.markColor = color;
    if (radius !== null) this.markRadius = radius;
    this.markerInitialized = true;
    const y = this.getY(x);
    if (y !== null) {
      this.markedY = y;
      this.markedCircle.clear();
      this.markedCircle.beginFill(this.markColor);
      this.markedCircle.drawCircle(x, y, this.markRadius);
      this.markedCircle.endFill();
      this.vGuideLine.clear();
      this.vGuideLine.lineStyle(1, this.markColor, 0.5);
      this.vGuideLine.moveTo(x, 0);
      this.vGuideLine.lineTo(x, y);
      this.hGuideLine.clear();
      this.hGuideLine.lineStyle(1, this.markColor, 0.5);
      this.hGuideLine.moveTo(0, y);
      this.hGuideLine.lineTo(x, y);
    } else {
      this.markedCircle.clear();
      this.vGuideLine.clear();
      this.hGuideLine.clear();
    }
  }
  markAtXY(x, y, color = null, radius = null) {
    this.markedX = x;
    this.markedY = y;
    if (color !== null) this.markColor = color;
    if (radius !== null) this.markRadius = radius;
    this.markerInitialized = true;
    this.markedCircle.clear();
    this.markedCircle.beginFill(this.markColor);
    this.markedCircle.drawCircle(x, y, this.markRadius);
    this.markedCircle.endFill();
    this.vGuideLine.clear();
    this.vGuideLine.lineStyle(1, this.markColor, 0.5);
    this.vGuideLine.moveTo(x, 0);
    this.vGuideLine.lineTo(x, y);
    this.hGuideLine.clear();
    this.hGuideLine.lineStyle(1, this.markColor, 0.5);
    this.hGuideLine.moveTo(0, y);
    this.hGuideLine.lineTo(x, y);
  }
  removeMark() {
    this.markerInitialized = false;
    this.markedCircle.clear();
    this.vGuideLine.clear();
    this.hGuideLine.clear();
  }
  showGuideLines(x, color = 0x888888, thickness = 1, alpha = 0.8) {
    this.guideX = x;
    this.guideLineColor = color;
    this.guideLineThickness = thickness;
    this.guideLineAlpha = Math.max(0, Math.min(1, alpha));
    this.guideLineInitialized = true;
    const y = this.getY(x);
    if (y !== null) {
      this.guideY = y;
      this.guideVLine.clear();
      this.guideVLine.lineStyle(
        this.guideLineThickness,
        this.guideLineColor,
        this.guideLineAlpha,
      );
      this.guideVLine.beginFill();
      this.guideVLine.moveTo(x, 0);
      this.guideVLine.lineTo(x, y);
      this.guideVLine.endFill();
      this.guideHLine.clear();
      this.guideHLine.lineStyle(
        this.guideLineThickness,
        this.guideLineColor,
        this.guideLineAlpha,
      );
      this.guideHLine.beginFill();
      this.guideHLine.moveTo(0, y);
      this.guideHLine.lineTo(x, y);
      this.guideHLine.endFill();
    } else {
      this.guideVLine.clear();
      this.guideHLine.clear();
    }
  }
  showGuideLinesAtXY(x, y, color = 0x888888, thickness = 1, alpha = 0.8) {
    this.guideX = x;
    this.guideY = y;
    this.guideLineColor = color;
    this.guideLineThickness = thickness;
    this.guideLineAlpha = Math.max(0, Math.min(1, alpha));
    this.guideLineInitialized = true;
    this.guideVLine.clear();
    this.guideVLine.lineStyle(
      this.guideLineThickness,
      this.guideLineColor,
      this.guideLineAlpha,
    );
    this.guideVLine.beginFill();
    this.guideVLine.moveTo(x, 0);
    this.guideVLine.lineTo(x, y);
    this.guideVLine.endFill();
    this.guideHLine.clear();
    this.guideHLine.lineStyle(
      this.guideLineThickness,
      this.guideLineColor,
      this.guideLineAlpha,
    );
    this.guideHLine.beginFill();
    this.guideHLine.moveTo(0, y);
    this.guideHLine.lineTo(x, y);
    this.guideHLine.endFill();
  }
  hideGuideLines() {
    this.guideLineInitialized = false;
    this.guideVLine.clear();
    this.guideHLine.clear();
  }
  updateGuideLines(x) {
    if (this.guideLineInitialized) {
      this.showGuideLines(
        x,
        this.guideLineColor,
        this.guideLineThickness,
        this.guideLineAlpha,
      );
    }
  }
  setGuideLineStyle(color, thickness, alpha) {
    this.guideLineColor = color;
    this.guideLineThickness = thickness;
    this.guideLineAlpha = Math.max(0, Math.min(1, alpha));
    if (this.guideLineInitialized) {
      this.showGuideLines(
        this.guideX,
        this.guideLineColor,
        this.guideLineThickness,
        this.guideLineAlpha,
      );
    }
  }
  _redrawStrokes() {
    this._draw();
  }
  _draw() {
    const graphics = this.curveShape;
    graphics.clear();
    graphics.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    if (this._fillColor !== null) {
      graphics.beginFill(this._fillColor);
    } else {
      graphics.beginFill(0x000000, 0);
    }
    if (this.points.length > 1) {
      const f = (1 - this._tension) / 6;
      const [x0, y0] = this.points[0];
      graphics.moveTo(x0, y0);
      for (let i = 0; i < this.points.length - 1; i++) {
        const p0 = this.points[i === 0 ? i : i - 1];
        const p1 = this.points[i];
        const p2 = this.points[i + 1];
        const p3 = this.points[i + 2] || p2;
        const controlX1 = p1[0] + (p2[0] - p0[0]) * f;
        const controlY1 = p1[1] + (p2[1] - p0[1]) * f;
        const controlX2 = p2[0] - (p3[0] - p1[0]) * f;
        const controlY2 = p2[1] - (p3[1] - p1[1]) * f;
        graphics.bezierCurveTo(
          controlX1,
          controlY1,
          controlX2,
          controlY2,
          p2[0],
          p2[1],
        );
      }
      const [xn, yn] = this.points[this.points.length - 1];
      if (x0 === xn && y0 === yn) {
        graphics.closePath();
      }
      graphics.endFill();
    }
  }
  _bezierPoint(t, p0, p1, p2, p3) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (1 - t) * (1 - t) * (1 - t) * p0 +
      3 * (1 - t) * (1 - t) * t * p1 +
      3 * (1 - t) * t * t * p2 +
      t3 * p3
    );
  }
  getY(x) {
    if (this.points.length < 2) return null;
    const sortedPoints = [...this.points].sort((a, b) => a[0] - b[0]);
    const f = (1 - this._tension) / 6;
    for (let i = 0; i < sortedPoints.length - 1; i++) {
      let p0 = sortedPoints[i === 0 ? i : i - 1];
      let p1 = sortedPoints[i];
      let p2 = sortedPoints[i + 1];
      let p3 = sortedPoints[i + 2] || p2;
      const controlX1 = p1[0] + (p2[0] - p0[0]) * f;
      const controlY1 = p1[1] + (p2[1] - p0[1]) * f;
      const controlX2 = p2[0] - (p3[0] - p1[0]) * f;
      const controlY2 = p2[1] - (p3[1] - p1[1]) * f;
      if (p1[0] <= x && x <= p2[0]) {
        let t = 0.5;
        const tolerance = 0.0001;
        let lower = 0,
          upper = 1;
        while (upper - lower > tolerance) {
          const curveX = this._bezierPoint(
            t,
            p1[0],
            controlX1,
            controlX2,
            p2[0],
          );
          if (curveX < x) {
            lower = t;
          } else {
            upper = t;
          }
          t = (lower + upper) / 2;
        }
        return this._bezierPoint(t, p1[1], controlY1, controlY2, p2[1]);
      }
    }
    return null;
  }
  getX(y) {
    if (this.points.length < 2) return null;
    const results = [];
    const sortedPoints = [...this.points].sort((a, b) => a[0] - b[0]);
    const f = (1 - this._tension) / 6;
    for (let i = 0; i < sortedPoints.length - 1; i++) {
      let p0 = sortedPoints[i === 0 ? i : i - 1];
      let p1 = sortedPoints[i];
      let p2 = sortedPoints[i + 1];
      let p3 = sortedPoints[i + 2] || p2;
      const controlX1 = p1[0] + (p2[0] - p0[0]) * f;
      const controlY1 = p1[1] + (p2[1] - p0[1]) * f;
      const controlX2 = p2[0] - (p3[0] - p1[0]) * f;
      const controlY2 = p2[1] - (p3[1] - p1[1]) * f;
      const minY = Math.min(p1[1], p2[1]);
      const maxY = Math.max(p1[1], p2[1]);
      const bezierMinY = Math.min(minY, controlY1, controlY2);
      const bezierMaxY = Math.max(maxY, controlY1, controlY2);
      if (y >= bezierMinY && y <= bezierMaxY) {
        const startPoints = [0, 0.25, 0.5, 0.75, 1];
        const foundTValues = new Set();
        for (const startT of startPoints) {
          let t = startT;
          const tolerance = 0.0001;
          let iterations = 0;
          const maxIterations = 50;
          while (iterations < maxIterations) {
            const currentY = this._bezierPoint(
              t,
              p1[1],
              controlY1,
              controlY2,
              p2[1],
            );
            const error = Math.abs(currentY - y);
            if (error < tolerance) {
              let isNew = true;
              for (const existingT of foundTValues) {
                if (Math.abs(existingT - t) < 0.01) {
                  isNew = false;
                  break;
                }
              }
              if (isNew && t >= 0 && t <= 1) {
                foundTValues.add(t);
                const x = this._bezierPoint(
                  t,
                  p1[0],
                  controlX1,
                  controlX2,
                  p2[0],
                );
                results.push(x);
              }
              break;
            }
            const dt = 0.001;
            const y1 = this._bezierPoint(
              t - dt,
              p1[1],
              controlY1,
              controlY2,
              p2[1],
            );
            const y2 = this._bezierPoint(
              t + dt,
              p1[1],
              controlY1,
              controlY2,
              p2[1],
            );
            const derivative = (y2 - y1) / (2 * dt);
            if (Math.abs(derivative) < 0.0001) {
              let lower = 0,
                upper = 1;
              let binaryT = 0.5;
              for (let j = 0; j < 20; j++) {
                const binaryY = this._bezierPoint(
                  binaryT,
                  p1[1],
                  controlY1,
                  controlY2,
                  p2[1],
                );
                if (binaryY < y) {
                  lower = binaryT;
                } else {
                  upper = binaryT;
                }
                binaryT = (lower + upper) / 2;
              }
              t = binaryT;
            } else {
              t = t - (currentY - y) / derivative;
              t = Math.max(0, Math.min(1, t));
            }
            iterations++;
          }
        }
      }
    }
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    results.sort((a, b) => a - b);
    const uniqueResults = [];
    for (let i = 0; i < results.length; i++) {
      if (i === 0 || Math.abs(results[i] - results[i - 1]) > 1) {
        uniqueResults.push(results[i]);
      }
    }
    return uniqueResults.length === 1 ? uniqueResults[0] : uniqueResults;
  }

  destroy(options) {
    if (this._clickHandler) {
      this.off("pointerdown", this._clickHandler);
    }
    if (this._mouseDownHandler) {
      this.off("pointerdown", this._mouseDownHandler);
    }
    if (this._mouseUpHandler) {
      this.off("pointerup", this._mouseUpHandler);
    }
    if (this._mouseOverHandler) {
      this.off("pointerover", this._mouseOverHandler);
    }
    if (this._mouseOutHandler) {
      this.off("pointerout", this._mouseOutHandler);
    }
    this.curveShape.destroy();
    this.markedCircle.destroy();
    this.vGuideLine.destroy();
    this.hGuideLine.destroy();
    this.guideVLine.destroy();
    this.guideHLine.destroy();

    super.destroy(options);
  }
};
PixiJSEdu.Arrow = class Arrow extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Pfeil mit Linie und Spitze",
      en: "Arrow with line and head",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myArrow = new Arrow(0, 0, 100, 50, 0xff0000, 3, 15, 8);",
    constructor: {
      startX: {
        name: "startX",
        info: {
          en: "X start coordinate of the line",
          de: "X-Startkoordinate der Linie",
        },
      },
      startY: {
        name: "startY",
        info: {
          en: "Y start coordinate of the line",
          de: "Y-Startkoordinate der Linie",
        },
      },
      endX: {
        name: "endX",
        info: {
          en: "X end coordinate of the line",
          de: "X-Endkoordinate der Linie",
        },
      },
      endY: {
        name: "endY",
        info: {
          en: "Y end coordinate of the line",
          de: "Y-Endkoordinate der Linie",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color of the line in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe der Linie im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
        info: {
          en: "Line thickness in pixels",
          de: "Linienstärke in Pixeln",
        },
      },
      arrowHeadLength: {
        name: "arrowHeadLength",
        info: {
          en: "Length of the arrow head in pixels",
          de: "Länge der Pfeilspitze in Pixeln",
        },
      },
      arrowHeadWidth: {
        name: "arrowHeadWidth",
        info: {
          en: "Width of the arrow head in pixels",
          de: "Breite der Pfeilspitze in Pixeln",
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
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setColor: {
        example: "setColor(0xff0000)",
        info: {
          en: "Changes the color of the line",
          de: "Ändert die Farbe der Linie",
        },
      },
      setThickness: {
        example: "setThickness(2)",
        info: {
          en: "Sets the line thickness",
          de: "Setzt die Linienstärke",
        },
      },
      setStrokeDash: {
        example: "setStrokeDash([5, 5])",
        info: {
          en: "Creates a dashed line with pattern",
          de: "Erstellt eine gestrichelte Linie mit Muster",
        },
      },
      setStart: {
        example: "setStart(0, 0)",
        info: {
          en: "Sets the start point of the line",
          de: "Setzt den Startpunkt der Linie",
        },
      },
      setEnd: {
        example: "setEnd(100, 100)",
        info: {
          en: "Sets the end point of the line",
          de: "Setzt den Endpunkt der Linie",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      setOutline: {
        example: "setOutline(0.5, 0xffffff)",
        info: {
          en: "Enables outline with thickness and color",
          de: "Aktiviert Kontur mit Stärke und Farbe",
        },
      },
      removeOutline: {
        example: "removeOutline()",
        info: {
          en: "Disables the outline",
          de: "Deaktiviert die Kontur",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
    startX,
    startY,
    endX,
    endY,
    color = 0xff0000,
    thickness = 2,
    arrowHeadLength = 10,
    arrowHeadWidth = 6,
  ) {
    super();
    this._startX = startX;
    this._startY = startY;
    this._endX = endX;
    this._endY = endY;
    this._color = color;
    this._arrowHeadLength = arrowHeadLength;
    this._arrowHeadWidth = arrowHeadWidth;
    this._thickness = thickness;
    this._visible = true;
    this._alpha = 1.0;
    this._outlineEnabled = false;
    this._outlineThickness = 0.5;
    this._outlineColor = 0xffffff;
    this._rotationDegrees = 0;

    this.outlineContainer = new PIXI.Container();
    this.addChild(this.outlineContainer);
    this.mainContainer = new PIXI.Container();
    this.addChild(this.mainContainer);
    this.arrowOutlineGraphics = new PIXI.Graphics();
    this.outlineContainer.addChild(this.arrowOutlineGraphics);
    this.lineOutlineGraphics = new PIXI.Graphics();
    this.outlineContainer.addChild(this.lineOutlineGraphics);
    this.arrowGraphics = new PIXI.Graphics();
    this.mainContainer.addChild(this.arrowGraphics);
    this.lineGraphics = new PIXI.Graphics();
    this.mainContainer.addChild(this.lineGraphics);
    this._draw();
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  _draw() {
    const dx = this._endX - this._startX;
    const dy = this._endY - this._startY;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angleRad = Math.atan2(dy, dx);
    if (this._outlineEnabled) {
      this.lineOutlineGraphics.clear();
      this.lineOutlineGraphics.lineStyle(
        pixiEffectiveStrokeWidth(this, this._thickness + this._outlineThickness * 2),
        this._outlineColor,
      );
      this.lineOutlineGraphics.beginFill();
      this.lineOutlineGraphics.moveTo(0, 0);
      this.lineOutlineGraphics.lineTo(
        length - this._arrowHeadLength + this._outlineThickness,
        0,
      );
      this.lineOutlineGraphics.endFill();
      this.lineOutlineGraphics.x = this._startX;
      this.lineOutlineGraphics.y = this._startY;
      this.lineOutlineGraphics.rotation = angleRad;
      this.arrowOutlineGraphics.clear();
      this.arrowOutlineGraphics.beginFill(this._outlineColor);
      const offset = this._outlineThickness;
      const A = { x: 0, y: 0 };
      const B = { x: -this._arrowHeadLength, y: -this._arrowHeadWidth / 2 };
      const C = { x: -this._arrowHeadLength, y: this._arrowHeadWidth / 2 };
      const BA = { x: A.x - B.x, y: A.y - B.y };
      const CA = { x: A.x - C.x, y: A.y - C.y };
      const lenBA = Math.sqrt(BA.x * BA.x + BA.y * BA.y);
      const lenCA = Math.sqrt(CA.x * CA.x + CA.y * CA.y);
      BA.x /= lenBA;
      BA.y /= lenBA;
      CA.x /= lenCA;
      CA.y /= lenCA;
      const dotProduct = BA.x * CA.x + BA.y * CA.y;
      const angleAtTip = Math.acos(Math.max(-1, Math.min(1, dotProduct)));
      const miterLimit = 10;
      const halfAngle = angleAtTip / 2;
      const miterLength = offset / Math.sin(halfAngle);
      const maxMiterLength = offset * miterLimit;
      function getNormal(p1, p2) {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        return { x: -dy / len, y: dx / len };
      }
      function offsetLine(p1, p2, offset) {
        const normal = getNormal(p1, p2);
        return {
          p1: { x: p1.x + normal.x * offset, y: p1.y + normal.y * offset },
          p2: { x: p2.x + normal.x * offset, y: p2.y + normal.y * offset },
        };
      }
      function lineIntersection(line1, line2) {
        const x1 = line1.p1.x,
          y1 = line1.p1.y;
        const x2 = line1.p2.x,
          y2 = line1.p2.y;
        const x3 = line2.p1.x,
          y3 = line2.p1.y;
        const x4 = line2.p2.x,
          y4 = line2.p2.y;
        const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(denom) < 0.0001) return null;
        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
        return {
          x: x1 + t * (x2 - x1),
          y: y1 + t * (y2 - y1),
        };
      }
      const lineAB = offsetLine(A, B, offset);
      const lineBC = offsetLine(B, C, offset);
      const lineCA = offsetLine(C, A, offset);
      let A_outline = lineIntersection(lineCA, lineAB);
      const B_outline = lineIntersection(lineAB, lineBC);
      const C_outline = lineIntersection(lineBC, lineCA);
      if (A_outline && miterLength > maxMiterLength) {
        const dirX = A_outline.x - A.x;
        const dirY = A_outline.y - A.y;
        const dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
        A_outline = {
          x: A.x + (dirX / dirLen) * maxMiterLength,
          y: A.y + (dirY / dirLen) * maxMiterLength,
        };
        const bisector = {
          x: (BA.x + CA.x) / 2,
          y: (BA.y + CA.y) / 2,
        };
        const bisectorLen = Math.sqrt(
          bisector.x * bisector.x + bisector.y * bisector.y,
        );
        bisector.x /= bisectorLen;
        bisector.y /= bisectorLen;
        const perpX = -bisector.y;
        const perpY = bisector.x;
        const bevelWidth = offset * 0.5;
        const bevel1 = {
          x: A.x + bisector.x * maxMiterLength + perpX * bevelWidth,
          y: A.y + bisector.y * maxMiterLength + perpY * bevelWidth,
        };
        const bevel2 = {
          x: A.x + bisector.x * maxMiterLength - perpX * bevelWidth,
          y: A.y + bisector.y * maxMiterLength - perpY * bevelWidth,
        };
        if (B_outline && C_outline) {
          this.arrowOutlineGraphics.moveTo(bevel1.x, bevel1.y);
          this.arrowOutlineGraphics.lineTo(bevel2.x, bevel2.y);
          this.arrowOutlineGraphics.lineTo(B_outline.x, B_outline.y);
          this.arrowOutlineGraphics.lineTo(C_outline.x, C_outline.y);
          this.arrowOutlineGraphics.lineTo(bevel1.x, bevel1.y);
        }
      } else {
        if (A_outline && B_outline && C_outline) {
          this.arrowOutlineGraphics.moveTo(A_outline.x, A_outline.y);
          this.arrowOutlineGraphics.lineTo(B_outline.x, B_outline.y);
          this.arrowOutlineGraphics.lineTo(C_outline.x, C_outline.y);
          this.arrowOutlineGraphics.lineTo(A_outline.x, A_outline.y);
        }
      }
      this.arrowOutlineGraphics.endFill();
      this.arrowOutlineGraphics.x = this._endX;
      this.arrowOutlineGraphics.y = this._endY;
      this.arrowOutlineGraphics.rotation = angleRad;
    } else {
      this.lineOutlineGraphics.clear();
      this.arrowOutlineGraphics.clear();
    }
    this.lineGraphics.clear();
    this.lineGraphics.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    this.lineGraphics.beginFill();
    const shaftLength = length - this._arrowHeadLength;
    if (this._dashPattern && this._dashPattern.length) {
      // Gestrichelt wie Line._drawDashedLine (18.12.2026, Martin: stand in der Referenz, fehlte)
      let d = 0, i = 0, on = true;
      while (d < shaftLength) {
        const seg = Math.min(Math.max(0.5, Number(this._dashPattern[i]) || 0), shaftLength - d);
        if (on) {
          this.lineGraphics.moveTo(d, 0);
          this.lineGraphics.lineTo(d + seg, 0);
        }
        d += seg;
        i = (i + 1) % this._dashPattern.length;
        on = !on;
      }
    } else {
      this.lineGraphics.moveTo(0, 0);
      this.lineGraphics.lineTo(shaftLength, 0);
    }
    this.lineGraphics.endFill();
    this.lineGraphics.x = this._startX;
    this.lineGraphics.y = this._startY;
    this.lineGraphics.rotation = angleRad;
    this.arrowGraphics.clear();
    this.arrowGraphics.lineStyle(pixiEffectiveStrokeWidth(this, 1), this._color);
    this.arrowGraphics.beginFill(this._color);
    this.arrowGraphics.moveTo(0, 0);
    this.arrowGraphics.lineTo(
      -this._arrowHeadLength,
      -this._arrowHeadWidth / 2,
    );
    this.arrowGraphics.lineTo(-this._arrowHeadLength, this._arrowHeadWidth / 2);
    this.arrowGraphics.lineTo(0, 0);
    this.arrowGraphics.endFill();
    this.arrowGraphics.x = this._endX;
    this.arrowGraphics.y = this._endY;
    this.arrowGraphics.rotation = angleRad;
    this.lineGraphics.alpha = this._alpha;
    this.arrowGraphics.alpha = this._alpha;
    this.lineOutlineGraphics.alpha = this._alpha;
    this.arrowOutlineGraphics.alpha = this._alpha;
  }
  setStart(x, y) {
    this._startX = x;
    this._startY = y;
    this._draw();
    return this;
  }
  setEnd(x, y) {
    this._endX = x;
    this._endY = y;
    this._draw();
    return this;
  }
  setColor(color) {
    this._color = color;
    this._draw();
    return this;
  }
  setThickness(thickness) {
    this._thickness = thickness;
    this._draw();
    return this;
  }
  setArrowHead(length, width) {
    this._arrowHeadLength = length;
    this._arrowHeadWidth = width;
    this._draw();
    return this;
  }
  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._draw();
    return this;
  }
  setOutline(thickness = 0.5, color = 0xffffff) {
    this._outlineEnabled = true;
    this._outlineThickness = thickness;
    this._outlineColor = color;
    this._draw();
    return this;
  }
  setStrokeDash(pattern) {
    this._dashPattern = Array.isArray(pattern) && pattern.length ? pattern : null;
    this._draw();
    return this;
  }
  removeOutline() {
    this._outlineEnabled = false;
    this._draw();
    return this;
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._draw();
  }
  get alpha() {
    return this._alpha;
  }

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    super.rotation = degrees * (Math.PI / 180);
  }

  get rotation() {
    return this._rotationDegrees;
  }

  get startX() {
    return this._startX;
  }

  get startY() {
    return this._startY;
  }

  get endX() {
    return this._endX;
  }

  get endY() {
    return this._endY;
  }
};

PixiJSEdu.Parallelogram = class Parallelogram extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Parallelogramm aus zwei Vektoren",
      en: "Parallelogram from two vectors",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      "let myParallelogram = new Parallelogram(0, 0, 100, 0, 50, 50, 0x00ff00);",
    constructor: {
      originX: {
        name: "originX",
        info: {
          en: "X coordinate of the origin point",
          de: "X-Koordinate des Ursprungspunkts",
        },
      },
      originY: {
        name: "originY",
        info: {
          en: "Y coordinate of the origin point",
          de: "Y-Koordinate des Ursprungspunkts",
        },
      },
      vector1X: {
        name: "vector1X",
        info: {
          en: "X coordinate of the first vector endpoint",
          de: "X-Koordinate des ersten Vektorendpunkts",
        },
      },
      vector1Y: {
        name: "vector1Y",
        info: {
          en: "Y coordinate of the first vector endpoint",
          de: "Y-Koordinate des ersten Vektorendpunkts",
        },
      },
      vector2X: {
        name: "vector2X",
        info: {
          en: "X coordinate of the second vector endpoint",
          de: "X-Koordinate des zweiten Vektorendpunkts",
        },
      },
      vector2Y: {
        name: "vector2Y",
        info: {
          en: "Y coordinate of the second vector endpoint",
          de: "Y-Koordinate des zweiten Vektorendpunkts",
        },
      },
      fillColor: {
        name: "fillColor",
        info: {
          en: "Fill color in hexadecimal format (e.g. 0x00ff00)",
          de: "Füllfarbe im Hexadezimalformat (z.B. 0x00ff00)",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setFillColor: {
        name: "setFillColor",
        info: {
          en: "Sets the fill color of the parallelogram",
          de: "Setzt die Füllfarbe des Parallelogramms",
        },
        example: "setFillColor(0xff0000)",
      },
      setAlpha: {
        name: "setAlpha",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "setAlpha(0.5)",
      },
      setOrigin: {
        name: "setOrigin",
        info: {
          en: "Sets the origin point of the parallelogram",
          de: "Setzt den Ursprungspunkt des Parallelogramms",
        },
        example: "setOrigin(50, 50)",
      },
      setVector1: {
        name: "setVector1",
        info: {
          en: "Sets the endpoint of the first vector",
          de: "Setzt den Endpunkt des ersten Vektors",
        },
        example: "setVector1(150, 100)",
      },
      setVector2: {
        name: "setVector2",
        info: {
          en: "Sets the endpoint of the second vector",
          de: "Setzt den Endpunkt des zweiten Vektors",
        },
        example: "setVector2(100, 150)",
      },
      getResultantEndpoint: {
        name: "getResultantEndpoint",
        info: {
          en: "Returns the endpoint of the resultant vector",
          de: "Gibt den Endpunkt des resultierenden Vektors zurück",
        },
        example: "getResultantEndpoint()",
      },
      showVectors: {
        name: "showVectors",
        info: {
          en: "Shows/hides the vector arrows",
          de: "Zeigt/versteckt die Vektorpfeile",
        },
        example: "showVectors(true)",
      },
      showResultant: {
        name: "showResultant",
        info: {
          en: "Shows/hides the resultant vector arrow",
          de: "Zeigt/versteckt den resultierenden Vektorpfeil",
        },
        example: "showResultant(true)",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
    originX,
    originY,
    vector1X,
    vector1Y,
    vector2X,
    vector2Y,
    fillColor = 0x00ff00,
  ) {
    super();

    this._originX = originX;
    this._originY = originY;
    this._vector1X = vector1X;
    this._vector1Y = vector1Y;
    this._vector2X = vector2X;
    this._vector2Y = vector2Y;

    this._fillColor = fillColor;
    this._alpha = 1.0;
    this._savedAlpha = 1.0;
    this._visible = true;

    this._showVectors = false;
    this._showResultant = false;

    this.parallelogramGraphics = new PIXI.Graphics();
    this.addChild(this.parallelogramGraphics);

    this.vectorsContainer = new PIXI.Container();
    this.addChild(this.vectorsContainer);

    this.vector1Arrow = null;
    this.vector2Arrow = null;
    this.resultantArrow = null;

    this._draw();

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    this.parallelogramGraphics.clear();

    if (!this._visible) return;

    const p1 = { x: this._originX, y: this._originY };
    const p2 = { x: this._vector1X, y: this._vector1Y };
    const p3 = { x: this._vector2X, y: this._vector2Y };

    const resultant = this.getResultantEndpoint();
    const p4 = { x: resultant.x, y: resultant.y };

    this.parallelogramGraphics.beginFill(this._fillColor, this._alpha);

    this.parallelogramGraphics.moveTo(p1.x, p1.y);
    this.parallelogramGraphics.lineTo(p2.x, p2.y);
    this.parallelogramGraphics.lineTo(p4.x, p4.y);
    this.parallelogramGraphics.lineTo(p3.x, p3.y);
    this.parallelogramGraphics.lineTo(p1.x, p1.y);

    this.parallelogramGraphics.endFill();

    this._updateVectorArrows();
  }

  _updateVectorArrows() {
    if (this.vector1Arrow) {
      this.vectorsContainer.removeChild(this.vector1Arrow);
      this.vector1Arrow.destroy();
      this.vector1Arrow = null;
    }
    if (this.vector2Arrow) {
      this.vectorsContainer.removeChild(this.vector2Arrow);
      this.vector2Arrow.destroy();
      this.vector2Arrow = null;
    }
    if (this.resultantArrow) {
      this.vectorsContainer.removeChild(this.resultantArrow);
      this.resultantArrow.destroy();
      this.resultantArrow = null;
    }

    if (this._showVectors) {
      this.vector1Arrow = new PixiJSEdu.Arrow(
        this._originX,
        this._originY,
        this._vector1X,
        this._vector1Y,
        0xff0000,
        3,
        15,
        10,
      );
      this.vectorsContainer.addChild(this.vector1Arrow);

      this.vector2Arrow = new PixiJSEdu.Arrow(
        this._originX,
        this._originY,
        this._vector2X,
        this._vector2Y,
        0x0000ff,
        3,
        15,
        10,
      );
      this.vectorsContainer.addChild(this.vector2Arrow);
    }

    if (this._showResultant) {
      const resultant = this.getResultantEndpoint();
      this.resultantArrow = new PixiJSEdu.Arrow(
        this._originX,
        this._originY,
        resultant.x,
        resultant.y,
        0x000000,
        4,
        20,
        12,
      );
      this.vectorsContainer.addChild(this.resultantArrow);
    }
  }

  getResultantEndpoint() {
    const v1 = {
      x: this._vector1X - this._originX,
      y: this._vector1Y - this._originY,
    };
    const v2 = {
      x: this._vector2X - this._originX,
      y: this._vector2Y - this._originY,
    };

    return {
      x: this._originX + v1.x + v2.x,
      y: this._originY + v1.y + v2.y,
    };
  }

  setFillColor(color) {
    this._fillColor = color;
    this._draw();
    return this;
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._savedAlpha = this._alpha;
    this._draw();
    return this;
  }

  setOrigin(x, y) {
    this._originX = x;
    this._originY = y;
    this._draw();
    return this;
  }

  setVector1(x, y) {
    this._vector1X = x;
    this._vector1Y = y;
    this._draw();
    return this;
  }

  setVector2(x, y) {
    this._vector2X = x;
    this._vector2Y = y;
    this._draw();
    return this;
  }

  showVectors(show) {
    this._showVectors = show;
    this._updateVectorArrows();
    return this;
  }

  showResultant(show) {
    this._showResultant = show;
    this._updateVectorArrows();
    return this;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._savedAlpha = this._alpha;
    this._draw();
  }

  get alpha() {
    return this._alpha;
  }

  destroy(options) {
    if (this.vector1Arrow) this.vector1Arrow.destroy();
    if (this.vector2Arrow) this.vector2Arrow.destroy();
    if (this.resultantArrow) this.resultantArrow.destroy();

    this.parallelogramGraphics.destroy();
    this.vectorsContainer.destroy();

    super.destroy(options);
  }
};

PixiJSEdu.PointLabel = class PointLabel extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Beschriftung für einen Punkt",
      en: "Label for a point",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myPointLabel = new PointLabel(100, 100, "P", 15, -15, "Arial", 16, 0x000000);',
    constructor: {
      pointX: {
        name: "pointX",
        info: {
          en: "X coordinate of the reference point",
          de: "X-Koordinate des Referenzpunkts",
        },
      },
      pointY: {
        name: "pointY",
        info: {
          en: "Y coordinate of the reference point",
          de: "Y-Koordinate des Referenzpunkts",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Text to display as label (supports <b>, <i>, <sub> and <sup> tags, also combined and nested)",
          de: "Text, der als Beschriftung angezeigt wird (unterstützt die Tags <b>, <i>, <sub> und <sup>, auch kombiniert und verschachtelt)",
        },
      },
      offsetX: {
        name: "offsetX",
        info: {
          en: "Horizontal offset from the reference point",
          de: "Horizontaler Versatz vom Referenzpunkt",
        },
      },
      offsetY: {
        name: "offsetY",
        info: {
          en: "Vertical offset from the reference point",
          de: "Vertikaler Versatz vom Referenzpunkt",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family for the text",
          de: "Schriftart für den Text",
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
          en: "Color of the text in hexadecimal format",
          de: "Farbe des Textes im Hexadezimalformat",
        },
      },
      backgroundColor: {
        name: "backgroundColor",
        info: {
          en: "Background color for the label (optional)",
          de: "Hintergrundfarbe für die Beschriftung (optional)",
        },
      },
      padding: {
        name: "padding",
        info: {
          en: "Padding around the text",
          de: "Innenabstand um den Text",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setText: {
        example: 'setText("<b>F</b><sub>res</sub> = <i>m</i> · <i>a</i>")',
        info: {
          en: "Changes the text of the label (supports <b>, <i>, <sub> and <sup> tags)",
          de: "Ändert den Text der Beschriftung (unterstützt die Tags <b>, <i>, <sub> und <sup>)",
        },
      },
      setTextColor: {
        example: "setTextColor(0xff0000)",
        info: {
          en: "Changes the color of the text",
          de: "Ändert die Farbe des Textes",
        },
      },
      setFontSize: {
        example: "setFontSize(16)",
        info: {
          en: "Sets the font size in pixels",
          de: "Setzt die Schriftgröße in Pixeln",
        },
      },
      setPoint: {
        example: "setPoint(100, 100)",
        info: {
          en: "Sets the reference point position",
          de: "Setzt die Position des Referenzpunkts",
        },
      },
      setOffset: {
        example: "setOffset(10, -5)",
        info: {
          en: "Sets the offset from the reference point",
          de: "Setzt den Versatz vom Referenzpunkt",
        },
      },
      setBackgroundColor: {
        example: "setBackgroundColor(0xffffff)",
        info: {
          en: "Sets the background color of the label",
          de: "Setzt die Hintergrundfarbe der Beschriftung",
        },
      },
      setPadding: {
        example: "setPadding(5)",
        info: {
          en: "Sets the padding around the text",
          de: "Setzt den Innenabstand um den Text",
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
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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
    pointX,
    pointY,
    label,
    offsetX = 10,
    offsetY = -10,
    font = "Arial",
    fontSize = 12,
    textColor = 0x000000,
    backgroundColor = null,
    padding = 2,
  ) {
    super();

    this._pointX = pointX;
    this._pointY = pointY;
    this._text = label;
    this._offsetX = offsetX;
    this._offsetY = offsetY;
    this._fontFamily = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._backgroundColor = backgroundColor;
    this._padding = padding;
    this._visible = true;
    this._alpha = 1.0;

    this.backgroundGraphics = new PIXI.Graphics();
    this.addChild(this.backgroundGraphics);

    this.textContainer = new PIXI.Container();
    this.addChild(this.textContainer);

    this._createTextElements();

    this._updatePosition();

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _parseHTMLText(htmlText) {
    const segments = [];
    const tagRegex = /<\/?(\w+)>/g;
    let lastIndex = 0;
    let bold = false;
    let italic = false;
    let type = "normal";
    const typeStack = [];
    let match;

    while ((match = tagRegex.exec(htmlText)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          text: htmlText.substring(lastIndex, match.index),
          type: type,
          bold: bold,
          italic: italic,
        });
      }

      const isClosing = match[0].startsWith("</");
      const tagName = match[1].toLowerCase();

      if (!isClosing) {
        if (tagName === "b") bold = true;
        else if (tagName === "i") italic = true;
        else if (tagName === "sub" || tagName === "sup") {
          typeStack.push(type);
          type = tagName;
        }
      } else {
        if (tagName === "b") bold = false;
        else if (tagName === "i") italic = false;
        else if (tagName === "sub" || tagName === "sup") {
          type = typeStack.pop() || "normal";
        }
      }

      lastIndex = tagRegex.lastIndex;
    }

    if (lastIndex < htmlText.length) {
      segments.push({
        text: htmlText.substring(lastIndex),
        type: type,
        bold: bold,
        italic: italic,
      });
    }

    return segments;
  }

  _createTextElements() {
    this.textContainer.removeChildren();

    const segments = this._parseHTMLText(this._text);
    let currentX = 0;

    segments.forEach((segment) => {
      const fontSize =
        segment.type === "normal" ? this._fontSize : this._fontSize * 0.7;

      const textObj = new PIXI.Text(segment.text, {
        fontFamily: this._fontFamily,
        fontSize: fontSize,
        fill: this._textColor,
        align: "center",
        fontWeight: segment.bold ? "bold" : "normal",
        fontStyle: segment.italic ? "italic" : "normal",
      });

      textObj.x = currentX;

      if (segment.type === "sub") {
        textObj.y = this._fontSize * 0.3 + 2;
      } else if (segment.type === "sup") {
        textObj.y = -this._fontSize * 0.3;
      } else {
        textObj.y = 0;
      }

      this.textContainer.addChild(textObj);
      currentX += textObj.width;
    });

    const bounds = this.textContainer.getBounds();
    this.textContainer.pivot.x = bounds.width / 2;
    this.textContainer.pivot.y = bounds.height / 2;
  }

  _updatePosition() {
    this.textContainer.x = this._pointX + this._offsetX;
    this.textContainer.y = this._pointY + this._offsetY;

    this._drawBackground();
  }

  _drawBackground() {
    this.backgroundGraphics.clear();

    if (this._backgroundColor !== null) {
      const bounds = this.textContainer.getBounds();
      this.backgroundGraphics.beginFill(this._backgroundColor, this._alpha);
      this.backgroundGraphics.drawRect(
        bounds.x - this._padding,
        bounds.y - this._padding,
        bounds.width + 2 * this._padding,
        bounds.height + 2 * this._padding,
      );
      this.backgroundGraphics.endFill();
    }

    this.backgroundGraphics.alpha = this._alpha;
    this.textContainer.alpha = this._alpha;
  }

  setText(text) {
    this._text = text;
    this._createTextElements();
    this._updatePosition();
    return this;
  }

  setTextColor(color) {
    this._textColor = color;
    this.textContainer.children.forEach((child) => {
      if (child instanceof PIXI.Text) {
        child.style.fill = color;
      }
    });
    return this;
  }

  setFontSize(size) {
    this._fontSize = size;
    this._createTextElements();
    this._updatePosition();
    return this;
  }

  setPoint(x, y) {
    this._pointX = x;
    this._pointY = y;
    this._updatePosition();
    return this;
  }

  setOffset(offsetX, offsetY) {
    this._offsetX = offsetX;
    this._offsetY = offsetY;
    this._updatePosition();
    return this;
  }

  setBackgroundColor(color) {
    this._backgroundColor = color;
    this._drawBackground();
    return this;
  }

  setPadding(padding) {
    this._padding = padding;
    this._drawBackground();
    return this;
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._drawBackground();
    return this;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._drawBackground();
    return this;
  }

  get alpha() {
    return this._alpha;
  }
};

PixiJSEdu.LineLabel = class LineLabel extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Beschriftung für eine Strecke",
      en: "Label for a line segment",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myLineLabel = new LineLabel(0, 0, 100, 50, "AB", 15, "Arial", 16, 0x000000);',
    constructor: {
      startX: {
        name: "startX",
        info: {
          en: "X coordinate of the line start point",
          de: "X-Koordinate des Startpunkts der Strecke",
        },
      },
      startY: {
        name: "startY",
        info: {
          en: "Y coordinate of the line start point",
          de: "Y-Koordinate des Startpunkts der Strecke",
        },
      },
      endX: {
        name: "endX",
        info: {
          en: "X coordinate of the line end point",
          de: "X-Koordinate des Endpunkts der Strecke",
        },
      },
      endY: {
        name: "endY",
        info: {
          en: "Y coordinate of the line end point",
          de: "Y-Koordinate des Endpunkts der Strecke",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Text to display as label (supports <b>, <i>, <sub> and <sup> tags, also combined and nested)",
          de: "Text, der als Beschriftung angezeigt wird (unterstützt die Tags <b>, <i>, <sub> und <sup>, auch kombiniert und verschachtelt)",
        },
      },
      distance: {
        name: "distance",
        info: {
          en: "Orthogonal distance from the line to the label",
          de: "Orthogonaler Abstand von der Strecke zur Beschriftung",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family for the text",
          de: "Schriftart für den Text",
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
          en: "Color of the text in hexadecimal format",
          de: "Farbe des Textes im Hexadezimalformat",
        },
      },
      backgroundColor: {
        name: "backgroundColor",
        info: {
          en: "Background color for the label (optional)",
          de: "Hintergrundfarbe für die Beschriftung (optional)",
        },
      },
      padding: {
        name: "padding",
        info: {
          en: "Padding around the text",
          de: "Innenabstand um den Text",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setText: {
        example: 'setText("<b>F</b><sub>res</sub> = <i>m</i> · <i>a</i>")',
        info: {
          en: "Changes the text of the label (supports <b>, <i>, <sub> and <sup> tags)",
          de: "Ändert den Text der Beschriftung (unterstützt die Tags <b>, <i>, <sub> und <sup>)",
        },
      },
      setTextColor: {
        example: "setTextColor(0xff0000)",
        info: {
          en: "Changes the color of the text",
          de: "Ändert die Farbe des Textes",
        },
      },
      setFontSize: {
        example: "setFontSize(16)",
        info: {
          en: "Sets the font size in pixels",
          de: "Setzt die Schriftgröße in Pixeln",
        },
      },
      setDistance: {
        example: "setDistance(15)",
        info: {
          en: "Sets the orthogonal distance from the line",
          de: "Setzt den orthogonalen Abstand von der Strecke",
        },
      },
      setStart: {
        example: "setStart(100, 100)",
        info: {
          en: "Sets the start point of the line",
          de: "Setzt den Startpunkt der Strecke",
        },
      },
      setEnd: {
        example: "setEnd(200, 150)",
        info: {
          en: "Sets the end point of the line",
          de: "Setzt den Endpunkt der Strecke",
        },
      },
      setBackgroundColor: {
        example: "setBackgroundColor(0xffffff)",
        info: {
          en: "Sets the background color of the label",
          de: "Setzt die Hintergrundfarbe der Beschriftung",
        },
      },
      setPadding: {
        example: "setPadding(5)",
        info: {
          en: "Sets the padding around the text",
          de: "Setzt den Innenabstand um den Text",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      setFlipSide: {
        example: "setFlipSide(true)",
        info: {
          en: "Flips the label to the opposite side of the line",
          de: "Spiegelt die Beschriftung auf die gegenüberliegende Seite der Linie",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
        info: {
          en: "Defines a function to execute when the element is clicked.",
          de: "Legt fest, welche Funktion beim Klick auf das Element ausgeführt wird.",
        },
      },
      setDragging: {
        example: "setDragging(0, 0, 1280, 720)",
        info: {
          en: "Enables dragging within the specified bounds (x1, y1, x2, y2 in pixels)",
          de: "Ermöglicht das Ziehen innerhalb der angegebenen Grenzen (x1, y1, x2, y2 in Pixeln)",
        },
      },
    },
  };

  constructor(
    startX,
    startY,
    endX,
    endY,
    label,
    distance = 10,
    font = "Arial",
    fontSize = 12,
    textColor = 0x000000,
    backgroundColor = null,
    padding = 2,
  ) {
    super();

    this._startX = startX;
    this._startY = startY;
    this._endX = endX;
    this._endY = endY;
    this._text = label;
    this._distance = distance;
    this._fontFamily = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._backgroundColor = backgroundColor;
    this._padding = padding;
    this._visible = true;
    this._alpha = 1.0;
    this._flipped = false;

    this.backgroundGraphics = new PIXI.Graphics();
    this.addChild(this.backgroundGraphics);

    this.textContainer = new PIXI.Container();
    this.addChild(this.textContainer);

    this._createTextElements();

    this._updatePosition();

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _parseHTMLText(htmlText) {
    const segments = [];
    const tagRegex = /<\/?(\w+)>/g;
    let lastIndex = 0;
    let bold = false;
    let italic = false;
    let type = "normal";
    const typeStack = [];
    let match;

    while ((match = tagRegex.exec(htmlText)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          text: htmlText.substring(lastIndex, match.index),
          type: type,
          bold: bold,
          italic: italic,
        });
      }

      const isClosing = match[0].startsWith("</");
      const tagName = match[1].toLowerCase();

      if (!isClosing) {
        if (tagName === "b") bold = true;
        else if (tagName === "i") italic = true;
        else if (tagName === "sub" || tagName === "sup") {
          typeStack.push(type);
          type = tagName;
        }
      } else {
        if (tagName === "b") bold = false;
        else if (tagName === "i") italic = false;
        else if (tagName === "sub" || tagName === "sup") {
          type = typeStack.pop() || "normal";
        }
      }

      lastIndex = tagRegex.lastIndex;
    }

    if (lastIndex < htmlText.length) {
      segments.push({
        text: htmlText.substring(lastIndex),
        type: type,
        bold: bold,
        italic: italic,
      });
    }

    return segments;
  }

  _createTextElements() {
    this.textContainer.removeChildren();

    const segments = this._parseHTMLText(this._text);
    let currentX = 0;

    segments.forEach((segment) => {
      const fontSize =
        segment.type === "normal" ? this._fontSize : this._fontSize * 0.7;

      const textObj = new PIXI.Text(segment.text, {
        fontFamily: this._fontFamily,
        fontSize: fontSize,
        fill: this._textColor,
        align: "center",
        fontWeight: segment.bold ? "bold" : "normal",
        fontStyle: segment.italic ? "italic" : "normal",
      });

      textObj.x = currentX;

      if (segment.type === "sub") {
        textObj.y = this._fontSize * 0.3 + 2;
      } else if (segment.type === "sup") {
        textObj.y = -this._fontSize * 0.3;
      } else {
        textObj.y = 0;
      }

      this.textContainer.addChild(textObj);
      currentX += textObj.width;
    });

    const bounds = this.textContainer.getBounds();
    this.textContainer.pivot.x = bounds.width / 2;
    this.textContainer.pivot.y = bounds.height / 2;
  }

  _calculateLineAngle() {
    const dx = this._endX - this._startX;
    const dy = this._endY - this._startY;
    let angle = Math.atan2(dy, dx);

    // Normalize angle to [0, 2π]
    while (angle < 0) angle += 2 * Math.PI;
    while (angle >= 2 * Math.PI) angle -= 2 * Math.PI;

    return angle;
  }

  _isMoreHorizontal() {
    const dx = this._endX - this._startX;
    return dx >= 0;
  }

  _updatePosition() {
    const midX = (this._startX + this._endX) / 2;
    const midY = (this._startY + this._endY) / 2;

    const dx = this._endX - this._startX;
    const dy = this._endY - this._startY;
    const length = Math.sqrt(dx * dx + dy * dy);

    if (length === 0) {
      this.textContainer.x = midX;
      this.textContainer.y = midY;
      return;
    }

    const unitX = dx / length;
    const unitY = dy / length;

    // Normal vector orthogonal to the line segment, oriented consistently
    // so the label always appears on the same side regardless of direction
    let normalX = -unitY;
    let normalY = unitX;

    if (dx < 0) {
      normalX = -normalX;
      normalY = -normalY;
    }

    if (this._flipped) {
      normalX = -normalX;
      normalY = -normalY;
    }

    const offsetX = normalX * this._distance;
    const offsetY = normalY * this._distance;

    this.textContainer.x = midX + offsetX;
    this.textContainer.y = midY + offsetY;

    this._drawBackground();
  }

  _drawBackground() {
    this.backgroundGraphics.clear();

    if (this._backgroundColor !== null) {
      const bounds = this.textContainer.getBounds();
      this.backgroundGraphics.beginFill(this._backgroundColor, this._alpha);
      this.backgroundGraphics.drawRect(
        bounds.x - this._padding,
        bounds.y - this._padding,
        bounds.width + 2 * this._padding,
        bounds.height + 2 * this._padding,
      );
      this.backgroundGraphics.endFill();
    }

    this.backgroundGraphics.alpha = this._alpha;
    this.textContainer.alpha = this._alpha;
  }

  setText(text) {
    this._text = text;
    this._createTextElements();
    this._updatePosition();
    return this;
  }

  setTextColor(color) {
    this._textColor = color;
    this.textContainer.children.forEach((child) => {
      if (child instanceof PIXI.Text) {
        child.style.fill = color;
      }
    });
    return this;
  }

  setFontSize(size) {
    this._fontSize = size;
    this._createTextElements();
    this._updatePosition();
    return this;
  }

  setDistance(distance) {
    this._distance = distance;
    this._updatePosition();
    return this;
  }

  setStart(x, y) {
    this._startX = x;
    this._startY = y;
    this._updatePosition();
    return this;
  }

  setEnd(x, y) {
    this._endX = x;
    this._endY = y;
    this._updatePosition();
    return this;
  }

  setBackgroundColor(color) {
    this._backgroundColor = color;
    this._drawBackground();
    return this;
  }

  setPadding(padding) {
    this._padding = padding;
    this._drawBackground();
    return this;
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._drawBackground();
    return this;
  }

  setFlipSide(flipped) {
    this._flipped = flipped;
    this._updatePosition();
    return this;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._drawBackground();
    return this;
  }

  get alpha() {
    return this._alpha;
  }
};

PixiJSEdu.AngleLabel = class AngleLabel extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Winkelmarkierung mit Text",
      en: "Angle label with text",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myAngleLabel = new AngleLabel(100, 100, 150, 100, 150, 150, 30, "α", "Arial", 16, 0x444444, 1, 0x444444);',
    constructor: {
      centerX: {
        name: "centerX",
        info: {
          en: "X coordinate of the arc center",
          de: "X-Koordinate des Kreismittelpunkts",
        },
      },
      centerY: {
        name: "centerY",
        info: {
          en: "Y coordinate of the arc center",
          de: "Y-Koordinate des Kreismittelpunkts",
        },
      },
      arm1X: {
        name: "arm1X",
        info: {
          en: "X coordinate of the first arm endpoint",
          de: "X-Koordinate des ersten Schenkels",
        },
      },
      arm1Y: {
        name: "arm1Y",
        info: {
          en: "Y coordinate of the first arm endpoint",
          de: "Y-Koordinate des ersten Schenkels",
        },
      },
      arm2X: {
        name: "arm2X",
        info: {
          en: "X coordinate of the second arm endpoint",
          de: "X-Koordinate des zweiten Schenkels",
        },
      },
      arm2Y: {
        name: "arm2Y",
        info: {
          en: "Y coordinate of the second arm endpoint",
          de: "Y-Koordinate des zweiten Schenkels",
        },
      },
      radius: {
        name: "radius",
        info: {
          en: "Radius of the arc in pixels",
          de: "Radius des Kreisbogens in Pixeln",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Text to display in the arc",
          de: "Text, der im Kreisbogen angezeigt wird",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family for the text",
          de: "Schriftart für den Text",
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
          en: "Color of the text in hexadecimal format",
          de: "Farbe des Textes im Hexadezimalformat",
        },
      },
      lineThickness: {
        name: "lineThickness",
        info: {
          en: "Thickness of the arc line",
          de: "Linienstärke des Kreisbogens",
        },
      },
      lineColor: {
        name: "lineColor",
        info: {
          en: "Color of the arc line in hexadecimal format",
          de: "Farbe der Linie im Hexadezimalformat",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setText: {
        example: 'setText("90°")',
        info: {
          en: "Changes the text displayed in the arc",
          de: "Ändert den Text im Kreisbogen",
        },
      },
      setTextColor: {
        example: "setTextColor(0xff0000)",
        info: {
          en: "Changes the color of the text",
          de: "Ändert die Farbe des Textes",
        },
      },
      setFontSize: {
        example: "setFontSize(16)",
        info: {
          en: "Sets the font size in pixels",
          de: "Setzt die Schriftgröße in Pixeln",
        },
      },
      setLineColor: {
        example: "setLineColor(0x0000ff)",
        info: {
          en: "Changes the color of the arc line",
          de: "Ändert die Farbe der Bogenlinie",
        },
      },
      setLineThickness: {
        example: "setLineThickness(2)",
        info: {
          en: "Sets the thickness of the arc line",
          de: "Setzt die Linienstärke des Kreisbogens",
        },
      },
      setRadius: {
        example: "setRadius(30)",
        info: {
          en: "Sets the radius of the arc in pixels",
          de: "Setzt den Radius des Kreisbogens in Pixeln",
        },
      },
      setCenter: {
        example: "setCenter(100, 100)",
        info: {
          en: "Sets the center position of the arc",
          de: "Setzt die Mittelposition des Kreisbogens",
        },
      },
      setArm1: {
        example: "setArm1(150, 100)",
        info: {
          en: "Sets the endpoint of the first arm",
          de: "Setzt den Endpunkt des ersten Schenkels",
        },
      },
      setArm2: {
        example: "setArm2(100, 150)",
        info: {
          en: "Sets the endpoint of the second arm",
          de: "Setzt den Endpunkt des zweiten Schenkels",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      setLabelDistance: {
        example: "setLabelDistance(25)",
        info: {
          en: "Sets the distance of the label text from the center point",
          de: "Setzt die Entfernung der Beschriftung zum Mittelpunkt",
        },
      },
      setArrowheads: {
        example: "setArrowheads(true, 12)",
        info: {
          en: "Shows or hides arrowheads at the ends of the arc. Optionally sets the arrowhead size (default 8)",
          de: "Zeigt oder verbirgt Pfeilspitzen an den Enden des Bogens. Optional kann die Größe angegeben werden (Standard 8)",
        },
      },
      setLongArc: {
        example: "setLongArc(true)",
        info: {
          en: "Sets whether to draw the longer arc (true) or shorter arc (false)",
          de: "Legt fest, ob der längere Bogen (true) oder kürzere Bogen (false) gezeichnet wird",
        },
      },
      setExternalLabel: {
        example: "setExternalLabel(true, 15)",
        info: {
          en: "Enables external labeling for small angles. Two small arcs extend beyond the angle arms and the label is placed outside. Optionally sets the arc span in degrees (default 15)",
          de: "Aktiviert die externe Beschriftung für kleine Winkel. Zwei kleine Bögen ragen über die Schenkel hinaus und die Beschriftung wird außen platziert. Optional kann die Bogenspanne in Grad angegeben werden (Standard 15)",
        },
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
        info: {
          en: "Defines a function to execute when the element is clicked.",
          de: "Legt fest, welche Funktion beim Klick auf das Element ausgeführt wird.",
        },
      },
      setDragging: {
        example: "setDragging(0, 0, 1280, 720)",
        info: {
          en: "Enables dragging within the specified bounds (x1, y1, x2, y2 in pixels)",
          de: "Ermöglicht das Ziehen innerhalb der angegebenen Grenzen (x1, y1, x2, y2 in Pixeln)",
        },
      },
    },
  };
  constructor(
    centerX,
    centerY,
    arm1X,
    arm1Y,
    arm2X,
    arm2Y,
    radius,
    label,
    font = "Arial",
    fontSize = 12,
    textColor = 0x444444,
    lineThickness = 1,
    lineColor = 0x444444,
  ) {
    super();
    this._centerX = centerX;
    this._centerY = centerY;
    this._arm1X = arm1X;
    this._arm1Y = arm1Y;
    this._arm2X = arm2X;
    this._arm2Y = arm2Y;
    this._radius = radius;
    this._text = label;
    this._fontFamily = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._lineThickness = lineThickness;
    this._lineColor = lineColor;
    this._visible = true;
    this._alpha = 1.0;
    this._longArc = false;
    this._labelDistance = null;
    this._showArrowheads = false;
    this._arrowheadSize = 8;
    this._externalLabel = false;
    this._externalArcSpan = 15;
    this.arcGraphics = new PIXI.Graphics();
    this.arrowGraphics = new PIXI.Graphics();
    this.addChild(this.arcGraphics);
    this.addChild(this.arrowGraphics);
    this.textObject = new PIXI.Text(this._text, {
      fontFamily: this._fontFamily,
      fontSize: this._fontSize,
      fill: this._textColor,
      align: "center",
    });
    this.textObject.anchor.set(0.5, 0.5);
    this.addChild(this.textObject);
    this._draw();
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  _calculateAngles() {
    const angle1 = Math.atan2(
      this._arm1Y - this._centerY,
      this._arm1X - this._centerX,
    );
    const angle2 = Math.atan2(
      this._arm2Y - this._centerY,
      this._arm2X - this._centerX,
    );
    let startAngle = angle1;
    let endAngle = angle2;
    let angleDiff = endAngle - startAngle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    if (angleDiff < 0) {
      const temp = startAngle;
      startAngle = endAngle;
      endAngle = temp;
      angleDiff = -angleDiff;
    }
    if (this._longArc) {
      const temp = startAngle;
      startAngle = endAngle;
      endAngle = temp + 2 * Math.PI;
      angleDiff = 2 * Math.PI - angleDiff;
    }
    return { startAngle, endAngle, angleDiff };
  }
  _isRightAngle() {
    const v1x = this._arm1X - this._centerX;
    const v1y = this._arm1Y - this._centerY;
    const v2x = this._arm2X - this._centerX;
    const v2y = this._arm2Y - this._centerY;
    const dotProduct = v1x * v2x + v1y * v2y;
    return Math.abs(dotProduct) < 0.001;
  }
  _draw() {
    this.arcGraphics.clear();
    const { startAngle, endAngle, angleDiff } = this._calculateAngles();

    if (this._lineThickness > 0) {
      this.arcGraphics.lineStyle(
        pixiEffectiveStrokeWidth(this, this._lineThickness),
        this._lineColor,
        this._alpha,
      );
      this.arcGraphics.beginFill(0x000000, 0);
      if (this._externalLabel) {
        const spanRad = this._externalArcSpan * Math.PI / 180;
        this.arcGraphics.arc(
          this._centerX, this._centerY, this._radius,
          startAngle - spanRad, startAngle, false,
        );
        const arc2X = this._centerX + this._radius * Math.cos(endAngle);
        const arc2Y = this._centerY + this._radius * Math.sin(endAngle);
        this.arcGraphics.moveTo(arc2X, arc2Y);
        this.arcGraphics.arc(
          this._centerX, this._centerY, this._radius,
          endAngle, endAngle + spanRad, false,
        );
      } else {
        this.arcGraphics.arc(
          this._centerX,
          this._centerY,
          this._radius,
          startAngle,
          endAngle,
          false,
        );
      }
      this.arcGraphics.endFill();
    }

    this.arcGraphics.alpha = this._alpha;

    this._drawArrowheads(startAngle, endAngle);

    let textAngle, textDist;
    if (this._externalLabel) {
      const spanRad = this._externalArcSpan * Math.PI / 180;
      textAngle = endAngle + spanRad / 2;
      if (this._labelDistance !== null) {
        textDist = this._labelDistance;
      } else {
        textDist = this._radius + this._fontSize * 0.6;
      }
    } else {
      textAngle = startAngle + angleDiff / 2;
      while (textAngle > 2 * Math.PI) textAngle -= 2 * Math.PI;
      while (textAngle < 0) textAngle += 2 * Math.PI;
      if (this._labelDistance !== null) {
        textDist = this._labelDistance;
      } else {
        let radiusFactor = 0.7;
        if (this._text === "•" && this._isRightAngle()) {
          radiusFactor = 0.55;
        }
        textDist = this._radius * radiusFactor;
      }
    }
    const textX = this._centerX + Math.cos(textAngle) * textDist;
    const textY = this._centerY + Math.sin(textAngle) * textDist;
    this.textObject.x = textX;
    this.textObject.y = textY;
    this.textObject.alpha = this._alpha;
  }
  _drawArrowheads(startAngle, endAngle) {
    this.arrowGraphics.clear();
    if (!this._showArrowheads) return;

    const r = this._radius;
    const cx = this._centerX;
    const cy = this._centerY;
    const s = this._arrowheadSize;
    const halfWidth = s * 0.3;
    const angularOffset = s / r;

    this.arrowGraphics.beginFill(this._lineColor, this._alpha);

    // Arrowhead at start
    const tipX1 = cx + r * Math.cos(startAngle);
    const tipY1 = cy + r * Math.sin(startAngle);
    const refAngle1 = startAngle + (this._externalLabel ? -angularOffset : angularOffset);
    const refX1 = cx + r * Math.cos(refAngle1);
    const refY1 = cy + r * Math.sin(refAngle1);
    const dirX1 = tipX1 - refX1;
    const dirY1 = tipY1 - refY1;
    const len1 = Math.sqrt(dirX1 * dirX1 + dirY1 * dirY1) || 1;
    const ndX1 = dirX1 / len1;
    const ndY1 = dirY1 / len1;
    const npX1 = -ndY1;
    const npY1 = ndX1;

    const baseX1 = tipX1 - ndX1 * s;
    const baseY1 = tipY1 - ndY1 * s;
    this.arrowGraphics.moveTo(tipX1, tipY1);
    this.arrowGraphics.lineTo(baseX1 + npX1 * halfWidth, baseY1 + npY1 * halfWidth);
    this.arrowGraphics.lineTo(baseX1 - npX1 * halfWidth, baseY1 - npY1 * halfWidth);
    this.arrowGraphics.closePath();

    // Arrowhead at end
    const tipX2 = cx + r * Math.cos(endAngle);
    const tipY2 = cy + r * Math.sin(endAngle);
    const refAngle2 = endAngle + (this._externalLabel ? angularOffset : -angularOffset);
    const refX2 = cx + r * Math.cos(refAngle2);
    const refY2 = cy + r * Math.sin(refAngle2);
    const dirX2 = tipX2 - refX2;
    const dirY2 = tipY2 - refY2;
    const len2 = Math.sqrt(dirX2 * dirX2 + dirY2 * dirY2) || 1;
    const ndX2 = dirX2 / len2;
    const ndY2 = dirY2 / len2;
    const npX2 = -ndY2;
    const npY2 = ndX2;

    const baseX2 = tipX2 - ndX2 * s;
    const baseY2 = tipY2 - ndY2 * s;
    this.arrowGraphics.moveTo(tipX2, tipY2);
    this.arrowGraphics.lineTo(baseX2 + npX2 * halfWidth, baseY2 + npY2 * halfWidth);
    this.arrowGraphics.lineTo(baseX2 - npX2 * halfWidth, baseY2 - npY2 * halfWidth);
    this.arrowGraphics.closePath();

    this.arrowGraphics.endFill();
  }
  setText(text) {
    this._text = text;
    this.textObject.text = text;
    this._draw();
    return this;
  }
  setTextColor(color) {
    this._textColor = color;
    this.textObject.style.fill = color;
    return this;
  }
  setFontSize(size) {
    this._fontSize = size;
    this.textObject.style.fontSize = size;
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
  setRadius(radius) {
    this._radius = radius;
    this._draw();
    return this;
  }
  setCenter(x, y) {
    this._centerX = x;
    this._centerY = y;
    this._draw();
    return this;
  }
  setArm1(x, y) {
    this._arm1X = x;
    this._arm1Y = y;
    this._draw();
    return this;
  }
  setArm2(x, y) {
    this._arm2X = x;
    this._arm2Y = y;
    this._draw();
    return this;
  }
  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._draw();
    return this;
  }
  setLabelDistance(distance) {
    this._labelDistance = distance;
    this._draw();
    return this;
  }
  setArrowheads(visible, size) {
    this._showArrowheads = !!visible;
    if (size !== undefined) {
      this._arrowheadSize = size;
    }
    this._draw();
    return this;
  }
  setLongArc(useLongArc) {
    this._longArc = !!useLongArc;
    this._draw();
    return this;
  }
  setExternalLabel(enabled, arcSpan) {
    this._externalLabel = !!enabled;
    if (arcSpan !== undefined) {
      this._externalArcSpan = arcSpan;
    }
    this._draw();
    return this;
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._draw();
    return this;
  }
  get alpha() {
    return this._alpha;
  }
};

// ============================================================================
// LengthLabel
// ============================================================================

PixiJSEdu.LengthLabel = class LengthLabel extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Längenmarkierung (Bemaßung) mit Maßlinie, Pfeilen und Text",
      en: "Length label (dimension) with dimension line, arrowheads and text",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myLengthLabel = new LengthLabel(100, 200, 300, 200, 30, "<i>l</i> = 2 m", "Arial", 16, 0x444444, 1, 0x444444);',
    constructor: {
      startX: {
        name: "startX",
        info: {
          en: "X coordinate of the start point of the measured length",
          de: "X-Koordinate des Startpunkts der gemessenen Länge",
        },
      },
      startY: {
        name: "startY",
        info: {
          en: "Y coordinate of the start point of the measured length",
          de: "Y-Koordinate des Startpunkts der gemessenen Länge",
        },
      },
      endX: {
        name: "endX",
        info: {
          en: "X coordinate of the end point of the measured length",
          de: "X-Koordinate des Endpunkts der gemessenen Länge",
        },
      },
      endY: {
        name: "endY",
        info: {
          en: "Y coordinate of the end point of the measured length",
          de: "Y-Koordinate des Endpunkts der gemessenen Länge",
        },
      },
      offset: {
        name: "offset",
        info: {
          en: "Distance of the dimension line from the measured length. Positive and negative values place it on opposite sides (same side as LineLabel for positive values). 0 = directly on the length, without extension lines",
          de: "Abstand der Maßlinie von der gemessenen Länge. Positive und negative Werte legen sie auf verschiedene Seiten (bei positiven Werten dieselbe Seite wie bei LineLabel). 0 = direkt auf der Länge, ohne Maßhilfslinien",
        },
      },
      label: {
        name: "label",
        info: {
          en: "Text of the label (supports <b>, <i>, <sub> and <sup> tags, also combined and nested)",
          de: "Text der Beschriftung (unterstützt die Tags <b>, <i>, <sub> und <sup>, auch kombiniert und verschachtelt)",
        },
      },
      font: {
        name: "font",
        info: {
          en: "Font family for the text",
          de: "Schriftart für den Text",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size for the text",
          de: "Schriftgröße für den Text",
        },
      },
      textColor: {
        name: "textColor",
        info: {
          en: "Colour of the text in hexadecimal format",
          de: "Farbe des Textes im Hexadezimalformat",
        },
      },
      lineThickness: {
        name: "lineThickness",
        info: {
          en: "Thickness of the dimension line and the extension lines",
          de: "Linienstärke der Maßlinie und der Maßhilfslinien",
        },
      },
      lineColor: {
        name: "lineColor",
        info: {
          en: "Colour of the lines and arrowheads in hexadecimal format",
          de: "Farbe der Linien und Pfeilspitzen im Hexadezimalformat",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Sets the transparency of the object (0.0 to 1.0)",
          de: "Setzt die Transparenz des Objekts (0.0 bis 1.0)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setText: {
        example: 'setText("<i>l</i> = 2,5 m")',
        info: {
          en: "Changes the text of the label (supports <b>, <i>, <sub> and <sup> tags)",
          de: "Ändert den Text der Beschriftung (unterstützt die Tags <b>, <i>, <sub> und <sup>)",
        },
      },
      setTextColor: {
        example: "setTextColor(0xff0000)",
        info: {
          en: "Changes the colour of the text",
          de: "Ändert die Farbe des Textes",
        },
      },
      setFontSize: {
        example: "setFontSize(16)",
        info: {
          en: "Sets the font size of the text",
          de: "Setzt die Schriftgröße des Textes",
        },
      },
      setLineColor: {
        example: "setLineColor(0x0000ff)",
        info: {
          en: "Changes the colour of the lines and arrowheads",
          de: "Ändert die Farbe der Linien und Pfeilspitzen",
        },
      },
      setLineThickness: {
        example: "setLineThickness(2)",
        info: {
          en: "Sets the thickness of the dimension line and the extension lines",
          de: "Setzt die Linienstärke der Maßlinie und der Maßhilfslinien",
        },
      },
      setStart: {
        example: "setStart(100, 200)",
        info: {
          en: "Sets the start point of the measured length",
          de: "Setzt den Startpunkt der gemessenen Länge",
        },
      },
      setEnd: {
        example: "setEnd(300, 200)",
        info: {
          en: "Sets the end point of the measured length",
          de: "Setzt den Endpunkt der gemessenen Länge",
        },
      },
      setPoints: {
        example: "setPoints(100, 200, 300, 200)",
        info: {
          en: "Sets the start and end point at once (startX, startY, endX, endY)",
          de: "Setzt Start- und Endpunkt auf einmal (startX, startY, endX, endY)",
        },
      },
      setOffset: {
        example: "setOffset(40)",
        info: {
          en: "Sets the distance of the dimension line from the measured length (negative = other side)",
          de: "Setzt den Abstand der Maßlinie von der gemessenen Länge (negativ = andere Seite)",
        },
      },
      setFlipSide: {
        example: "setFlipSide(true)",
        info: {
          en: "Moves the dimension line and the label to the opposite side",
          de: "Legt Maßlinie und Beschriftung auf die gegenüberliegende Seite",
        },
      },
      setLabelDistance: {
        example: "setLabelDistance(8)",
        info: {
          en: "Sets the gap between the dimension line and the text (default: automatic)",
          de: "Setzt den Abstand zwischen Maßlinie und Text (Standard: automatisch)",
        },
      },
      setArrowheads: {
        example: "setArrowheads(true, 12)",
        info: {
          en: "Shows or hides the arrowheads at the ends of the dimension line. Optionally sets the arrowhead size (default 8)",
          de: "Zeigt oder verbirgt die Pfeilspitzen an den Enden der Maßlinie. Optional kann die Größe angegeben werden (Standard 8)",
        },
      },
      setExtensionLines: {
        example: "setExtensionLines(true, 6, 3)",
        info: {
          en: "Shows or hides the extension lines. Optionally sets how far they extend beyond the dimension line (default 6) and the gap to the measured points (default 3)",
          de: "Zeigt oder verbirgt die Maßhilfslinien. Optional: wie weit sie über die Maßlinie hinausragen (Standard 6) und Lücke zu den gemessenen Punkten (Standard 3)",
        },
      },
      setTextAlongLine: {
        example: "setTextAlongLine(true)",
        info: {
          en: "Turns the text parallel to the dimension line, as in technical drawings (default false = text stays horizontal)",
          de: "Dreht den Text parallel zur Maßlinie wie in technischen Zeichnungen (Standard false = Text bleibt waagerecht)",
        },
      },
      setExternalLabel: {
        example: "setExternalLabel(true, 20)",
        info: {
          en: "For short lengths: the arrowheads point inwards from outside and the label is placed beyond the end point. There is no line between the arrowheads. Optionally sets the length of the lines outside the points (default 20)",
          de: "Für kurze Längen: Die Pfeilspitzen zeigen von außen nach innen, die Beschriftung steht hinter dem Endpunkt. Zwischen den Pfeilspitzen liegt keine Linie. Optional kann die Länge der Linien außerhalb der Punkte angegeben werden (Standard 20)",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
      getLength: {
        example: "getLength()",
        info: {
          en: "Returns the measured length in pixels",
          de: "Gibt die gemessene Länge in Pixeln zurück",
        },
      },
    },
  };

  constructor(
    startX = 0,
    startY = 0,
    endX = 100,
    endY = 0,
    offset = 20,
    label = "",
    font = "Arial",
    fontSize = 12,
    textColor = 0x444444,
    lineThickness = 1,
    lineColor = 0x444444,
  ) {
    super();
    this._startX = startX;
    this._startY = startY;
    this._endX = endX;
    this._endY = endY;
    this._offset = offset;
    this._text = label;
    this._fontFamily = font;
    this._fontSize = fontSize;
    this._textColor = textColor;
    this._lineThickness = lineThickness;
    this._lineColor = lineColor;
    this._visible = true;
    this._alpha = 1.0;
    this._flipped = false;
    this._labelDistance = null;
    this._showArrowheads = true;
    this._arrowheadSize = 8;
    this._showExtensionLines = true;
    this._extensionOvershoot = 6;
    this._extensionGap = 3;
    this._textAlongLine = false;
    this._externalLabel = false;
    this._externalLength = 20;

    this.lineGraphics = new PIXI.Graphics();
    this.arrowGraphics = new PIXI.Graphics();
    this.textContainer = new PIXI.Container();
    this.addChild(this.lineGraphics);
    this.addChild(this.arrowGraphics);
    this.addChild(this.textContainer);

    this._createTextElements();
    this._draw();
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  // ---------- Geometry ----------

  _geometry() {
    const dx = this._endX - this._startX;
    const dy = this._endY - this._startY;
    const length = Math.sqrt(dx * dx + dy * dy);
    let ux = 1;
    let uy = 0;
    if (length > 0) {
      ux = dx / length;
      uy = dy / length;
    }
    // Normal as in LineLabel: same side for both directions of a line
    let nx = -uy;
    let ny = ux;
    if (dx < 0) {
      nx = -nx;
      ny = -ny;
    }
    if (this._flipped) {
      nx = -nx;
      ny = -ny;
    }
    const o = this._offset;
    // Direction from the measured length towards the dimension line
    const side = o < 0 ? -1 : 1;
    const ax = this._startX + nx * o;
    const ay = this._startY + ny * o;
    const bx = this._endX + nx * o;
    const by = this._endY + ny * o;
    return { length, ux, uy, nx, ny, side, ax, ay, bx, by };
  }

  _textRotation(ux, uy) {
    if (!this._textAlongLine) return 0;
    let deg = (Math.atan2(uy, ux) * 180) / Math.PI;
    // Keep the text readable: never upside down
    if (deg > 90) deg -= 180;
    if (deg <= -90) deg += 180;
    return deg;
  }

  // ---------- Drawing ----------

  _draw() {
    const g = this._geometry();
    this._drawLines(g);
    this._drawArrowheads(g);
    this._updateTextPosition(g);
  }

  _drawLines(g) {
    this.lineGraphics.clear();
    if (!(this._lineThickness > 0)) return;
    const s = this._showArrowheads ? this._arrowheadSize : 0;
    const t = this._lineThickness;
    this.lineGraphics.beginFill(0x000000, 0);
    this.lineGraphics.lineStyle(
      pixiEffectiveStrokeWidth(this, t),
      this._lineColor,
      this._alpha,
    );

    // Dimension line
    if (this._externalLabel) {
      // Two short lines outside the points, no line between the arrowheads
      const e = this._externalLength;
      const cut = s > 0 ? Math.min(t * 1.7, s, e) : 0;
      this.lineGraphics.moveTo(g.ax - g.ux * e, g.ay - g.uy * e);
      this.lineGraphics.lineTo(g.ax - g.ux * cut, g.ay - g.uy * cut);
      this.lineGraphics.moveTo(g.bx + g.ux * cut, g.by + g.uy * cut);
      this.lineGraphics.lineTo(g.bx + g.ux * e, g.by + g.uy * e);
    } else if (g.length > 0) {
      // Shorten the line under the arrow tips so that it does not stick out
      const cut = s > 0 ? Math.min(t * 1.7, s, g.length / 2) : 0;
      this.lineGraphics.moveTo(g.ax + g.ux * cut, g.ay + g.uy * cut);
      this.lineGraphics.lineTo(g.bx - g.ux * cut, g.by - g.uy * cut);
    }

    // Extension lines
    const absO = Math.abs(this._offset);
    if (this._showExtensionLines && absO > this._extensionGap) {
      const gap = this._extensionGap * g.side;
      const far = this._offset + this._extensionOvershoot * g.side;
      this.lineGraphics.moveTo(
        this._startX + g.nx * gap,
        this._startY + g.ny * gap,
      );
      this.lineGraphics.lineTo(
        this._startX + g.nx * far,
        this._startY + g.ny * far,
      );
      this.lineGraphics.moveTo(this._endX + g.nx * gap, this._endY + g.ny * gap);
      this.lineGraphics.lineTo(this._endX + g.nx * far, this._endY + g.ny * far);
    }
    this.lineGraphics.endFill();
    this.lineGraphics.alpha = this._alpha;
  }

  _drawArrowhead(tipX, tipY, dirX, dirY) {
    // dir points in the direction of the tip
    const s = this._arrowheadSize;
    const halfWidth = s * 0.3;
    const baseX = tipX - dirX * s;
    const baseY = tipY - dirY * s;
    const pX = -dirY * halfWidth;
    const pY = dirX * halfWidth;
    this.arrowGraphics.moveTo(tipX, tipY);
    this.arrowGraphics.lineTo(baseX + pX, baseY + pY);
    this.arrowGraphics.lineTo(baseX - pX, baseY - pY);
    this.arrowGraphics.closePath();
  }

  _drawArrowheads(g) {
    this.arrowGraphics.clear();
    if (!this._showArrowheads || g.length === 0) return;
    // Inside: tips point outwards; external: tips point inwards
    const k = this._externalLabel ? 1 : -1;
    this.arrowGraphics.beginFill(this._lineColor, this._alpha);
    this._drawArrowhead(g.ax, g.ay, g.ux * k, g.uy * k);
    this._drawArrowhead(g.bx, g.by, -g.ux * k, -g.uy * k);
    this.arrowGraphics.endFill();
  }

  _parseHTMLText(htmlText) {
    const segments = [];
    const tagRegex = /<\/?(\w+)>/g;
    let lastIndex = 0;
    let bold = false;
    let italic = false;
    let type = "normal";
    const typeStack = [];
    let match;

    while ((match = tagRegex.exec(htmlText)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          text: htmlText.substring(lastIndex, match.index),
          type: type,
          bold: bold,
          italic: italic,
        });
      }

      const isClosing = match[0].startsWith("</");
      const tagName = match[1].toLowerCase();

      if (!isClosing) {
        if (tagName === "b") bold = true;
        else if (tagName === "i") italic = true;
        else if (tagName === "sub" || tagName === "sup") {
          typeStack.push(type);
          type = tagName;
        }
      } else {
        if (tagName === "b") bold = false;
        else if (tagName === "i") italic = false;
        else if (tagName === "sub" || tagName === "sup") {
          type = typeStack.pop() || "normal";
        }
      }

      lastIndex = tagRegex.lastIndex;
    }

    if (lastIndex < htmlText.length) {
      segments.push({
        text: htmlText.substring(lastIndex),
        type: type,
        bold: bold,
        italic: italic,
      });
    }

    return segments;
  }

  _createTextElements() {
    this.textContainer.removeChildren();
    const segments = this._parseHTMLText(String(this._text));
    let currentX = 0;
    segments.forEach((segment) => {
      const fontSize =
        segment.type === "normal" ? this._fontSize : this._fontSize * 0.7;
      const textObj = new PIXI.Text(segment.text, {
        fontFamily: this._fontFamily,
        fontSize: fontSize,
        fill: this._textColor,
        align: "center",
        fontWeight: segment.bold ? "bold" : "normal",
        fontStyle: segment.italic ? "italic" : "normal",
      });
      textObj.x = currentX;
      if (segment.type === "sub") {
        textObj.y = this._fontSize * 0.3 + 2;
      } else if (segment.type === "sup") {
        textObj.y = -this._fontSize * 0.3;
      } else {
        textObj.y = 0;
      }
      this.textContainer.addChild(textObj);
      currentX += textObj.width;
    });
    const bounds = this.textContainer.getLocalBounds();
    this._textWidth = bounds.width;
    this._textHeight = bounds.height;
    this.textContainer.pivot.x = bounds.x + bounds.width / 2;
    this.textContainer.pivot.y = bounds.y + bounds.height / 2;
  }

  _updateTextPosition(g) {
    g = g || this._geometry();
    const w = this._textWidth || 0;
    const h = this._textHeight || 0;
    const rot = this._textRotation(g.ux, g.uy);
    const gap =
      this._labelDistance !== null
        ? this._labelDistance
        : Math.max(3, this._fontSize * 0.25);
    let x;
    let y;

    if (this._externalLabel) {
      // Beyond the end point, on the axis of the dimension line
      const along = this._textAlongLine
        ? w / 2
        : Math.abs(g.ux) * (w / 2) + Math.abs(g.uy) * (h / 2);
      const d = this._externalLength + gap + along;
      x = g.bx + g.ux * d;
      y = g.by + g.uy * d;
    } else {
      // Beside the middle of the dimension line, away from the measured length
      const across = this._textAlongLine
        ? h / 2
        : Math.abs(g.nx) * (w / 2) + Math.abs(g.ny) * (h / 2);
      const d = gap + across;
      const mx = (g.ax + g.bx) / 2;
      const my = (g.ay + g.by) / 2;
      x = mx + g.nx * g.side * d;
      y = my + g.ny * g.side * d;
    }

    this.textContainer.x = x;
    this.textContainer.y = y;
    this.textContainer.rotation = (rot * Math.PI) / 180;
    this.textContainer.alpha = this._alpha;
  }

  // ---------- Public methods ----------

  setText(text) {
    this._text = text;
    this._createTextElements();
    this._updateTextPosition();
    return this;
  }

  setTextColor(color) {
    this._textColor = color;
    this.textContainer.children.forEach((child) => {
      if (child instanceof PIXI.Text) {
        child.style.fill = color;
      }
    });
    return this;
  }

  setFontSize(size) {
    this._fontSize = size;
    return this.setText(this._text);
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

  setStart(x, y) {
    this._startX = x;
    this._startY = y;
    this._draw();
    return this;
  }

  setEnd(x, y) {
    this._endX = x;
    this._endY = y;
    this._draw();
    return this;
  }

  setPoints(startX, startY, endX, endY) {
    this._startX = startX;
    this._startY = startY;
    this._endX = endX;
    this._endY = endY;
    this._draw();
    return this;
  }

  setOffset(offset) {
    this._offset = offset;
    this._draw();
    return this;
  }

  setFlipSide(flipped) {
    this._flipped = !!flipped;
    this._draw();
    return this;
  }

  setLabelDistance(distance) {
    this._labelDistance = distance;
    this._updateTextPosition();
    return this;
  }

  setArrowheads(visible, size) {
    this._showArrowheads = !!visible;
    if (size !== undefined) this._arrowheadSize = size;
    this._draw();
    return this;
  }

  setExtensionLines(visible, overshoot, gap) {
    this._showExtensionLines = !!visible;
    if (overshoot !== undefined) this._extensionOvershoot = overshoot;
    if (gap !== undefined) this._extensionGap = gap;
    this._draw();
    return this;
  }

  setTextAlongLine(enabled) {
    this._textAlongLine = !!enabled;
    this._updateTextPosition();
    return this;
  }

  setExternalLabel(enabled, length) {
    this._externalLabel = !!enabled;
    if (length !== undefined) this._externalLength = length;
    this._draw();
    return this;
  }

  getLength() {
    return this._geometry().length;
  }

  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._draw();
    return this;
  }

  set visible(value) {
    super.visible = Boolean(value);
  }

  get visible() {
    return super.visible;
  }

  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._draw();
  }

  get alpha() {
    return this._alpha;
  }
};
PixiJSEdu.Line = class Line extends PIXI.Container {
  static serializationMap = {
    description: { de: "Einfache Linie", en: "Simple line" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myLine = new Line(0, 0, 100, 50, 0xff0000, 2);",
    constructor: {
      startX: {
        name: "startX",
        info: {
          en: "X start coordinate of the line",
          de: "X-Startkoordinate der Linie",
        },
      },
      startY: {
        name: "startY",
        info: {
          en: "Y start coordinate of the line",
          de: "Y-Startkoordinate der Linie",
        },
      },
      endX: {
        name: "endX",
        info: {
          en: "X end coordinate of the line",
          de: "X-Endkoordinate der Linie",
        },
      },
      endY: {
        name: "endY",
        info: {
          en: "Y end coordinate of the line",
          de: "Y-Endkoordinate der Linie",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color of the line in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe der Linie im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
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
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setColor: {
        example: "setColor(0xff0000)",
        info: {
          en: "Changes the color of the line",
          de: "Ändert die Farbe der Linie",
        },
      },
      setThickness: {
        example: "setThickness(2)",
        info: {
          en: "Sets the line thickness",
          de: "Setzt die Linienstärke",
        },
      },
      setStrokeDash: {
        example: "setStrokeDash([5, 5])",
        info: {
          en: "Creates a dashed line with pattern",
          de: "Erstellt eine gestrichelte Linie mit Muster",
        },
      },
      setStart: {
        example: "setStart(0, 0)",
        info: {
          en: "Sets the start point of the line",
          de: "Setzt den Startpunkt der Linie",
        },
      },
      setEnd: {
        example: "setEnd(100, 100)",
        info: {
          en: "Sets the end point of the line",
          de: "Setzt den Endpunkt der Linie",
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
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
        info: {
          en: "Defines a function to execute when the element is clicked.",
          de: "Legt fest, welche Funktion beim Klick auf das Element ausgeführt wird.",
        },
      },
    },
  };
  constructor(startX, startY, endX, endY, color = 0xff0000, thickness = 2) {
    super();
    this._startX = startX;
    this._startY = startY;
    this._endX = endX;
    this._endY = endY;
    this._color = color;
    this._thickness = thickness;
    this._visible = true;
    this._alpha = 1.0;
    this._dashPattern = null;
    this._rotationDegrees = 0;

    this.lineGraphics = new PIXI.Graphics();
    this.addChild(this.lineGraphics);
    this._draw();
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  _draw() {
    this.lineGraphics.clear();
    if (this._dashPattern) {
      this._drawDashedLine();
    } else {
      this.lineGraphics.beginFill();
      this.lineGraphics.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
      this.lineGraphics.moveTo(this._startX, this._startY);
      this.lineGraphics.lineTo(this._endX, this._endY);
      this.lineGraphics.endFill();
    }
    this.lineGraphics.alpha = this._alpha;
  }
  _drawDashedLine() {
    if (!this._dashPattern || this._dashPattern.length === 0) return;
    const dx = this._endX - this._startX;
    const dy = this._endY - this._startY;
    const totalLength = Math.sqrt(dx * dx + dy * dy);
    if (totalLength === 0) return;
    const unitX = dx / totalLength;
    const unitY = dy / totalLength;
    let currentDistance = 0;
    let patternIndex = 0;
    let drawing = true;
    this.lineGraphics.beginFill();
    this.lineGraphics.lineStyle(pixiEffectiveStrokeWidth(this, this._thickness), this._color);
    while (currentDistance < totalLength) {
      const segmentLength = Math.min(
        this._dashPattern[patternIndex],
        totalLength - currentDistance,
      );
      const startX = this._startX + currentDistance * unitX;
      const startY = this._startY + currentDistance * unitY;
      const endX = this._startX + (currentDistance + segmentLength) * unitX;
      const endY = this._startY + (currentDistance + segmentLength) * unitY;
      if (drawing) {
        this.lineGraphics.moveTo(startX, startY);
        this.lineGraphics.lineTo(endX, endY);
      }
      this.lineGraphics.endFill();
      currentDistance += segmentLength;
      patternIndex = (patternIndex + 1) % this._dashPattern.length;
      drawing = !drawing;
    }
  }
  setStart(x, y) {
    this._startX = x;
    this._startY = y;
    this._draw();
    return this;
  }
  setEnd(x, y) {
    this._endX = x;
    this._endY = y;
    this._draw();
    return this;
  }
  setColor(color) {
    this._color = color;
    this._draw();
    return this;
  }
  setThickness(thickness) {
    this._thickness = thickness;
    this._draw();
    return this;
  }
  setStrokeDash(pattern) {
    this._dashPattern = pattern;
    this._draw();
    return this;
  }
  setAlpha(alpha) {
    this._alpha = Math.max(0, Math.min(1, alpha));
    this._draw();
    return this;
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    this._draw();
  }
  get alpha() {
    return this._alpha;
  }

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    super.rotation = degrees * (Math.PI / 180);
  }

  get rotation() {
    return this._rotationDegrees;
  }
};
PixiJSEdu.Ruler = class Ruler extends PIXI.Container {
  static serializationMap = {
    description: { de: "Lineal mit Teilstrichen", en: "Ruler with ticks" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      'let myRuler = new Ruler("right", [0, 10, 20, 30, 40], 50, 0, 0xff0000, 2, 15, 16, 0x000000, true, 1, ".");',
    constructor: {
      direction: {
        name: "direction",
        info: {
          en: "Direction of the ruler (top, bottom, left, right)",
          de: "Richtung des Lineals (top, bottom, left, right)",
        },
      },
      values: {
        name: "values",
        info: {
          en: "Array with the values to display",
          de: "Array mit den anzuzeigenden Werten",
        },
      },
      spacing: {
        name: "spacing",
        info: {
          en: "Distance between tick marks in pixels",
          de: "Abstand zwischen den Teilstrichen in Pixeln",
        },
      },
      spacingOffset: {
        name: "spacingOffset",
        info: {
          en: "Offset for the first tick mark",
          de: "Offset für den ersten Teilstrich",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color of the tick marks in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe der Teilstriche im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      thickness: {
        name: "thickness",
        info: {
          en: "Line thickness of the tick marks in pixels",
          de: "Linienstärke der Teilstriche in Pixeln",
        },
      },
      tickLength: {
        name: "tickLength",
        info: {
          en: "Length of the tick marks in pixels",
          de: "Länge der Teilstriche in Pixeln",
        },
      },
      fontSize: {
        name: "fontSize",
        info: {
          en: "Font size in pixels",
          de: "Schriftgröße in Pixeln",
        },
      },
      fontColor: {
        name: "fontColor",
        info: {
          en: "Color of the labels in hexadecimal format",
          de: "Farbe der Labels im Hexadezimalformat",
        },
      },
      positionSwitch: {
        name: "positionSwitch",
        info: {
          en: "Controls the alignment of tick marks and labels",
          de: "Steuert die Ausrichtung der Teilstriche und Labels",
        },
      },
      decimalPlaces: {
        name: "decimalPlaces",
        info: {
          en: "Number of decimal places to display for numerical values",
          de: "Anzahl der anzuzeigenden Dezimalstellen bei numerischen Werten",
        },
      },
      decimalSeparator: {
        name: "decimalSeparator",
        info: {
          en: "Separator for decimal places: point or comma",
          de: "Trennzeichen für Dezimalstellen: Punkt oder Komma",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
    },
    methods: {
      setColor: {
        example: "setColor(0xff0000)",
        info: {
          en: "Changes the color of the tick marks",
          de: "Ändert die Farbe der Teilstriche",
        },
      },
      setFontColor: {
        example: "setFontColor(0x000000)",
        info: {
          en: "Changes the color of the labels",
          de: "Ändert die Farbe der Labels",
        },
      },
      setThickness: {
        example: "setThickness(2)",
        info: {
          en: "Sets the line thickness of the tick marks",
          de: "Setzt die Linienstärke der Teilstriche",
        },
      },
      updateValues: {
        example: 'updateValues(["0", "5", "10"])',
        info: {
          en: "Updates the values to display",
          de: "Aktualisiert die anzuzeigenden Werte",
        },
      },
      setSubTicks: {
        example: "setSubTicks(4, 5, 0xff0000, 1)",
        info: {
          en: "Adds sub tick marks between the main labeled ticks. Sub ticks are also drawn in the spacingOffset region between the ruler’s origin and the first main tick. Parameters: count (number of sub ticks between main ticks), length (length of sub ticks in pixels), color (optional, hex color, defaults to main tick color), thickness (optional, line thickness, defaults to main tick thickness)",
          de: "Fügt Zwischenteilstriche zwischen den beschrifteten Hauptteilstrichen hinzu. Zwischenteilstriche werden auch im spacingOffset-Bereich zwischen dem Nullpunkt des Lineals und dem ersten Hauptteilstrich gezeichnet. Parameter: count (Anzahl der Zwischenteilstriche zwischen zwei Hauptteilstrichen), length (Länge der Zwischenteilstriche in Pixeln), color (optional, Hex-Farbe, Standard ist die Farbe der Hauptteilstriche), thickness (optional, Linienstärke, Standard ist die Stärke der Hauptteilstriche)",
        },
      },
    },
  };
  constructor(
    direction = "right",
    values = [],
    spacing = 50,
    spacingOffset = 0,
    color = 0xff0000,
    thickness = 1,
    tickLength = 10,
    fontSize = 21,
    fontColor = 0x444444,
    positionSwitch = true,
    decimalPlaces = 1,
    decimalSeparator = ".",
  ) {
    super();
    this._direction = direction;
    this._values = values;
    this._spacing = spacing;
    this._spacingOffset = spacingOffset;
    this._color = color;
    this._thickness = thickness;
    this._tickLength = tickLength;
    this._fontSize = fontSize;
    this._fontColor = fontColor;
    this._positionSwitch = positionSwitch;
    this._decimalPlaces = decimalPlaces;
    this._decimalSeparator = decimalSeparator;

    // Sub tick properties (disabled by default)
    this._subTickCount = 0;
    this._subTickLength = 0;
    this._subTickColor = null;
    this._subTickThickness = null;

    this._ticksContainer = new PIXI.Container();
    this.addChild(this._ticksContainer);
    this._draw();
    if (typeof app !== "undefined" && app.stage) {
      app.stage.addChild(this);
    }
    if (typeof Board !== "undefined" && Board[INSTANCE_KEY]) {
      Board[INSTANCE_KEY].addChild(this);
    }
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  _draw() {
    this._ticksContainer.removeChildren();
    const formatValue = (value) => {
      if (typeof value === "number") {
        return value
          .toFixed(this._decimalPlaces)
          .replace(".", this._decimalSeparator);
      }
      return value;
    };

    // Helper to compute tick start/end coordinates for a given position and length
    const getTickCoords = (pos, length) => {
      let tickStart, tickEnd;
      switch (this._direction) {
        case "top":
          tickStart = [0, -pos];
          tickEnd = this._positionSwitch
            ? [-length, -pos]
            : [length, -pos];
          break;
        case "bottom":
          tickStart = [0, pos];
          tickEnd = this._positionSwitch
            ? [-length, pos]
            : [length, pos];
          break;
        case "left":
          tickStart = [-pos, 0];
          tickEnd = this._positionSwitch
            ? [-pos, length]
            : [-pos, -length];
          break;
        case "right":
          tickStart = [pos, 0];
          tickEnd = this._positionSwitch
            ? [pos, length]
            : [pos, -length];
          break;
      }
      return { tickStart, tickEnd };
    };

    // Helper to draw a single sub tick at a given position
    const drawSubTick = (pos) => {
      const subColor =
        this._subTickColor !== null ? this._subTickColor : this._color;
      const subThickness =
        this._subTickThickness !== null
          ? this._subTickThickness
          : this._thickness;
      const { tickStart, tickEnd } = getTickCoords(pos, this._subTickLength);
      const subTick = new PIXI.Graphics();
      subTick.lineStyle(subThickness, subColor);
      subTick.beginFill();
      subTick.moveTo(...tickStart);
      subTick.lineTo(...tickEnd);
      subTick.endFill();
      this._ticksContainer.addChild(subTick);
    };

    const subTicksActive =
      this._subTickCount > 0 && this._subTickLength > 0;

    // Draw sub ticks in the spacingOffset region (between origin and the first
    // main tick). We extend the regular sub-tick pattern backwards from the
    // first main tick so the sub-tick spacing stays consistent across the
    // whole ruler.
    if (subTicksActive && this._values.length > 0 && this._spacingOffset > 0) {
      const subSpacing = this._spacing / (this._subTickCount + 1);
      const firstMainPos = this._spacingOffset;
      let subPos = firstMainPos - subSpacing;
      // Small epsilon to avoid drawing at position 0 due to floating-point drift
      while (subPos > 1e-9) {
        drawSubTick(subPos);
        subPos -= subSpacing;
      }
    }

    this._values.forEach((value, index) => {
      const pos = this._spacingOffset + index * this._spacing;
      const formattedValue = formatValue(value);

      const { tickStart, tickEnd } = getTickCoords(pos, this._tickLength);

      const tick = new PIXI.Graphics();
      tick.lineStyle(this._thickness, this._color);
      tick.beginFill();
      tick.moveTo(...tickStart);
      tick.lineTo(...tickEnd);
      tick.endFill();
      this._ticksContainer.addChild(tick);

      // Draw sub ticks between this main tick and the next one
      if (subTicksActive && index < this._values.length - 1) {
        const subSpacing = this._spacing / (this._subTickCount + 1);
        for (let i = 1; i <= this._subTickCount; i++) {
          drawSubTick(pos + i * subSpacing);
        }
      }

      const label = new PIXI.Text(formattedValue, {
        fontFamily: "Arial",
        fontSize: this._fontSize,
        fill: this._fontColor,
      });
      let labelX, labelY;
      switch (this._direction) {
        case "top":
        case "bottom":
          labelX = this._positionSwitch
            ? tickEnd[0] - label.width - 5
            : tickEnd[0] + 5;
          labelY = tickEnd[1] - label.height / 2;
          break;
        case "left":
        case "right":
          labelX = tickEnd[0] - label.width / 2;
          labelY = this._positionSwitch
            ? tickEnd[1] + 5
            : tickEnd[1] - label.height - 5;
          break;
      }
      label.x = labelX;
      label.y = labelY;
      this._ticksContainer.addChild(label);
    });
    return this;
  }
  setColor(color) {
    this._color = color;
    this._draw();
    return this;
  }
  setFontColor(fontColor) {
    this._fontColor = fontColor;
    this._draw();
    return this;
  }
  setThickness(thickness) {
    this._thickness = thickness;
    this._draw();
    return this;
  }
  updateValues(values) {
    this._values = values;
    this._draw();
    return this;
  }
  setTickLength(tickLength) {
    this._tickLength = tickLength;
    this._draw();
    return this;
  }
  setFontSize(fontSize) {
    this._fontSize = fontSize;
    this._draw();
    return this;
  }
  setSpacing(spacing) {
    this._spacing = spacing;
    this._draw();
    return this;
  }
  setSpacingOffset(spacingOffset) {
    this._spacingOffset = spacingOffset;
    this._draw();
    return this;
  }
  setDirection(direction) {
    this._direction = direction;
    this._draw();
    return this;
  }
  setPositionSwitch(positionSwitch) {
    this._positionSwitch = positionSwitch;
    this._draw();
    return this;
  }
  setDecimalOptions(decimalPlaces, decimalSeparator = ".") {
    this._decimalPlaces = decimalPlaces;
    this._decimalSeparator = decimalSeparator;
    this._draw();
    return this;
  }
  setSubTicks(count, length, color = null, thickness = null) {
    this._subTickCount = count;
    this._subTickLength = length;
    this._subTickColor = color;
    this._subTickThickness = thickness;
    this._draw();
    return this;
  }
};
PixiJSEdu.CoordinateSystem = class CoordinateSystem extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Koordinatensystem mit Achsen",
      en: "Coordinate system with axes",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example:
      "let myCoordinateSystem = new CoordinateSystem(100, 100, 100, 100, 0x000000, 10, 6, 1);",
    constructor: {
      sizeLeft: {
        name: "sizeLeft",
        info: {
          en: "Size of the left axis",
          de: "Größe der linken Achse",
        },
      },
      sizeRight: {
        name: "sizeRight",
        info: {
          en: "Size of the right axis",
          de: "Größe der rechten Achse",
        },
      },
      sizeTop: {
        name: "sizeTop",
        info: {
          en: "Size of the top axis",
          de: "Größe der oberen Achse",
        },
      },
      sizeBottom: {
        name: "sizeBottom",
        info: {
          en: "Size of the bottom axis",
          de: "Größe der unteren Achse",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Color of the coordinate system in hexadecimal format (e.g. 0xff0000)",
          de: "Farbe des Koordinatensystems im Hexadezimalformat (z.B. 0xff0000)",
        },
      },
      arrowLength: {
        name: "arrowLength",
        info: {
          en: "Length of the arrow head in pixels",
          de: "Länge der Pfeilspitze in Pixeln",
        },
      },
      arrowWidth: {
        name: "arrowWidth",
        info: {
          en: "Width of the arrow head in pixels",
          de: "Breite der Pfeilspitze in Pixeln",
        },
      },
      thickness: {
        name: "thickness",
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
        example: "visible = false",
      },
    },
    methods: {
      setColor: {
        example: "setColor(0xff0000)",
        info: {
          en: "Changes the color of the coordinate system",
          de: "Ändert die Farbe des Koordinatensystems",
        },
      },
      setThickness: {
        example: "setThickness(2)",
        info: {
          en: "Sets the line thickness",
          de: "Setzt die Linienstärke",
        },
      },
      setArrows: {
        example: "setArrows(true, true, false, false)",
        info: {
          en: "Shows or hides the arrowheads at the ends of the axes: right, up, left, down (true = arrowhead)",
          de: "Zeigt oder verbirgt die Pfeilspitzen an den Achsenenden: rechts, oben, links, unten (true = Pfeilspitze)",
        },
      },
    },
  };
  constructor(
    sizeLeft,
    sizeRight,
    sizeTop,
    sizeBottom,
    color = 0xff0000,
    arrowLength = 10,
    arrowWidth = 6,
    thickness = 1,
  ) {
    super();
    this._sizeLeft = sizeLeft;
    this._sizeRight = sizeRight;
    this._sizeTop = sizeTop;
    this._sizeBottom = sizeBottom;
    this._arrowLength = arrowLength;
    this._arrowWidth = arrowWidth;
    this._color = color;
    this._thickness = thickness;
    this._arrows = {
      top: null,
      bottom: null,
      left: null,
      right: null,
    };
    this._heads = { top: true, bottom: true, left: true, right: true };
    this._draw();
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }
  set visible(value) {
    super.visible = Boolean(value);
  }
  get visible() {
    return super.visible;
  }
  _draw() {
    if (this._arrows.top) this.removeChild(this._arrows.top);
    if (this._arrows.bottom) this.removeChild(this._arrows.bottom);
    if (this._arrows.left) this.removeChild(this._arrows.left);
    if (this._arrows.right) this.removeChild(this._arrows.right);
    if (this._sizeTop !== 0) {
      this._arrows.top = new PixiJSEdu.Arrow(
        0,
        0,
        0,
        -this._sizeTop,
        this._color,
        this._thickness,
        this._heads.top ? this._arrowLength : 0,
        this._heads.top ? this._arrowWidth : 0,
      );
      this.addChild(this._arrows.top);
    }
    if (this._sizeBottom !== 0) {
      this._arrows.bottom = new PixiJSEdu.Arrow(
        0,
        0,
        0,
        this._sizeBottom,
        this._color,
        this._thickness,
        this._heads.bottom ? this._arrowLength : 0,
        this._heads.bottom ? this._arrowWidth : 0,
      );
      this.addChild(this._arrows.bottom);
    }
    if (this._sizeLeft !== 0) {
      this._arrows.left = new PixiJSEdu.Arrow(
        0,
        0,
        -this._sizeLeft,
        0,
        this._color,
        this._thickness,
        this._heads.left ? this._arrowLength : 0,
        this._heads.left ? this._arrowWidth : 0,
      );
      this.addChild(this._arrows.left);
    }
    if (this._sizeRight !== 0) {
      this._arrows.right = new PixiJSEdu.Arrow(
        0,
        0,
        this._sizeRight,
        0,
        this._color,
        this._thickness,
        this._heads.right ? this._arrowLength : 0,
        this._heads.right ? this._arrowWidth : 0,
      );
      this.addChild(this._arrows.right);
    }
  }
  setColor(color) {
    this._color = color;
    if (this._arrows.top) this._arrows.top.setColor(color);
    if (this._arrows.bottom) this._arrows.bottom.setColor(color);
    if (this._arrows.left) this._arrows.left.setColor(color);
    if (this._arrows.right) this._arrows.right.setColor(color);
    return this;
  }
  setThickness(thickness) {
    this._thickness = thickness;
    if (this._arrows.top) this._arrows.top.setThickness(thickness);
    if (this._arrows.bottom) this._arrows.bottom.setThickness(thickness);
    if (this._arrows.left) this._arrows.left.setThickness(thickness);
    if (this._arrows.right) this._arrows.right.setThickness(thickness);
    return this;
  }
  // 4.4.0: Pfeilspitzen einzeln an- und ausschalten (rechts, oben, links, unten)
  setArrows(right = true, top = true, left = true, bottom = true) {
    this._heads = { top: !!top, bottom: !!bottom, left: !!left, right: !!right };
    this._draw();
    return this;
  }
};

PixiJSEdu.SimpleSVG = class SimpleSVG extends PIXI.Container {
  static serializationMap = {
    description: { de: "SVG-Grafik als Objekt", en: "SVG graphic as object" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let mySVG = new SimpleSVG("<svg>...</svg>");',
    constructor: {
      svgString: {
        name: "svgString",
        info: {
          en: "Content of the SVG file",
          de: "Inhalt der SVG-Datei",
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
        example: "visible = false",
      },
      maintainStrokeWidth: {
        name: "maintainStrokeWidth",
        info: {
          en: "Strokes maintain their original thickness when scaling",
          de: "Konturen behalten ihre ursprüngliche Stärke beim Skalieren",
        },
        example: "maintainStrokeWidth = true",
      },
      resolution: {
        name: "resolution",
        info: {
          en: "Rendering resolution (1-4, higher = sharper but more memory)",
          de: "Rendering-Auflösung (1-4, höher = schärfer aber mehr Speicher)",
        },
        example: "resolution = 2",
      },
    },
    methods: {
      setScale: {
        name: "setScale",
        info: {
          en: "Scales the element (scaleX, scaleY). Use equal values for proportional scaling (1.0 = original size). Strokes are not scaled by default. Pass true as last parameter to scale strokes too.",
          de: "Skaliert das Element (scaleX, scaleY). Gleiche Werte für proportionale Skalierung verwenden (1.0 = Originalgröße). Konturen werden standardmäßig nicht mitskaliert. Übergebe true als letzten Parameter, um Konturen mitzuskalieren.",
        },
        example: "setScale(1.5, 1.5)",
      },
      setAlpha: {
        name: "setAlpha",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "setAlpha(0.5)",
      },
      setRotationPoint: {
        example: "setRotationPoint(0, 0)",
        info: {
          en: "Sets the rotation pivot point (x, y in pixels relative to the origin of the element)",
          de: "Setzt den Drehpunkt (x, y in Pixeln relativ zum Elementursprung)",
        },
      },
      setTransformationPoint: {
        name: "setTransformationPoint",
        example: "setTransformationPoint(0, 0)",
        info: {
          en: "Sets the anchor point for positioning (x, y in pixels relative to the element)",
          de: "Setzt den Ankerpunkt für die Positionierung (x, y in Pixeln relativ zum Element)",
        },
      },
      removeFromParent: {
        name: "removeFromParent",
        info: {
          en: "Removes the element from its parent container",
          de: "Entfernt das Element aus seinem übergeordneten Container",
        },
        example: "removeFromParent()",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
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

  // Texture cache shared across all SimpleSVG instances to avoid redundant renders
  static textureCache = new Map();
  static MAX_CACHE_SIZE = 50;

  constructor(svgString) {
    super();
    this._originalSvgString = this._normalizeSVGNumbers(
      this._sanitizeSVG(svgString),
    );
    this._maintainStrokeWidth = false;
    this._visualX = 0;
    this._visualY = 0;
    this._transformationPivotX = 0;
    this._transformationPivotY = 0;
    this._pivotX = 0;
    this._pivotY = 0;
    this._rotationDegrees = 0;
    this._visible = true;
    this._scale = { x: 1, y: 1 };
    this._alpha = 1;
    this._originalDimensions = null;
    this._originalStrokes = null;
    this._clickHandler = null;
    this._dragHandler = null;
    this._draggable = false;
    this._dragConstraints = null;
    this._isDragging = false;
    this._dragData = null;
    this._resolution = 2;
    this._isLoading = false;
    this._loadingPromise = null;
    this._pendingOperations = [];

    this._needsRedraw = true;
    this._redrawTimeout = null;

    this._cacheKey = null;

    this.borderGraphics = new PIXI.Graphics();
    this.addChild(this.borderGraphics);
    this.gruppe = new PIXI.Container();
    this.addChild(this.gruppe);
    this._setupParentRedirect();
    this.sprite = null;
    Board[INSTANCE_KEY].addChild(this.gruppe);

    if (this._maintainStrokeWidth) {
      this._extractOriginalStrokes();
    }

    this._scheduleRedraw();
  }

  // Debounced redraw to batch rapid property changes into a single render
  _scheduleRedraw() {
    if (this._redrawTimeout) {
      clearTimeout(this._redrawTimeout);
    }

    this._needsRedraw = true;
    this._redrawTimeout = setTimeout(() => {
      if (this._needsRedraw) {
        this._loadSVGAsImage();
        this._needsRedraw = false;
      }
    }, 16);
  }

  _generateCacheKey() {
    const key = [
      this._originalSvgString.substring(0, 100),
      this._scale.x,
      this._scale.y,
      this._resolution,
      this._maintainStrokeWidth,
    ].join("|");
    return key;
  }

  // Evicts the oldest half of cached textures when the cache exceeds MAX_CACHE_SIZE
  _cleanupCache() {
    if (SimpleSVG.textureCache.size > SimpleSVG.MAX_CACHE_SIZE) {
      const entriesToRemove = Math.floor(SimpleSVG.textureCache.size / 2);
      const keys = Array.from(SimpleSVG.textureCache.keys());

      for (let i = 0; i < entriesToRemove; i++) {
        const texture = SimpleSVG.textureCache.get(keys[i]);
        if (texture && texture.destroy) {
          texture.destroy(true);
        }
        SimpleSVG.textureCache.delete(keys[i]);
      }
    }
  }

  _updatePosition() {
    if (this.gruppe) {
      const sx = this._scale.x;
      const sy = this._scale.y;
      this.gruppe.x = this._visualX + this._pivotX * sx - this._transformationPivotX;
      this.gruppe.y = this._visualY + this._pivotY * sy - this._transformationPivotY;
    }
  }

  set x(value) {
    this._visualX = value;
    this._updatePosition();
    this._updateBorder();
  }

  get x() {
    return this._visualX;
  }

  set y(value) {
    this._visualY = value;
    this._updatePosition();
    this._updateBorder();
  }

  get y() {
    return this._visualY;
  }

  set rotation(degrees) {
    this._rotationDegrees = degrees;
    if (this.gruppe) {
      this.gruppe.rotation = degrees * (Math.PI / 180);
    }
  }

  get rotation() {
    return this._rotationDegrees || 0;
  }

  set draggable(value) {
    this._draggable = value;
    if (value) {
      this._setupDragInteractivity();
    } else {
      this._removeDragInteractivity();
    }
  }

  get draggable() {
    return this._draggable;
  }

  setRotationPoint(offsetX = 0, offsetY = 0) {
    this._pivotX = offsetX;
    this._pivotY = offsetY;
    if (this.gruppe) {
      const sx = this._scale.x;
      const sy = this._scale.y;
      this.gruppe.pivot.set(offsetX * sx, offsetY * sy);
      this._updatePosition();
    }
    return this;
  }

  setTransformationPoint(offsetX = 0, offsetY = 0) {
    this._transformationPivotX = offsetX;
    this._transformationPivotY = offsetY;
    this._updatePosition();
    return this;
  }

  setDragging(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    this._dragConstraints = {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      isLine: maxX - minX === 0 || maxY - minY === 0,
    };
    this.draggable = true;
    return this;
  }

  _setupDragInteractivity() {
    if (!this.sprite) {
      this._pendingOperations.push(() => this._setupDragInteractivity());
      return;
    }
    this.sprite.interactive = true;
    this.sprite.buttonMode = true;
    this._removeDragListeners();

    if (!this._boundDragStart) {
      this._boundDragStart = this._onDragStart.bind(this);
      this._boundDragMove = this._onDragMove.bind(this);
      this._boundDragEnd = this._onDragEnd.bind(this);
    }

    this.sprite.on("pointerdown", this._boundDragStart);
  }

  _removeDragInteractivity() {
    if (!this.sprite) return;
    this._removeDragListeners();
    if (!this._clickHandler) {
      this.sprite.interactive = false;
      this.sprite.buttonMode = false;
    }
  }

  _removeDragListeners() {
    if (!this.sprite) return;

    if (this._boundDragStart) {
      this.sprite.off("pointerdown", this._boundDragStart);
    }

    const stage = this._findStage();
    if (stage && this._boundDragMove && this._boundDragEnd) {
      stage.off("pointermove", this._boundDragMove);
      stage.off("pointerup", this._boundDragEnd);
      stage.off("pointerupoutside", this._boundDragEnd);
    }
  }

  _onDragStart(event) {
    if (!this._draggable) return;
    event.stopPropagation();
    // Zwei pointerdown-Lauscher rufen hier an; onDragStart nur einmal melden
    const firstStart = !this._isDragging;
    this._isDragging = true;
    this._dragData = event.data;

    const globalPosition = this._dragData.global;
    const parentPosition = this.gruppe.parent.toLocal(globalPosition);
    this._dragStartX = parentPosition.x - this._visualX;
    this._dragStartY = parentPosition.y - this._visualY;

    if (this.sprite) {
      this.sprite.cursor = "grabbing";
    }
    if (firstStart && this._dragStartCallback) this._dragStartCallback(this);

    const stage = this._findStage();
    if (stage) {
      stage.on("pointermove", this._boundDragMove);
      stage.on("pointerup", this._boundDragEnd);
      stage.on("pointerupoutside", this._boundDragEnd);
      stage.interactive = true;
    }
  }

  _findStage() {
    let current = this.gruppe;
    while (current && current.parent) {
      current = current.parent;
    }
    return current;
  }

  _onDragMove(event) {
    if (!this._isDragging || !this._dragData) return;

    const globalPosition = event.data.global;
    const newPosition = this.gruppe.parent.toLocal(globalPosition);

    let newX = newPosition.x - this._dragStartX;
    let newY = newPosition.y - this._dragStartY;

    if (this._dragConstraints) {
      const spriteWidth = this.sprite
        ? this.sprite.width / this._resolution
        : 0;
      const spriteHeight = this.sprite
        ? this.sprite.height / this._resolution
        : 0;
      newX = Math.max(
        this._dragConstraints.minX,
        Math.min(this._dragConstraints.maxX - spriteWidth, newX),
      );
      newY = Math.max(
        this._dragConstraints.minY,
        Math.min(this._dragConstraints.maxY - spriteHeight, newY),
      );

      if (this._dragConstraints.isLine) {
        if (this._dragConstraints.maxX - this._dragConstraints.minX === 0) {
          newX = this._dragConstraints.minX;
        } else if (
          this._dragConstraints.maxY - this._dragConstraints.minY ===
          0
        ) {
          newY = this._dragConstraints.minY;
        }
      }
    }

    this.x = newX;
    this.y = newY;

    if (this._dragHandler && typeof this._dragHandler === "function") {
      this._dragHandler(newX, newY);
    }
  }

  _onDragEnd(event) {
    if (!this._isDragging) return;

    const stage = this._findStage();
    if (stage && this._boundDragMove && this._boundDragEnd) {
      stage.off("pointermove", this._boundDragMove);
      stage.off("pointerup", this._boundDragEnd);
      stage.off("pointerupoutside", this._boundDragEnd);
    }

    this._isDragging = false;
    this._dragData = null;

    if (this.sprite) {
      this.sprite.cursor = "grab";
    }
    if (this._dragEndCallback) this._dragEndCallback(this);

    if (this._clickHandler && event && event.data) {
      const globalPosition = event.data.global;
      const position = this.gruppe.parent.toLocal(globalPosition);
      const draggedX = Math.abs(position.x - this._dragStartX - this._visualX);
      const draggedY = Math.abs(position.y - this._dragStartY - this._visualY);

      if (draggedX < 5 && draggedY < 5) {
        this._clickHandler(event);
      }
    }
  }

  _setupParentRedirect() {
    const originalParentSetter = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(this),
      "parent",
    );

    Object.defineProperty(this, "parent", {
      get: () => {
        return (
          this._customParent ||
          (originalParentSetter && originalParentSetter.get
            ? originalParentSetter.get.call(this)
            : undefined)
        );
      },
      set: (value) => {
        if (value && value !== this._customParent) {
          if (
            this._customParent &&
            this._customParent.removeChild &&
            this.gruppe &&
            this.gruppe.parent === this._customParent
          ) {
            this._customParent.removeChild(this.gruppe);
          }
          if (
            value.addChild &&
            this.gruppe &&
            value !== this &&
            value !== this.gruppe
          ) {
            value.addChild(this.gruppe);
            this._customParent = value;
            if (originalParentSetter && originalParentSetter.set) {
              originalParentSetter.set.call(this, value);
            }
          }
        } else if (!value && this._customParent) {
          if (
            this._customParent.removeChild &&
            this.gruppe &&
            this.gruppe.parent
          ) {
            this._customParent.removeChild(this.gruppe);
          }
          this._customParent = null;
          if (originalParentSetter && originalParentSetter.set) {
            originalParentSetter.set.call(this, null);
          }
        }
      },
      configurable: true,
      enumerable: true,
    });

    if (this.setParent) {
      this.setParent = (parent) => {
        this.parent = parent;
      };
    }
  }

  removeFromParent() {
    if (this._customParent && this._customParent.removeChild) {
      this._customParent.removeChild(this.gruppe);
      this._customParent = null;
    }
    if (super.removeFromParent) {
      super.removeFromParent();
    }
  }

  destroy(options) {
    if (this._redrawTimeout) {
      clearTimeout(this._redrawTimeout);
      this._redrawTimeout = null;
    }

    this._removeDragListeners();

    if (this.gruppe && this.gruppe.parent) {
      this.gruppe.parent.removeChild(this.gruppe);
    }

    if (this.borderGraphics) {
      this.borderGraphics.destroy();
    }

    if (this.sprite) {
      this.sprite.destroy(false); // preserve cached texture
    }

    if (this.gruppe) {
      this.gruppe.destroy();
    }

    if (Board[INSTANCE_KEY]) {
      const board = Board[INSTANCE_KEY];
      const index = board.allChildren.indexOf(this);
      if (index > -1) {
        board.allChildren.splice(index, 1);
      }
    }

    super.destroy(options);
  }

  // Bereinigt den SVG-String, damit er gültiges XML ist, bevor er als
  // Data-URL in ein Image geladen wird. Ungültiges XML führt sonst still
  // zu img.onerror ("Fehler beim Laden des SVG-Bildes").
  //
  // Behandelt zwei häufige Fehlerquellen:
  //  1) BOM / führender Whitespace / <?xml ...?>-Prolog / DOCTYPE vor <svg>
  //     -> "XML declaration allowed only at the start of the document".
  //  2) Optimierer (SVGO / Illustrator "Web-optimiert") entfernen oft
  //     xmlns:xlink, lassen aber xlink:href stehen -> "unbound prefix".
  _sanitizeSVG(svgString) {
    if (!svgString) return svgString;

    let s = svgString;

    // 1) Prolog/BOM/Whitespace entfernen.
    s = s
      .replace(/^\uFEFF/, "") // Byte-Order-Mark
      .replace(/^\s+/, "") // führende Leerzeichen/Umbrüche
      .replace(/^<\?xml[^>]*\?>\s*/i, "") // XML-Deklaration
      .replace(/^<!DOCTYPE[^>]*>\s*/i, ""); // optionales DOCTYPE

    // 2) xlink:href auf modernes href umschreiben ...
    s = s.replace(/\bxlink:href\b/g, "href");
    // ... und xlink notfalls nachdeklarieren, falls noch ein anderes
    // xlink:-Attribut (z. B. xlink:title) übrig ist.
    if (/\bxlink:/.test(s) && !/xmlns:xlink/.test(s)) {
      s = s.replace(
        /<svg\b/,
        '<svg xmlns:xlink="http://www.w3.org/1999/xlink"',
      );
    }

    return s;
  }

  _normalizeSVGNumbers(svgString) {
    let normalized = svgString.replace(
      /(\s+[\w-]+\s*=\s*["']?)(\.\d+)/g,
      (match, prefix, number) => {
        return prefix + "0" + number;
      },
    );

    normalized = normalized.replace(
      /(\s+[\w-]+\s*=\s*)(\.\d+)(?=[\s>])/g,
      (match, prefix, number) => {
        return prefix + "0" + number;
      },
    );

    return normalized;
  }

  _extractOriginalStrokes() {
    const strokeMatches = [
      ...this._originalSvgString.matchAll(
        /stroke-width\s*=\s*["']?((?:0?)?\.\d+|\d+(?:\.\d+)?)["']?/g,
      ),
    ];
    this._originalStrokes = strokeMatches.map((match) => {
      let value = match[1];
      if (value.startsWith(".")) {
        value = "0" + value;
      }
      return parseFloat(value) || 1;
    });

    if (this._originalStrokes.length === 0) {
      const strokeElements = [
        ...this._originalSvgString.matchAll(/<[^>]*stroke\s*=/g),
      ];
      this._originalStrokes = strokeElements.map(() => 1);
    }
  }

  // Returns the opening <svg ...> tag so that attribute searches
  // are restricted to the root element and do not accidentally
  // match attributes on child elements like <rect> or <ellipse>.
  _getSvgRootTag(svgString) {
    const m = svgString.match(/<svg\b[^>]*>/);
    return m ? m[0] : null;
  }

  _extractOriginalDimensions(svgString) {
    // Only inspect the root <svg> tag – child elements may also
    // carry width/height attributes (e.g. <rect>) which must not
    // be confused with the document dimensions.
    const svgTag = this._getSvgRootTag(svgString) || svgString;

    const widthMatch = svgTag.match(
      /\bwidth\s*=\s*["']?((?:0?)?\.\d+|\d+(?:\.\d+)?)["']?/,
    );
    const heightMatch = svgTag.match(
      /\bheight\s*=\s*["']?((?:0?)?\.\d+|\d+(?:\.\d+)?)["']?/,
    );

    let width = null;
    let height = null;

    if (widthMatch) {
      let widthStr = widthMatch[1];
      if (widthStr.startsWith(".")) widthStr = "0" + widthStr;
      width = parseFloat(widthStr);
    }

    if (heightMatch) {
      let heightStr = heightMatch[1];
      if (heightStr.startsWith(".")) heightStr = "0" + heightStr;
      height = parseFloat(heightStr);
    }

    if (!width || !height) {
      const viewBoxMatch = svgTag.match(
        /viewBox\s*=\s*["']?\s*((?:0?)?\.\d+|\d+(?:\.\d+)?)\s+((?:0?)?\.\d+|\d+(?:\.\d+)?)\s+((?:0?)?\.\d+|\d+(?:\.\d+)?)\s+((?:0?)?\.\d+|\d+(?:\.\d+)?)["']?/,
      );
      if (viewBoxMatch) {
        let viewBoxWidth = viewBoxMatch[3];
        let viewBoxHeight = viewBoxMatch[4];

        if (viewBoxWidth.startsWith(".")) viewBoxWidth = "0" + viewBoxWidth;
        if (viewBoxHeight.startsWith(".")) viewBoxHeight = "0" + viewBoxHeight;

        const parsedWidth = parseFloat(viewBoxWidth);
        const parsedHeight = parseFloat(viewBoxHeight);

        width = width || parsedWidth;
        height = height || parsedHeight;
      }
    }

    width = width || 100;
    height = height || 100;

    return { width, height };
  }

  _adjustStrokeWidths(svgString, scaleX, scaleY) {
    if (
      !this._maintainStrokeWidth ||
      !this._originalStrokes ||
      this._originalStrokes.length === 0
    ) {
      return svgString;
    }

    let adjustedSvg = svgString;
    let strokeIndex = 0;
    const avgScale = (scaleX + scaleY) / 2;

    adjustedSvg = adjustedSvg.replace(
      /stroke-width\s*=\s*["']?((?:0?)?\.\d+|\d+(?:\.\d+)?)["']?/g,
      (match, width) => {
        if (strokeIndex < this._originalStrokes.length) {
          const adjustedWidth = this._originalStrokes[strokeIndex] / avgScale;
          strokeIndex++;
          return 'stroke-width="' + adjustedWidth.toFixed(2) + '"';
        }
        return match;
      },
    );

    return adjustedSvg;
  }

  // Replaces or adds attributes exclusively on the root <svg> tag.
  // The previous implementation used global includes()/replace() which
  // could match width/height on child elements like <rect> or <ellipse>,
  // leaving the root <svg> without explicit dimensions.
  _scaleSVGString(svgString, scaleX, scaleY) {
    if (!this._originalDimensions) {
      this._originalDimensions = this._extractOriginalDimensions(svgString);
    }

    const renderScale = this._resolution;
    const newWidth = Math.round(
      this._originalDimensions.width * scaleX * renderScale,
    );
    const newHeight = Math.round(
      this._originalDimensions.height * scaleY * renderScale,
    );

    let scaledSvg = svgString;

    // Work only on the root <svg> opening tag
    const svgTagMatch = scaledSvg.match(/<svg\b[^>]*>/);
    if (svgTagMatch) {
      let svgTag = svgTagMatch[0];
      const tagStart = scaledSvg.indexOf(svgTag);

      // xmlns
      if (!/\bxmlns\s*=/.test(svgTag)) {
        svgTag = svgTag.replace(
          "<svg",
          '<svg xmlns="http://www.w3.org/2000/svg"',
        );
      }

      // width
      if (/\bwidth\s*=/.test(svgTag)) {
        svgTag = svgTag.replace(
          /\bwidth\s*=\s*["']?[^"'\s>]+["']?/,
          'width="' + newWidth + '"',
        );
      } else {
        svgTag = svgTag.replace("<svg", '<svg width="' + newWidth + '"');
      }

      // height
      if (/\bheight\s*=/.test(svgTag)) {
        svgTag = svgTag.replace(
          /\bheight\s*=\s*["']?[^"'\s>]+["']?/,
          'height="' + newHeight + '"',
        );
      } else {
        svgTag = svgTag.replace("<svg", '<svg height="' + newHeight + '"');
      }

      // viewBox
      if (!/\bviewBox\s*=/.test(svgTag)) {
        const viewBox =
          "0 0 " +
          this._originalDimensions.width +
          " " +
          this._originalDimensions.height;
        svgTag = svgTag.replace("<svg", '<svg viewBox="' + viewBox + '"');
      }

      scaledSvg =
        scaledSvg.substring(0, tagStart) +
        svgTag +
        scaledSvg.substring(tagStart + svgTagMatch[0].length);
    }

    scaledSvg = this._adjustStrokeWidths(
      scaledSvg,
      scaleX * renderScale,
      scaleY * renderScale,
    );

    return scaledSvg;
  }

  _prepareSVG(svgString) {
    if (!svgString || svgString.trim() === "" || !svgString.includes("<svg")) {
      console.error("SVG-String ungültig:", svgString);
      return null;
    }

    let preparedSvg = svgString;

    // Work only on the root <svg> opening tag
    const svgTagMatch = preparedSvg.match(/<svg\b[^>]*>/);
    if (svgTagMatch) {
      let svgTag = svgTagMatch[0];
      const tagStart = preparedSvg.indexOf(svgTag);

      if (!/\bxmlns\s*=/.test(svgTag)) {
        svgTag = svgTag.replace(
          "<svg",
          '<svg xmlns="http://www.w3.org/2000/svg"',
        );
      }

      if (!/\bwidth\s*=/.test(svgTag) || !/\bheight\s*=/.test(svgTag)) {
        const dimensions = this._extractOriginalDimensions(preparedSvg);

        if (!/\bwidth\s*=/.test(svgTag)) {
          svgTag = svgTag.replace(
            "<svg",
            '<svg width="' + dimensions.width + '"',
          );
        }
        if (!/\bheight\s*=/.test(svgTag)) {
          svgTag = svgTag.replace(
            "<svg",
            '<svg height="' + dimensions.height + '"',
          );
        }
      }

      preparedSvg =
        preparedSvg.substring(0, tagStart) +
        svgTag +
        preparedSvg.substring(tagStart + svgTagMatch[0].length);
    }

    return preparedSvg;
  }

  _executePendingOperations() {
    while (this._pendingOperations.length > 0) {
      const operation = this._pendingOperations.shift();
      operation();
    }
  }

  _loadSVGAsImage() {
    if (this._isLoading) {
      return this._loadingPromise;
    }

    this._isLoading = true;

    this._cacheKey = this._generateCacheKey();
    const cachedTexture = SimpleSVG.textureCache.get(this._cacheKey);

    if (cachedTexture && cachedTexture.valid) {
      this._applyTexture(cachedTexture);
      this._isLoading = false;
      this._executePendingOperations();
      return Promise.resolve();
    }

    const scaledSvgString = this._scaleSVGString(
      this._originalSvgString,
      this._scale.x,
      this._scale.y,
    );
    const preparedSvg = this._prepareSVG(scaledSvgString);

    if (!preparedSvg) {
      this._isLoading = false;
      return Promise.reject(new Error("Invalid SVG"));
    }

    this._loadingPromise = new Promise((resolve, reject) => {
      try {
        const svgBase64 = btoa(unescape(encodeURIComponent(preparedSvg)));
        const dataUrl = "data:image/svg+xml;base64," + svgBase64;

        const img = new Image();

        img.onload = () => {
          const textureOptions = {
            resolution: this._resolution,
            antialias: true,
          };

          if (PIXI.SCALE_MODES) {
            textureOptions.scaleMode = PIXI.SCALE_MODES.LINEAR;
          }

          if (PIXI.MIPMAP_MODES && PIXI.MIPMAP_MODES.POW2) {
            textureOptions.mipmap = PIXI.MIPMAP_MODES.POW2;
          }

          const texture = PIXI.Texture.from(img, textureOptions);

          SimpleSVG.textureCache.set(this._cacheKey, texture);
          this._cleanupCache();

          this._applyTexture(texture);
          this._isLoading = false;
          this._executePendingOperations();
          resolve();
        };

        img.onerror = (err) => {
          console.error("Fehler beim Laden des SVG-Bildes:", err);
          this._isLoading = false;
          reject(err);
        };

        img.src = dataUrl;
      } catch (error) {
        console.error("Fehler beim Erstellen der SVG-Data-URL:", error);
        this._isLoading = false;
        reject(error);
      }
    });

    return this._loadingPromise;
  }

  _applyTexture(texture) {
    if (this.sprite) {
      this.gruppe.removeChild(this.sprite);
      this.sprite.destroy(false); // preserve cached texture
      this.sprite = null;
    }

    this.sprite = new PIXI.Sprite(texture);
    this.sprite.x = 0;
    this.sprite.y = 0;

    // Scale down the sprite by the resolution factor so it renders at the correct logical size
    const scaleFactor = 1 / this._resolution;
    this.sprite.scale.set(scaleFactor, scaleFactor);

    this.sprite.interactive = true;
    this.sprite.buttonMode = true;

    if (this._draggable) {
      this.sprite.cursor = "grab";
    }

    this.gruppe.addChild(this.sprite);
    this._setupClickHandler();

    if (this._draggable) {
      this._setupDragInteractivity();
    }

    this._updateBorder();
  }

  _setupClickHandler() {
    if (!this.sprite) return;

    this.sprite.removeAllListeners("pointerdown");

    if (this._clickHandler || this._draggable || this._mouseDownHandler) {
      this.sprite.on("pointerdown", (event) => {
        if (this._mouseDownHandler) this._mouseDownHandler(event);
        if (this._draggable) {
          this._onDragStart(event);
        } else if (
          this._clickHandler &&
          typeof this._clickHandler === "function"
        ) {
          this._clickHandler(event);
        }
      });
    }
    this._setupMouseHandlers();
  }

  // onMouseUp/Over/Out wie im SVG-Renderer (18.12.2026, Martin: standen in der Referenz, fehlten)
  _setupMouseHandlers() {
    if (!this.sprite) return;
    const map = { pointerup: "_mouseUpHandler", pointerover: "_mouseOverHandler", pointerout: "_mouseOutHandler" };
    for (const ev of Object.keys(map)) {
      this.sprite.removeAllListeners(ev);
      if (this[map[ev]]) this.sprite.on(ev, (event) => this[map[ev]] && this[map[ev]](event));
    }
    if (this._mouseDownHandler || this._mouseUpHandler || this._mouseOverHandler || this._mouseOutHandler) {
      this.sprite.eventMode = "static";
    }
  }

  _setMouseHandler(key, handler) {
    if (typeof handler !== "function") return this;
    this[key] = handler;
    if (this.sprite) this._setupClickHandler();
    return this;
  }

  onMouseDown(handler) { return this._setMouseHandler("_mouseDownHandler", handler); }
  onMouseUp(handler) { return this._setMouseHandler("_mouseUpHandler", handler); }
  onMouseOver(handler) { return this._setMouseHandler("_mouseOverHandler", handler); }
  onMouseOut(handler) { return this._setMouseHandler("_mouseOutHandler", handler); }

  onDragStart(handler) {
    if (typeof handler === "function") this._dragStartCallback = handler;
    return this;
  }

  onDragEnd(handler) {
    if (typeof handler === "function") this._dragEndCallback = handler;
    return this;
  }

  _updateBorder() {
    if (!this.sprite) return;

    const width = this.sprite.width / this._resolution;
    const height = this.sprite.height / this._resolution;

    if (width === 0 || height === 0) return;

    this.borderGraphics.clear();

    if (this._showBorder) {
      this.borderGraphics.lineStyle(1, 0x000000, 0.2);
      this.borderGraphics.drawRect(0, 0, width, height);
    }
  }

  onClick(handler) {
    if (typeof handler !== "function") {
      console.error("onClick erwartet eine Funktion als Parameter");
      return;
    }

    this._clickHandler = handler;

    if (this.sprite) {
      this._setupClickHandler();
    }
  }

  onDrag(handler) {
    if (typeof handler !== "function") {
      console.error("onDrag erwartet eine Funktion als Parameter");
      return;
    }

    this._dragHandler = handler;
  }

  set visible(value) {
    this._visible = value;
    if (this.gruppe) {
      this.gruppe.visible = this._visible;
    }
  }

  get visible() {
    return this._visible;
  }

  set maintainStrokeWidth(value) {
    if (this._maintainStrokeWidth !== value) {
      this._maintainStrokeWidth = value;
      if (value && !this._originalStrokes) {
        this._extractOriginalStrokes();
      }
      this._scheduleRedraw();
    }
  }

  get maintainStrokeWidth() {
    return this._maintainStrokeWidth;
  }

  set resolution(value) {
    value = Math.max(1, Math.min(4, value));
    if (this._resolution !== value) {
      this._resolution = value;
      this._scheduleRedraw();
    }
  }

  get resolution() {
    return this._resolution;
  }

  setScale(scaleX, scaleY) {
    if (this._scale.x === scaleX && this._scale.y === scaleY) {
      return;
    }

    const operation = () => {
      this._scale.x = scaleX;
      this._scale.y = scaleY;
      this._scheduleRedraw();
      if (this.gruppe) {
        this.gruppe.pivot.set(this._pivotX * scaleX, this._pivotY * scaleY);
      }
      this._updatePosition();
    };

    if (this._isLoading) {
      this._pendingOperations.push(operation);
    } else {
      operation();
    }
  }

  setAlpha(value) {
    value = Math.max(0, Math.min(1, value));
    if (this.gruppe) {
      this.gruppe.alpha = value;
    }
    this._alpha = value;
  }

  // Sets position, scale, and rotation in a single call without triggering a redraw.
  // Useful for animation loops that update transforms every frame.
  setTransform(x, y, scaleX, scaleY, rotation) {
    this._visualX = x;
    this._visualY = y;
    this._scale.x = scaleX;
    this._scale.y = scaleY;
    this._rotationDegrees = rotation;

    if (this.gruppe) {
      this.gruppe.pivot.set(this._pivotX * scaleX, this._pivotY * scaleY);
      this.gruppe.scale.set(scaleX, scaleY);
      this.gruppe.rotation = rotation * (Math.PI / 180);
    }

    this._updatePosition();
  }
};

PixiJSEdu.SimpleSVG.clearCache = function () {
  SimpleSVG.textureCache.forEach((texture, key) => {
    if (texture && texture.destroy) {
      texture.destroy(true);
    }
  });
  SimpleSVG.textureCache.clear();
};

PixiJSEdu.Timer = class Timer extends PIXI.Container {
  static serializationMap = {
    description: { de: "Timer für Animationen", en: "Timer for animations" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myTimer = new Timer(5000, true, false);",
    constructor: {
      duration: {
        name: "duration",
        info: {
          en: "Duration of the animation in milliseconds (leave empty for infinite)",
          de: "Dauer der Animation in Millisekunden (leer lassen für unendlich)",
        },
      },
      loop: {
        name: "loop",
        info: {
          en: "Determines whether the animation repeats endlessly (true/false)",
          de: "Bestimmt, ob die Animation endlos wiederholt wird (true/false)",
        },
      },
      autoStart: {
        name: "autoStart",
        info: {
          en: "Starts the animation automatically upon creation (true/false)",
          de: "Startet die Animation automatisch bei Erstellung (true/false)",
        },
      },
    },
    setter: {},
    methods: {
      start: {
        example: "start()",
        info: {
          en: "Starts the timer",
          de: "Startet den Timer",
        },
      },
      stop: {
        example: "stop()",
        info: {
          en: "Stops the timer",
          de: "Stoppt den Timer",
        },
      },
      pause: {
        example: "pause()",
        info: {
          en: "Pauses the timer",
          de: "Pausiert den Timer",
        },
      },
      resume: {
        example: "resume()",
        info: {
          en: "Resumes a paused timer",
          de: "Setzt einen pausierten Timer fort",
        },
      },
      reset: {
        example: "reset()",
        info: {
          en: "Resets the timer to the beginning",
          de: "Setzt den Timer zurück auf den Anfang",
        },
      },
      addAnimation: {
        example: 'addAnimation(myObject, "x", 100, 300)',
        info: {
          en: "Adds an animation for a property. Parameters: target object, property name as string, start value, end value",
          de: "Fügt eine Animation für eine Eigenschaft hinzu. Parameter: Zielobjekt, Eigenschaftsname als String, Startwert, Endwert",
        },
      },
      addKeyframeAnimation: {
        example:
          'addKeyframeAnimation(myObject, "alpha", [{time: 0, value: 0}, {time: 0.5, value: 1}, {time: 1, value: 0}])',
        info: {
          en: "Adds a keyframe animation. Parameters: target object, property name as string, list of keyframes, each with time (0 to 1) and value (see example)",
          de: "Fügt eine Keyframe-Animation hinzu. Parameter: Zielobjekt, Eigenschaftsname als String, Liste von Keyframes mit jeweils time (0 bis 1) und value (siehe Beispiel)",
        },
      },
      setEasing: {
        example: 'setEasing("easeInOut")',
        info: {
          en: "Sets the easing function for smooth transitions: linear (constant speed), easeIn (slow start), easeOut (slow end), easeInOut (slow start and end), bounce (bouncing effect)",
          de: "Setzt die Easing-Funktion für sanfte Übergänge: linear (konstante Geschwindigkeit), easeIn (langsamer Start), easeOut (langsames Ende), easeInOut (langsamer Start und Ende), bounce (Federeffekt)",
        },
      },
      onComplete: {
        example:
          'onComplete(animationFinished);\nfunction animationFinished() { console.log("Animation fertig!"); }',
        info: {
          en: "Registers a callback function that executes when the animation is finished",
          de: "Registriert eine Callback-Funktion, die ausgeführt wird, wenn die Animation beendet ist",
        },
      },
      onUpdate: {
        example:
          'onUpdate(handleProgress);\nfunction handleProgress() { console.log("Progress"); }',
        info: {
          en: "Registers a callback function that is called on every frame and receives the progress (0 to 1). With an endless timer the progress always stays 0 – use getElapsedTime() instead",
          de: "Registriert eine Callback-Funktion, die bei jedem Frame aufgerufen wird und den Fortschritt (0 bis 1) erhält. Beim Endlos-Timer bleibt der Fortschritt immer 0 – dann getElapsedTime() verwenden",
        },
      },
      setProgress: {
        example: "setProgress(0.5)",
        info: {
          en: "Sets the animation progress directly (0.0 to 1.0)",
          de: "Setzt den Fortschritt der Animation direkt (0.0 bis 1.0)",
        },
      },
      getProgress: {
        example: "getProgress()",
        info: {
          en: "Returns the current progress from 0 to 1 (with an endless timer always 0)",
          de: "Gibt den aktuellen Fortschritt von 0 bis 1 zurück (beim Endlos-Timer immer 0)",
        },
      },
      getElapsedTime: {
        example: "getElapsedTime()",
        info: {
          en: "Returns the elapsed time in milliseconds since the start. Ideal for endless timers",
          de: "Gibt die seit dem Start vergangene Zeit in Millisekunden zurück. Ideal für Endlos-Timer",
        },
      },
      getRemainingTime: {
        example: "getRemainingTime()",
        info: {
          en: "Returns the remaining time in milliseconds (with an endless timer Infinity)",
          de: "Gibt die verbleibende Zeit in Millisekunden zurück (beim Endlos-Timer Infinity)",
        },
      },
      isRunning: {
        example: "isRunning()",
        info: {
          en: "Returns true while the timer is running and not paused",
          de: "Gibt true zurück, solange der Timer läuft und nicht pausiert ist",
        },
      },
      isPaused: {
        example: "isPaused()",
        info: {
          en: "Returns true while the timer is paused",
          de: "Gibt true zurück, solange der Timer pausiert ist",
        },
      },
      setDuration: {
        example: "setDuration(3000)",
        info: {
          en: "Changes the duration in milliseconds (null = endless)",
          de: "Ändert die Dauer in Millisekunden (null = endlos)",
        },
      },
      setLoop: {
        example: "setLoop(true)",
        info: {
          en: "Switches repetition on or off (true/false)",
          de: "Schaltet die Wiederholung ein oder aus (true/false)",
        },
      },
      clearAnimations: {
        example: "clearAnimations()",
        info: {
          en: "Removes all animations and keyframe animations added to the timer",
          de: "Entfernt alle hinzugefügten Animationen und Keyframe-Animationen",
        },
      },
    },
  };
  // 4.4.0: Dauer 0, negativ, leer oder keine Zahl = endlos (null). Vorher blieb
  // die Zeit bei new Timer(0, …) stehen – ein häufiger KI-Fehler.
  static _normDuration(duration) {
    const d = Number(duration);
    return duration !== null && duration !== undefined && duration !== "" && isFinite(d) && d > 0 ? d : null;
  }

  constructor(duration = null, loop = false, autoStart = false) {
    super();
    this._duration = Timer._normDuration(duration);
    this._loop = loop;
    this._autoStart = autoStart;
    this._isRunning = false;
    this._isPaused = false;
    this._startTime = 0;
    this._pausedTime = 0;
    this._currentTime = 0;
    this._progress = 0;
    this._animations = [];
    this._keyframeAnimations = [];
    this._easingFunction = "linear";
    this._onCompleteCallback = null;
    this._onUpdateCallback = null;
    this._updateFunction = this._update.bind(this);
    this._ticker = null;
    this._animationFrameId = null;
    this._initializeTicker();
    if (this._autoStart) {
      this.start();
    }
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
    this.visible = false;
  }
  _initializeTicker() {
    if (typeof app !== "undefined" && app.ticker) {
      this._ticker = app.ticker;
    } else if (typeof PIXI !== "undefined" && PIXI.Ticker) {
      this._ticker = PIXI.Ticker.shared;
    } else {
      this._ticker = null;
    }
  }
  _startUpdateLoop() {
    if (this._ticker) {
      this._ticker.add(this._updateFunction);
    } else {
      this._animationFrameLoop();
    }
  }
  _stopUpdateLoop() {
    if (this._ticker) {
      this._ticker.remove(this._updateFunction);
    } else if (this._animationFrameId) {
      cancelAnimationFrame(this._animationFrameId);
      this._animationFrameId = null;
    }
  }
  _animationFrameLoop() {
    if (this._isRunning && !this._isPaused) {
      this._update();
      this._animationFrameId = requestAnimationFrame(() =>
        this._animationFrameLoop(),
      );
    }
  }
  start() {
    if (this._isRunning && !this._isPaused) return;
    if (this._isPaused) {
      this._startTime = Date.now() - this._pausedTime;
      this._isPaused = false;
    } else {
      this._startTime = Date.now();
      this._currentTime = 0;
      this._progress = 0;
    }
    this._isRunning = true;
    this._startUpdateLoop();
    return this;
  }
  stop() {
    this._isRunning = false;
    this._isPaused = false;
    this._stopUpdateLoop();
    return this;
  }
  pause() {
    if (!this._isRunning || this._isPaused) return;
    this._isPaused = true;
    this._pausedTime = this._currentTime;
    this._stopUpdateLoop();
    return this;
  }
  resume() {
    if (!this._isPaused) return;
    this.start();
    return this;
  }
  reset() {
    this.stop();
    this._currentTime = 0;
    this._progress = 0;
    this._pausedTime = 0;
    this._applyAnimations(0);
    return this;
  }
  addAnimation(targetObject, property, startValue, endValue) {
    this._animations.push({
      target: targetObject,
      property: property,
      startValue: startValue,
      endValue: endValue,
    });
    return this;
  }
  addKeyframeAnimation(targetObject, property, keyframes) {
    const sortedKeyframes = [...keyframes].sort((a, b) => a.time - b.time);
    this._keyframeAnimations.push({
      target: targetObject,
      property: property,
      keyframes: sortedKeyframes,
    });
    return this;
  }
  setEasing(easingType) {
    this._easingFunction = easingType;
    return this;
  }
  onComplete(callback) {
    this._onCompleteCallback = callback;
    return this;
  }
  onUpdate(callback) {
    this._onUpdateCallback = callback;
    return this;
  }
  setProgress(progress) {
    this._progress = Math.max(0, Math.min(1, progress));
    if (this._duration !== null) {
      this._currentTime = this._progress * this._duration;
    }
    this._applyAnimations(this._progress);
    if (this._onUpdateCallback) {
      this._onUpdateCallback(this._progress);
    }
    return this;
  }
  _update() {
    if (!this._isRunning || this._isPaused) return;
    this._currentTime = Date.now() - this._startTime;
    if (this._duration === null) {
      if (this._onUpdateCallback) {
        this._onUpdateCallback(this._progress);
      }
    } else {
      this._progress = Math.min(this._currentTime / this._duration, 1);
      this._applyAnimations(this._progress);
      if (this._onUpdateCallback) {
        this._onUpdateCallback(this._progress);
      }
      if (this._progress >= 1) {
        if (this._loop) {
          this._startTime = Date.now();
          this._currentTime = 0;
          this._progress = 0;
        } else {
          this.stop();
          if (this._onCompleteCallback) {
            this._onCompleteCallback();
          }
        }
      }
    }
  }
  _applyAnimations(progress) {
    const easedProgress = this._applyEasing(progress);
    this._animations.forEach((anim) => {
      const value =
        anim.startValue + (anim.endValue - anim.startValue) * easedProgress;
      anim.target[anim.property] = value;
    });
    this._keyframeAnimations.forEach((anim) => {
      const value = this._interpolateKeyframes(anim.keyframes, progress);
      anim.target[anim.property] = value;
    });
  }
  _interpolateKeyframes(keyframes, progress) {
    if (keyframes.length === 0) return 0;
    if (keyframes.length === 1) return keyframes[0].value;
    let startKeyframe = keyframes[0];
    let endKeyframe = keyframes[keyframes.length - 1];
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (progress >= keyframes[i].time && progress <= keyframes[i + 1].time) {
        startKeyframe = keyframes[i];
        endKeyframe = keyframes[i + 1];
        break;
      }
    }
    const localProgress =
      (progress - startKeyframe.time) / (endKeyframe.time - startKeyframe.time);
    const easedLocalProgress = this._applyEasing(
      Math.max(0, Math.min(1, localProgress)),
    );
    return (
      startKeyframe.value +
      (endKeyframe.value - startKeyframe.value) * easedLocalProgress
    );
  }
  _applyEasing(t) {
    switch (this._easingFunction) {
      case "linear":
        return t;
      case "easeIn":
        return t * t;
      case "easeOut":
        return 1 - (1 - t) * (1 - t);
      case "easeInOut":
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      case "bounce":
        const n1 = 7.5625;
        const d1 = 2.75;
        if (t < 1 / d1) {
          return n1 * t * t;
        } else if (t < 2 / d1) {
          return n1 * (t -= 1.5 / d1) * t + 0.75;
        } else if (t < 2.5 / d1) {
          return n1 * (t -= 2.25 / d1) * t + 0.9375;
        } else {
          return n1 * (t -= 2.625 / d1) * t + 0.984375;
        }
      default:
        return t;
    }
  }
  getProgress() {
    return this._progress;
  }
  getElapsedTime() {
    return this._currentTime;
  }
  getRemainingTime() {
    if (this._duration === null) {
      return Infinity;
    }
    return Math.max(0, this._duration - this._currentTime);
  }
  isRunning() {
    return this._isRunning && !this._isPaused;
  }
  isPaused() {
    return this._isPaused;
  }
  setDuration(duration) {
    this._duration = Timer._normDuration(duration);
    return this;
  }
  setLoop(loop) {
    this._loop = loop;
    return this;
  }
  clearAnimations() {
    this._animations = [];
    this._keyframeAnimations = [];
    return this;
  }
  destroy() {
    this.stop();
    if (this.parent === app.stage) {
      app.stage.removeChild(this);
    }
    if (this.parent === Board[INSTANCE_KEY]) {
      Board[INSTANCE_KEY].removeChild(this);
    }
    this._animations = [];
    this._keyframeAnimations = [];
    this._onCompleteCallback = null;
    this._onUpdateCallback = null;
    super.destroy();
  }
};
// ==========================================================================
// Particles – High-performance renderer for large numbers of particles
//
// Unlike Circle, this class stores every particle as a
// lightweight PIXI.Sprite that shares a single pre-rendered texture.
// All sprites are batched into one draw call by the PixiJS renderer,
// giving an order-of-magnitude speed-up over individual Circle objects.
//
// Typical usage:
//   let p = new Particles(2000, 2);          // 2000 circles, radius 2
//   p.setPosition(i, x, y);                  // place particle i
//   p.setColor(i, 0xff0000);                 // colour via tint
//   p.setAlpha(i, 0.7);                      // per-particle opacity
//
// In the animation loop only the properties that actually changed need
// to be touched – no texture rebuilds, no Graphics redraws.
// ==========================================================================
PixiJSEdu.Particles = class Particles extends PIXI.Container {
  static serializationMap = {
    description: {
      de: "Hochperformantes Partikelsystem für viele gleichartige Partikel",
      en: "High-performance particle system for many uniform particles",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myParticles = new Particles(1000, 3, 0xffffff);",
    constructor: {
      count: {
        name: "count",
        info: {
          en: "Number of particles to pre-allocate",
          de: "Anzahl der vorab zu erzeugenden Partikel",
        },
      },
      radius: {
        name: "radius",
        info: {
          en: "Radius of each particle in pixels",
          de: "Radius jedes Partikels in Pixeln",
        },
      },
      color: {
        name: "color",
        info: {
          en: "Default color for all particles (hex, e.g. 0xff0000). Default: 0xffffff",
          de: "Standardfarbe aller Partikel (hex, z.B. 0xff0000). Standard: 0xffffff",
        },
      },
    },
    setter: {},
    methods: {
      setPosition: {
        example: "setPosition(0, 100, 200)",
        info: {
          en: "Sets the position of particle at the given index",
          de: "Setzt die Position des Partikels am angegebenen Index",
        },
      },
      setX: {
        example: "setX(0, 100)",
        info: {
          en: "Sets the x-coordinate of particle at the given index",
          de: "Setzt die x-Koordinate des Partikels am angegebenen Index",
        },
      },
      setY: {
        example: "setY(0, 200)",
        info: {
          en: "Sets the y-Koordinate of particle at the given index",
          de: "Setzt die y-Koordinate des Partikels am angegebenen Index",
        },
      },
      getX: {
        example: "getX(0)",
        info: {
          en: "Returns the x-coordinate of particle at the given index",
          de: "Gibt die x-Koordinate des Partikels am angegebenen Index zurück",
        },
      },
      getY: {
        example: "getY(0)",
        info: {
          en: "Returns the y-coordinate of particle at the given index",
          de: "Gibt die y-Koordinate des Partikels am angegebenen Index zurück",
        },
      },
      setColor: {
        example: "setColor(0, 0xff0000)",
        info: {
          en: "Sets the color of particle at the given index",
          de: "Setzt die Farbe des Partikels am angegebenen Index",
        },
      },
      setAlpha: {
        example: "setAlpha(0, 0.5)",
        info: {
          en: "Sets the opacity of particle at the given index (0 = invisible, 1 = fully visible)",
          de: "Setzt die Transparenz des Partikels am angegebenen Index (0 = unsichtbar, 1 = vollständig sichtbar)",
        },
      },
      getAlpha: {
        example: "getAlpha(0)",
        info: {
          en: "Returns the opacity of particle at the given index",
          de: "Gibt die Transparenz des Partikels am angegebenen Index zurück",
        },
      },
      setScale: {
        example: "setScale(0, 2.0)",
        info: {
          en: "Sets the scale factor of particle at the given index (1.0 = original size)",
          de: "Setzt den Skalierungsfaktor des Partikels am angegebenen Index (1.0 = Originalgröße)",
        },
      },
      setRadius: {
        example: "setRadius(0, 5)",
        info: {
          en: "Sets an individual radius for the particle (adjusts scale relative to the base radius)",
          de: "Setzt einen individuellen Radius für das Partikel (passt die Skalierung relativ zum Basisradius an)",
        },
      },
      setVisible: {
        example: "setVisible(0, false)",
        info: {
          en: "Shows or hides particle at the given index",
          de: "Zeigt oder versteckt das Partikel am angegebenen Index",
        },
      },
      getSprite: {
        example: "getSprite(0)",
        info: {
          en: "Returns the internal PIXI.Sprite for direct access (maximum performance in tight loops)",
          de: "Gibt das interne PIXI.Sprite für direkten Zugriff zurück (maximale Performance in engen Schleifen)",
        },
      },
      addParticle: {
        example: "addParticle(100, 200, 0xff0000)",
        info: {
          en: "Adds a new particle and returns its index",
          de: "Fügt ein neues Partikel hinzu und gibt seinen Index zurück",
        },
      },
      setAllColors: {
        example: "setAllColors(0x00ff00)",
        info: {
          en: "Sets the same color for all particles",
          de: "Setzt dieselbe Farbe für alle Partikel",
        },
      },
      setAllAlphas: {
        example: "setAllAlphas(0.5)",
        info: {
          en: "Sets the same opacity for all particles",
          de: "Setzt dieselbe Transparenz für alle Partikel",
        },
      },
      setAllVisible: {
        example: "setAllVisible(true)",
        info: {
          en: "Shows or hides all particles at once",
          de: "Zeigt oder versteckt alle Partikel auf einmal",
        },
      },
    },
  };

  constructor(count, radius, color) {
    super();
    this._count = count;
    this._radius = radius;
    this._defaultColor = color !== undefined ? color : 0xffffff;
    this._sprites = new Array(count);
    this._texture = null;

    // Disable all interaction – particles are pure visuals
    this.eventMode = "none";
    this.interactiveChildren = false;

    // The renderer may not be ready yet (Board.init() is async), so we
    // start with PIXI.Texture.WHITE and swap to the real circle texture
    // as soon as the renderer becomes available.
    for (let i = 0; i < count; i++) {
      const s = new PIXI.Sprite(PIXI.Texture.WHITE);
      s.anchor.set(0.5);
      s.tint = this._defaultColor;
      s.eventMode = "none";
      this._sprites[i] = s;
      this.addChild(s);
    }

    this._scheduleTextureInit();

    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  get count() {
    return this._count;
  }

  get radius() {
    return this._radius;
  }

  // ------------------------------------------------------------------
  // Per-particle accessors (hot path – no validation for speed)
  // ------------------------------------------------------------------

  setPosition(index, x, y) {
    const s = this._sprites[index];
    s.x = x;
    s.y = y;
  }

  setX(index, x) {
    this._sprites[index].x = x;
  }

  setY(index, y) {
    this._sprites[index].y = y;
  }

  getX(index) {
    return this._sprites[index].x;
  }

  getY(index) {
    return this._sprites[index].y;
  }

  setColor(index, color) {
    this._sprites[index].tint = color;
  }

  setAlpha(index, alpha) {
    this._sprites[index].alpha = alpha;
  }

  getAlpha(index) {
    return this._sprites[index].alpha;
  }

  setScale(index, scale) {
    this._sprites[index].scale.set(scale);
  }

  setRadius(index, r) {
    this._sprites[index].scale.set(r / this._radius);
  }

  setVisible(index, visible) {
    this._sprites[index].visible = visible;
  }

  getSprite(index) {
    return this._sprites[index];
  }

  // ------------------------------------------------------------------
  // Dynamic particle creation
  // ------------------------------------------------------------------

  addParticle(x, y, color) {
    const s = new PIXI.Sprite(this._texture || PIXI.Texture.WHITE);
    s.anchor.set(0.5);
    s.tint = color !== undefined ? color : this._defaultColor;
    s.eventMode = "none";
    s.x = x || 0;
    s.y = y || 0;
    this._sprites.push(s);
    this.addChild(s);
    this._count++;
    return this._count - 1;
  }

  // ------------------------------------------------------------------
  // Bulk operations
  // ------------------------------------------------------------------

  setAllColors(color) {
    for (let i = 0; i < this._count; i++) {
      this._sprites[i].tint = color;
    }
  }

  setAllAlphas(alpha) {
    for (let i = 0; i < this._count; i++) {
      this._sprites[i].alpha = alpha;
    }
  }

  setAllVisible(visible) {
    for (let i = 0; i < this._count; i++) {
      this._sprites[i].visible = visible;
    }
  }

  // ------------------------------------------------------------------
  // Internal helpers
  // ------------------------------------------------------------------

  _scheduleTextureInit() {
    // Try immediately – works when renderer is already initialised
    if (this._tryCreateTexture()) return;
    // Otherwise poll via ticker until the renderer is ready
    this._initTickerBound = () => {
      if (this._tryCreateTexture()) {
        app.ticker.remove(this._initTickerBound);
        this._initTickerBound = null;
      }
    };
    if (typeof app !== "undefined" && app.ticker) {
      app.ticker.add(this._initTickerBound);
    }
  }

  _tryCreateTexture() {
    if (this._texture) return true;
    if (typeof app === "undefined" || !app.renderer) return false;
    this._texture = this._createTexture(this._radius);
    // Swap placeholder textures on all existing sprites
    for (let i = 0; i < this._count; i++) {
      this._sprites[i].texture = this._texture;
    }
    return true;
  }

  _createTexture(radius) {
    const g = new PIXI.Graphics();
    g.beginFill(0xffffff);
    g.drawCircle(0, 0, radius);
    g.endFill();
    const texture = app.renderer.generateTexture(g);
    g.destroy();
    return texture;
  }

  destroy() {
    if (this._initTickerBound && typeof app !== "undefined" && app.ticker) {
      app.ticker.remove(this._initTickerBound);
      this._initTickerBound = null;
    }
    if (this._texture) {
      this._texture.destroy(true);
      this._texture = null;
    }
    this._sprites = null;
    super.destroy({ children: true });
  }
};
PixiJSEdu.SimplePNG = class SimplePNG extends PIXI.Container {
  static serializationMap = {
    description: { de: "PNG-Bild als Objekt", en: "PNG image as object" },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: 'let myPNG = new SimplePNG("image.png");',
    constructor: {
      pngContent: {
        name: "pngContent",
        info: {
          en: "Source of the PNG image (URL or Base64)",
          de: "Quelle des PNG-Bildes (URL oder Base64)",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true = visible, false = hidden)",
          de: "Sichtbarkeit des Elements (true = sichtbar, false = unsichtbar)",
        },
        example: "visible = false",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setScale: {
        name: "setScale",
        info: {
          en: "Scales the element (scaleX, scaleY). Use equal values for proportional scaling (1.0 = original size). Strokes are not scaled by default. Pass true as last parameter to scale strokes too.",
          de: "Skaliert das Element (scaleX, scaleY). Gleiche Werte für proportionale Skalierung verwenden (1.0 = Originalgröße). Konturen werden standardmäßig nicht mitskaliert. Übergebe true als letzten Parameter, um Konturen mitzuskalieren.",
        },
        example: "setScale(1.5, 1.5)",
      },
      onClick: {
        example:
          'onClick(sendMessage); \n\nfunction sendMessage() { console.log("Hello World"); }',
        info: {
          en: "Defines a function to execute when the element is clicked.",
          de: "Legt fest, welche Funktion beim Klick auf das Element ausgeführt wird.",
        },
      },
    },
  };
  constructor(pngContent) {
    super();
    this._pngContent = pngContent;
    this._x = 0;
    this._y = 0;
    this._visible = true;
    this._alpha = 1.0;
    this._scale = { x: 1, y: 1 };
    this._originalDimensions = null;
    this._clickHandler = null;
    this.borderGraphics = new PIXI.Graphics();
    this.addChild(this.borderGraphics);
    this.sprite = null;
    this.gruppe = new PIXI.Graphics();
    this.addChild(this.gruppe);
    Board[INSTANCE_KEY].addChild(this.gruppe);
    this._loadPNGImage();
  }
  _loadPNGImage() {
    if (!this._pngContent) {
      console.error("Keine Bildquelle angegeben");
      return;
    }
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!this._originalDimensions) {
          this._originalDimensions = { width: img.width, height: img.height };
        }
        const texture = PIXI.Texture.from(img, { resolution: 1 });
        if (this.sprite) {
          if (this.sprite.parent) {
            this.sprite.parent.removeChild(this.sprite);
          }
          this.sprite.destroy();
        }
        this.sprite = new PIXI.Sprite(texture);
        this.sprite.x = this._x;
        this.sprite.y = this._y;
        this.sprite.scale.set(this._scale.x, this._scale.y);
        this.sprite.alpha = this._alpha;
        this.sprite.eventMode = "static";
        this.sprite.cursor = "pointer";
        this.sprite.on("pointerdown", this._handleClick.bind(this));
        this._updateBorder();
        this.gruppe.addChild(this.sprite);
      };
      img.onerror = (err) => {
        console.error("Fehler beim Laden des PNG-Bildes:", err);
        console.error("Bildquelle:", this._pngContent);
      };
      img.src = this._pngContent;
    } catch (error) {
      console.error("Fehler beim Erstellen des PNG-Bildes:", error);
    }
  }
  _updateBorder() {
    if (!this.sprite) return;
    const width = this.sprite.width;
    const height = this.sprite.height;
    if (width === 0 || height === 0) return;
    this.borderGraphics.clear();
    this.borderGraphics.lineStyle(1, 0x000000, 0.2);
    this.borderGraphics.drawRect(this._x, this._y, width, height);
  }
  _handleClick(event) {
    if (this._clickHandler && typeof this._clickHandler === "function") {
      this._clickHandler(event);
    }
  }
  onClick(handler) {
    if (typeof handler !== "function") {
      console.error("onClick erwartet eine Funktion als Parameter");
      return;
    }
    this._clickHandler = handler;
    if (this.sprite) {
      this.sprite.eventMode = "static";
      this.sprite.cursor = "pointer";
    }
  }
  set x(value) {
    this._x = value;
    if (this.sprite) this.sprite.x = value;
    this._updateBorder();
  }
  get x() {
    return this._x;
  }
  set y(value) {
    this._y = value;
    if (this.sprite) this.sprite.y = value;
    this._updateBorder();
  }
  get y() {
    return this._y;
  }
  set visible(value) {
    this._visible = value;
    if (this.sprite) this.sprite.visible = value;
    this.alpha = this._visible ? this._alpha : 0;
  }
  get visible() {
    return this._visible;
  }
  set alpha(value) {
    this._alpha = Math.max(0, Math.min(1, value));
    if (this.sprite) this.sprite.alpha = this._alpha;
    super.alpha = this._alpha;
  }
  get alpha() {
    return this._alpha;
  }
  setScale(scaleX, scaleY) {
    this._scale.x = scaleX;
    this._scale.y = scaleY;
    if (this.sprite) {
      this.sprite.scale.set(scaleX, scaleY);
      this._updateBorder();
    }
  }
  getOriginalWidth() {
    return this._originalDimensions ? this._originalDimensions.width : 0;
  }
  getOriginalHeight() {
    return this._originalDimensions ? this._originalDimensions.height : 0;
  }
  getCurrentWidth() {
    return this.sprite ? this.sprite.width : 0;
  }
  getCurrentHeight() {
    return this.sprite ? this.sprite.height : 0;
  }
  destroy() {
    if (this.sprite) {
      this.sprite.off("pointerdown", this._handleClick);
      if (this.sprite.parent) {
        this.sprite.parent.removeChild(this.sprite);
      }
      this.sprite.destroy();
    }
    super.destroy();
  }
};

// ============================================================================
// Plot – Diagramm mit Wertebereich, Achsen, Strichen, Gitter und Kurven (3.27.0)
// Gleiche Schnittstelle wie SvgJSEdu.Plot.
// ============================================================================

PixiJSEdu.Plot = class Plot extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Diagramm mit Wertebereich: zeichnet Achsen mit Pfeilen, Striche mit Zahlen, Gitter, Funktionen, Messkurven und wandernde Punkte. Die Kurven werden in Werten angegeben, nicht in Pixeln",
      en: "Chart with a value range: draws axes with arrows, ticks with numbers, a grid, functions, measured curves and moving points. Curves are given in values, not in pixels",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myPlot = new Plot(100, 100, 600, 400, 0, 10, -5, 5);",
    constructor: {
      x: {
        name: "x",
        info: {
          en: "X coordinate of the top left corner of the chart area in pixels",
          de: "X-Koordinate der linken oberen Ecke der Diagrammfläche in Pixeln",
        },
      },
      y: {
        name: "y",
        info: {
          en: "Y coordinate of the top left corner of the chart area in pixels",
          de: "Y-Koordinate der linken oberen Ecke der Diagrammfläche in Pixeln",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the chart area in pixels (the arrow is drawn to the right of it, the axis title below the arrow, under the numbers)",
          de: "Breite der Diagrammfläche in Pixeln (rechts daneben der Pfeil, der Achsentitel darunter, unter den Zahlen)",
        },
      },
      height: {
        name: "height",
        info: {
          en: "Height of the chart area in pixels (the arrow and the axis title are drawn above it)",
          de: "Höhe der Diagrammfläche in Pixeln (Pfeil und Achsentitel stehen darüber)",
        },
      },
      xMin: {
        name: "xMin",
        info: {
          en: "Smallest value on the horizontal axis",
          de: "Kleinster Wert auf der waagerechten Achse",
        },
      },
      xMax: {
        name: "xMax",
        info: {
          en: "Largest value on the horizontal axis",
          de: "Größter Wert auf der waagerechten Achse",
        },
      },
      yMin: {
        name: "yMin",
        info: {
          en: "Smallest value on the vertical axis",
          de: "Kleinster Wert auf der senkrechten Achse",
        },
      },
      yMax: {
        name: "yMax",
        info: {
          en: "Largest value on the vertical axis",
          de: "Größter Wert auf der senkrechten Achse",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the chart area in pixels",
          de: "Horizontale Position der Diagrammfläche in Pixeln",
        },
        example: "x = 100",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the chart area in pixels",
          de: "Vertikale Position der Diagrammfläche in Pixeln",
        },
        example: "y = 100",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 to 1.0)",
          de: "Transparenz des Elements (0.0 bis 1.0)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      addFunction: {
        example: "addFunction(x => Math.sin(x), 0xc0392b, 3)",
        info: {
          en: "Draws a function y = f(x) over the whole range and returns the curve. If the function uses a variable (for example from a slider), call update() after changing it",
          de: "Zeichnet eine Funktion y = f(x) über den ganzen Bereich und gibt die Kurve zurück. Verwendet die Funktion eine Variable (zum Beispiel von einem Regler), danach update() aufrufen",
        },
      },
      addCurve: {
        example: "addCurve(0x2e86c1, 3)",
        info: {
          en: "Creates an empty curve for measured values and returns it. Curve methods: addPoint(x, y), setPoints(list), clear(), setMaxPoints(n), setColor, setThickness, setDashed(true), setFill(color, alpha), setVisible, remove()",
          de: "Erzeugt eine leere Kurve für Messwerte und gibt sie zurück. Methoden der Kurve: addPoint(x, y), setPoints(liste), clear(), setMaxPoints(n), setColor, setThickness, setDashed(true), setFill(farbe, alpha), setVisible, remove()",
        },
      },
      addPoint: {
        example: "addPoint(2, 1, 0xc0392b, 7)",
        info: {
          en: "Draws a point at the values (x | y) and returns it. Move it with dot.setPosition(x, y). Outside the range it is hidden",
          de: "Zeichnet einen Punkt bei den Werten (x | y) und gibt ihn zurück. Verschieben mit punkt.setPosition(x, y). Außerhalb des Bereichs ist er unsichtbar",
        },
      },
      update: {
        example: "update()",
        info: {
          en: "Recalculates all functions, for example after a slider has changed a parameter",
          de: "Berechnet alle Funktionen neu, zum Beispiel nachdem ein Regler einen Parameter geändert hat",
        },
      },
      setRange: {
        example: "setRange(0, 20, -10, 10)",
        info: {
          en: "Changes the value range (xMin, xMax, yMin, yMax). Axes, ticks, curves and points follow",
          de: "Ändert den Wertebereich (xMin, xMax, yMin, yMax). Achsen, Striche, Kurven und Punkte passen sich an",
        },
      },
      setTicks: {
        example: "setTicks(1, 2)",
        info: {
          en: "Draws ticks with numbers every xStep and yStep. 0 or null switches the ticks of an axis off. Numbers use a decimal comma in German animations",
          de: "Zeichnet Striche mit Zahlen im Abstand xStep und yStep. 0 oder null schaltet die Striche einer Achse aus. Zahlen in deutschen Animationen mit Dezimalkomma",
        },
      },
      setGrid: {
        example: "setGrid(true, 0xdddddd)",
        info: {
          en: "Shows or hides grid lines at the ticks. Optional colour",
          de: "Zeigt oder verbirgt Gitterlinien an den Strichen. Optional mit Farbe",
        },
      },
      setAxisLabels: {
        example: 'setAxisLabels("<i>t</i> in s", "<i>s</i> in m")',
        info: {
          en: "Sets the axis titles: x axis below the arrowhead under the numbers, right-aligned; y axis next to the arrowhead (supports <b>, <i>, <sub> and <sup>)",
          de: "Setzt die Achsentitel: x-Achse unter der Pfeilspitze unter den Zahlen, rechtsbündig; y-Achse neben der Pfeilspitze (unterstützt <b>, <i>, <sub> und <sup>)",
        },
      },
      setColor: {
        example: "setColor(0x444444)",
        info: {
          en: "Colour of the axes and ticks",
          de: "Farbe der Achsen und Striche",
        },
      },
      setTextColor: {
        example: "setTextColor(0x444444)",
        info: {
          en: "Colour of the numbers and axis titles",
          de: "Farbe der Zahlen und Achsentitel",
        },
      },
      setFont: {
        example: 'setFont("Arial", 18)',
        info: {
          en: "Font family and size of the numbers and axis titles",
          de: "Schriftart und -größe der Zahlen und Achsentitel",
        },
      },
      setArrows: {
        example: "setArrows(false)",
        info: {
          en: "Shows or hides the arrowheads at the ends of the axes",
          de: "Zeigt oder verbirgt die Pfeilspitzen an den Enden der Achsen",
        },
      },
      setSize: {
        example: "setSize(600, 400)",
        info: {
          en: "Changes the size of the chart area in pixels",
          de: "Ändert die Größe der Diagrammfläche in Pixeln",
        },
      },
      toPixelX: {
        example: "toPixelX(5)",
        info: {
          en: "Returns the x coordinate on the board in pixels for a value, for example to place a text or a picture",
          de: "Gibt die x-Koordinate auf der Zeichenfläche in Pixeln für einen Wert zurück, zum Beispiel um einen Text oder ein Bild zu platzieren",
        },
      },
      toPixelY: {
        example: "toPixelY(2.5)",
        info: {
          en: "Returns the y coordinate on the board in pixels for a value",
          de: "Gibt die y-Koordinate auf der Zeichenfläche in Pixeln für einen Wert zurück",
        },
      },
      toValueX: {
        example: "toValueX(e.x)",
        info: {
          en: "Converts an x coordinate on the board in pixels into a value of the chart",
          de: "Rechnet eine x-Koordinate auf der Zeichenfläche in Pixeln in einen Wert des Diagramms um",
        },
      },
      toValueY: {
        example: "toValueY(300)",
        info: {
          en: "Converts a y coordinate on the board in pixels into a value of the chart",
          de: "Rechnet eine y-Koordinate auf der Zeichenfläche in Pixeln in einen Wert des Diagramms um",
        },
      },
      clear: {
        example: "clear()",
        info: {
          en: "Removes all curves and points. Axes and ticks remain",
          de: "Entfernt alle Kurven und Punkte. Achsen und Striche bleiben",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
    },
  };

  static _segments(text) {
    const src = text === undefined || text === null ? "" : String(text);
    const segments = [];
    const tagRegex = /<\/?(b|i|sub|sup)>/gi;
    let lastIndex = 0;
    let bold = false;
    let italic = false;
    let type = "normal";
    const typeStack = [];
    let match;
    while ((match = tagRegex.exec(src)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ text: src.substring(lastIndex, match.index), type, bold, italic });
      }
      const closing = match[0].charAt(1) === "/";
      const tag = match[1].toLowerCase();
      if (!closing) {
        if (tag === "b") bold = true;
        else if (tag === "i") italic = true;
        else {
          typeStack.push(type);
          type = tag;
        }
      } else if (tag === "b") bold = false;
      else if (tag === "i") italic = false;
      else type = typeStack.pop() || "normal";
      lastIndex = tagRegex.lastIndex;
    }
    if (lastIndex < src.length) {
      segments.push({ text: src.substring(lastIndex), type, bold, italic });
    }
    return segments;
  }

  static _decimals(step) {
    for (let d = 0; d <= 6; d++) {
      const v = step * Math.pow(10, d);
      if (Math.abs(v - Math.round(v)) < 1e-6 * Math.max(1, Math.abs(v))) return d;
    }
    return 6;
  }

  constructor(x = 100, y = 100, width = 500, height = 300, xMin = 0, xMax = 10, yMin = 0, yMax = 10) {
    super();
    if (arguments.length === 6 && typeof HtmlSvgEdu !== "undefined" && HtmlSvgEdu.editorHint) {
      HtmlSvgEdu.editorHint("new Plot braucht 8 Zahlen: x, y, Breite, Höhe, xMin, xMax, yMin, yMax – hier sind es 6. Vorne fehlen wohl x und y.", "new Plot needs 8 numbers: x, y, width, height, xMin, xMax, yMin, yMax – here there are 6. x and y are probably missing at the front.");
    }
    this._w = Math.max(1, Number(width) || 1);
    this._h = Math.max(1, Number(height) || 1);
    this._xMin = Number(xMin);
    this._xMax = Number(xMax);
    this._yMin = Number(yMin);
    this._yMax = Number(yMax);
    this._fixRange();
    this._color = 0x444444;
    this._axisThickness = 1.5;
    this._textColor = 0x444444;
    this._font = "Arial";
    this._fontSize = 18;
    this._xStep = null;
    this._yStep = null;
    this._grid = false;
    this._gridColor = 0xdddddd;
    this._xLabel = "";
    this._yLabel = "";
    this._arrows = true;
    this._curves = [];
    this._points = [];

    this._gridGraphics = new PIXI.Graphics();
    this._dataLayer = new PIXI.Container();
    this._axisGraphics = new PIXI.Graphics();
    this._labelLayer = new PIXI.Container();
    this._pointLayer = new PIXI.Container();
    this._maskGraphics = new PIXI.Graphics();
    this.addChild(this._gridGraphics);
    this.addChild(this._dataLayer);
    this.addChild(this._axisGraphics);
    this.addChild(this._labelLayer);
    this.addChild(this._pointLayer);
    this.addChild(this._maskGraphics);
    this._dataLayer.mask = this._maskGraphics;

    this.x = Number(x) || 0;
    this.y = Number(y) || 0;
    this._drawAxes();

    this.eventMode = "static";
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _fixRange() {
    if (!(this._xMax > this._xMin)) this._xMax = this._xMin + 1;
    if (!(this._yMax > this._yMin)) this._yMax = this._yMin + 1;
  }

  _vx(v) {
    return ((v - this._xMin) / (this._xMax - this._xMin)) * this._w;
  }
  _vy(v) {
    return this._h - ((v - this._yMin) / (this._yMax - this._yMin)) * this._h;
  }
  _axisY() {
    return this._yMin <= 0 && this._yMax >= 0 ? this._vy(0) : this._h;
  }
  _axisX() {
    return this._xMin <= 0 && this._xMax >= 0 ? this._vx(0) : 0;
  }

  toPixelX(value) {
    return this.x + this._vx(Number(value));
  }
  toPixelY(value) {
    return this.y + this._vy(Number(value));
  }
  toValueX(px) {
    return this._xMin + ((Number(px) - this.x) / this._w) * (this._xMax - this._xMin);
  }
  toValueY(py) {
    return this._yMin + ((this._h - (Number(py) - this.y)) / this._h) * (this._yMax - this._yMin);
  }

  // Text mit Tags; baseline = Grundlinie, anchor = start | middle | end
  _text(text, x, baseline, anchor) {
    const segments = Plot._segments(text);
    if (segments.length === 0) return null;
    const fs = this._fontSize;
    const box = new PIXI.Container();
    let cx = 0;
    segments.forEach((seg) => {
      const small = seg.type !== "normal";
      const size = small ? fs * 0.7 : fs;
      const t = new PIXI.Text({
        text: seg.text,
        style: {
          fontFamily: this._font,
          fontSize: size,
          fill: this._textColor,
          fontWeight: seg.bold ? "bold" : "normal",
          fontStyle: seg.italic ? "italic" : "normal",
        },
      });
      t.resolution = 2;
      t.x = cx;
      // Oberkante so, dass die Grundlinie bei 0 liegt (Arial: Oberlänge ≈ 0,9)
      let base = 0;
      if (seg.type === "sub") base = 0.4 * fs;
      else if (seg.type === "sup") base = -0.5 * fs;
      t.y = base - size * 0.9 - (t.height - size * 1.15) / 2;
      cx += t.width;
      box.addChild(t);
    });
    box.x = anchor === "middle" ? x - cx / 2 : anchor === "end" ? x - cx : x;
    box.y = baseline;
    this._labelLayer.addChild(box);
    return box;
  }

  _drawAxes() {
    const g = this._axisGraphics;
    const gg = this._gridGraphics;
    g.clear();
    gg.clear();
    this._labelLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    const w = this._w;
    const h = this._h;
    const ay = this._axisY();
    const ax = this._axisX();
    const fs = this._fontSize;
    // Achsen ragen 15 px über die Fläche, dann folgt die 14 px lange Spitze (5.5.0)
    const ext = this._arrows ? 27 : 0;
    const lw = pixiEffectiveStrokeWidth(this, this._axisThickness);
    const xTicks = this._tickValues(this._xMin, this._xMax, this._xStep);
    const yTicks = this._tickValues(this._yMin, this._yMax, this._yStep);

    if (this._grid && (xTicks.length || yTicks.length)) {
      xTicks.forEach((v) => {
        const px = this._vx(v);
        gg.moveTo(px, 0).lineTo(px, h);
      });
      yTicks.forEach((v) => {
        const py = this._vy(v);
        gg.moveTo(0, py).lineTo(w, py);
      });
      gg.stroke({ width: pixiEffectiveStrokeWidth(this, 1), color: this._gridColor });
    }

    g.moveTo(0, ay).lineTo(w + ext, ay);
    g.moveTo(ax, h).lineTo(ax, -ext);
    const tickLen = 5;
    xTicks.forEach((v) => {
      const px = this._vx(v);
      g.moveTo(px, ay - tickLen).lineTo(px, ay + tickLen);
    });
    yTicks.forEach((v) => {
      const py = this._vy(v);
      g.moveTo(ax - tickLen, py).lineTo(ax + tickLen, py);
    });
    g.stroke({ width: lw, color: this._color, cap: "butt" });
    if (this._arrows) {
      const L = 14;
      const B = 4;
      g.poly([w + ext + 2, ay, w + ext + 2 - L, ay - B, w + ext + 2 - L, ay + B]).fill(this._color);
      g.poly([ax, -ext - 2, ax - B, -ext - 2 + L, ax + B, -ext - 2 + L]).fill(this._color);
    }

    const origin0 =
      this._xMin <= 0 && this._xMax >= 0 && this._yMin <= 0 && this._yMax >= 0;
    const xd = this._xStep ? Plot._decimals(this._xStep) : 0;
    const yd = this._yStep ? Plot._decimals(this._yStep) : 0;
    const fmt = (v, dd) =>
      typeof HtmlSvgEdu !== "undefined" && HtmlSvgEdu.Calc
        ? HtmlSvgEdu.Calc.format(v, dd)
        : v.toFixed(dd);
    xTicks.forEach((v) => {
      if (origin0 && Math.abs(v) < 1e-9) return;
      this._text(fmt(v, xd), this._vx(v), ay + tickLen + 3 + fs * 0.85, "middle");
    });
    yTicks.forEach((v) => {
      if (origin0 && Math.abs(v) < 1e-9) return;
      this._text(fmt(v, yd), ax - tickLen - 4, this._vy(v) + fs * 0.35, "end");
    });
    if (origin0 && (this._xStep || this._yStep)) {
      this._text("0", ax - tickLen - 2, ay + tickLen + 3 + fs * 0.85, "end");
    }
    // Achsentitel: x unter der Pfeilspitze (unter den Zahlen, rechtsbündig), y neben der Pfeilspitze (5.5.0)
    const below = xTicks.length > 0 ? fs * 1.3 : 0;   // ohne Zahlen direkt unter den Pfeil
    if (this._xLabel !== "") this._text(this._xLabel, w + ext + 2, ay + tickLen + 3 + fs * 0.85 + below, "end");
    if (this._yLabel !== "") this._text(this._yLabel, ax + 12, -ext + fs * 0.35, "start");

    this._maskGraphics.clear();
    this._maskGraphics.rect(0, 0, w, h).fill(0xffffff);
  }

  _tickValues(min, max, step) {
    const s = Number(step);
    if (!(s > 0)) return [];
    const values = [];
    const first = Math.ceil(min / s - 1e-9);
    const last = Math.floor(max / s + 1e-9);
    if (last - first > 500) return [];
    for (let k = first; k <= last; k++) {
      values.push(Math.round(k * s * 1e9) / 1e9);
    }
    return values;
  }

  _newCurve(color, thickness) {
    const plot = this;
    const curve = {
      _fn: null,
      _data: [],
      _max: 0,
      _color: color === undefined ? 0xc0392b : color,
      _thickness: thickness === undefined ? 3 : thickness,
      _dash: null,
      _fillColor: null,
      _fillAlpha: 0.3,
      _visible: true,
      _g: null,
      setFunction(fn) {
        this._fn = typeof fn === "function" ? fn : null;
        plot._drawCurve(this);
        return this;
      },
      update() {
        plot._drawCurve(this);
        return this;
      },
      addPoint(x, y) {
        this._data.push([Number(x), Number(y)]);
        if (this._max > 0 && this._data.length > this._max) {
          this._data.splice(0, this._data.length - this._max);
        }
        plot._drawCurve(this);
        return this;
      },
      setPoints(points) {
        this._data = Array.isArray(points)
          ? points.map((p) => (Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [Number(p.x), Number(p.y)]))
          : [];
        if (this._max > 0 && this._data.length > this._max) {
          this._data.splice(0, this._data.length - this._max);
        }
        plot._drawCurve(this);
        return this;
      },
      getPoints() {
        return this._data.map((p) => [p[0], p[1]]);
      },
      clear() {
        this._data = [];
        plot._drawCurve(this);
        return this;
      },
      setMaxPoints(n) {
        this._max = Math.max(0, Math.round(Number(n) || 0));
        if (this._max > 0 && this._data.length > this._max) {
          this._data.splice(0, this._data.length - this._max);
          plot._drawCurve(this);
        }
        return this;
      },
      setColor(c) {
        this._color = c;
        plot._drawCurve(this);
        return this;
      },
      setThickness(t) {
        this._thickness = Number(t);
        plot._drawCurve(this);
        return this;
      },
      setDashed(on = true, dash = 8, gap = 6) {
        this._dash = on ? [Number(dash), Number(gap)] : null;
        plot._drawCurve(this);
        return this;
      },
      setFill(c, alpha = 0.3) {
        this._fillColor = c === undefined ? null : c;
        this._fillAlpha = Number(alpha);
        plot._drawCurve(this);
        return this;
      },
      setVisible(v) {
        this._visible = !!v;
        plot._drawCurve(this);
        return this;
      },
      remove() {
        plot._removeCurve(this);
      },
    };
    curve._g = new PIXI.Graphics();
    this._dataLayer.addChild(curve._g);
    this._curves.push(curve);
    return curve;
  }

  _curveRuns(curve) {
    const runs = [];
    let run = [];
    const lim = (v, a) => Math.max(-10 * a, Math.min(11 * a, v));
    const push = (x, y) => {
      if (isFinite(x) && isFinite(y)) {
        run.push([lim(this._vx(x), this._w), lim(this._vy(y), this._h)]);
      } else if (run.length) {
        runs.push(run);
        run = [];
      }
    };
    if (curve._fn) {
      const n = Math.max(2, Math.ceil(this._w));
      for (let i = 0; i <= n; i++) {
        const x = this._xMin + ((this._xMax - this._xMin) * i) / n;
        let y;
        try {
          y = Number(curve._fn(x));
        } catch (e) {
          y = NaN;
        }
        push(x, y);
      }
    } else {
      curve._data.forEach((p) => push(p[0], p[1]));
    }
    if (run.length) runs.push(run);
    return runs;
  }

  // Flächen zwischen Kurve und x-Achse, an Nulldurchgängen getrennt
  // (sonst überschneidet sich das Vieleck und die Füllung wird falsch)
  _fillPolygons(runs) {
    const base = Math.max(0, Math.min(this._h, this._axisY()));
    const polys = [];
    runs.forEach((r) => {
      if (r.length < 2) return;
      let cur = [[r[0][0], base], r[0]];
      for (let i = 1; i < r.length; i++) {
        const a = r[i - 1];
        const b = r[i];
        const da = a[1] - base;
        const db = b[1] - base;
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          const cx = a[0] + ((b[0] - a[0]) * da) / (da - db);
          cur.push([cx, base]);
          polys.push(cur);
          cur = [[cx, base]];
        }
        cur.push(b);
      }
      cur.push([r[r.length - 1][0], base]);
      polys.push(cur);
    });
    return polys;
  }

  _drawCurve(curve) {
    const g = curve._g;
    if (!g) return;
    g.clear();
    if (!curve._visible) return;
    const runs = this._curveRuns(curve).filter((r) => r.length > 0);
    if (runs.length === 0) return;
    if (curve._fillColor !== null && curve._fillColor !== undefined) {
      this._fillPolygons(runs).forEach((poly) => {
        const flat = [];
        poly.forEach((p) => flat.push(p[0], p[1]));
        g.poly(flat).fill({ color: curve._fillColor, alpha: curve._fillAlpha });
      });
    }
    if (curve._thickness > 0) {
      runs.forEach((r) => {
        if (curve._dash) {
          this._dashedRun(g, r, curve._dash[0], curve._dash[1]);
        } else {
          g.moveTo(r[0][0], r[0][1]);
          if (r.length === 1) g.lineTo(r[0][0] + 0.01, r[0][1]);
          for (let i = 1; i < r.length; i++) g.lineTo(r[i][0], r[i][1]);
        }
      });
      g.stroke({
        width: pixiEffectiveStrokeWidth(this, curve._thickness),
        color: curve._color,
        cap: curve._dash ? "butt" : "round",
        join: "round",
      });
    }
  }

  // Gestrichelte Linie entlang eines Abschnitts
  _dashedRun(g, r, dash, gap) {
    const period = dash + gap;
    if (!(period > 0)) return;
    let pos = 0;
    for (let i = 1; i < r.length; i++) {
      const x0 = r[i - 1][0];
      const y0 = r[i - 1][1];
      const dx = r[i][0] - x0;
      const dy = r[i][1] - y0;
      const len = Math.sqrt(dx * dx + dy * dy);
      let s = 0;
      while (s < len) {
        const phase = pos % period;
        const onDash = phase < dash;
        const left = (onDash ? dash : period) - phase;
        const step = Math.min(left, len - s);
        if (onDash) {
          g.moveTo(x0 + (dx * s) / len, y0 + (dy * s) / len);
          g.lineTo(x0 + (dx * (s + step)) / len, y0 + (dy * (s + step)) / len);
        }
        s += step;
        pos += step;
      }
    }
  }

  _removeCurve(curve) {
    if (curve._g) {
      this._dataLayer.removeChild(curve._g);
      curve._g.destroy();
      curve._g = null;
    }
    this._curves = this._curves.filter((c) => c !== curve);
  }

  addFunction(fn, color = 0xc0392b, thickness = 3) {
    const curve = this._newCurve(color, thickness);
    curve.setFunction(fn);
    return curve;
  }

  addCurve(color = 0x2e86c1, thickness = 3) {
    return this._newCurve(color, thickness);
  }

  addPoint(x = 0, y = 0, color = 0xc0392b, radius = 7) {
    const plot = this;
    const point = {
      _x: Number(x),
      _y: Number(y),
      _color: color,
      _radius: Number(radius),
      _visible: true,
      _g: new PIXI.Graphics(),
      setPosition(px, py) {
        this._x = Number(px);
        this._y = Number(py);
        plot._drawPoint(this);
        return this;
      },
      getX() {
        return this._x;
      },
      getY() {
        return this._y;
      },
      setColor(c) {
        this._color = c;
        plot._drawPoint(this);
        return this;
      },
      setRadius(r) {
        this._radius = Number(r);
        plot._drawPoint(this);
        return this;
      },
      setVisible(v) {
        this._visible = !!v;
        plot._drawPoint(this);
        return this;
      },
      remove() {
        if (this._g) {
          plot._pointLayer.removeChild(this._g);
          this._g.destroy();
          this._g = null;
        }
        plot._points = plot._points.filter((p) => p !== this);
      },
    };
    this._pointLayer.addChild(point._g);
    this._points.push(point);
    this._drawPoint(point);
    return point;
  }

  _pointInside(p) {
    const ex = (this._xMax - this._xMin) * 1e-6;
    const ey = (this._yMax - this._yMin) * 1e-6;
    return (
      isFinite(p._x) && isFinite(p._y) &&
      p._x >= this._xMin - ex && p._x <= this._xMax + ex &&
      p._y >= this._yMin - ey && p._y <= this._yMax + ey
    );
  }

  _drawPoint(p) {
    const g = p._g;
    if (!g) return;
    g.clear();
    g.visible = p._visible && this._pointInside(p);
    if (!g.visible) return;
    g.circle(this._vx(p._x), this._vy(p._y), Math.max(0, p._radius))
      .fill(p._color)
      .stroke({ width: pixiEffectiveStrokeWidth(this, 1), color: 0x333333 });
  }

  _redrawAll() {
    this._drawAxes();
    this._curves.forEach((c) => this._drawCurve(c));
    this._points.forEach((p) => this._drawPoint(p));
  }

  _redrawStrokes() {
    this._redrawAll();
  }

  update() {
    this._curves.forEach((c) => this._drawCurve(c));
    return this;
  }

  setRange(xMin, xMax, yMin, yMax) {
    this._xMin = Number(xMin);
    this._xMax = Number(xMax);
    this._yMin = Number(yMin);
    this._yMax = Number(yMax);
    this._fixRange();
    this._redrawAll();
    return this;
  }

  setSize(width, height) {
    this._w = Math.max(1, Number(width) || 1);
    this._h = Math.max(1, Number(height) || 1);
    this._redrawAll();
    return this;
  }

  getWidth() {
    return this._w;
  }

  getHeight() {
    return this._h;
  }

  setTicks(xStep, yStep) {
    this._xStep = Number(xStep) > 0 ? Number(xStep) : null;
    this._yStep = Number(yStep) > 0 ? Number(yStep) : null;
    this._drawAxes();
    return this;
  }

  setGrid(visible = true, color) {
    this._grid = !!visible;
    if (color !== undefined) this._gridColor = color;
    this._drawAxes();
    return this;
  }

  setAxisLabels(xLabel = "", yLabel = "") {
    this._xLabel = xLabel === undefined || xLabel === null ? "" : String(xLabel);
    this._yLabel = yLabel === undefined || yLabel === null ? "" : String(yLabel);
    this._drawAxes();
    return this;
  }

  setColor(color) {
    this._color = color;
    this._drawAxes();
    return this;
  }

  setTextColor(color) {
    this._textColor = color;
    this._drawAxes();
    return this;
  }

  setFont(font = "Arial", fontSize = 18) {
    this._font = font;
    this._fontSize = Number(fontSize) || 18;
    this._drawAxes();
    return this;
  }

  setArrows(visible = true) {
    this._arrows = !!visible;
    this._drawAxes();
    return this;
  }

  clear() {
    this._curves.slice().forEach((c) => this._removeCurve(c));
    this._points.slice().forEach((p) => p.remove());
    return this;
  }

  destroy() {
    this._unregisterEventHandlers();
    super.destroy({ children: true });
  }
};

// ============================================================================
// Spring – Feder als Zickzack zwischen zwei Punkten (3.27.0)
// ============================================================================

PixiJSEdu.Spring = class Spring extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Feder als Zickzacklinie zwischen zwei Punkten. Die Zahl der Windungen bleibt gleich: wird die Feder kürzer, rücken die Windungen zusammen",
      en: "Spring as a zigzag line between two points. The number of coils stays the same: when the spring gets shorter, the coils move closer together",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let mySpring = new Spring(640, 100, 640, 400, 10, 30, 0x444444, 2);",
    constructor: {
      x1: {
        name: "x1",
        info: {
          en: "X coordinate of the start point (for example the fixing point)",
          de: "X-Koordinate des Anfangspunkts (zum Beispiel der Aufhängung)",
        },
      },
      y1: {
        name: "y1",
        info: {
          en: "Y coordinate of the start point",
          de: "Y-Koordinate des Anfangspunkts",
        },
      },
      x2: {
        name: "x2",
        info: {
          en: "X coordinate of the end point (for example the mass)",
          de: "X-Koordinate des Endpunkts (zum Beispiel der Masse)",
        },
      },
      y2: {
        name: "y2",
        info: {
          en: "Y coordinate of the end point",
          de: "Y-Koordinate des Endpunkts",
        },
      },
      coils: {
        name: "coils",
        info: {
          en: "Number of coils (zigzags)",
          de: "Zahl der Windungen (Zacken)",
        },
      },
      width: {
        name: "width",
        info: {
          en: "Width of the spring in pixels",
          de: "Breite der Feder in Pixeln",
        },
      },
      lineColor: {
        name: "lineColor",
        info: {
          en: "Line colour in hexadecimal format (e.g. 0x444444)",
          de: "Linienfarbe im Hexadezimalformat (z.B. 0x444444)",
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
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 to 1.0)",
          de: "Transparenz des Elements (0.0 bis 1.0)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setEnds: {
        example: "setEnds(640, 100, 640, 450)",
        info: {
          en: "Sets start and end point at once (x1, y1, x2, y2) – the usual way to move a spring in a timer",
          de: "Setzt Anfangs- und Endpunkt auf einmal (x1, y1, x2, y2) – so bewegt man eine Feder im Timer",
        },
      },
      setStart: {
        example: "setStart(640, 100)",
        info: {
          en: "Sets the start point",
          de: "Setzt den Anfangspunkt",
        },
      },
      setEnd: {
        example: "setEnd(640, 450)",
        info: {
          en: "Sets the end point",
          de: "Setzt den Endpunkt",
        },
      },
      setCoils: {
        example: "setCoils(12)",
        info: {
          en: "Sets the number of coils",
          de: "Setzt die Zahl der Windungen",
        },
      },
      setWidth: {
        example: "setWidth(40)",
        info: {
          en: "Sets the width of the spring in pixels",
          de: "Setzt die Breite der Feder in Pixeln",
        },
      },
      setLeadLength: {
        example: "setLeadLength(20)",
        info: {
          en: "Length of the straight pieces at both ends in pixels (default 12)",
          de: "Länge der geraden Stücke an beiden Enden in Pixeln (Standard 12)",
        },
      },
      setLineColor: {
        example: "setLineColor(0x2e86c1)",
        info: {
          en: "Sets the line colour",
          de: "Setzt die Linienfarbe",
        },
      },
      setLineThickness: {
        example: "setLineThickness(3)",
        info: {
          en: "Sets the line thickness",
          de: "Setzt die Linienstärke",
        },
      },
      getLength: {
        example: "getLength()",
        info: {
          en: "Returns the distance between start and end point in pixels",
          de: "Gibt den Abstand zwischen Anfangs- und Endpunkt in Pixeln zurück",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
    },
  };

  static _points(x1, y1, x2, y2, coils, width, lead) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) return [[x1, y1], [x2, y2]];
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const l = Math.max(0, Math.min(lead, len * 0.15));
    const body = len - 2 * l;
    const n = Math.max(1, Math.round(coils)) * 2;
    const half = width / 2;
    const pts = [[x1, y1]];
    const ax = x1 + ux * l;
    const ay = y1 + uy * l;
    pts.push([ax, ay]);
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * body;
      const s = i % 2 === 0 ? half : -half;
      pts.push([ax + ux * t + nx * s, ay + uy * t + ny * s]);
    }
    pts.push([x2 - ux * l, y2 - uy * l]);
    pts.push([x2, y2]);
    return pts;
  }

  constructor(x1 = 100, y1 = 100, x2 = 100, y2 = 300, coils = 8, width = 24, lineColor = 0x444444, lineThickness = 2) {
    super();
    this._x1 = Number(x1);
    this._y1 = Number(y1);
    this._x2 = Number(x2);
    this._y2 = Number(y2);
    this._coils = Number(coils) || 8;
    this._width = Number(width);
    this._lead = 12;
    this._lineColor = lineColor;
    this._lineThickness = Number(lineThickness);
    this._graphics = new PIXI.Graphics();
    this.addChild(this._graphics);
    this._draw();
    this.eventMode = "static";
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    const g = this._graphics;
    g.clear();
    if (!(this._lineThickness > 0)) return;
    const pts = Spring._points(this._x1, this._y1, this._x2, this._y2, this._coils, this._width, this._lead);
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke({
      width: this._effectiveStrokeWidth(this._lineThickness),
      color: this._lineColor,
      cap: "round",
      join: "round",
    });
  }

  setEnds(x1, y1, x2, y2) {
    this._x1 = Number(x1);
    this._y1 = Number(y1);
    this._x2 = Number(x2);
    this._y2 = Number(y2);
    this._draw();
    return this;
  }

  setStart(x, y) {
    this._x1 = Number(x);
    this._y1 = Number(y);
    this._draw();
    return this;
  }

  setEnd(x, y) {
    this._x2 = Number(x);
    this._y2 = Number(y);
    this._draw();
    return this;
  }

  setCoils(coils) {
    this._coils = Math.max(1, Number(coils) || 1);
    this._draw();
    return this;
  }

  setWidth(width) {
    this._width = Number(width);
    this._draw();
    return this;
  }

  setLeadLength(length) {
    this._lead = Math.max(0, Number(length) || 0);
    this._draw();
    return this;
  }

  setLineColor(color) {
    this._lineColor = color;
    this._draw();
    return this;
  }

  setLineThickness(thickness) {
    this._lineThickness = Number(thickness);
    this._draw();
    return this;
  }

  getLength() {
    const dx = this._x2 - this._x1;
    const dy = this._y2 - this._y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  destroy() {
    this._unregisterEventHandlers();
    super.destroy({ children: true });
  }
};

// ============================================================================
// Arc – Kreisbogen, Tortenstück oder Ringstück, optional mit Pfeilspitze (3.27.0)
// ============================================================================

PixiJSEdu.Arc = class Arc extends PixiJSElement {
  static serializationMap = {
    description: {
      de: "Kreisbogen um den Bezugspunkt (Mitte). Mit Füllfarbe ein Tortenstück, mit Innenradius ein Ringstück, mit Pfeilspitze ein Drehpfeil. Winkel in Grad: 0 = rechts, positive Winkel im Uhrzeigersinn",
      en: "Circular arc around the origin (centre). With a fill colour a pie slice, with an inner radius a ring segment, with an arrowhead a rotation arrow. Angles in degrees: 0 = right, positive angles clockwise",
    },
    weblink: {
      de: "https://www.educational-animation.org",
      en: "https://www.educational-animation.org",
    },
    example: "let myArc = new Arc(80, -90, 90, 0x444444, 3);",
    constructor: {
      radius: {
        name: "radius",
        info: {
          en: "Radius in pixels",
          de: "Radius in Pixeln",
        },
      },
      startAngle: {
        name: "startAngle",
        info: {
          en: "Start angle in degrees (0 = right, 90 = down)",
          de: "Startwinkel in Grad (0 = rechts, 90 = unten)",
        },
      },
      endAngle: {
        name: "endAngle",
        info: {
          en: "End angle in degrees. Larger than the start angle = clockwise, smaller = anticlockwise",
          de: "Endwinkel in Grad. Größer als der Startwinkel = im Uhrzeigersinn, kleiner = gegen den Uhrzeigersinn",
        },
      },
      lineColor: {
        name: "lineColor",
        info: {
          en: "Line colour in hexadecimal format (e.g. 0x444444)",
          de: "Linienfarbe im Hexadezimalformat (z.B. 0x444444)",
        },
      },
      lineThickness: {
        name: "lineThickness",
        info: {
          en: "Line thickness in pixels (0 = no line)",
          de: "Linienstärke in Pixeln (0 = keine Linie)",
        },
      },
    },
    setter: {
      x: {
        name: "x",
        info: {
          en: "Horizontal position of the centre in pixels",
          de: "Horizontale Position des Mittelpunkts in Pixeln",
        },
        example: "x = 640",
      },
      y: {
        name: "y",
        info: {
          en: "Vertical position of the centre in pixels",
          de: "Vertikale Position des Mittelpunkts in Pixeln",
        },
        example: "y = 360",
      },
      rotation: {
        name: "rotation",
        info: {
          en: "Rotation around the centre in degrees (clockwise)",
          de: "Drehung um den Mittelpunkt in Grad (im Uhrzeigersinn)",
        },
        example: "rotation = 45",
      },
      visible: {
        name: "visible",
        info: {
          en: "Visibility of the element (true/false)",
          de: "Sichtbarkeit des Elements (true/false)",
        },
        example: "visible = true",
      },
      alpha: {
        name: "alpha",
        info: {
          en: "Transparency of the element (0.0 to 1.0)",
          de: "Transparenz des Elements (0.0 bis 1.0)",
        },
        example: "alpha = 0.5",
      },
    },
    methods: {
      setAngles: {
        example: "setAngles(0, 270)",
        info: {
          en: "Sets start and end angle in degrees",
          de: "Setzt Start- und Endwinkel in Grad",
        },
      },
      setStartAngle: {
        example: "setStartAngle(-90)",
        info: {
          en: "Sets the start angle in degrees",
          de: "Setzt den Startwinkel in Grad",
        },
      },
      setEndAngle: {
        example: "setEndAngle(180)",
        info: {
          en: "Sets the end angle in degrees",
          de: "Setzt den Endwinkel in Grad",
        },
      },
      setRadius: {
        example: "setRadius(100)",
        info: {
          en: "Sets the radius in pixels",
          de: "Setzt den Radius in Pixeln",
        },
      },
      setInnerRadius: {
        example: "setInnerRadius(60)",
        info: {
          en: "Inner radius in pixels: turns a pie slice into a ring segment (0 = pie slice)",
          de: "Innenradius in Pixeln: macht aus dem Tortenstück ein Ringstück (0 = Tortenstück)",
        },
      },
      setFillColor: {
        example: "setFillColor(0xf5b041)",
        info: {
          en: "Fills the arc as a pie slice (or ring segment). null = no fill",
          de: "Füllt den Bogen als Tortenstück (oder Ringstück). null = keine Füllung",
        },
      },
      setLineColor: {
        example: "setLineColor(0xc0392b)",
        info: {
          en: "Sets the line colour",
          de: "Setzt die Linienfarbe",
        },
      },
      setLineThickness: {
        example: "setLineThickness(3)",
        info: {
          en: "Sets the line thickness (0 = no line)",
          de: "Setzt die Linienstärke (0 = keine Linie)",
        },
      },
      setArrowhead: {
        example: "setArrowhead(true, 14)",
        info: {
          en: "Shows an arrowhead at the end of the arc, for example for a direction of rotation. Optional size in pixels",
          de: "Zeigt eine Pfeilspitze am Ende des Bogens, zum Beispiel für eine Drehrichtung. Optional mit Größe in Pixeln",
        },
      },
      setAlpha: {
        example: "setAlpha(0.5)",
        info: {
          en: "Sets the transparency of the element (0.0 = fully transparent, 1.0 = fully opaque)",
          de: "Setzt die Transparenz des Elements (0.0 = vollständig transparent, 1.0 = vollständig sichtbar)",
        },
      },
    },
  };

  static _geometry(r, ri, a0, a1, fill, arrow, arrowSize, thickness) {
    const rad = Math.PI / 180;
    let sweep = a1 - a0;
    const full = Math.abs(sweep) >= 360;
    if (full) sweep = sweep > 0 ? 360 : -360;
    const dir = sweep >= 0 ? 1 : -1;
    const pt = (radius, deg) => [radius * Math.cos(deg * rad), radius * Math.sin(deg * rad)];
    const sample = (radius, from, to) => {
      const steps = Math.max(2, Math.ceil((Math.abs(to - from) / 360) * Math.max(24, radius * 1.5)));
      const out = [];
      for (let i = 0; i <= steps; i++) out.push(pt(radius, from + ((to - from) * i) / steps));
      return out;
    };
    const result = { full, sweep, line: [], outline: null, inner: null, arrow: null };
    // Pfeilspitze: Spitze genau am Endwinkel, Linie endet unter der Spitze
    let lineEnd = a0 + sweep;
    if (arrow && r > 0 && !full) {
      const s = arrowSize > 0 ? arrowSize : 10 + thickness * 2;
      const baseDeg = a0 + sweep - (dir * (s / r)) / rad;
      const tip = pt(r, a0 + sweep);
      const base = pt(r, baseDeg);
      let ux = tip[0] - base[0];
      let uy = tip[1] - base[1];
      const ul = Math.sqrt(ux * ux + uy * uy) || 1;
      ux /= ul;
      uy /= ul;
      const hw = s * 0.4;
      const bx = tip[0] - ux * s;
      const by = tip[1] - uy * s;
      result.arrow = [tip, [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]];
      lineEnd = a0 + sweep - (dir * ((s * 0.6) / r)) / rad;
      if ((lineEnd - a0) * dir < 0) lineEnd = a0;
    }
    if (r > 0) result.line = sample(r, a0, lineEnd);
    if (fill) {
      if (ri > 0) {
        result.outline = sample(r, a0, a0 + sweep).concat(sample(ri, a0 + sweep, a0));
        if (full) {
          result.outline = sample(r, a0, a0 + sweep);
          result.inner = sample(ri, a0, a0 + sweep);
        }
      } else if (full) {
        result.outline = sample(r, a0, a0 + sweep);
      } else {
        result.outline = [[0, 0]].concat(sample(r, a0, a0 + sweep));
      }
    }
    return result;
  }

  constructor(radius = 60, startAngle = 0, endAngle = 90, lineColor = 0x444444, lineThickness = 2) {
    super();
    this._radius = Math.max(0, Number(radius) || 0);
    this._innerRadius = 0;
    this._startAngle = Number(startAngle) || 0;
    this._endAngle = Number(endAngle) || 0;
    this._lineColor = lineColor;
    this._lineThickness = Number(lineThickness);
    this._fillColor = null;
    this._arrow = false;
    this._arrowSize = 0;
    this._graphics = new PIXI.Graphics();
    this.addChild(this._graphics);
    this._draw();
    this.eventMode = "static";
    app.stage.addChild(this);
    Board[INSTANCE_KEY].addChild(this);
  }

  _draw() {
    const gr = this._graphics;
    gr.clear();
    const hasFill = this._fillColor !== null && this._fillColor !== undefined;
    const g = Arc._geometry(
      this._radius,
      Math.min(this._innerRadius, this._radius),
      this._startAngle,
      this._endAngle,
      hasFill,
      this._arrow,
      this._arrowSize,
      this._lineThickness,
    );
    const flat = (pts) => {
      const out = [];
      pts.forEach((p) => out.push(p[0], p[1]));
      return out;
    };
    const showLine = this._lineThickness > 0;
    const stroke = {
      width: this._effectiveStrokeWidth(this._lineThickness),
      color: this._lineColor,
      cap: "butt",
      join: "round",
    };
    if (hasFill && g.outline) {
      gr.poly(flat(g.outline)).fill(this._fillColor);
      if (g.inner) gr.poly(flat(g.inner)).cut();
      if (showLine) {
        gr.poly(flat(g.outline)).stroke(stroke);
        if (g.inner) gr.poly(flat(g.inner)).stroke(stroke);
      }
    }
    if (showLine && !(hasFill && g.outline) && g.line.length > 1) {
      const l = g.line;
      gr.moveTo(l[0][0], l[0][1]);
      for (let i = 1; i < l.length; i++) gr.lineTo(l[i][0], l[i][1]);
      if (g.full) gr.closePath();
      gr.stroke(stroke);
    }
    if (g.arrow) {
      gr.poly(flat(g.arrow)).fill(this._lineColor);
    }
  }

  setAngles(startAngle, endAngle) {
    this._startAngle = Number(startAngle) || 0;
    this._endAngle = Number(endAngle) || 0;
    this._draw();
    return this;
  }

  setStartAngle(angle) {
    this._startAngle = Number(angle) || 0;
    this._draw();
    return this;
  }

  setEndAngle(angle) {
    this._endAngle = Number(angle) || 0;
    this._draw();
    return this;
  }

  getStartAngle() {
    return this._startAngle;
  }

  getEndAngle() {
    return this._endAngle;
  }

  setRadius(radius) {
    this._radius = Math.max(0, Number(radius) || 0);
    this._draw();
    return this;
  }

  getRadius() {
    return this._radius;
  }

  setInnerRadius(radius) {
    this._innerRadius = Math.max(0, Number(radius) || 0);
    this._draw();
    return this;
  }

  setFillColor(color) {
    this._fillColor = color === undefined ? null : color;
    this._draw();
    return this;
  }

  setLineColor(color) {
    this._lineColor = color;
    this._draw();
    return this;
  }

  setLineThickness(thickness) {
    this._lineThickness = Number(thickness) || 0;
    this._draw();
    return this;
  }

  setArrowhead(visible = true, size) {
    this._arrow = !!visible;
    if (size !== undefined) this._arrowSize = Math.max(0, Number(size) || 0);
    this._draw();
    return this;
  }

  destroy() {
    this._unregisterEventHandlers();
    super.destroy({ children: true });
  }
};
