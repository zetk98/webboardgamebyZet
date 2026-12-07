import React, { useMemo, useState } from 'react';
import { EyeOff, Map as MapIcon, Maximize2, Minimize2 } from 'lucide-react';
import {
  axialToPixel,
  BoardGraph,
  computeCoordsHorizontalOffset,
  getRegularHexVertices,
  HexTile,
  PlacedBuilding,
  PlacedRoad,
  PLAYER_COLOR_HEX,
  RESOURCE_META,
  TerrainType,
} from '@zet/shared';

interface Minimap2DProps {
  tiles: HexTile[];
  graph: BoardGraph;
  hexRadius: number;
  roads: PlacedRoad[];
  buildings: PlacedBuilding[];
  rolledSum: number | null;
}

const FLAT_TERRAIN_COLOR: Record<TerrainType, string> = {
  wood: '#2E7D32',
  brick: '#D95D24',
  sheep: '#84CC16',
  wheat: '#FACC15',
  ore: '#7A869A',
  desert: '#C98828',
};

const MINIMAP_SIZES = [
  { key: 'sm', label: 'S', px: 148 },
  { key: 'md', label: 'M', px: 204 },
  { key: 'lg', label: 'L', px: 268 },
] as const;

export const Minimap2D: React.FC<Minimap2DProps> = ({
  tiles,
  graph,
  hexRadius,
  roads,
  buildings,
  rolledSum,
}) => {
  const [visible, setVisible] = useState(true);
  const [sizeIdx, setSizeIdx] = useState<number>(1);

  const qOffset = useMemo(
    () => computeCoordsHorizontalOffset(tiles.map((t) => t.coord)),
    [tiles],
  );

  const viewRadius = useMemo(() => {
    let maxDist = 175;
    for (const v of graph.vertices) {
      const d = Math.hypot(v.x, v.y);
      if (d > maxDist) maxDist = d;
    }
    return maxDist + hexRadius * 1.15;
  }, [graph.vertices, hexRadius]);

  const edgeById = useMemo(
    () => new Map(graph.edges.map((e) => [e.id, e])),
    [graph.edges],
  );
  const vertexById = useMemo(
    () => new Map(graph.vertices.map((v) => [v.id, v])),
    [graph.vertices],
  );

  if (!visible) {
    return (
      <div className="absolute right-3 bottom-39 z-20">
        <button
          onClick={() => setVisible(true)}
          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#2A3F66] bg-slate-950/88 px-3 py-1.5 text-[11px] font-black text-sky-300 shadow-xl backdrop-blur hover:border-amber-400"
        >
          <MapIcon className="h-3.5 w-3.5" /> Hiện Minimap
        </button>
      </div>
    );
  }

  const sizeCfg = MINIMAP_SIZES[sizeIdx] ?? MINIMAP_SIZES[1];

  return (
    <div
      style={{ width: `${sizeCfg.px}px` }}
      className="absolute right-3 bottom-39 z-20 overflow-hidden rounded-2xl border border-[#2A3F66]/90 bg-slate-950/88 shadow-2xl backdrop-blur-md transition-all duration-200"
    >
      {/* Thanh tiêu đề nhỏ gọn: Chỉnh kích thước & Ẩn */}
      <div className="flex items-center justify-between border-b border-[#2A3F66]/70 px-2.5 py-1">
        <span className="flex items-center gap-1 text-[10px] font-black tracking-wider text-sky-300 uppercase">
          <MapIcon className="h-3 w-3" /> Minimap
        </span>
        <div className="flex items-center gap-1">
          <button
            title="Thu nhỏ / Phóng to Minimap"
            onClick={() => setSizeIdx((prev) => (prev + 1) % MINIMAP_SIZES.length)}
            className="flex cursor-pointer items-center gap-0.5 rounded-md bg-[#162642] px-1.5 py-0.5 text-[9.5px] font-black text-amber-300 hover:bg-[#223962]"
          >
            {sizeIdx === 2 ? (
              <Minimize2 className="h-2.5 w-2.5" />
            ) : (
              <Maximize2 className="h-2.5 w-2.5" />
            )}
            {sizeCfg.label}
          </button>
          <button
            title="Ẩn Minimap"
            onClick={() => setVisible(false)}
            className="cursor-pointer rounded-md bg-[#162642] p-0.5 text-slate-300 hover:text-white"
          >
            <EyeOff className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Bản đồ 2D góc nhìn thẳng từ trên xuống (lục giác đều, chỉ hiển thị màu & hình khối) */}
      <div className="aspect-square w-full bg-[#082038] p-1">
        <svg
          viewBox={`${-viewRadius} ${-viewRadius} ${viewRadius * 2} ${viewRadius * 2}`}
          className="h-full w-full"
        >
          {/* 1. Cảng biển (2 cầu + chấm màu) */}
          {graph.harbors.map((h) => {
            const portColor =
              h.type === 'generic' ? '#FBBF24' : RESOURCE_META[h.type].accentHex;
            return (
              <g key={h.id}>
                <line
                  x1={h.v1.x}
                  y1={h.v1.y}
                  x2={h.dockCenter.x}
                  y2={h.dockCenter.y}
                  stroke="#92400E"
                  strokeWidth="4.5"
                />
                <line
                  x1={h.v2.x}
                  y1={h.v2.y}
                  x2={h.dockCenter.x}
                  y2={h.dockCenter.y}
                  stroke="#92400E"
                  strokeWidth="4.5"
                />
                <circle
                  cx={h.dockCenter.x}
                  cy={h.dockCenter.y}
                  r="11"
                  fill={portColor}
                  stroke="#0F172A"
                  strokeWidth="2.5"
                />
              </g>
            );
          })}

          {/* 2. Các ô lục giác đều nền màu phẳng */}
          {tiles.map((tile) => {
            const center = axialToPixel(tile.coord.q, tile.coord.r, hexRadius, qOffset);
            const pts = getRegularHexVertices(center.x, center.y, hexRadius - 1.2)
              .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(' ');
            const isRolled =
              rolledSum !== null &&
              rolledSum !== 7 &&
              tile.numberToken === rolledSum &&
              !tile.hasRobber;

            return (
              <g key={tile.id}>
                <polygon
                  points={pts}
                  fill={FLAT_TERRAIN_COLOR[tile.terrain]}
                  fillOpacity={tile.hasRobber ? 0.42 : 0.96}
                  stroke={isRolled ? '#FEF08A' : '#0B1629'}
                  strokeWidth={isRolled ? 5 : 2.2}
                />
                {tile.hasRobber ? (
                  <circle
                    cx={center.x}
                    cy={center.y}
                    r="11"
                    fill="#0F172A"
                    stroke="#EF4444"
                    strokeWidth="3"
                  />
                ) : (
                  tile.numberToken !== null && (
                    <text
                      x={center.x}
                      y={center.y + 1}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="17"
                      fontWeight="900"
                      fill={
                        tile.numberToken === 6 || tile.numberToken === 8
                          ? '#DC2626'
                          : '#0F172A'
                      }
                      stroke="#FFFFFF"
                      strokeWidth="3.2"
                      paintOrder="stroke"
                    >
                      {tile.numberToken}
                    </text>
                  )
                )}
              </g>
            );
          })}

          {/* 3. Đường theo màu người chơi */}
          {roads.map((r) => {
            const e = edgeById.get(r.edgeId);
            if (!e) return null;
            return (
              <line
                key={r.edgeId}
                x1={e.x1}
                y1={e.y1}
                x2={e.x2}
                y2={e.y2}
                stroke={PLAYER_COLOR_HEX[r.playerColor]}
                strokeWidth="8"
                strokeLinecap="round"
              />
            );
          })}

          {/* 4. Nhà (hình tròn) & Thành Phố (hình vuông viền vàng) */}
          {buildings.map((b) => {
            const v = vertexById.get(b.vertexId);
            if (!v) return null;
            const fill = PLAYER_COLOR_HEX[b.playerColor];
            if (b.kind === 'city') {
              return (
                <rect
                  key={b.vertexId}
                  x={v.x - 10}
                  y={v.y - 10}
                  width="20"
                  height="20"
                  rx="3"
                  fill={fill}
                  stroke="#FDE047"
                  strokeWidth="3.5"
                />
              );
            }
            return (
              <circle
                key={b.vertexId}
                cx={v.x}
                cy={v.y}
                r="8.5"
                fill={fill}
                stroke="#0F172A"
                strokeWidth="2.8"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};
