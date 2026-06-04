import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import penEditCursorSvg from "./assets/pen-edit.svg?raw";
import foxFingerImage from "./assets/fuchs_finger_rechts.png";
import ToggleButton from "./components/ToggleButton";
import { apiAnalyzeWithAI } from "./api/aiAnalysis";
import { apiEvaluate, apiGetImage } from "./api/mockBackend";
import { drawCanvas } from "./utils/canvas";
import { bboxToPoints, normalize, pointInPolygon, scoreSummary } from "./utils/geometry";

const PEN_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  penEditCursorSvg.replace("<svg ", '<svg width="32" height="32" '),
)}") 4 28, crosshair`;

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

function ScanOverlay({ active, width, height }) {
  const COLS = 6;
  const ROWS = 4;
  const TOTAL = COLS * ROWS;
  const REVEAL_DURATION = 380;
  const INTERVAL = 180;
  const SCAN_STEP = 0.45;

  const [revealedTile, setRevealedTile] = useState(null);
  const [scanY, setScanY] = useState(0);
  const tileIntervalRef = useRef(null);
  const scanIntervalRef = useRef(null);
  const revealTimeoutRef = useRef(null);

  useEffect(() => {
    if (!active) {
      window.clearInterval(tileIntervalRef.current);
      window.clearInterval(scanIntervalRef.current);
      window.clearTimeout(revealTimeoutRef.current);
      setRevealedTile(null);
      setScanY(0);
      return;
    }

    tileIntervalRef.current = window.setInterval(() => {
      const next = Math.floor(Math.random() * TOTAL);
      setRevealedTile(next);

      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = window.setTimeout(() => {
        setRevealedTile((current) => (current === next ? null : current));
      }, REVEAL_DURATION);
    }, INTERVAL);

    scanIntervalRef.current = window.setInterval(() => {
      setScanY((current) => (current + SCAN_STEP) % 100);
    }, 16);

    return () => {
      window.clearInterval(tileIntervalRef.current);
      window.clearInterval(scanIntervalRef.current);
      window.clearTimeout(revealTimeoutRef.current);
    };
  }, [active, TOTAL]);

  if (!active || width <= 0 || height <= 0) {
    return null;
  }

  return (
    <div
      style={{
        ...s.scanOverlayRoot,
        width,
        height,
      }}
    >
      <div
        style={{
          ...s.scanGrid,
          gridTemplateColumns: `repeat(${COLS}, 1fr)`,
          gridTemplateRows: `repeat(${ROWS}, 1fr)`,
        }}
      >
        {Array.from({ length: TOTAL }, (_, index) => {
          const isRevealed = index === revealedTile;

          return (
            <div
              key={index}
              style={{
                ...s.scanTile,
                backdropFilter: isRevealed ? "blur(0px)" : "blur(6px)",
                WebkitBackdropFilter: isRevealed ? "blur(0px)" : "blur(6px)",
                boxShadow: isRevealed ? "inset 0 0 0 1px rgba(200,255,0,0.32), 0 0 18px rgba(200,255,0,0.2)" : "none",
                background: isRevealed ? "rgba(200,255,0,0.08)" : "rgba(10,10,10,0.12)",
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          ...s.scanLine,
          top: `${scanY}%`,
        }}
      />

      <div style={s.scanStatus}>
        <span
          style={{
            ...s.scanStatusDot,
            opacity: 0.35 + Math.abs(Math.sin((scanY / 100) * Math.PI * 4)) * 0.65,
          }}
        >
          ⬡
        </span>
        KI analysiert...
      </div>
    </div>
  );
}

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
  const [llmOutput, setLlmOutput] = useState("");
  const [showLlmOutput, setShowLlmOutput] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [clickLog, setClickLog] = useState([]);
  const [imageViewport, setImageViewport] = useState({ width: 0, height: 0 });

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
    setImageViewport({ width: rect.width, height: rect.height });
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
    setLlmOutput("");
    setShowLlmOutput(false);
    setShowUser(true);
    setShowSolution(true);
    setShowAI(true);
    setSelectedAnomaly(null);
    setImageLoaded(false);
    setImageViewport({ width: 0, height: 0 });
    setLoading(false);
    setPhase("annotate");
  };

  const evaluate = async () => {
    if (!imageData) return;

    setLoading(true);
    setAiLoading(true);
    setAiError(null);
    setLlmOutput("");
    setShowLlmOutput(false);

    const result = await apiEvaluate(imageData.id);
    setAnomalies(result);
    setLoading(false);
    setPhase("result");

    apiAnalyzeWithAI(imageData.url, { returnRaw: true })
      .then((aiResult) => {
        setLlmOutput(aiResult.rawOutput ?? "");

        const regions = (aiResult.regions ?? []).map((item) => ({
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
        setLlmOutput("");
        setShowAI(false);
        setAiError("KI-Analyse war nicht verfügbar.");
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
    setLlmOutput("");
    setShowLlmOutput(false);
    setSelectedAnomaly(null);
    setShowUser(true);
    setShowSolution(true);
    setShowAI(true);
    setImageLoaded(false);
    setImageViewport({ width: 0, height: 0 });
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
          <div style={s.selectHero}>
            <div style={s.selectImagePanel}>
              <img src={foxFingerImage} alt="Fuchs mit Finger" style={s.selectImage} draggable={false} />
            </div>

            <div style={s.selectCopyPanel}>
              <p style={s.selectKicker}>Auf geht’s: Heute wird die KI auseinandergepflückt.</p>
              <h1 style={s.selectTitle}>Schwierigkeitsgrad wählen</h1>
              <p style={s.selectSub}>
                Wähle einen Schwierigkeitsgrad. Danach markierst du die Bereiche, in denen du
                Anomalien vermutest, und kannst anschließend die Lösung mit der KI vergleichen.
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
          </div>
        </div>
      )}

      {(phase === "annotate" || phase === "result") && imageData && (
        <main style={s.main}>
          {phase === "result" ? (
            <div style={s.resultLayout}>
              <div style={s.canvasColumn}>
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
                    style={{ ...s.canvas, cursor: "pointer" }}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                  />
                  <ScanOverlay
                    active={aiLoading}
                    width={imageViewport.width}
                    height={imageViewport.height}
                  />
                  {!imageLoaded && <div style={s.loader}>Bild wird geladen...</div>}
                </div>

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
                    label="Korrekte Lösung"
                    onClick={() => setShowSolution((value) => !value)}
                  />
                  <ToggleButton
                    active={showAI}
                    color="#8b5cf6"
                    dashType="dotted"
                    label={aiLoading ? "KI analysiert..." : "KI-Lösung"}
                    animatedBorder={aiLoading}
                    disabled={aiLoading}
                    onClick={() => setShowAI((value) => !value)}
                  />
                </div>
              </div>

              <aside style={s.resultSidebar}>
                {aiError && <p style={s.aiError}>{aiError}</p>}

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
                      Klicke auf eine sichtbare Region in der Ansicht für Details.
                    </p>
                  )}
                </div>

                <div style={s.llmPanel}>
                  <button
                    style={s.llmToggleBtn}
                    onClick={() => setShowLlmOutput((value) => !value)}
                    disabled={aiLoading && !llmOutput}
                  >
                    <span>{showLlmOutput ? "▼" : "▶"}</span>
                    <span>LLM Output anzeigen</span>
                    <span style={s.llmToggleState}>
                      {aiLoading ? "läuft..." : llmOutput ? "verfügbar" : "leer"}
                    </span>
                  </button>

                  {showLlmOutput && (
                    <pre style={s.llmOutputBox}>
                      {llmOutput || (aiLoading ? "Warte auf Antwort vom LLM..." : "Noch kein Output verfügbar.")}
                    </pre>
                  )}
                </div>
              </aside>
            </div>
          ) : (
            <div style={s.resultLayout}>
              <div style={s.canvasColumn}>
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
                    style={{
                      ...s.canvas,
                      cursor: PEN_CURSOR,
                    }}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                  />
                  <ScanOverlay
                    active={aiLoading}
                    width={imageViewport.width}
                    height={imageViewport.height}
                  />
                  {!imageLoaded && <div style={s.loader}>Bild wird geladen...</div>}
                </div>
              </div>

              <aside style={s.resultSidebar}>
                <div style={s.annotationHintBox}>
                  <strong style={s.annotationHintTitle}>So markierst du die Auffälligkeiten</strong>
                  <p style={s.annotationHintText}>
                    Markiere mit dem Stift im Bild die Bereiche, von denen du denkst, dass sie
                    nicht natürlich sind. Wenn du fertig bist, klicke auf den Button "Lösung
                    anzeigen".
                  </p>
                </div>
              </aside>
            </div>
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
                ✕ Alles löschen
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
                {loading ? "Auswerte..." : "Lösung anzeigen \u2192"}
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
    background: "#f6f8fb",
    color: "#111827",
    fontFamily: "'DM Mono', monospace",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 20px",
    borderBottom: "1px solid #d1d9e6",
    background: "#ffffff",
    flexShrink: 0,
  },
  logo: { display: "flex", alignItems: "center", gap: 10 },
  logoMark: { fontSize: 20, color: "#15803d" },
  logoText: { fontSize: 14, fontWeight: 700, letterSpacing: "0.08em" },
  headerRight: { display: "flex", alignItems: "center", gap: 10 },
  pill: {
    fontSize: 11,
    padding: "3px 8px",
    background: "#e0e7ff",
    border: "1px solid #a5b4fc",
    borderRadius: 4,
    color: "#1e3a8a",
    letterSpacing: "0.05em",
  },
  btnSmall: {
    fontSize: 12,
    padding: "5px 10px",
    background: "transparent",
    border: "1px solid #94a3b8",
    borderRadius: 4,
    color: "#1f2937",
    background: "#ffffff",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  selectScreen: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  selectHero: {
    width: "100%",
    maxWidth: 1120,
    display: "grid",
    gridTemplateColumns: "minmax(320px, 1fr) minmax(360px, 520px)",
    gap: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  selectImagePanel: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  selectImage: {
    display: "block",
    width: "100%",
    height: "auto",
    maxWidth: 560,
    maxHeight: "calc(100vh - 180px)",
    objectFit: "contain",
  },
  selectCopyPanel: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 22,
  },
  selectKicker: {
    margin: 0,
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    color: "#2563eb",
  },
  selectTitle: {
    fontSize: 22,
    fontWeight: 700,
    margin: 0,
    color: "#0f172a",
    letterSpacing: "0.04em",
  },
  selectSub: {
    fontSize: 13,
    color: "#334155",
    margin: 0,
    textAlign: "left",
    maxWidth: 500,
    lineHeight: 1.5,
  },
  diffGrid: { display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "flex-start" },
  diffCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    padding: "24px 32px",
    background: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: 10,
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "border-color 0.15s",
    minWidth: 140,
  },
  diffBadge: { fontSize: 13, fontWeight: 700, padding: "4px 14px", borderRadius: 20, letterSpacing: "0.05em" },
  diffDesc: { fontSize: 11, color: "#334155", textAlign: "center" },
  main: {
    flex: 1,
    minHeight: 0,
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "100%",
    boxSizing: "border-box",
    padding: "16px 16px 96px",
    gap: 10,
  },
  resultLayout: {
    width: "100%",
    maxWidth: 1240,
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  canvasColumn: {
    flex: "1 1 720px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
  },
  resultSidebar: {
    flex: "1 1 320px",
    minWidth: 280,
    width: "100%",
    maxWidth: 420,
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  canvasWrapper: {
    position: "relative",
    width: "100%",
    maxWidth: "100%",
    isolation: "isolate",
    willChange: "transform",
    lineHeight: 0,
    borderRadius: 6,
    overflow: "hidden",
    boxShadow: "0 0 0 1px #cbd5e1, 0 12px 30px rgba(15, 23, 42, 0.15)",
  },
  image: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "calc(100vh - 280px)",
    objectFit: "contain",
    pointerEvents: "none",
  },
  canvas: { position: "absolute", top: 0, left: 0, touchAction: "none" },
  scanOverlayRoot: {
    position: "absolute",
    inset: 0,
    zIndex: 15,
    overflow: "hidden",
    borderRadius: "inherit",
    pointerEvents: "none",
  },
  scanGrid: {
    position: "absolute",
    inset: 0,
    display: "grid",
  },
  scanTile: {
    transition: "box-shadow 0.15s ease, background 0.15s ease",
  },
  scanLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 2,
    background: "linear-gradient(90deg, transparent 0%, rgba(200,255,0,0.4) 50%, transparent 100%)",
    boxShadow: "0 0 10px rgba(200,255,0,0.2)",
  },
  scanStatus: {
    position: "absolute",
    bottom: 10,
    left: 12,
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 11,
    letterSpacing: "0.05em",
    fontWeight: 700,
    color: "rgba(200,255,0,0.86)",
    textTransform: "uppercase",
  },
  scanStatusDot: {
    display: "inline-block",
    transition: "opacity 0.1s linear",
  },
  loader: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255, 255, 255, 0.9)",
    color: "#334155",
    fontSize: 13,
  },
  toggleRow: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    justifyContent: "flex-start",
    width: "100%",
    maxWidth: "100%",
  },
  explanationBox: {
    width: "100%",
    maxWidth: "100%",
    background: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    padding: "12px 16px",
    minHeight: 72,
    boxSizing: "border-box",
    overflow: "visible",
    marginBottom: 12,
  },
  annotationHintBox: {
    width: "100%",
    maxWidth: "100%",
    background: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    padding: "16px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: 10,
    boxShadow: "0 6px 18px rgba(15, 23, 42, 0.06)",
  },
  annotationHintTitle: {
    fontSize: 14,
    color: "#0f172a",
  },
  annotationHintText: {
    margin: 0,
    fontSize: 13,
    color: "#334155",
    lineHeight: 1.6,
    textAlign: "left",
  },
  explanationContent: { display: "flex", flexDirection: "column", gap: 8, width: "100%", minWidth: 0 },
  explanationHeader: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
    width: "100%",
    minWidth: 0,
  },
  explanationTitle: {
    display: "block",
    width: "100%",
    fontSize: 14,
    color: "#0f172a",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  explanationText: {
    display: "block",
    width: "100%",
    fontSize: 13,
    color: "#1f2937",
    margin: 0,
    lineHeight: 1.6,
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    hyphens: "auto",
  },
  explanationHint: { fontSize: 12, color: "#475569", margin: 0, textAlign: "center", paddingTop: 10 },
  severityBadge: { fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 20 },
  artifactBadge: {
    fontSize: 11,
    fontWeight: 700,
    padding: "2px 8px",
    borderRadius: 4,
    marginRight: 8,
    maxWidth: "100%",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  sourceTag: {
    fontSize: 11,
    fontWeight: 700,
    maxWidth: "100%",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  aiError: { margin: 0, fontSize: 12, color: "#b45309", textAlign: "left" },
  llmPanel: {
    width: "100%",
    maxWidth: "100%",
    background: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    boxSizing: "border-box",
    overflow: "hidden",
  },
  llmToggleBtn: {
    width: "100%",
    border: "none",
    background: "#f8fafc",
    color: "#0f172a",
    fontFamily: "inherit",
    fontSize: 12,
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
    padding: "10px 12px",
    cursor: "pointer",
  },
  llmToggleState: {
    marginLeft: "auto",
    color: "#475569",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  llmOutputBox: {
    margin: 0,
    width: "100%",
    boxSizing: "border-box",
    padding: "12px",
    maxHeight: 240,
    overflow: "auto",
    background: "#0f172a",
    color: "#e2e8f0",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
    fontSize: 11,
    lineHeight: 1.45,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    borderTop: "1px solid #cbd5e1",
  },
  toolbar: {
    position: "fixed",
    left: "50%",
    transform: "translateX(-50%)",
    bottom: 10,
    width: "min(980px, calc(100vw - 20px))",
    boxSizing: "border-box",
    borderRadius: 10,
    zIndex: 50,
    background: "#ffffff",
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 20px",
    border: "1px solid #cbd5e1",
    flexShrink: 0,
    flexWrap: "wrap",
    boxShadow: "0 10px 30px rgba(15, 23, 42, 0.15)",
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
  btnGhost: { background: "#f8fafc", border: "1px solid #94a3b8", color: "#1f2937" },
  btnPrimary: { background: "#2563eb", color: "#ffffff" },
  regionCount: { fontSize: 12, color: "#334155" },
  scoreBox: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    fontSize: 13,
    color: "#0f172a",
    fontWeight: 700,
    background: "#f8fafc",
    border: "1px solid #cbd5e1",
    borderRadius: 6,
    padding: "6px 10px",
  },
};
