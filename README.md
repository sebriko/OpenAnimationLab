# Open Animation Lab

**Build small interactive animations for teaching – in the browser, with a few lines of JavaScript.**

The Open Animation Lab (OAL) is the authoring tool behind [educational-animation.org](https://www.educational-animation.org), a free collection of interactive animations and learning games on physics and engineering. It runs entirely in the browser: no installation, no account, no tracking.

▶ **Try it now:** [Open Animation Lab (English)](https://www.educational-animation.org/oal/index.html?lang=en) · [Deutsch](https://www.educational-animation.org/oal/index.html?lang=de)

## Your first animation in three steps

1. **Open a template** – click *Templates*, then e.g. *Slider (ButtonSlider)* or *Ball follows slider*.
2. **Change something** – a colour, a text, a number. Press **▶** (or Ctrl + Enter) to see the result.
3. **Export** – *Publish ▾ → HTML* gives you a single file you can open anywhere, embed in Moodle or ILIAS, or share. *H5P* is available for learning platforms.

```js
let board = new Board(1280, 720);

let ball = new Circle(40);
ball.x = 200;
ball.y = 360;

let slider = new ButtonSlider(0, 800, 200, 1, 40, 400);
slider.x = 200;
slider.y = 600;
slider.onChange((e) => { ball.x = e.value; });
```

Stuck? The green **i** next to an object opens a form with all its settings, and the [reference](https://www.educational-animation.org/en/editor-reference/) lists every class and method.

**Can everyone see it?** The *Accessibility check ▾* button below the preview shows your animation as people with red, green or blue colour blindness see it (protanopia, deuteranopia, tritanopia – filters after Machado et al. 2009, the same as in Chrome DevTools). If two colours become hard to tell apart, add a label, shape or line style. In the same menu, *Check font size …* asks how far away the back row sits and what you show the animation on, recommends a font size (based on ISO 9241-303) and outlines text that is too small.

**Rather draw than type?** The drawing bar above the stage offers rectangle, circle, ellipse, line, arrow, polyline and text, and in its menus more shapes, controls (buttons, sliders …) and images. Whatever you draw appears as code in the editor – the code stays the original, so you can change every number afterwards. The lab opens with just the stage; *Show code* (bottom left) brings the code back. *Select* is on from the start: drag objects, resize them by their handles or double-click a text to change it.

## What is in this repository

| Folder / file | Contents |
|---|---|
| `index.html` | The tool (user interface) |
| `src/core/` | Graphics and UI classes (`SvgJSEdu.js`, `PixiJSEdu.js`, `HtmlSvgEdu.js`), editor and export functions. **Exported animations load these files live** from educational-animation.org. |
| `src/` | Interface: languages (`i18n.js`), templates, messages, themes |
| `custom/` | Project templates in German and English |
| `lib/` | Self-hosted third-party libraries with fixed versions |
| `tests/` | Small Node tests (`node tests/<file>.js`) |
| `Release-notes.txt` | What changed in each version (in German) |

## Join in

- **Made an animation?** We would love to see it – submit it via [educational-animation.org](https://www.educational-animation.org/en/submit-animation/).
- **Found a bug or have an idea?** Open an issue here or write to webmaster@educational-animation.org.
- **Teaching in another language?** Animations are plain text – translate the labels and export your own version (please keep the licence notice).

## Licence

MIT – see [LICENSE](LICENSE). Animations on educational-animation.org state their own licence in each post.

---

### Auf Deutsch

Das **Open Animation Lab** ist das Werkzeug hinter [educational-animation.org](https://www.educational-animation.org): Mit wenigen Zeilen JavaScript entstehen interaktive Animationen für den Technik- und Physikunterricht – direkt im Browser, ohne Installation und ohne Anmeldung. Am schnellsten geht der Einstieg über eine Vorlage: öffnen, eine Farbe oder Zahl ändern, ▶ drücken, als HTML exportieren. Der Knopf **Barrierecheck ▾** unter der Vorschau zeigt, wie Menschen mit Rot-, Grün- oder Blau-Schwäche Ihre Animation sehen. Im selben Menü prüft **Schriftgröße prüfen …**, ob die letzte Reihe Ihre Texte lesen kann (nach DIN EN ISO 9241-303), und umrandet zu kleine Texte. Das Lab öffnet mit der Bühne allein, **Code zeigen** unten links holt den Code dazu. Wer lieber zeichnet: Die Zeichenleiste über der Bühne – mit Formen, Bedienelementen und Bildern – schreibt alles, was Sie zeichnen, als Code in den Editor; **Auswählen** ist von Anfang an aktiv: Objekte verschieben, an Griffen vergrößern und Texte per Doppelklick ändern. [Jetzt ausprobieren](https://www.educational-animation.org/oal/index.html?lang=de).
