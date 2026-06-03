import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ToggleButton from "./components/ToggleButton";
import { apiAnalyzeWithAI } from "./api/aiAnalysis";
import { apiEvaluate, apiGetImage } from "./api/mockBackend";
import { drawCanvas } from "./utils/canvas";
import { bboxToPoints, normalize, pointInPolygon, scoreSummary } from "./utils/geometry";

const DIFFICULTIES = [
  { key: "easy", label: "Einfach", desc: "2 gut sichtbare Anomalien" },
  { key: "medium", label: "Mittel", desc: "3 Anomalien, teils subtil" },
  { key: "hard", label: "Schwer", desc: "4 schwer erkennbare Anomalien" },
];

const SEVERITY_LABEL = { high: "Kritisch", medium: "Mittel", low: "Gering" };
const SEVERITY_COLOR = { high: "#ef4444", medium: "#f59e0b", low: "#22c55e" };
const ARTIFACT_COLORS = {
  anatomy: { bg: "#fee2e2", text: "#991b1b" },
  physics: { bg: "#fef3c7", text: "#92400e" },
  texture: { bg: "#ede9fe", text: "#5b21b6" },
  perspective: { bg: "#dbeafe", text: "#1e40af" },
  text: { bg: "#d1fae5", text: "#065f46" },
  lighting: { bg: "#ffedd5", text: "#9a3412" },
  symmetry: { bg: "#fce7f3", text: "#9d174d" },
};

