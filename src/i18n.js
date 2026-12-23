class I18nManager {
  constructor() {
    this.currentLanguage = "en";
    this.translations = {};
    this.fallbackLanguage = "en";
    this.supportedLanguages = ["de", "en"];

    this.loadTranslations();
    this.initializeLanguage();
  }

  loadTranslations() {
    this.translations = {
      // UI Elements and Buttons

      template_image: {
        en: "Template Image",
        de: "Vorlagen-Bild",
      },
      save: {
        en: "Save",
        de: "Speichern",
      },
      load: {
        en: "Load",
        de: "Laden",
      },
      publish: {
        en: "Publish",
        de: "Veröffentlichen",
      },
      publish_html: {
        en: "Export as HTML",
        de: "Als HTML exportieren",
      },
      publish_html_offline: {
        en: "Export as HTML (offline)",
        de: "Als HTML (offline) exportieren",
      },
      publish_h5p: {
        en: "Export as H5P",
        de: "Als H5P exportieren",
      },
      publish_h5p_offline: {
        en: "Export as H5P (offline)",
        de: "Als H5P (offline) exportieren",
      },
      run_code: {
        en: "Run Code",
        de: "Code ausführen",
      },
      safe_code_blocked: {
        en: "‘{word}’ is blocked in the Open Animation Lab for security reasons – the code was not run. Blocked words: {list}. This also applies to names of variables and properties. For mouse and keyboard, use board.onMouseDown, board.onMouseUp, board.onMouseMove, board.onKeyDown and board.onKeyUp.",
        de: "„{word}“ ist im Open Animation Lab aus Sicherheitsgründen gesperrt – der Code wurde nicht ausgeführt. Gesperrt sind: {list}. Das gilt auch für Namen von Variablen und Eigenschaften. Für Maus und Tastatur gibt es board.onMouseDown, board.onMouseUp, board.onMouseMove, board.onKeyDown und board.onKeyUp.",
      },
      search: {
        en: "Search",
        de: "Suchen",
      },
      copy: {
        en: "Copy",
        de: "Kopieren",
      },
      screenshot: {
        en: "Screenshot",
        de: "Screenshot",
      },
      fullscreen: {
        en: "Fullscreen",
        de: "Vollbild",
      },
      theme_toggle: {
        en: "Light/Dark Mode",
        de: "Hell-/Dunkelmodus",
      },

      // Tooltips
      save_code: {
        en: "Save code",
        de: "Code speichern",
      },
      load_code: {
        en: "Load code from file",
        de: "Code aus Datei laden",
      },
      publish_animation: {
        en: "Publish animation",
        de: "Animation veröffentlichen",
      },
      run_code_tooltip: {
        en: "Execute code",
        de: "Code ausführen",
      },
      search_code: {
        en: "Search in code",
        de: "Suche im Code",
      },
      copy_selected: {
        en: "Copy selected text",
        de: "Ausgewählten Text kopieren",
      },
      create_screenshot: {
        en: "Create screenshot",
        de: "Screenshot erstellen",
      },
      toggle_preview_fullscreen: {
        en: "Toggle preview fullscreen",
        de: "Vorschau-Vollbild umschalten",
      },

      // Ansicht „Nur Bühne“ (v5.0.0)
      code_show: { en: "Show code", de: "Code zeigen" },
      code_hide: { en: "Hide code", de: "Code ausblenden" },
      code_show_tooltip: { en: "Show the code next to the stage", de: "Den Code neben der Bühne zeigen" },
      code_hide_tooltip: { en: "Hide the code – only the stage is shown", de: "Code ausblenden – nur die Bühne ist zu sehen" },

      // Zeichnen auf der Bühne (v5.0.0)
      draw_button: { en: "Draw", de: "Zeichnen" },
      draw_tooltip: {
        en: "Show the drawing bar: draw on the stage – the code appears in the editor",
        de: "Zeichenleiste zeigen: auf der Bühne zeichnen – der Code erscheint im Editor",
      },
      draw_tooltip_hide: { en: "Hide the drawing bar", de: "Zeichenleiste ausblenden" },
      draw_close: {
        en: "Hide the bar (the button “Draw” below brings it back)",
        de: "Leiste ausblenden (der Knopf „Zeichnen“ unten holt sie zurück)",
      },
      draw_tool_select: { en: "Select", de: "Auswählen" },
      draw_tool_rect: { en: "Rectangle (Rectangle)", de: "Rechteck (Rectangle)" },
      draw_tool_circle: { en: "Circle (Circle)", de: "Kreis (Circle)" },
      draw_tool_ellipse: { en: "Ellipse (Ellipse)", de: "Ellipse (Ellipse)" },
      draw_tool_line: { en: "Line (Line)", de: "Linie (Line)" },
      draw_tool_arrow: { en: "Arrow (Arrow)", de: "Pfeil (Arrow)" },
      draw_tool_path: { en: "Polyline or shape (LinePath)", de: "Linienzug oder Fläche (LinePath)" },
      draw_tool_text: { en: "Text (Text)", de: "Text (Text)" },
      draw_hint_select: {
        en: "on by default: click an object, then drag it or its handles; double-click: change text or open the form; click this button again to operate the animation",
        de: "standardmäßig an: Objekt anklicken, dann ziehen oder an den Griffen die Größe ändern; Doppelklick: Text ändern bzw. Formular; Knopf nochmal anklicken, um die Animation zu bedienen",
      },
      draw_hint_rect: {
        en: "drag; Shift: square, Alt: off the grid",
        de: "ziehen; Umschalt: Quadrat, Alt: ohne Raster",
      },
      draw_hint_circle: {
        en: "press at the centre, drag outwards",
        de: "am Mittelpunkt drücken, nach außen ziehen",
      },
      draw_hint_ellipse: {
        en: "press at the centre, drag; Shift: circle",
        de: "am Mittelpunkt drücken, ziehen; Umschalt: Kreis",
      },
      draw_hint_line: {
        en: "drag from start to end; Shift: steps of 15°",
        de: "vom Anfang zum Ende ziehen; Umschalt: 15°-Schritte",
      },
      draw_hint_arrow: {
        en: "drag from start to tip; Shift: steps of 15°",
        de: "vom Anfang zur Spitze ziehen; Umschalt: 15°-Schritte",
      },
      draw_hint_path: {
        en: "click points; back to the first point: filled shape; double-click or Enter: done",
        de: "Punkte klicken; zurück zum ersten Punkt: Fläche; Doppelklick oder Enter: fertig",
      },
      draw_hint_text: { en: "click, type, Enter", de: "klicken, tippen, Enter" },
      draw_no_form: {
        en: "This object has no name of its own in the code – no form.",
        de: "Dieses Objekt hat im Code keinen eigenen Namen – kein Formular.",
      },
      draw_open_form: { en: "Open the form (double-click works too)", de: "Formular öffnen (geht auch mit Doppelklick)" },
      draw_no_move: {
        en: "The position is calculated in the code – it cannot be dragged here.",
        de: "Die Lage wird im Code berechnet – hier nicht verschiebbar.",
      },
      draw_origin_line: { en: "Line {n}", de: "Zeile {n}" },
      draw_origin_called: { en: "called from line {n}", de: "aufgerufen in Zeile {n}" },
      draw_origin_tooltip: {
        en: "This object is created in line {n} of the code – show it there",
        de: "Dieses Objekt entsteht in Zeile {n} des Codes – dort zeigen",
      },
      draw_origin_no_move: {
        en: "Created by the code in line {n} – it cannot be dragged here.",
        de: "Entsteht im Code in Zeile {n} – hier nicht verschiebbar.",
      },
      draw_origin_no_form: {
        en: "Line {n} has no form – it is marked in the code.",
        de: "Zeile {n} hat kein Formular – sie ist im Code markiert.",
      },
      draw_group_more: { en: "More shapes, labels and maths", de: "Weitere Formen, Beschriftung und Mathe" },
      draw_group_more_short: { en: "More", de: "Mehr" },
      draw_group_gui: { en: "Controls (buttons, sliders …)", de: "Bedienelemente (Knöpfe, Regler …)" },
      draw_group_gui_short: { en: "Controls", de: "Bedienelemente" },
      draw_group_image: { en: "Image from a file (PNG, JPG, SVG)", de: "Bild aus einer Datei (PNG, JPG, SVG)" },
      draw_group_image_short: { en: "Image", de: "Bild" },
      draw_item_polygon: { en: "Regular polygon", de: "Vieleck" },
      draw_item_arc: { en: "Arc / turning arrow", de: "Bogen / Drehpfeil" },
      draw_item_spring: { en: "Spring", de: "Feder" },
      draw_item_dimension: { en: "Dimension line", de: "Bemaßung" },
      draw_item_plot: { en: "Diagram", de: "Diagramm" },
      draw_item_formula: { en: "Formula", de: "Formel" },
      draw_item_button: { en: "Button", de: "Knopf" },
      draw_item_play: { en: "Start/pause with timer", de: "Start/Pause mit Timer" },
      draw_item_slider: { en: "Slider", de: "Regler" },
      draw_item_checkbox: { en: "Checkbox", de: "Häkchen" },
      draw_item_radio: { en: "Option (one of several)", de: "Option (eine von mehreren)" },
      draw_item_stepper: { en: "Number field with + / −", de: "Zahlenfeld mit + / −" },
      draw_item_dropdown: { en: "Drop-down list", de: "Auswahlliste" },
      draw_item_input: { en: "Input field for text", de: "Eingabefeld für Text" },
      draw_item_png: { en: "Photo or picture (PNG, JPG …)", de: "Foto oder Bild (PNG, JPG …)" },
      draw_item_svg: { en: "Vector graphic (SVG)", de: "Vektorgrafik (SVG)" },
      draw_hint_click: { en: "click on the stage: it is placed there", de: "auf die Bühne klicken: dort einsetzen" },
      draw_hint_file: { en: "choose a file – the image goes in the middle", de: "Datei wählen – das Bild kommt in die Mitte" },
      draw_big_image: {
        en: "Large image – the code gets long. A smaller file is better.",
        de: "Großes Bild – der Code wird lang. Eine kleinere Datei ist besser.",
      },
      draw_text_placeholder: { en: "Type, then Enter", de: "Tippen, dann Enter" },
      draw_fill: { en: "Fill", de: "Füllung" },
      draw_line: { en: "Line", de: "Linie" },
      draw_fill_tooltip: { en: "Fill colour", de: "Füllfarbe" },
      draw_line_tooltip: {
        en: "Line colour – also for lines, arrows and text",
        de: "Linienfarbe – auch für Linien, Pfeile und Text",
      },
      draw_none: { en: "none", de: "keine" },
      draw_own_color: { en: "Own colour", de: "Eigene Farbe" },
      draw_thickness: { en: "Line thickness", de: "Linienstärke" },
      draw_grid: {
        en: "Grid: points snap to 10 px (hold Alt: free)",
        de: "Raster: Punkte rasten auf 10 px ein (Alt gedrückt: frei)",
      },
      draw_undo: { en: "Undo (Ctrl+Z)", de: "Rückgängig (Strg+Z)" },
      form_code_lines: { en: "Set further down in the code", de: "Weiter unten im Code gesetzt" },
      form_code_lines_hint: {
        en: "Fixed values from lines like circle1.x = 500; – change them here.",
        de: "Feste Werte aus Zeilen wie kreis1.x = 500; – hier änderbar.",
      },

      // Barrierecheck (v4.6.0)
      cvd_button: { en: "Accessibility check", de: "Barrierecheck" },
      cvd_tooltip: {
        en: "Show the preview as people with colour vision deficiency see it",
        de: "Vorschau so zeigen, wie Menschen mit Farbsehschwäche sie sehen",
      },
      cvd_none: { en: "Normal vision", de: "Normales Sehen" },
      cvd_protan: { en: "Red-blind (protanopia)", de: "Rot-Schwäche (Protanopie)" },
      cvd_protan_short: { en: "Red-blind", de: "Rot-Schwäche" },
      cvd_protan_hint: { en: "red looks dark", de: "Rot wirkt dunkel" },
      cvd_deutan: { en: "Green-blind (deuteranopia)", de: "Grün-Schwäche (Deuteranopie)" },
      cvd_deutan_short: { en: "Green-blind", de: "Grün-Schwäche" },
      cvd_deutan_hint: { en: "the most common type", de: "die häufigste Form" },
      cvd_tritan: { en: "Blue-blind (tritanopia)", de: "Blau-Schwäche (Tritanopie)" },
      cvd_tritan_short: { en: "Blue-blind", de: "Blau-Schwäche" },
      cvd_tritan_hint: { en: "rare", de: "selten" },
      cvd_note: {
        en: "About 1 in 12 men has red-green colour blindness. Can you still tell everything apart? If not, add a label, shape or pattern.",
        de: "Etwa jeder 12. Mann hat eine Rot-Grün-Schwäche. Ist noch alles zu unterscheiden? Sonst hilft eine Beschriftung, Form oder ein Muster.",
      },
      cvd_badge: { en: "Simulation", de: "Simulation" },
      cvd_off: { en: "Turn filter off", de: "Filter ausschalten" },

      // Barrierecheck: Schriftgröße prüfen (v4.7.0)
      fs_menu: { en: "Check font size …", de: "Schriftgröße prüfen …" },
      fs_menu_hint: { en: "readable from the back row?", de: "lesbar bis in die letzte Reihe?" },
      fs_title: { en: "Check font size", de: "Schriftgröße prüfen" },
      fs_close: { en: "Close", de: "Schließen" },
      fs_distance: { en: "How far away is the person furthest back?", de: "Wie weit sitzt die hinterste Person entfernt?" },
      fs_unit_m: { en: "m", de: "m" },
      fs_screen: { en: "Shown on", de: "Gezeigt auf" },
      fs_screen_laptop: { en: "Laptop (15.6″)", de: "Laptop (15,6″)" },
      fs_screen_monitor: { en: "Monitor (24″)", de: "Monitor (24″)" },
      fs_screen_d55: { en: "Display 55″", de: "Bildschirm 55″" },
      fs_screen_d65: { en: "Display 65″", de: "Bildschirm 65″" },
      fs_screen_d75: { en: "Display 75″", de: "Bildschirm 75″" },
      fs_screen_d86: { en: "Display 86″", de: "Bildschirm 86″" },
      fs_screen_beamer: { en: "Projector", de: "Beamer" },
      fs_beamer_width: { en: "Width of the projected image", de: "Breite des Beamerbilds" },
      fs_lowvision: { en: "Also for people with low vision", de: "Auch für Menschen mit Sehbehinderung" },
      fs_marks: { en: "Outline these texts in the preview", de: "Diese Texte in der Vorschau umranden" },
      fs_rec: { en: "Recommended font size in the code", de: "Empfohlene Schriftgröße im Code" },
      fs_rec_value: { en: "{px} px or more", de: "ab {px} px" },
      fs_rec_sub: { en: "Capital letters are then {mm} mm tall · absolute minimum {min} px", de: "Großbuchstaben sind dann {mm} mm hoch · Untergrenze {min} px" },
      fs_tip: { en: "Tip: write bigger – or invite the back row to move forward.", de: "Tipp: größer schreiben – oder die letzte Reihe nach vorn bitten." },
      fs_no_board: { en: "Run the animation (▶) first – then it is checked.", de: "Erst die Animation starten (▶) – dann wird geprüft." },
      fs_no_text: { en: "No text found in the preview.", de: "Keine Texte in der Vorschau gefunden." },
      fs_small_1: { en: "1 text is too small", de: "1 Text ist zu klein" },
      fs_small_n: { en: "{n} texts are too small", de: "{n} Texte sind zu klein" },
      fs_tight_1: { en: "1 text is borderline", de: "1 Text ist knapp" },
      fs_tight_n: { en: "{n} texts are borderline", de: "{n} Texte sind knapp" },
      fs_all_ok: { en: "All text is large enough.", de: "Alle Texte sind groß genug." },
      fs_reach: { en: "Smallest text ({px} px): easy to read up to {ok} m, just about up to {min} m.", de: "Kleinste Schrift ({px} px): gut lesbar bis {ok} m, gerade noch bis {min} m." },
      fs_state_small: { en: "too small", de: "zu klein" },
      fs_state_tight: { en: "borderline", de: "knapp" },
      fs_state_ok: { en: "good", de: "gut" },
      fs_basis: {
        en: "Applies to the animation in full screen. Basis: ISO 9241-303 – a capital letter should appear at a visual angle of at least 16, better 22 minutes of arc. Low vision: × 1.4 as in DIN 1450. Not checked: formulas and 3D models.",
        de: "Gilt für die Animation im Vollbild. Grundlage: DIN EN ISO 9241-303 – ein Großbuchstabe soll unter mindestens 16, besser 22 Bogenminuten Sehwinkel erscheinen. Sehbehinderung: × 1,4 nach DIN 1450. Nicht geprüft: Formeln und 3D-Modelle.",
      },

      // Undo/Redo
      undo_action: {
        en: "Undo (Ctrl+Z)",
        de: "Rückgängig (Strg+Z)",
      },
      redo_action: {
        en: "Redo (Ctrl+Y)",
        de: "Wiederholen (Strg+Y)",
      },
      nothing_to_undo: {
        en: "Nothing to undo",
        de: "Nichts zum Rückgängigmachen",
      },
      nothing_to_redo: {
        en: "Nothing to redo",
        de: "Nichts zum Wiederholen",
      },

      // Dropdowns
      pixijs_elements: {
        en: "2D",
        de: "2D",
      },
      ui_elements: {
        en: "UI & 3D",
        de: "UI & 3D",
      },

      // Search functionality
      search_placeholder: {
        en: "Search...",
        de: "Suchen...",
      },
      search_results: {
        en: "Search results",
        de: "Suchergebnisse",
      },
      previous_result: {
        en: "Previous result",
        de: "Vorheriges Suchergebnis",
      },
      next_result: {
        en: "Next result",
        de: "Nächstes Suchergebnis",
      },
      close_search: {
        en: "Close search",
        de: "Suche schließen",
      },
      search_function: {
        en: "Search function in the code editor",
        de: "Suchfunktion im Code-Editor",
      },
      enter_search_term: {
        en: "Enter search term",
        de: "Suchbegriff eingeben",
      },
      no_results_found: {
        en: "No results found",
        de: "Keine Ergebnisse gefunden",
      },
      search_hits: {
        en: "Hit {current} of {total}",
        de: "Treffer {current} von {total}",
      },
      search_no_editor: {
        en: "Search function cannot be activated: No code window visible",
        de: "Suchfunktion kann nicht aktiviert werden: Kein Codefenster sichtbar",
      },
      toggle_replace: {
        en: "Toggle replace",
        de: "Ersetzen ein/ausblenden",
      },
      replace_with: {
        en: "Replace with...",
        de: "Ersetzen durch...",
      },
      enter_replacement: {
        en: "Enter replacement text",
        de: "Ersetzungstext eingeben",
      },
      replace: {
        en: "Replace",
        de: "Ersetzen",
      },
      replace_all: {
        en: "Replace all",
        de: "Alle ersetzen",
      },
      confirm_replace_all: {
        en: "Replace all {count} occurrences?",
        de: "Alle {count} Vorkommen ersetzen?",
      },
      replaced_occurrences: {
        en: "Replaced {count} occurrences",
        de: "{count} Vorkommen ersetzt",
      },

      // Form elements
      parameters: {
        en: "Initialisation parameters",
        de: "Parameter zur Initialisierung",
      },
      additional: {
        en: "Setter parameters",
        de: "Setter-Parameter",
      },
      methods: {
        en: "Methods",
        de: "Methoden",
      },
      cancel: {
        en: "Cancel",
        de: "Abbrechen",
      },
      ok: {
        en: "OK",
        de: "OK",
      },
      copy_button: {
        en: "Copy",
        de: "Kopieren",
      },
      copied: {
        en: "Copied!",
        de: "Kopiert!",
      },
      choose_color: {
        en: "Choose colour",
        de: "Farbe wählen",
      },
      edit_matrix: {
        en: "Edit Matrix",
        de: "Matrix bearbeiten",
      },
      svg_file: {
        en: "SVG File",
        de: "SVG-Datei",
      },
      select_svg_file: {
        en: "Select SVG file",
        de: "SVG-Datei auswählen",
      },
      png_file: {
        en: "PNG File",
        de: "PNG-Datei",
      },
      select_image_file: {
        en: "Select image file",
        de: "Bilddatei auswählen",
      },
      mp3_file: {
        en: "MP3 File",
        de: "MP3-Datei",
      },
      select_mp3_file: {
        en: "Select MP3 file",
        de: "MP3-Datei auswählen",
      },
      mp3_large_hint: {
        en: "Large file – short sounds (under {kb} KB) keep the code and the export small.",
        de: "Große Datei – kurze Geräusche (unter {kb} KB) halten Code und Export klein.",
      },
      number_of_points: {
        en: "Number of points:",
        de: "Anzahl Punkte:",
      },
      apply: {
        en: "Apply",
        de: "Übernehmen",
      },
      close: {
        en: "Close",
        de: "Schließen",
      },
      back_to_code: {
        en: "Back to code",
        de: "Zurück zum Code",
      },
      back_to_code_hint: {
        en: "Close the form without applying changes and return to the code",
        de: "Formular ohne Übernehmen schließen und zurück zum Code",
      },
      file_selected: {
        en: "Selected:",
        de: "Ausgewählt:",
      },
      save_as_file: {
        en: "Save as file",
        de: "Als Datei speichern",
      },
      save_svg_file_hint: {
        en: "Save the graphic from the code as an SVG file",
        de: "Grafik aus dem Code als SVG-Datei speichern",
      },
      save_image_file_hint: {
        en: "Save the image from the code as a file (PNG, JPG …)",
        de: "Bild aus dem Code als Datei speichern (PNG, JPG …)",
      },
      file_saved: {
        en: "Saved:",
        de: "Gespeichert:",
      },
      nothing_to_save: {
        en: "No image in this field yet.",
        de: "In diesem Feld ist noch kein Bild.",
      },
      save_needs_run: {
        en: "This image is only built when the code runs – click ▶ first.",
        de: "Dieses Bild entsteht erst beim Ausführen – bitte zuerst ▶ klicken.",
      },
      switch_renderer: {
        en: "Switch display (SVG/PixiJS)",
        de: "Darstellung wechseln (SVG/PixiJS)",
      },
      brightness: {
        en: "Brightness",
        de: "Helligkeit",
      },
      publish_more: {
        en: "More export formats",
        de: "Weitere Exportformate",
      },
      code_editor_label: {
        en: "JavaScript code",
        de: "JavaScript-Code",
      },

      // JavaScript code placeholders
      js_placeholder: {
        en: "Enter JavaScript here...",
        de: "JavaScript hier eingeben...",
      },

      // Language selector
      language: {
        en: "Language",
        de: "Sprache",
      },

      // Language change dialog translations
      change_language_title: {
        en: "Change Language",
        de: "Sprache ändern",
      },
      reload_templates_message: {
        en: "Changing the language will reload the application with language-specific templates. Any unsaved work will be lost. Do you want to continue?",
        de: "Beim Ändern der Sprache wird die Anwendung mit sprachspezifischen Vorlagen neu geladen. Alle nicht gespeicherten Arbeiten gehen verloren. Möchten Sie fortfahren?",
      },
      reload_application: {
        en: "Reload Application",
        de: "Anwendung neu laden",
      },

      // Preloader
      initializing: {
        en: "Initialising...",
        de: "Initialisiere...",
      },

      // Error messages and notifications
      error_copying: {
        en: "Error copying: ",
        de: "Fehler beim Kopieren: ",
      },
      mathjax_not_loaded: {
        en: "MathJax was not loaded within 5 seconds.",
        de: "MathJax wurde nicht innerhalb von 5 Sekunden geladen.",
      },
      svg_load_error: {
        en: "Error loading SVG image:",
        de: "Fehler beim Laden des SVG-Bildes:",
      },
      svg_dataurl_error: {
        en: "Error creating SVG data URL:",
        de: "Fehler beim Erstellen der SVG-Data-URL:",
      },

      // Template categories
      category_general: {
        en: "General",
        de: "Allgemein",
      },
      category_geometry: {
        en: "Geometry",
        de: "Geometrie",
      },
      category_ui: {
        en: "UI",
        de: "Benutzeroberfläche",
      },
      category_elements: {
        en: "Elements",
        de: "Elemente",
      },
      category_lines_curves: {
        en: "Lines & Curves",
        de: "Linien & Kurven",
      },
      category_math: {
        en: "Math",
        de: "Mathematik",
      },
      category_images: {
        en: "Images",
        de: "Bilder",
      },
      category_3d: {
        en: "3D",
        de: "3D",
      },
      category_tips: {
        en: "Tips",
        de: "Tipps",
      },
      category_projects: {
        en: "Projects",
        de: "Projekte",
      },
      category_tutorials: {
        en: "Getting started",
        de: "Erste Schritte",
      },

      // Share and AI help (4.3.0)
      share_tooltip: {
        en: "Share – copy a link or submit your animation",
        de: "Teilen – Link kopieren oder Animation einreichen",
      },
      share_title: {
        en: "Share",
        de: "Teilen",
      },
      share_link_heading: {
        en: "Copy link",
        de: "Link kopieren",
      },
      share_link_text: {
        en: "Anyone who opens the link sees your code in the Lab and can change it.",
        de: "Wer den Link öffnet, sieht Ihren Code im Lab und kann ihn verändern.",
      },
      share_link_field: {
        en: "Link to your code",
        de: "Link zu Ihrem Code",
      },
      share_copy_button: {
        en: "Copy link",
        de: "Link kopieren",
      },
      share_long_hint: {
        en: "The link is very long. Some messengers cut long links. Safer: save the code (disk symbol) and send the file.",
        de: "Der Link ist sehr lang. Manche Messenger kürzen lange Links. Sicherer: Code speichern (Disketten-Symbol) und die Datei verschicken.",
      },
      share_privacy: {
        en: "The code is only inside the link itself – it is not stored anywhere.",
        de: "Der Code steht nur im Link selbst – er wird nirgends gespeichert.",
      },
      share_submit_heading: {
        en: "Submit to educational-animation.org",
        de: "Bei educational-animation.org einreichen",
      },
      share_submit_text: {
        en: "Happy with your animation? Send it to us – perhaps we will show it on the website.",
        de: "Gefällt Ihnen Ihre Animation? Schicken Sie sie uns – vielleicht zeigen wir sie auf der Website.",
      },
      share_submit_button: {
        en: "Submit",
        de: "Einreichen",
      },
      share_submit_done: {
        en: "Link copied. The form has opened in a new tab – paste the link into the “Code of animation” field.",
        de: "Link kopiert. Das Formular ist in einem neuen Tab geöffnet – fügen Sie den Link ins Feld „Code der Animation“ ein.",
      },
      share_copied: {
        en: "✓ Link copied ({n} characters).",
        de: "✓ Link kopiert ({n} Zeichen).",
      },
      share_empty: {
        en: "The editor is empty – there is nothing to share yet.",
        de: "Der Editor ist leer – es gibt noch nichts zu teilen.",
      },
      share_too_long: {
        en: "The code is too long for a link. Please save it (disk symbol) and send the file.",
        de: "Der Code ist zu lang für einen Link. Bitte speichern (Disketten-Symbol) und die Datei verschicken.",
      },
      shared_loaded: {
        en: "Shared code loaded. Have a look at it first, then start it with ▶.",
        de: "Geteilter Code geladen. Sehen Sie ihn sich zuerst an und starten Sie ihn dann mit ▶.",
      },
      shared_broken: {
        en: "The link is incomplete – the code could not be read. Ask for the link again.",
        de: "Der Link ist unvollständig – der Code ließ sich nicht lesen. Bitten Sie um den Link noch einmal.",
      },
      copy_failed: {
        en: "Copying did not work. Please select the text and copy it with Ctrl+C.",
        de: "Kopieren hat nicht geklappt. Bitte den Text markieren und mit Strg+C kopieren.",
      },
      ai_tooltip: {
        en: "Build with AI – turn your idea into a request for your AI assistant",
        de: "Mit KI bauen – aus Ihrer Idee eine Anfrage für Ihren KI-Assistenten machen",
      },
      ai_short: {
        en: "AI",
        de: "KI",
      },
      ai_title: {
        en: "Build with AI",
        de: "Mit KI bauen",
      },
      ai_intro: {
        en: "Describe your idea. The button turns it into a complete request for your AI assistant – with all the rules the Lab needs.",
        de: "Beschreiben Sie Ihre Idee. Der Knopf macht daraus eine fertige Anfrage für Ihren KI-Assistenten – mit allen Regeln, die das Lab braucht.",
      },
      ai_idea_label: {
        en: "Your idea",
        de: "Ihre Idee",
      },
      ai_placeholder: {
        en: "e.g. A pendulum with a slider for its length. Show the period.",
        de: "z. B. Ein Pendel mit Regler für die Länge. Die Schwingungsdauer wird angezeigt.",
      },
      ai_with_code: {
        en: "Include my code (the AI builds on it)",
        de: "Meinen Code mitschicken (die KI baut darauf auf)",
      },
      ai_with_errors: {
        en: "Include the current error messages",
        de: "Die aktuellen Fehlermeldungen mitschicken",
      },
      ai_copy_button: {
        en: "Copy request",
        de: "Anfrage kopieren",
      },
      ai_open_in: {
        en: "Then paste into:",
        de: "Dann einfügen in:",
      },
      ai_copied: {
        en: "✓ Copied. Now paste it into your AI assistant.",
        de: "✓ Kopiert. Jetzt in Ihren KI-Assistenten einfügen.",
      },
      ai_step1: {
        en: "Paste the request into your AI assistant.",
        de: "Anfrage in Ihren KI-Assistenten einfügen.",
      },
      ai_step2: {
        en: "Copy the code you get back into the Lab and press ▶.",
        de: "Den Code, den Sie bekommen, ins Lab kopieren und ▶ drücken.",
      },
      ai_step3: {
        en: "Something wrong? Open this window again – the error messages are included automatically.",
        de: "Klappt etwas nicht? Dieses Fenster erneut öffnen – die Fehlermeldungen gehen automatisch mit.",
      },
      ai_note: {
        en: "Check the result for accuracy. Do not enter personal data.",
        de: "Prüfen Sie das Ergebnis fachlich. Geben Sie keine persönlichen Daten ein.",
      },
      ai_image_tip: {
        en: "Tip: attach a sketch or a screenshot in the AI chat – the AI then gets positions and sizes much closer to what you have in mind.",
        de: "Tipp: Eine Skizze oder ein Bildschirmfoto im KI-Chat anhängen – dann trifft die KI Lage und Größen viel besser.",
      },
      ai_quickref_link: {
        en: "Quick reference for AI",
        de: "Kurzreferenz für die KI",
      },
      ai_reference_link: {
        en: "Reference",
        de: "Referenz",
      },
      ai_help_link: {
        en: "More about AI help",
        de: "Mehr zur KI-Hilfe",
      },

      // Template interface
      no_templates_available: {
        en: "No templates available",
        de: "Keine Vorlagen verfügbar",
      },
      template_categories: {
        en: "Template Categories",
        de: "Vorlagen-Kategorien",
      },
      load_custom_templates: {
        en: "Load Templates",
        de: "Vorlagen laden",
      },
      save_current_templates: {
        en: "Save Templates",
        de: "Vorlagen speichern",
      },
      template_organizer: {
        en: "Template Organiser",
        de: "Vorlagen-Verwaltung",
      },
      custom_templates_loaded: {
        en: "Custom templates loaded",
        de: "Benutzerdefinierte Vorlagen geladen",
      },
      template_load_error: {
        en: "Error loading templates: ",
        de: "Fehler beim Laden der Vorlagen: ",
      },
      file_read_error: {
        en: "Error reading file",
        de: "Fehler beim Lesen der Datei",
      },
      templates_saved_successfully: {
        en: "Templates saved successfully!",
        de: "Vorlagen erfolgreich gespeichert!",
      },
      template_save_error: {
        en: "Error saving templates: ",
        de: "Fehler beim Speichern der Vorlagen: ",
      },

      // Info Window translations
      info: {
        en: "Info",
        de: "Info",
      },
      software_information: {
        en: "Software Information",
        de: "Software-Information",
      },
      version: {
        en: "Version",
        de: "Version",
      },
      developer: {
        en: "Developer",
        de: "Entwickler",
      },
      purpose: {
        en: "Purpose",
        de: "Zweck",
      },
      purpose_text: {
        en: "Open Animation Lab – interactive JavaScript tool for creating educational animations and interactive learning content",
        de: "Open Animation Lab – interaktives JavaScript-Werkzeug für die Erstellung von Bildungsanimationen und interaktiven Lerninhalten",
      },
      license: {
        en: "Licence",
        de: "Lizenz",
      },
      license_text: {
        en: "This software is licensed under the MIT License",
        de: "Diese Software steht unter der MIT-Lizenz",
      },
      support_feedback: {
        en: "Support & Feedback",
        de: "Unterstützung & Feedback",
      },
      help_improve: {
        en: "Help us improve the Open Animation Lab:",
        de: "Helfen Sie mit, das Open Animation Lab zu verbessern:",
      },
      support_me: {
        en: "Support the project",
        de: "Unterstützen",
      },
      bug_report: {
        en: "Report a bug",
        de: "Fehler melden",
      },
      imprint: {
        en: "Imprint",
        de: "Impressum",
      },
      responsible_content: {
        en: "Responsible for content:",
        de: "Verantwortlich für den Inhalt:",
      },
      contact: {
        en: "Contact",
        de: "Kontakt",
      },
      used_opensource: {
        en: "Used Open Source Software",
        de: "Verwendete Open-Source-Software",
      },
      used_opensource_text: {
        en: "This tool uses various excellent open source libraries and frameworks. We would like to thank all developers:",
        de: "Dieses Tool nutzt verschiedene hervorragende Open-Source-Bibliotheken und -Frameworks. Wir möchten uns bei allen Entwicklern bedanken:",
      },
      license_notice: {
        en: "Licence Notice",
        de: "Lizenzhinweis",
      },
      license_notice_text: {
        en: "All used libraries are under open source licences (mainly MIT License and Apache License 2.0). The complete licence texts are available in the respective projects. This tool respects all licence terms and passes on the appropriate credits to the original authors.",
        de: "Alle verwendeten Bibliotheken stehen unter Open-Source-Lizenzen (hauptsächlich MIT License und Apache License 2.0). Die vollständigen Lizenztexte sind in den jeweiligen Projekten verfügbar. Dieses Tool respektiert alle Lizenzbestimmungen und gibt die entsprechenden Credits an die ursprünglichen Autoren weiter.",
      },
      last_update: {
        en: "Last Update",
        de: "Letztes Update",
      },

      // Library descriptions
      pixijs_desc: {
        en: "2D WebGL renderer for fast, interactive graphics",
        de: "2D-WebGL-Renderer für schnelle, interaktive Grafiken",
      },
      codemirror_desc: {
        en: "Versatile code editor for web browsers",
        de: "Vielseitiger Code-Editor für Webbrowser",
      },
      acorn_desc: {
        en: "JavaScript parser for ECMAScript standards",
        de: "JavaScript-Parser für ECMAScript-Standards",
      },
      jszip_desc: {
        en: "Library for creating, reading and editing ZIP files",
        de: "Bibliothek zum Erstellen, Lesen und Bearbeiten von ZIP-Dateien",
      },
      handlebars_desc: {
        en: "Template engine for semantic templates",
        de: "Template-Engine für semantische Vorlagen",
      },
      mathjax_desc: {
        en: "JavaScript engine for displaying mathematical notation",
        de: "JavaScript-Engine zur Darstellung mathematischer Notation",
      },
      htmltoimage_desc: {
        en: "Modern library for converting DOM to images with superior text rendering",
        de: "Moderne Bibliothek zur Konvertierung von DOM zu Bildern mit überlegener Textdarstellung",
      },
      jshint_desc: {
        en: "JavaScript code quality tool",
        de: "JavaScript-Code-Qualitätswerkzeug",
      },
      svgo_desc: {
        en: "SVG optimisation tool",
        de: "SVG-Optimierungstool",
      },
      material_icons_desc: {
        en: "Icon font from Google for modern user interfaces",
        de: "Icon-Font von Google für moderne Benutzeroberflächen",
      },
      google_fonts_desc: {
        en: "Web font service from Google",
        de: "Web-Schriftarten-Service von Google",
      },
      license_various: {
        en: "Various open source licences",
        de: "Verschiedene Open-Source-Lizenzen",
      },

      // Message window translations
      console_outputs: {
        en: "Console Outputs",
        de: "Console Ausgaben",
      },
      clear: {
        en: "Clear",
        de: "Löschen",
      },
      no_outputs_available: {
        en: "No outputs available.",
        de: "Keine Ausgaben verfügbar.",
      },
      message_reports: {
        en: "Message Reports",
        de: "Meldungsberichte",
      },

      // Console & debug messages
      console_restored: {
        en: "Console has been restored to original state",
        de: "Console wurde auf den ursprünglichen Zustand zurückgesetzt",
      },
      console_override_activated: {
        en: "Console override has been activated",
        de: "Console-Override wurde aktiviert",
      },
      console_override_active: {
        en: "Console override active:",
        de: "Console Override aktiv:",
      },
      console_log_is_original: {
        en: "console.log is original:",
        de: "console.log ist original:",
      },
      no_messages_info: {
        en: 'You can display messages here using console commands such as console.log("Hello World"). Note: Messages are stored in memory and may slow down the animation.',
        de: 'Per console.log("Hallo Welt") können Sie hier Meldungen anzeigen lassen. Achtung: Meldungen werden in den Arbeitsspeicher geschrieben und verlangsamen die Animation.',
      },
      line: {
        en: "Line",
        de: "Zeile",
      },
      page_fully_loaded: {
        en: "Page fully loaded",
        de: "Seite vollständig geladen",
      },
      all_systems_initialized: {
        en: "All systems successfully initialised",
        de: "Alle Systeme erfolgreich initialisiert",
      },
      created_with_editor: {
        en: "Created with Open Animation Lab",
        de: "Created with Open Animation Lab",
      },
      confirm_close_tab: {
        de: "Dieser Tab enthält Code. Sind Sie sicher, dass Sie ihn schließen möchten? Alle ungespeicherten Änderungen gehen verloren.",
        en: "This tab contains code. Are you sure you want to close it? All unsaved changes will be lost.",
      },
      rename_tab: {
        de: "Tab umbenennen",
        en: "Rename tab",
      },

      // Class info window
      extract_class_info: {
        en: "Extract class information",
        de: "Klasseninformationen extrahieren",
      },
      class_information: {
        en: "Class Information for AI",
        de: "Klasseninformationen für KI",
      },
      copy_to_clipboard: {
        en: "Copy to clipboard",
        de: "In Zwischenablage kopieren",
      },
      no_class_info_found: {
        en: "No classes with serialisation information found in the selected area.",
        de: "Keine Klassen mit Serialisierungsinformationen im markierten Bereich gefunden.",
      },
      class_info_copied: {
        en: "Copied!",
        de: "Kopiert!",
      },
      class_info_copy_error: {
        en: "Error copying to clipboard",
        de: "Fehler beim Kopieren in die Zwischenablage",
      },
      mark_text_for_class_info: {
        en: "Please mark text with class names first",
        de: "Bitte markieren Sie zuerst Text mit Klassennamen",
      },
      class_info_intro: {
        en: "Here is an overview of all classes used in the code. This overview should help to edit the code correctly. The framework and HTML wrapper already exist.",
        de: "Hier ist eine Übersicht aller Klassen, die im Code verwendet werden. Diese Übersicht soll dabei helfen, den Code korrekt zu bearbeiten. Das Framework und der HTML-Wrapper existieren bereits.",
      },
      class_label: {
        en: "CLASS",
        de: "KLASSE",
      },
      properties_label: {
        en: "PROPERTIES (Setter/Getter)",
        de: "EIGENSCHAFTEN (Setter/Getter)",
      },
      methods_label: {
        en: "METHODS",
        de: "METHODEN",
      },
      example_label: {
        en: "Example",
        de: "Beispiel",
      },
    };
  }

  initializeLanguage() {
    // K-001: Dieselbe Reihenfolge wie die Vorlagen-Auswahl in index.html
    // (URL-Parameter ?lang= > localStorage > Cookie > Browsersprache),
    // damit Oberfläche und Vorlagen immer dieselbe Sprache haben.
    const urlLanguage = new URLSearchParams(window.location.search).get("lang");
    const detectedLanguage = window.__detectedLanguage;
    const savedLanguage = this.getCookie("language");

    if (urlLanguage && this.supportedLanguages.includes(urlLanguage)) {
      this.currentLanguage = urlLanguage;
    } else if (
      detectedLanguage &&
      this.supportedLanguages.includes(detectedLanguage)
    ) {
      this.currentLanguage = detectedLanguage;
    } else if (
      savedLanguage &&
      this.supportedLanguages.includes(savedLanguage)
    ) {
      this.currentLanguage = savedLanguage;
    } else {
      const browserLang = navigator.language.substring(0, 2);
      if (this.supportedLanguages.includes(browserLang)) {
        this.currentLanguage = browserLang;
      }
    }

    this.applyLanguage();
  }

  setLanguage(language) {
    if (this.supportedLanguages.includes(language)) {
      this.currentLanguage = language;
      this.setCookie("language", language, 365);
      this.applyLanguage();
    }
  }

  getCurrentLanguage() {
    return this.currentLanguage;
  }

  translate(key, fallback = null) {
    const translation = this.translations[key];

    if (translation && translation[this.currentLanguage]) {
      return translation[this.currentLanguage];
    }

    if (translation && translation[this.fallbackLanguage]) {
      return translation[this.fallbackLanguage];
    }

    return fallback || key;
  }

  t(key, fallback = null) {
    return this.translate(key, fallback);
  }

  // Maps English category names to translation keys
  translateCategory(englishCategoryName) {
    const categoryKeyMap = {
      General: "category_general",
      Geometry: "category_geometry",
      UI: "category_ui",
      Elements: "category_elements",
      "Lines & Curves": "category_lines_curves",
      Math: "category_math",
      Images: "category_images",
      "3D": "category_3d",
      Tips: "category_tips",
      Projects: "category_projects",
      Tutorials: "category_tutorials",
    };

    const translationKey = categoryKeyMap[englishCategoryName];

    if (translationKey) {
      return this.translate(translationKey, englishCategoryName);
    }

    return englishCategoryName;
  }

  getAllCategoryTranslations() {
    const categories = [
      "General",
      "Geometry",
      "UI",
      "Elements",
      "Lines & Curves",
      "Math",
      "Images",
      "3D",
      "Tips",
      "Projects",
      "Tutorials",
    ];

    const translations = {};
    categories.forEach((category) => {
      translations[category] = this.translateCategory(category);
    });

    return translations;
  }

  applyLanguage() {
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const key = element.getAttribute("data-i18n");
      const translation = this.translate(key);

      if (element.tagName === "INPUT" && element.type === "text") {
        element.placeholder = translation;
      } else {
        element.textContent = translation;
      }
    });

    document.querySelectorAll("[data-i18n-title]").forEach((element) => {
      const key = element.getAttribute("data-i18n-title");
      element.title = this.translate(key);
    });

    // Barrierefreiheit (B-011, 3.19.22): Sprache der Seite und Namen der
    // Symbolknöpfe für Vorlesesoftware (sonst: "info", "save", "arrow_drop_down")
    document.documentElement.lang = this.currentLanguage;
    document.querySelectorAll(".material-icons").forEach((icon) => {
      icon.setAttribute("aria-hidden", "true");
      const control = icon.closest("button, label");
      if (!control) return;
      const ownText = control.textContent.replace(icon.textContent, "").trim();
      if (ownText) return;
      const iconName = icon.textContent.trim();
      const label =
        control.title ||
        (iconName === "close" ? this.translate("close") : "") ||
        (iconName === "arrow_drop_down" ? this.translate("publish_more") : "");
      if (label) control.setAttribute("aria-label", label);
    });
    if (window.editor && typeof window.editor.getInputField === "function") {
      window.editor
        .getInputField()
        .setAttribute("aria-label", this.translate("code_editor_label"));
    }

    document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      const key = element.getAttribute("data-i18n-placeholder");
      element.placeholder = this.translate(key);
    });

    document.querySelectorAll("[data-i18n-category]").forEach((element) => {
      const categoryName = element.getAttribute("data-i18n-category");
      element.textContent = this.translateCategory(categoryName);
    });

    const codeTextarea = document.getElementById("code");
    if (codeTextarea) {
      codeTextarea.placeholder = this.translate("js_placeholder");
    }

    document.dispatchEvent(
      new CustomEvent("languageChanged", {
        detail: { language: this.currentLanguage },
      }),
    );
  }

  setCookie(name, value, days) {
    const expires = new Date();
    expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);
    document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/`;
  }

  getCookie(name) {
    return window.getCookie(name);
  }

  addTranslations(language, translationsObject) {
    if (!this.supportedLanguages.includes(language)) {
      console.warn(`Language "${language}" is not supported`);
      return;
    }

    for (const [key, value] of Object.entries(translationsObject)) {
      if (!this.translations[key]) {
        this.translations[key] = {};
      }
      this.translations[key][language] = value;
    }
  }
}

window.i18n = new I18nManager();

function getTranslation(key, fallback = key) {
  if (window.i18n) {
    return window.i18n.translate(key, fallback);
  }
  return fallback;
}

function getCategoryTranslation(englishCategoryName) {
  if (window.i18n) {
    return window.i18n.translateCategory(englishCategoryName);
  }
  return englishCategoryName;
}

function translateSerializationInfo(translationKey) {
  if (!translationKey || !window.i18n) return translationKey;

  return window.i18n.translate(translationKey, translationKey);
}

// Export for module systems
if (typeof module !== "undefined" && module.exports) {
  module.exports = I18nManager;
}
