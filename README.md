# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

# GitHub Copilot – Prompt: AnomalyApp auf KI-generierte Bilder umstellen

## Ziel
Die bestehende `AnomalyApp.jsx` soll von Unsplash-Fotos auf lokal gespeicherte,
KI-generierte Bilder umgestellt werden. Die Anomalien sind jetzt KI-Artefakte
(z.B. zu viele Finger, falsche Schatten, unleserlicher Text).
Die Struktur der App bleibt identisch – nur Datendefinition und LLM-Prompt ändern sich.

---

## Schritt 1: Bilder vorbereiten

Lege KI-generierte Bilder in den Ordner `public/images/`:

```
my-app/
└── public/
    └── images/
        ├── ai-portrait-01.jpg
        ├── ai-landscape-01.jpg
        └── ai-architecture-01.jpg
```

Bilder können mit Midjourney, DALL-E, Stable Diffusion o.ä. erstellt werden.
Wichtig: Bilder sollten bewusst eingebaute Fehler enthalten (z.B. Hand mit 6 Fingern,
unmögliche Architektur, Schrift die keinen Sinn ergibt).

---

## Schritt 2: MOCK_DB ersetzen

Ersetze den gesamten `MOCK_DB`-Block in `AnomalyApp.jsx` durch folgenden Code.
Passe `url`, `points` und `explanation` an deine tatsächlichen Bilder an.

```js
// Anomalie-Typen zur Orientierung:
// "anatomy"      – Körperteile falsch (Finger, Hände, Ohren, Augen)
// "physics"      – Schatten/Spiegelung physikalisch unmöglich
// "texture"      – Verschwommene oder sich wiederholende Muster
// "perspective"  – Fluchtpunkte inkonsistent, Proportionen falsch
// "text"         – Schrift unleserlich oder bedeutungslos
// "lighting"     – Beleuchtungsquelle inkonsistent
// "symmetry"     – Asymmetrien die nicht sein sollten (z.B. Brille)

const MOCK_DB = {
  easy: {
    id: "img-portrait-easy",
    url: "/images/ai-portrait-01.jpg",      // <-- dein Bild
    difficulty: "easy",
    generator: "Midjourney",                 // optional, für Anzeige
    category: "portrait",
    anomalies: [
      {
        id: "a1",
        // Koordinaten als normalisierte Werte 0.0-1.0
        // [x, y] = linke obere Ecke relativ zur Bildgröße
        // Tipp: Browser DevTools → Bild öffnen → Koordinaten messen
        points: [
          [0.60, 0.70],   // oben-links
          [0.85, 0.70],   // oben-rechts
          [0.85, 0.95],   // unten-rechts
          [0.60, 0.95],   // unten-links
        ],
        label: "6 Finger",
        explanation:
          "Die rechte Hand hat sechs Finger. KI-Modelle haben Schwierigkeiten " +
          "mit der korrekten Anatomie von Händen, da Finger komplex miteinander " +
          "verbunden sind und in Trainingsdaten häufig verdeckt oder verformt erscheinen.",
        severity: "high",
        artifactType: "anatomy",
      },
      {
        id: "a2",
        points: [
          [0.10, 0.60],
          [0.40, 0.60],
          [0.40, 0.85],
          [0.10, 0.85],
        ],
        label: "Falsche Schatten",
        explanation:
          "Der Schlagschatten fällt nach links, obwohl das Hauptlicht von rechts kommt. " +
          "KI-Modelle lernen Schatten statistisch aus Trainingsdaten, ohne die " +
          "zugrundeliegende Physik zu verstehen.",
        severity: "medium",
        artifactType: "physics",
      },
    ],
  },

  medium: {
    id: "img-landscape-medium",
    url: "/images/ai-landscape-01.jpg",
    difficulty: "medium",
    generator: "DALL-E 3",
    category: "landscape",
    anomalies: [
      {
        id: "b1",
        points: [
          [0.70, 0.05],
          [0.95, 0.05],
          [0.95, 0.30],
          [0.70, 0.30],
        ],
        label: "Unleserliche Schrift",
        explanation:
          "Das Schild im Hintergrund enthält Buchstaben die keiner bekannten Sprache " +
          "entsprechen. Text-Rendering ist eine bekannte Schwäche von Diffusion-Modellen, " +
          "da Buchstaben als visuelle Muster und nicht als Symbole gelernt werden.",
        severity: "high",
        artifactType: "text",
      },
      {
        id: "b2",
        points: [
          [0.20, 0.40],
          [0.50, 0.40],
          [0.50, 0.65],
          [0.20, 0.65],
        ],
        label: "Textur-Wiederholung",
        explanation:
          "Das Gras-Muster wiederholt sich in einem regelmäßigen Raster. " +
          "Dieses Tiling-Artefakt entsteht wenn das Modell eine Textur kachelt " +
          "anstatt natürliche Variation zu erzeugen.",
        severity: "medium",
        artifactType: "texture",
      },
      {
        id: "b3",
        points: [
          [0.45, 0.20],
          [0.70, 0.20],
          [0.70, 0.45],
          [0.45, 0.45],
        ],
        label: "Perspektiv-Fehler",
        explanation:
          "Die Gebäude im Mittelgrund folgen einem anderen Fluchtpunkt als die " +
          "Straße im Vordergrund. KI-Modelle haben keine explizites 3D-Weltmodell " +
          "und schätzen Perspektive nur aus statistischen Mustern.",
        severity: "low",
        artifactType: "perspective",
      },
    ],
  },

  hard: {
    id: "img-architecture-hard",
    url: "/images/ai-architecture-01.jpg",
    difficulty: "hard",
    generator: "Stable Diffusion XL",
    category: "architecture",
    anomalies: [
      {
        id: "c1",
        points: [
          [0.30, 0.10],
          [0.55, 0.10],
          [0.55, 0.35],
          [0.30, 0.35],
        ],
        label: "Schwerkraft-Anomalie",
        explanation:
          "Die Treppe führt gleichzeitig nach oben und unten ohne Unterbrechung – " +
          "eine physikalisch unmögliche Escher-artige Struktur. Subtil, da das " +
          "Gehirn zunächst eine kohärente Szene konstruiert.",
        severity: "high",
        artifactType: "physics",
      },
      {
        id: "c2",
        points: [
          [0.05, 0.50],
          [0.25, 0.50],
          [0.25, 0.75],
          [0.05, 0.75],
        ],
        label: "Gespiegelte Beleuchtung",
        explanation:
          "Die linke Fassade ist beleuchtet obwohl sie im Schatten des rechten " +
          "Flügels liegen müsste. Beleuchtungsinkonsistenzen sind schwer zu erkennen " +
          "weil das Gehirn Licht implizit aus Kontext schließt.",
        severity: "medium",
        artifactType: "lighting",
      },
      {
        id: "c3",
        points: [
          [0.60, 0.55],
          [0.85, 0.55],
          [0.85, 0.80],
          [0.60, 0.80],
        ],
        label: "Morphing-Artefakt",
        explanation:
          "Zwei Fensterrahmen verschmelzen ineinander ohne klare Grenze. " +
          "Dieses Merge-Artefakt tritt auf wenn das Modell zwei ähnliche " +
          "Strukturen nicht klar trennen kann.",
        severity: "low",
        artifactType: "texture",
      },
    ],
  },
};
```

