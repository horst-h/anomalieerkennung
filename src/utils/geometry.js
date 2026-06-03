export function denorm(nx, ny, rect) {
  return [nx * rect.width, ny * rect.height];
}

export function normalize(clientX, clientY, rect) {
  return [
    Number(((clientX - rect.left) / rect.width).toFixed(4)),
    Number(((clientY - rect.top) / rect.height).toFixed(4)),
  ];
}

export function bboxToPoints([x, y, w, h]) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

export function pointInPolygon(px, py, points, rect) {
  const pts = points.map(([nx, ny]) => denorm(nx, ny, rect));
  let inside = false;

  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }

  return inside;
}

export function centroid(points, rect) {
  const xs = points.map(([nx]) => nx * rect.width);
  const ys = points.map(([, ny]) => ny * rect.height);
  const x = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const y = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  return [x, y];
}

export function scoreSummary(userRegions, anomalies, aiRegions) {
  const fakeRect = { width: 1000, height: 1000, left: 0, top: 0 };

  const userHits = anomalies.filter((anomaly) => {
    const [cx, cy] = centroid(anomaly.points, fakeRect);
    return userRegions.some((region) => pointInPolygon(cx, cy, region.points, fakeRect));
  });

  const aiHits = anomalies.filter((anomaly) => {
    const [cx, cy] = centroid(anomaly.points, fakeRect);
    return aiRegions.some((region) => pointInPolygon(cx, cy, region.points, fakeRect));
  });

  return {
    total: anomalies.length,
    userFound: userHits.length,
    aiFound: aiHits.length,
  };
}