export default function AnomalyApp() {
  const [phase, setPhase] = useState("select");
  const [difficulty, setDifficulty] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [userRegions, setUserRegions] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [aiRegions, setAiRegions] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [showUser, setShowUser] = useState(true);
  const [showSolution, setShowSolution] = useState(true);
  const [showAI, setShowAI] = useState(true);
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [debugMode, setDebugMode] = useState(false);
  const [clickLog, setClickLog] = useState([]);

  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const strokeRef = useRef([]);

  const syncCanvas = useCallback(() => {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas) return;
    const rect = image.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
  }, []);

  useEffect(() => {
    window.addEventListener("resize", syncCanvas);
    return () => window.removeEventListener("resize", syncCanvas);
  }, [syncCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;
    if (!canvas || !image || !imageLoaded) return;
    const ctx = canvas.getContext("2d");
    const rect = image.getBoundingClientRect();

    drawCanvas(
      ctx,
      rect,
      userRegions,
      strokeRef.current,
      anomalies,
      selectedAnomaly?.id ?? null,
      aiRegions,
      showUser,
      showSolution,
      showAI,
    );
  }, [userRegions, anomalies, aiRegions, selectedAnomaly, imageLoaded, showUser, showSolution, showAI]);

  const score = useMemo(() => scoreSummary(userRegions, anomalies, aiRegions), [userRegions, anomalies, aiRegions]);

  const loadImage = async (diff) => {
    setDifficulty(diff);
    setLoading(true);
    const data = await apiGetImage(diff);
    setImageData(data);
    setUserRegions([]);
    setAnomalies([]);
    setAiRegions([]);
    setAiError(null);
    setShowUser(true);
    setShowSolution(true);
    setShowAI(true);
    setSelectedAnomaly(null);
    setImageLoaded(false);
    setLoading(false);
    setPhase("annotate");
  };

  const evaluate = async () => {
    if (!imageData) return;

    setLoading(true);
    setAiLoading(true);
    setAiError(null);

    const result = await apiEvaluate(imageData.id);
    setAnomalies(result);
    setLoading(false);
    setPhase("result");

    apiAnalyzeWithAI(imageData.url)
      .then((aiResult) => {
        const regions = aiResult.map((item) => ({
          id: item.id,
          points: bboxToPoints(item.bbox),
          label: item.label,
          explanation: item.explanation,
          confidence: item.confidence,
          artifactType: item.artifactType,
          source: "ai",
        }));
        setAiRegions(regions);
      })
      .catch((error) => {
        console.error("KI-Analyse fehlgeschlagen:", error);
        setAiRegions([]);
        setShowAI(false);
        setAiError("KI-Analyse war nicht verfuegbar.");
      })
      .finally(() => {
        setAiLoading(false);
      });
  };

  const reset = () => {
    setPhase("select");
    setDifficulty(null);
    setImageData(null);
    setUserRegions([]);
    setAnomalies([]);
    setAiRegions([]);
    setAiLoading(false);
    setAiError(null);
    setSelectedAnomaly(null);
    setShowUser(true);
    setShowSolution(true);
    setShowAI(true);
    setImageLoaded(false);
    setDebugMode(false);
    setClickLog([]);
  };

  const getPoint = (e) => {
    const rect = imageRef.current.getBoundingClientRect();
    const clientX = e.clientX ?? e.touches?.[0]?.clientX;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY;
    return normalize(clientX, clientY, rect);
  };

  const onPointerDown = (e) => {
    if (phase === "result") {
      const image = imageRef.current;
      if (!image) return;
      const rect = image.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const hitSolution = showSolution
        ? anomalies.find((item) => pointInPolygon(px, py, item.points, rect))
        : null;
      if (hitSolution) {
        setSelectedAnomaly({ ...hitSolution, source: "solution" });
        return;
      }

      const hitAI = showAI
        ? aiRegions.find((item) => pointInPolygon(px, py, item.points, rect))
        : null;
      if (hitAI) {
        setSelectedAnomaly({ ...hitAI, source: "ai" });
        return;
      }

      setSelectedAnomaly(null);
      return;
    }

    if (debugMode) {
      const rect = imageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const point = normalize(e.clientX, e.clientY, rect);
      setClickLog((prev) => [...prev, point]);
      console.log(`[${point[0]}, ${point[1]}]`);
      return;
    }

    e.preventDefault();
    canvasRef.current?.setPointerCapture(e.pointerId);
    strokeRef.current = [getPoint(e)];
  };

  const onPointerMove = (e) => {
    if (phase === "result") return;
    e.preventDefault();
    if (e.buttons === 0) return;

    strokeRef.current.push(getPoint(e));

    const canvas = canvasRef.current;
    const image = imageRef.current;
    if (!canvas || !image) return;

    const ctx = canvas.getContext("2d");
    const rect = image.getBoundingClientRect();
    drawCanvas(
      ctx,
      rect,
      userRegions,
      strokeRef.current,
      [],
      null,
      [],
      true,
      false,
      false,
    );
  };

  const onPointerUp = (e) => {
    if (phase === "result") return;
    e.preventDefault();
    const stroke = strokeRef.current;
    if (stroke.length >= 3) {
      setUserRegions((prev) => [...prev, { points: stroke }]);
    }
    strokeRef.current = [];
  };

  return (
    <div style={s.root}>
      <header style={s.header}>
        <div style={s.logo}>
          <span style={s.logoMark}>⬡</span>
          <span style={s.logoText}>AnomalyTrainer</span>
        </div>
        <div style={s.headerRight}>
          {difficulty && <span style={s.pill}>{DIFFICULTIES.find((item) => item.key === difficulty)?.label}</span>}
          {phase !== "select" && (
            <button style={s.btnSmall} onClick={reset}>
              ↩ Neu starten
            </button>
          )}
        </div>
      </header>

      {phase === "select" && (
        <div style={s.selectScreen}>
          <h1 style={s.selectTitle}>Schwierigkeitsgrad waehlen</h1>
          <p style={s.selectSub}>
            Markiere die Bereiche, in denen du Anomalien vermutest. Danach siehst du die Loesung
            und den Vergleich mit der KI.
          </p>
          <div style={s.diffGrid}>
            {DIFFICULTIES.map((item) => (
              <button
                key={item.key}
                style={s.diffCard}
                onClick={() => loadImage(item.key)}
                disabled={loading}
              >
                <span
                  style={{
                    ...s.diffBadge,
                    background:
                      item.key === "easy"
                        ? "#22c55e22"
                        : item.key === "medium"
                          ? "#f59e0b22"
                          : "#ef444422",
                    color:
                      item.key === "easy"
                        ? "#15803d"
                        : item.key === "medium"
                          ? "#92400e"
                          : "#991b1b",
                  }}
                >
                  {item.label}
                </span>
                <span style={s.diffDesc}>{item.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {(phase === "annotate" || phase === "result") && imageData && (
        <main style={s.main}>
          <div style={s.canvasWrapper}>
            <img
              ref={imageRef}
              src={imageData.url}
              alt="Zu analysierendes Bild"
              style={s.image}
              draggable={false}
              onLoad={() => {
                syncCanvas();
                setImageLoaded(true);
              }}
            />
            <canvas
              ref={canvasRef}
              style={{ ...s.canvas, cursor: phase === "result" ? "pointer" : "crosshair" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {!imageLoaded && <div style={s.loader}>Bild wird geladen...</div>}
          </div>

          {phase === "result" && (
            <>
              <div style={s.toggleRow}>
                <ToggleButton
                  active={showUser}
                  color="#3b82f6"
                  dashType="solid"
                  label="Meine Markierungen"
                  onClick={() => setShowUser((value) => !value)}
                />
                <ToggleButton
                  active={showSolution}
                  color="#f59e0b"
                  dashType="dashed"
                  label="Korrekte Loesung"
                  onClick={() => setShowSolution((value) => !value)}
                />
                <ToggleButton
                  active={showAI}
                  color="#8b5cf6"
                  dashType="dotted"
                  label={aiLoading ? "KI analysiert..." : "KI-Loesung"}
                  disabled={aiLoading}
                  onClick={() => setShowAI((value) => !value)}
                />
              </div>

              {aiError && <p style={s.aiError}>{aiError}</p>}

              <div style={s.legend}>
                <span style={s.legendItem}>
                  <span style={{ ...s.legendDash, borderColor: "#3b82f6", borderStyle: "solid" }} />
                  Nutzer-Markierungen
                </span>
                <span style={s.legendItem}>
                  <span style={{ ...s.legendDash, borderColor: "#f59e0b", borderStyle: "dashed" }} />
                  Korrekte Loesung
                </span>
                <span style={s.legendItem}>
                  <span style={{ ...s.legendDash, borderColor: "#8b5cf6", borderStyle: "dotted" }} />
                  KI-Loesung
                </span>
              </div>

              <div style={s.explanationBox}>
                {selectedAnomaly ? (
                  <div style={s.explanationContent}>
                    <div style={s.explanationHeader}>
                      {selectedAnomaly.artifactType && (
                        <span
                          style={{
                            ...s.artifactBadge,
                            background: ARTIFACT_COLORS[selectedAnomaly.artifactType]?.bg ?? "#f1f5f9",
                            color: ARTIFACT_COLORS[selectedAnomaly.artifactType]?.text ?? "#475569",
                          }}
                        >
                          {selectedAnomaly.artifactType}
                        </span>
                      )}
                      {selectedAnomaly.source === "solution" && (
                        <span style={{ ...s.sourceTag, color: "#f59e0b" }}>Korrekte Anomalie</span>
                      )}
                      {selectedAnomaly.source === "ai" && (
                        <span style={{ ...s.sourceTag, color: "#8b5cf6" }}>
                          KI-Analyse · Konfidenz: {Math.round((selectedAnomaly.confidence ?? 0) * 100)}%
                        </span>
                      )}
                      {selectedAnomaly.severity && (
                        <span
                          style={{
                            ...s.severityBadge,
                            background: `${SEVERITY_COLOR[selectedAnomaly.severity]}22`,
                            color: SEVERITY_COLOR[selectedAnomaly.severity],
                          }}
                        >
                          {SEVERITY_LABEL[selectedAnomaly.severity]}
                        </span>
                      )}
                    </div>
                    <strong style={s.explanationTitle}>{selectedAnomaly.label}</strong>
                    <p style={s.explanationText}>{selectedAnomaly.explanation}</p>
                  </div>
                ) : (
                  <p style={s.explanationHint}>
                    Klicke auf eine sichtbare Region in der Ansicht fuer Details.
                  </p>
                )}
              </div>
            </>
          )}
        </main>
      )}

      {(phase === "annotate" || phase === "result") && (
        <footer style={s.toolbar}>
          {phase === "annotate" && (
            <>
              <button
                style={{ ...s.btn, ...s.btnGhost }}
                disabled={userRegions.length === 0}
                onClick={() => setUserRegions((regions) => regions.slice(0, -1))}
              >
                ↩ Undo
              </button>
              <button
                style={{ ...s.btn, ...s.btnGhost }}
                disabled={userRegions.length === 0}
                onClick={() => setUserRegions([])}
              >
                ✕ Alles loeschen
              </button>
              <button
                style={{ ...s.btn, ...s.btnGhost, fontSize: 11 }}
                onClick={() => {
                  setDebugMode((value) => !value);
                  setClickLog([]);
                }}
              >
                {debugMode ? `Debug ON - ${clickLog.length} Punkte` : "Debug OFF"}
              </button>
              <div style={{ flex: 1 }} />
              <span style={s.regionCount}>{userRegions.length} Markierung(en)</span>
              <button
                style={{ ...s.btn, ...s.btnPrimary, opacity: loading ? 0.6 : 1 }}
                disabled={loading}
                onClick={evaluate}
              >
                {loading ? "Auswerte..." : "Loesung anzeigen \u2192"}
              </button>
            </>
          )}
          {phase === "result" && (
            <>
              <div style={s.scoreBox}>
                <span>Du: {score.userFound}/{score.total}</span>
                <span>KI: {score.aiFound}/{score.total}</span>
              </div>
              <div style={{ flex: 1 }} />
              <button style={{ ...s.btn, ...s.btnPrimary }} onClick={reset}>
                Neue Runde {"\u2192"}
              </button>
            </>
          )}
        </footer>
      )}
    </div>
  );
}

const s = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    minHeight: "100vh",
    background: "#0c0c0c",
    color: "#e2e2dc",
    fontFamily: "'DM Mono', monospace",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 20px",
    borderBottom: "1px solid #1e1e1e",
    flexShrink: 0,
  },
  logo: { display: "flex", alignItems: "center", gap: 10 },
  logoMark: { fontSize: 20, color: "#a3e635" },
  logoText: { fontSize: 14, fontWeight: 700, letterSpacing: "0.08em" },
  headerRight: { display: "flex", alignItems: "center", gap: 10 },
  pill: {
    fontSize: 11,
    padding: "3px 8px",
    background: "#1a1a1a",
    border: "1px solid #2a2a2a",
    borderRadius: 4,
    color: "#666",
    letterSpacing: "0.05em",
  },
  btnSmall: {
    fontSize: 12,
    padding: "5px 10px",
    background: "transparent",
    border: "1px solid #2a2a2a",
    borderRadius: 4,
    color: "#888",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  selectScreen: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
    gap: 24,
  },
  selectTitle: {
    fontSize: 22,
    fontWeight: 700,
    margin: 0,
    color: "#e2e2dc",
    letterSpacing: "0.04em",
  },
  selectSub: {
    fontSize: 13,
    color: "#555",
    margin: 0,
    textAlign: "center",
    maxWidth: 460,
    lineHeight: 1.5,
  },
  diffGrid: { display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center" },
  diffCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    padding: "24px 32px",
    background: "#141414",
    border: "1px solid #2a2a2a",
    borderRadius: 10,
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "border-color 0.15s",
    minWidth: 140,
  },
  diffBadge: { fontSize: 13, fontWeight: 700, padding: "4px 14px", borderRadius: 20, letterSpacing: "0.05em" },
  diffDesc: { fontSize: 11, color: "#555", textAlign: "center" },
  main: {
    flex: 1,
    minHeight: 0,
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "16px 16px 96px",
    gap: 10,
  },
  canvasWrapper: {
    position: "relative",
    maxWidth: "100%",
    lineHeight: 0,
    borderRadius: 6,
    overflow: "hidden",
    boxShadow: "0 0 0 1px #222, 0 8px 40px rgba(0,0,0,0.6)",
  },
  image: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "calc(100vh - 280px)",
    objectFit: "contain",
    pointerEvents: "none",
  },
  canvas: { position: "absolute", top: 0, left: 0, touchAction: "none" },
  loader: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#141414",
    color: "#444",
    fontSize: 13,
  },
  toggleRow: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    justifyContent: "center",
    width: "100%",
    maxWidth: 860,
  },
  legend: {
    display: "flex",
    gap: 16,
    flexWrap: "wrap",
    justifyContent: "center",
    fontSize: 11,
    color: "#666",
  },
  legendItem: { display: "flex", alignItems: "center", gap: 6 },
  legendDash: {
    width: 18,
    height: 0,
    borderBottom: "2px solid",
    display: "inline-block",
  },
  explanationBox: {
    width: "100%",
    maxWidth: 860,
    background: "#141414",
    border: "1px solid #2a2a2a",
    borderRadius: 8,
    padding: "12px 16px",
    minHeight: 72,
    marginBottom: 12,
  },
  explanationContent: { display: "flex", flexDirection: "column", gap: 8 },
  explanationHeader: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
  explanationTitle: { fontSize: 14, color: "#e2e2dc" },
  explanationText: { fontSize: 13, color: "#aaa", margin: 0, lineHeight: 1.6 },
  explanationHint: { fontSize: 12, color: "#444", margin: 0, textAlign: "center", paddingTop: 10 },
  severityBadge: { fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 20 },
  artifactBadge: { fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 4, marginRight: 8 },
  sourceTag: { fontSize: 11, fontWeight: 700 },
  aiError: { margin: 0, fontSize: 12, color: "#f59e0b", textAlign: "center" },
  toolbar: {
    position: "fixed",
    left: "50%",
    transform: "translateX(-50%)",
    bottom: 10,
    width: "min(980px, calc(100vw - 20px))",
    boxSizing: "border-box",
    borderRadius: 10,
    zIndex: 50,
    background: "#0c0c0c",
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 20px",
    border: "1px solid #1e1e1e",
    flexShrink: 0,
    flexWrap: "wrap",
    boxShadow: "0 8px 30px rgba(0,0,0,0.45)",
  },
  btn: {
    padding: "8px 16px",
    borderRadius: 5,
    fontSize: 12,
    fontFamily: "inherit",
    fontWeight: 700,
    cursor: "pointer",
    border: "none",
    letterSpacing: "0.04em",
    transition: "opacity 0.15s",
  },
  btnGhost: { background: "transparent", border: "1px solid #2a2a2a", color: "#666" },
  btnPrimary: { background: "#a3e635", color: "#0c0c0c" },
  regionCount: { fontSize: 12, color: "#555" },
  scoreBox: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    fontSize: 13,
    color: "#e2e2dc",
    fontWeight: 700,
    background: "#141414",
    border: "1px solid #2a2a2a",
    borderRadius: 6,
    padding: "6px 10px",
  },
};
