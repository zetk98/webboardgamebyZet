import type {
  AxialCoord,
  BoardEdge,
  BoardGraph,
  BoardVertex,
  CustomHarborPlacement,
  HarborPiece,
  HarborType,
  HexTile,
  Point2D,
} from './types.ts';

export function axialToPixel(
  q: number,
  r: number,
  radius: number,
  qCenterOffset = 0,
): Point2D {
  return {
    x: radius * Math.sqrt(3) * (q + r / 2 - qCenterOffset),
    y: radius * 1.5 * r,
  };
}

export function getRegularHexVertices(cx: number, cy: number, radius: number): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = ((60 * i - 30) * Math.PI) / 180;
    pts.push({
      x: cx + radius * Math.cos(angleRad),
      y: cy + radius * Math.sin(angleRad),
    });
  }
  return pts;
}

export function generateRegularHexIslandCoords(sideLength: number): AxialCoord[] {
  return generateHexGridByEdgeLengths(sideLength, sideLength);
}

/**
 * Sinh lưới lục giác linh hoạt theo độ dài cạnh A (cạnh ngang đỉnh) và cạnh B (cạnh chéo hông):
 * - Nếu edgeA === edgeB === N: Lục giác đều 6 cạnh bằng nhau (Cạnh 2 = 7 ô, Cạnh 3 = 19 ô, Cạnh 4 = 37 ô, Cạnh 5 = 61 ô)
 * - Nếu edgeA !== edgeB (VD: 3 x 4 = 30 ô bản mở rộng, 4 x 3, 3 x 5...): Đảo lục giác mở rộng cân đối!
 */
export function generateHexGridByEdgeLengths(edgeA: number, edgeB: number): AxialCoord[] {
  const rMax = Math.max(1, edgeB - 1);
  const coords: AxialCoord[] = [];

  for (let r = -rMax; r <= rMax; r++) {
    // Số ô trên hàng r giảm đi |r| so với hàng trung tâm (hàng r=0 có độ rộng = edgeA + rMax)
    const rowWidth = edgeA + rMax - Math.abs(r);
    if (rowWidth <= 0) continue;
    const qStart = -Math.floor((rowWidth - 1 + r) / 2);
    for (let i = 0; i < rowWidth; i++) {
      coords.push({ q: qStart + i, r });
    }
  }

  return coords;
}

/**
 * Tính độ lệch tâm ngang trung bình của danh sách ô để căn bản đồ luôn nằm chính giữa (0, 0)
 */
export function computeCoordsHorizontalOffset(coords: AxialCoord[]): number {
  if (coords.length === 0) return 0;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const c of coords) {
    const xUnit = c.q + c.r / 2;
    if (xUnit < minX) minX = xUnit;
    if (xUnit > maxX) maxX = xUnit;
  }
  return (minX + maxX) / 2;
}

export function makeCoastalEdgeKey(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hexRadius = 54,
): string {
  const scale = hexRadius || 54;
  const mx = Math.round((((x1 + x2) / 2 / scale) * 100)) / 100;
  const my = Math.round((((y1 + y2) / 2 / scale) * 100)) / 100;
  return `coast_${mx}_${my}`;
}

