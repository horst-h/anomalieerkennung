const MOCK_DB = {
  easy: {
    id: "img-portrait-easy",
    url: "/images/ai-portrait-01.jfif",
    difficulty: "easy",
    generator: "Midjourney",
    category: "portrait",
    anomalies: [
      {
        id: "a1",
        points: [[0.6, 0.7], [0.85, 0.7], [0.85, 0.95], [0.6, 0.95]],
        label: "6 Finger",
        explanation:
          "Die rechte Hand hat sechs Finger. KI-Modelle haben Schwierigkeiten mit der korrekten Anatomie von Haenden.",
        severity: "high",
        artifactType: "anatomy",
      },
      {
        id: "a2",
        points: [[0.1, 0.6], [0.4, 0.6], [0.4, 0.85], [0.1, 0.85]],
        label: "Falsche Schatten",
        explanation:
          "Der Schlagschatten faellt nach links, obwohl das Hauptlicht von rechts kommt. Das ist physikalisch inkonsistent.",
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
        points: [[0.7, 0.05], [0.95, 0.05], [0.95, 0.3], [0.7, 0.3]],
        label: "Unleserliche Schrift",
        explanation:
          "Das Schild im Hintergrund enthaelt Buchstaben, die keiner bekannten Sprache entsprechen.",
        severity: "high",
        artifactType: "text",
      },
      {
        id: "b2",
        points: [[0.2, 0.4], [0.5, 0.4], [0.5, 0.65], [0.2, 0.65]],
        label: "Textur-Wiederholung",
        explanation:
          "Das Gras-Muster wiederholt sich in einem regelmaessigen Raster statt natuerlicher Variation.",
        severity: "medium",
        artifactType: "texture",
      },
      {
        id: "b3",
        points: [[0.45, 0.2], [0.7, 0.2], [0.7, 0.45], [0.45, 0.45]],
        label: "Perspektiv-Fehler",
        explanation:
          "Die Gebaeude im Mittelgrund folgen einem anderen Fluchtpunkt als die Strasse im Vordergrund.",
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
        points: [[0.3, 0.1], [0.55, 0.1], [0.55, 0.35], [0.3, 0.35]],
        label: "Schwerkraft-Anomalie",
        explanation:
          "Die Treppe fuehrt gleichzeitig nach oben und unten ohne Unterbrechung.",
        severity: "high",
        artifactType: "physics",
      },
      {
        id: "c2",
        points: [[0.05, 0.5], [0.25, 0.5], [0.25, 0.75], [0.05, 0.75]],
        label: "Gespiegelte Beleuchtung",
        explanation:
          "Die linke Fassade ist beleuchtet, obwohl sie im Schatten des rechten Fluegels liegen muesste.",
        severity: "medium",
        artifactType: "lighting",
      },
      {
        id: "c3",
        points: [[0.6, 0.55], [0.85, 0.55], [0.85, 0.8], [0.6, 0.8]],
        label: "Morphing-Artefakt",
        explanation:
          "Zwei Fensterrahmen verschmelzen ineinander ohne klare Grenze.",
        severity: "low",
        artifactType: "texture",
      },
    ],
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function apiGetImage(difficulty) {
  await sleep(400);
  return MOCK_DB[difficulty];
}

export async function apiEvaluate(imageId) {
  await sleep(600);
  const entry = Object.values(MOCK_DB).find((item) => item.id === imageId);
  return entry ? entry.anomalies : [];
}
