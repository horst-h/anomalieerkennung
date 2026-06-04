function extractTextFromAnthropicContent(content) {
  if (!Array.isArray(content)) return "[]";
  const textBlock = content.find((block) => block?.type === "text");
  return textBlock?.text ?? "[]";
}

function sanitizeAndParseAIResponse(text) {
  const clean = String(text).replace(/```json|```/gi, "").trim();
  const parsed = JSON.parse(clean);
  return Array.isArray(parsed) ? parsed : [];
}

function clamp01(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

function normalizeBBox(input) {
  if (!Array.isArray(input) || input.length !== 4) return [0, 0, 0, 0];
  const [x, y, w, h] = input.map(clamp01);
  const safeW = Math.min(w, 1 - x);
  const safeH = Math.min(h, 1 - y);
  return [x, y, safeW, safeH];
}

function normalizeArtifactType(value) {
  const allowed = ["anatomy", "physics", "texture", "perspective", "text", "lighting", "symmetry"];
  const candidate = String(value ?? "").toLowerCase();
  return allowed.includes(candidate) ? candidate : null;
}

function toBase64(arrayBuffer) {
  let binary = "";
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

async function buildImageSource(imageUrl) {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Image fetch failed: HTTP ${response.status}`);
  }

  const blob = await response.blob();
  const buffer = await blob.arrayBuffer();

  return {
    type: "base64",
    media_type: blob.type || "image/jpeg",
    data: toBase64(buffer),
  };
}

export async function apiAnalyzeWithAI(imageUrl, options = {}) {
  const { returnRaw = false } = options;
  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("VITE_ANTHROPIC_API_KEY is missing");
  }

  const imageSource = await buildImageSource(imageUrl);
  const model = import.meta.env.VITE_ANTHROPIC_MODEL || "claude-sonnet-4-6";

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: imageSource,
            },
            {
              type: "text",
              text: `Du analysierst ein KI-generiertes Bild auf typische Generierungsfehler.\n\nSuche systematisch nach diesen Artefakt-Typen:\n- anatomy: Körperteile anatomisch falsch (Finger zählen, Ohrform, Augenabstand)\n- physics: Schatten/Spiegelungen physikalisch unmöglich (Lichtrichtung prüfen)\n- texture: Sich wiederholende Muster, Tiling, verschwommene Übergänge\n- perspective: Inkonsistente Fluchtpunkte, falsche Proportionen im Raum\n- text: Unleserliche, bedeutungslose oder halluzinierte Schrift\n- lighting: Beleuchtungsquelle inkonsistent zwischen Bildteilen\n- symmetry: Asymmetrien bei Objekten, die symmetrisch sein sollten\n\nAntworte NUR mit einem JSON-Array, kein Text davor oder danach, keine Markdown-Backticks.\nFormat:\n[\n  {\n    "id": "ai-1",\n    "bbox": [x_norm, y_norm, breite_norm, höhe_norm],\n    "label": "Kurze Bezeichnung des Artefakts",\n    "explanation": "Erklärung auf Deutsch, max. 2 Sätze. Was ist falsch und warum passiert das?",\n    "confidence": 0.0,\n    "artifactType": "anatomy|physics|texture|perspective|text|lighting|symmetry"\n  }\n]\n\nAlle bbox-Werte normalisiert (0.0-1.0). bbox = [x oben-links, y oben-links, breite, höhe].\nNur echte Artefakte melden - lieber weniger mit hoher Konfidenz als viele unsichere.`,
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic request failed: HTTP ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  const text = extractTextFromAnthropicContent(data.content);
  const parsed = sanitizeAndParseAIResponse(text);

  const regions = parsed.map((item, index) => ({
    id: item?.id ?? `ai-${index + 1}`,
    bbox: normalizeBBox(item?.bbox),
    label: item?.label ?? `KI Region ${index + 1}`,
    explanation: item?.explanation ?? "Keine Erklärung vorhanden.",
    confidence: clamp01(item?.confidence),
    artifactType: normalizeArtifactType(item?.artifactType),
  }));

  if (returnRaw) {
    return { regions, rawOutput: text };
  }

  return regions;
}