---

## Schritt 3: LLM-Prompt für KI-Artefakt-Erkennung anpassen

Suche in `AnomalyApp.jsx` (oder `aiAnalysis.js`) die Funktion `apiAnalyzeWithAI`
und ersetze den `text`-Block im messages-Array:

```js
// ALT (generisch):
text: `Analysiere dieses Bild auf Anomalien...`

// NEU (KI-Artefakt-spezifisch):
text: `Du analysierst ein KI-generiertes Bild auf typische Generierungsfehler.

Suche systematisch nach diesen Artefakt-Typen:
- anatomy: Körperteile anatomisch falsch (Finger zählen, Ohrform, Augenabstand)
- physics: Schatten/Spiegelungen physikalisch unmöglich (Lichtrichtung prüfen)
- texture: Sich wiederholende Muster, Tiling, verschwommene Übergänge
- perspective: Inkonsistente Fluchtpunkte, falsche Proportionen im Raum
- text: Unleserliche, bedeutungslose oder halluzinierte Schrift
- lighting: Beleuchtungsquelle inkonsistent zwischen Bildteilen
- symmetry: Asymmetrien bei Objekten die symmetrisch sein sollten

Antworte NUR mit einem JSON-Array, kein Text davor oder danach, keine Markdown-Backticks.
Format:
[
  {
    "id": "ai-1",
    "bbox": [x_norm, y_norm, breite_norm, höhe_norm],
    "label": "Kurze Bezeichnung des Artefakts",
    "explanation": "Erklärung auf Deutsch, max. 2 Sätze. Was ist falsch und warum passiert das?",
    "confidence": 0.0,
    "artifactType": "anatomy|physics|texture|perspective|text|lighting|symmetry"
  }
]