export function buildBoardGraph(
  tiles: HexTile[],
  hexRadius: number,
  harborTypes: HarborType[],
  customHarbors?: CustomHarborPlacement[],
): BoardGraph {
  const vertices: BoardVertex[] = [];
  const edgeMap = new Map<string, BoardEdge>();
  const qOffset = computeCoordsHorizontalOffset(tiles.map((t) => t.coord));

  const findOrCreateVertex = (pt: Point2D, tileId: string): BoardVertex => {
    for (const v of vertices) {
      if (Math.hypot(v.x - pt.x, v.y - pt.y) < 2.5) {
        if (!v.adjacentHexIds.includes(tileId)) {
          v.adjacentHexIds.push(tileId);
        }
        return v;
      }
    }
    const created: BoardVertex = {
      id: `v_${vertices.length}`,
      x: Number(pt.x.toFixed(2)),
      y: Number(pt.y.toFixed(2)),
      adjacentHexIds: [tileId],
    };
    vertices.push(created);
    return created;
  };

  for (const tile of tiles) {
    const center = axialToPixel(tile.coord.q, tile.coord.r, hexRadius, qOffset);
    const corners = getRegularHexVertices(center.x, center.y, hexRadius);
    const cornerVerts = corners.map((pt) => findOrCreateVertex(pt, tile.id));

    for (let i = 0; i < 6; i++) {
      const vA = cornerVerts[i];
      const vB = cornerVerts[(i + 1) % 6];
      const edgeKey = vA.id < vB.id ? `${vA.id}__${vB.id}` : `${vB.id}__${vA.id}`;
      let edge = edgeMap.get(edgeKey);
      if (!edge) {
        edge = {
          id: `e_${edgeMap.size}`,
          v1Id: vA.id,
          v2Id: vB.id,
          x1: vA.x,
          y1: vA.y,
          x2: vB.x,
          y2: vB.y,
          adjacentHexIds: [tile.id],
        };
        edgeMap.set(edgeKey, edge);
      } else if (!edge.adjacentHexIds.includes(tile.id)) {
        edge.adjacentHexIds.push(tile.id);
      }
    }
  }

  const edges = Array.from(edgeMap.values());

  const vertexNeighbors: Record<string, string[]> = {};
  const vertexEdges: Record<string, string[]> = {};
  for (const v of vertices) {
    vertexNeighbors[v.id] = [];
    vertexEdges[v.id] = [];
  }
  for (const e of edges) {
    if (!vertexNeighbors[e.v1Id].includes(e.v2Id)) vertexNeighbors[e.v1Id].push(e.v2Id);
    if (!vertexNeighbors[e.v2Id].includes(e.v1Id)) vertexNeighbors[e.v2Id].push(e.v1Id);
    if (!vertexEdges[e.v1Id].includes(e.id)) vertexEdges[e.v1Id].push(e.id);
    if (!vertexEdges[e.v2Id].includes(e.id)) vertexEdges[e.v2Id].push(e.id);
  }

  const tileById = new Map(tiles.map((t) => [t.id, t]));
  const coastalEdges = edges
    .filter((e) => e.adjacentHexIds.length === 1)
    .map((e) => {
      const mx = (e.x1 + e.x2) / 2;
      const my = (e.y1 + e.y2) / 2;
      const angle = Math.atan2(my, mx);
      const coastalKey = makeCoastalEdgeKey(e.x1, e.y1, e.x2, e.y2, hexRadius);
      return { edge: e, mx, my, angle, coastalKey };
    })
    .sort((a, b) => a.angle - b.angle);

  const harbors: HarborPiece[] = [];
  const dockDist = hexRadius * 0.76;

  if (customHarbors && customHarbors.length > 0) {
    const customMap = new Map(customHarbors.map((ch) => [ch.coastalEdgeKey, ch.type]));
    coastalEdges.forEach((item, idx) => {
      const hType = customMap.get(item.coastalKey);
      if (!hType) return;
      const ownerTile = tileById.get(item.edge.adjacentHexIds[0])!;
      const hexCenter = axialToPixel(ownerTile.coord.q, ownerTile.coord.r, hexRadius, qOffset);
      const dx = item.mx - hexCenter.x;
      const dy = item.my - hexCenter.y;
      const len = Math.hypot(dx, dy) || 1;

      harbors.push({
        id: `harbor_${idx}`,
        type: hType,
        ratio: hType === 'generic' ? '3:1' : '2:1',
        edgeId: item.edge.id,
        v1Id: item.edge.v1Id,
        v2Id: item.edge.v2Id,
        v1: { x: item.edge.x1, y: item.edge.y1 },
        v2: { x: item.edge.x2, y: item.edge.y2 },
        dockCenter: {
          x: Number((item.mx + (dx / len) * dockDist).toFixed(2)),
          y: Number((item.my + (dy / len) * dockDist).toFixed(2)),
        },
      });
    });
  } else if (coastalEdges.length > 0 && harborTypes.length > 0) {
    const harborCount = Math.min(harborTypes.length, coastalEdges.length);
    for (let i = 0; i < harborCount; i++) {
      const idx = Math.floor((i * coastalEdges.length) / harborCount);
      const item = coastalEdges[idx];
      if (!item) continue;

      const ownerTile = tileById.get(item.edge.adjacentHexIds[0])!;
      const hexCenter = axialToPixel(ownerTile.coord.q, ownerTile.coord.r, hexRadius, qOffset);
      const dx = item.mx - hexCenter.x;
      const dy = item.my - hexCenter.y;
      const len = Math.hypot(dx, dy) || 1;
      const hType = harborTypes[i];

      harbors.push({
        id: `harbor_${i}`,
        type: hType,
        ratio: hType === 'generic' ? '3:1' : '2:1',
        edgeId: item.edge.id,
        v1Id: item.edge.v1Id,
        v2Id: item.edge.v2Id,
        v1: { x: item.edge.x1, y: item.edge.y1 },
        v2: { x: item.edge.x2, y: item.edge.y2 },
        dockCenter: {
          x: Number((item.mx + (dx / len) * dockDist).toFixed(2)),
          y: Number((item.my + (dy / len) * dockDist).toFixed(2)),
        },
      });
    }
  }

  return { vertices, edges, harbors, vertexNeighbors, vertexEdges };
}
