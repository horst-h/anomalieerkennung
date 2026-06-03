import { useState, useRef, useEffect, useCallback } from "react";

// ─── Config ───────────────────────────────────────────────────────────────────
const API_BASE = "https://your-backend.com/api";
const IMAGE_ID = "demo-image-001";
const DEMO_IMAGE = "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=900&q=80";

// ─── Coordinate helpers ───────────────────────────────────────────────────────
function normalize(x, y, rect) {
  return [
    parseFloat(((x - rect.left) / rect.width).toFixed(4)),
    parseFloat(((y - rect.top) / rect.height).toFixed(4)),
  ];
}

function denorm(nx, ny, rect) {
  return [nx * rect.width, ny * rect.height];
}

// ─── API ──────────────────────────────────────────────────────────────────────
async function sendAnnotations(imageId, regions) {
  const res = await fetch(`${API_BASE}/annotations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId, regions }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ─── Painter ──────────────────────────────────────────────────────────────────
function drawAll(ctx, regions, currentStroke, canvasRect) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Finished regions
  regions.forEach((region, i) => {
    if (region.points.length < 2) return;
    ctx.beginPath();
    const [x0, y0] = denorm(...region.points[0], canvasRect);
    ctx.moveTo(x0, y0);
    region.points.slice(1).forEach(([nx, ny]) => {
      const [x, y] = denorm(nx, ny, canvasRect);
      ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = `hsla(${(i * 67) % 360}, 75%, 55%, 0.25)`;
    ctx.strokeStyle = `hsla(${(i * 67) % 360}, 75%, 45%, 0.9)`;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    // Region label
    if (region.points.length > 0) {
      const [lx, ly] = denorm(...region.points[0], canvasRect);
      ctx.fillStyle = `hsla(${(i * 67) % 360}, 75%, 30%, 1)`;
      ctx.font = "bold 11px 'DM Mono', monospace";
      ctx.fillText(`R${i + 1}`, lx + 4, ly + 14);
    }
  });

  // Current stroke
  if (currentStroke.length > 1) {
    ctx.beginPath();
    const [x0, y0] = denorm(...currentStroke[0], canvasRect);
    ctx.moveTo(x0, y0);
    currentStroke.slice(1).forEach(([nx, ny]) => {
      const [x, y] = denorm(nx, ny, canvasRect);
      ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AnnotationApp() {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const containerRef = useRef(null);
  const strokeRef = useRef([]); // mutable, no re-render during draw
  const [regions, setRegions] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | sending | success | error
  const [toast, setToast] = useState(null);
  const [imageLoaded, setImageLoaded] = useState(false);

  // Resize canvas to match image natural display size
  const syncCanvasSize = useCallback(() => {
    const img = imageRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const rect = img.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";
  }, []);

  useEffect(() => {
    window.addEventListener("resize", syncCanvasSize);
    return () => window.removeEventListener("resize", syncCanvasSize);
  }, [syncCanvasSize]);

  // Redraw whenever regions change
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !imageLoaded) return;
    const ctx = canvas.getContext("2d");
    const rect = img.getBoundingClientRect();
    drawAll(ctx, regions, strokeRef.current, rect);
  }, [regions, imageLoaded]);

  // ── Pointer events (works for mouse, touch, stylus) ──────────────────────
  const getPoint = (e) => {
    const img = imageRef.current;
    const rect = img.getBoundingClientRect();
    const clientX = e.clientX ?? e.touches?.[0]?.clientX;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY;
    return normalize(clientX, clientY, rect);
  };

  const onPointerDown = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    strokeRef.current = [getPoint(e)];
  };

  const onPointerMove = (e) => {
    e.preventDefault();
    if (e.buttons === 0 && e.type !== "touchmove") return;
    strokeRef.current.push(getPoint(e));
    // Draw live without state update (perf)
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    const rect = img.getBoundingClientRect();
    drawAll(ctx, regions, strokeRef.current, rect);
  };

  const onPointerUp = (e) => {
    e.preventDefault();
    const stroke = strokeRef.current;
    if (stroke.length >= 3) {
      setRegions((prev) => [...prev, { points: stroke }]);
    }
    strokeRef.current = [];
  };

  // ── Toolbar actions ───────────────────────────────────────────────────────
  const undo = () => setRegions((prev) => prev.slice(0, -1));
  const clear = () => setRegions([]);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const send = async () => {
    if (regions.length === 0) return;
    setStatus("sending");
    try {
      await sendAnnotations(IMAGE_ID, regions);
      setRegions([]);
      setStatus("idle");
      showToast(`${regions.length} Region(en) gesendet.`, "success");
    } catch (err) {
      setStatus("error");
      showToast(`Fehler: ${err.message}`, "error");
      setTimeout(() => setStatus("idle"), 2000);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div style={styles.root}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoMark}>▣</span>
          <span style={styles.logoText}>Annotate</span>
        </div>
        <div style={styles.meta}>
          <span style={styles.pill}>{IMAGE_ID}</span>
          <span style={styles.regionCount}>
            {regions.length} Region{regions.length !== 1 ? "en" : ""}
          </span>
        </div>
      </header>

      {/* Canvas area */}
      <main style={styles.main} ref={containerRef}>
        <div style={styles.canvasWrapper}>
          <img
            ref={imageRef}
            src={DEMO_IMAGE}
            alt="Zu annotierendes Bild"
            style={styles.image}
            draggable={false}
            onLoad={() => {
              syncCanvasSize();
              setImageLoaded(true);
            }}
          />
          <canvas
            ref={canvasRef}
            style={styles.canvas}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {!imageLoaded && (
            <div style={styles.loader}>Bild wird geladen…</div>
          )}
        </div>

        {/* Hint */}
        <p style={styles.hint}>
          Mit Finger, Maus oder Stift Bereiche umfahren → Region wird automatisch geschlossen
        </p>
      </main>

      {/* Toolbar */}
      <footer style={styles.toolbar}>
        <button
          style={{ ...styles.btn, ...styles.btnGhost }}
          disabled={regions.length === 0}
          onClick={undo}
          title="Letzte Region rückgängig"
        >
          ↩ Undo
        </button>
        <button
          style={{ ...styles.btn, ...styles.btnGhost }}
          disabled={regions.length === 0}
          onClick={clear}
          title="Alle Regionen löschen"
        >
          ✕ Clear
        </button>
        <div style={{ flex: 1 }} />
        <button
          style={{
            ...styles.btn,
            ...styles.btnPrimary,
            opacity: regions.length === 0 || status === "sending" ? 0.5 : 1,
          }}
          disabled={regions.length === 0 || status === "sending"}
          onClick={send}
        >
          {status === "sending" ? "Sende…" : "Senden →"}
        </button>
      </footer>

      {/* Toast */}
      {toast && (
        <div
          style={{
            ...styles.toast,
            background: toast.type === "success" ? "#22c55e" : "#ef4444",
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#0f0f0f",
    color: "#e8e8e4",
    fontFamily: "'DM Mono', 'Courier New', monospace",
    userSelect: "none",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 20px",
    borderBottom: "1px solid #2a2a2a",
    flexShrink: 0,
  },
  logo: { display: "flex", alignItems: "center", gap: 10 },
  logoMark: { fontSize: 22, color: "#e8ff47", lineHeight: 1 },
  logoText: { fontSize: 15, fontWeight: 700, letterSpacing: "0.08em", color: "#e8e8e4" },
  meta: { display: "flex", alignItems: "center", gap: 12 },
  pill: {
    fontSize: 11,
    padding: "3px 8px",
    background: "#1e1e1e",
    border: "1px solid #333",
    borderRadius: 4,
    color: "#888",
    letterSpacing: "0.05em",
  },
  regionCount: { fontSize: 12, color: "#888" },
  main: {
    flex: 1,
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
    gap: 12,
  },
  canvasWrapper: {
    position: "relative",
    maxWidth: "100%",
    boxShadow: "0 0 0 1px #2a2a2a, 0 8px 40px rgba(0,0,0,0.6)",
    borderRadius: 6,
    overflow: "hidden",
    cursor: "crosshair",
    lineHeight: 0,
  },
  image: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "calc(100vh - 180px)",
    objectFit: "contain",
    pointerEvents: "none",
  },
  canvas: {
    position: "absolute",
    top: 0,
    left: 0,
    touchAction: "none",
  },
  loader: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#1a1a1a",
    color: "#555",
    fontSize: 13,
  },
  hint: {
    fontSize: 11,
    color: "#444",
    textAlign: "center",
    margin: 0,
    letterSpacing: "0.03em",
  },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "12px 20px",
    borderTop: "1px solid #2a2a2a",
    flexShrink: 0,
  },
  btn: {
    padding: "8px 16px",
    borderRadius: 5,
    fontSize: 13,
    fontFamily: "inherit",
    fontWeight: 600,
    cursor: "pointer",
    border: "none",
    letterSpacing: "0.04em",
    transition: "opacity 0.15s",
  },
  btnGhost: {
    background: "transparent",
    border: "1px solid #333",
    color: "#888",
  },
  btnPrimary: {
    background: "#e8ff47",
    color: "#0f0f0f",
  },
  toast: {
    position: "fixed",
    bottom: 80,
    left: "50%",
    transform: "translateX(-50%)",
    padding: "10px 20px",
    borderRadius: 6,
    fontSize: 13,
    fontFamily: "inherit",
    fontWeight: 600,
    color: "#fff",
    pointerEvents: "none",
    zIndex: 999,
  },
};