Alle bbox-Werte normalisiert (0.0-1.0). bbox = [x oben-links, y oben-links, breite, höhe].
Nur echte Artefakte melden – lieber weniger mit hoher Konfidenz als viele unsichere.`
```

---

## Schritt 4: Erklärungsbox um artifactType erweitern (optional)

In der Result-Phase, wo `selectedAnomaly` angezeigt wird, kann `artifactType`
als farbiges Badge dargestellt werden. Füge folgendes in die Erklärungsbox ein:

```jsx
// Farbzuordnung pro Artefakt-Typ
const ARTIFACT_COLORS = {
  anatomy:     { bg: "#fee2e2", text: "#991b1b" },
  physics:     { bg: "#fef3c7", text: "#92400e" },
  texture:     { bg: "#ede9fe", text: "#5b21b6" },
  perspective: { bg: "#dbeafe", text: "#1e40af" },
  text:        { bg: "#d1fae5", text: "#065f46" },
  lighting:    { bg: "#ffedd5", text: "#9a3412" },
  symmetry:    { bg: "#fce7f3", text: "#9d174d" },
};

// In der Erklärungsbox (wo selectedAnomaly angezeigt wird):
{selectedAnomaly?.artifactType && (
  <span style={{
    fontSize: 11,
    fontWeight: 700,
    padding: "2px 8px",
    borderRadius: 4,
    background: ARTIFACT_COLORS[selectedAnomaly.artifactType]?.bg ?? "#f1f5f9",
    color: ARTIFACT_COLORS[selectedAnomaly.artifactType]?.text ?? "#475569",
    marginRight: 8,
  }}>
    {selectedAnomaly.artifactType}
  </span>
)}
```

---

## Schritt 5: Koordinaten deiner Bilder ermitteln

Um die `points`-Koordinaten für neue Bilder zu bestimmen ohne zu raten,
gibt es zwei Wege:

### Weg A – Browser-DevTools (schnell, kein Tool nötig)
1. Bild im Browser öffnen: `http://localhost:5173/images/ai-portrait-01.jpg`
2. DevTools öffnen → Console
3. Folgenden Code einfügen und ausführen:

```js
// In der Browser-Console ausführen während das Bild offen ist:
document.querySelector('img').addEventListener('click', (e) => {
  const rect = e.target.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width).toFixed(3);
  const ny = ((e.clientY - rect.top) / rect.height).toFixed(3);
  console.log(`[${nx}, ${ny}]`);
});
console.log('Klicke auf das Bild um Koordinaten zu loggen');
```

4. Auf die Ecken der Anomalie klicken → Koordinaten aus Console kopieren

### Weg B – Koordinaten-Helper-Komponente (komfortabler)
Füge temporär folgenden Debug-Modus in `AnomalyApp.jsx` ein:

```jsx
// Debug-Toggle oben in der Komponente:
const [debugMode, setDebugMode] = useState(false);
const [clickLog, setClickLog] = useState([]);

// Im onPointerDown-Handler ganz oben einfügen:
if (debugMode) {
  const rect = imageRef.current.getBoundingClientRect();
  const point = normalize(e.clientX, e.clientY, rect);
  setClickLog(prev => [...prev, point]);
  console.log(`[${point[0]}, ${point[1]}]`);
  return;
}

// In der Toolbar einfügen (nur für Entwicklung):
<button
  style={{ ...s.btn, ...s.btnGhost, fontSize: 11 }}
  onClick={() => { setDebugMode(v => !v); setClickLog([]); }}
>
  {debugMode ? `Debug ON – ${clickLog.length} Punkte` : 'Debug OFF'}
</button>
```

Im Debug-Modus werden alle Klicks auf das Bild als normalisierte Koordinaten
in der Console geloggt. Einfach die Anomalie-Ecken anklicken und die Ausgabe
als `points`-Array in `MOCK_DB` einfügen.

---

## Zusammenfassung der Änderungen

| Datei | Was ändern |
|---|---|
| `public/images/` | KI-generierte Bilder ablegen |
| `AnomalyApp.jsx` | `MOCK_DB` komplett ersetzen (Schritt 2) |
| `AnomalyApp.jsx` | LLM-Prompt ersetzen (Schritt 3) |
| `AnomalyApp.jsx` | `artifactType`-Badge in Erklärungsbox (Schritt 4, optional) |
| `AnomalyApp.jsx` | Debug-Modus für Koordinaten-Erfassung (Schritt 5, temporär) |
