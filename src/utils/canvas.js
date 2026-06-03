import { denorm } from "./geometry";

export function drawPolygon(ctx, rect, points, config) {
  const { fill, stroke, lineWidth, lineDash } = config;
  if (!Array.isArray(points) || points.length < 2) return;

  ctx.beginPath();
  const [x0, y0] = denorm(points[0][0], points[0][1], rect);
  ctx.moveTo(x0, y0);

  points.slice(1).forEach(([nx, ny]) => {
    const [x, y] = denorm(nx, ny, rect);
    ctx.lineTo(x, y);
  });

  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(lineDash);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawCanvas(
  ctx,
  rect,
  userRegions,
  currentStroke,
  anomalies,
  selectedId,
  aiRegions,
  showUser,
  showSolution,
  showAI,
) {
  ctx.clearRect(0, 0, rect.width, rect.height);

  if (showUser) {
    userRegions.forEach((region, index) => {
      drawPolygon(ctx, rect, region.points, {
        fill: "#3b82f633",
        stroke: "#3b82f6",
        lineWidth: 2,
        lineDash: [],
      });

      const [lx, ly] = denorm(region.points[0][0], region.points[0][1], rect);
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "#3b82f6";
      ctx.fillText(`M${index + 1}`, lx + 4, ly + 14);
    });
  }

  if (currentStroke.length > 1) {
    ctx.beginPath();
    const [x0, y0] = denorm(currentStroke[0][0], currentStroke[0][1], rect);
    ctx.moveTo(x0, y0);
    currentStroke.slice(1).forEach(([nx, ny]) => {
      const [x, y] = denorm(nx, ny, rect);
      ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#ef4444cc";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (showSolution) {
    anomalies.forEach((anomaly) => {
      const isSelected = anomaly.id === selectedId;
      drawPolygon(ctx, rect, anomaly.points, {
        fill: isSelected ? "#f59e0b44" : "#f59e0b22",
        stroke: "#f59e0b",
        lineWidth: isSelected ? 3 : 2,
        lineDash: [8, 4],
      });

      const [lx, ly] = denorm(anomaly.points[0][0], anomaly.points[0][1], rect);
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "#f59e0b";
      ctx.fillText(anomaly.label, lx + 4, ly + 14);
    });
  }

  if (showAI) {
    aiRegions.forEach((region) => {
      const isSelected = region.id === selectedId;
      drawPolygon(ctx, rect, region.points, {
        fill: isSelected ? "#8b5cf644" : "#8b5cf622",
        stroke: "#8b5cf6",
        lineWidth: isSelected ? 3 : 2,
        lineDash: [2, 4],
      });

      const [lx, ly] = denorm(region.points[0][0], region.points[0][1], rect);
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "#8b5cf6";
      ctx.fillText(region.label, lx + 4, ly + 14);
    });
  }
}
