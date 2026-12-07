import React, { useMemo, useRef, useState } from 'react';
import {
  axialToPixel,
  BoardGraph,
  computeCoordsHorizontalOffset,
  getRegularHexVertices,
  HexTile,
  PlacedBuilding,
  PlacedRoad,
  PLAYER_COLOR_HEX,
  PlayerColor,
  RESOURCE_META,
  ResourceType,
  TerrainType,
} from '@zet/shared';
import {
  CityPiece3D,
  HarborPort3D,
  RoadPiece3D,
  RobberPiece3D,
  SettlementPiece3D,
} from '../../components/common/BoardPieces3D';
import { TERRAIN_3D_IMAGE } from '../../components/common/ResourceCard3D';
import { TerrainIllustration } from '../../components/common/TerrainArt';

export type BoardActionMode = 'none' | 'road' | 'settlement' | 'city' | 'robber';

interface BasicBoard3DProps {
  tiles: HexTile[];
  graph: BoardGraph;
  hexRadius: number;
  rolledSum: number | null;
  harvestHighlightActive: boolean;
  latestActionSeq: number;
  robberActionSeq: number;
  showEmptyFrameOnly: boolean;
  actionMode: BoardActionMode;
  activePlayerId: string;
  activePlayerColor: PlayerColor;
  roads: PlacedRoad[];
  buildings: PlacedBuilding[];
  legalRoadEdgeIds: string[];
  legalSettlementVertexIds: string[];
  legalCityVertexIds: string[];
  ownedHarborIds: string[];
  allowSameTeamAdjacent?: boolean;
  statusBannerText?: string | null;
  onSelectTile?: (tile: HexTile) => void;
  onPlaceRoad?: (edgeId: string) => void;
  onPlaceSettlement?: (vertexId: string) => void;
  onUpgradeCity?: (vertexId: string) => void;
  onMoveRobber?: (tileId: string) => void;
}

const TERRAIN_BASE_STYLE: Record<
  TerrainType,
  { id: string; c1: string; c2: string; wallHex: string }
> = {
  wood: { id: 'grad_wood', c1: '#237A54', c2: '#134630', wallHex: '#3B2818' },
  brick: { id: 'grad_brick', c1: '#C8522E', c2: '#842E14', wallHex: '#592313' },
  sheep: { id: 'grad_sheep', c1: '#64BE77', c2: '#357E48', wallHex: '#3E301E' },
  wheat: { id: 'grad_wheat', c1: '#EAB333', c2: '#A96F12', wallHex: '#5C3A16' },
  ore: { id: 'grad_ore', c1: '#64748B', c2: '#334155', wallHex: '#283244' },
  desert: { id: 'grad_desert', c1: '#E2C28E', c2: '#B58B52', wallHex: '#6B4C2B' },
};

function getProbabilityPips(num: number): number {
  const map: Record<number, number> = {
    2: 1,
    12: 1,
    3: 2,
    11: 2,
    4: 3,
    10: 3,
    5: 4,
    9: 4,
    6: 5,
    8: 5,
  };
  return map[num] ?? 0;
}

export const BasicBoard3D: React.FC<BasicBoard3DProps> = ({
  tiles,
  graph,
  hexRadius,
  rolledSum,
  harvestHighlightActive,
  latestActionSeq,
  robberActionSeq,
  showEmptyFrameOnly,
  actionMode,
  activePlayerId,
  activePlayerColor,
  roads,
  buildings,
  legalRoadEdgeIds,
  legalSettlementVertexIds,
  legalCityVertexIds,
  ownedHarborIds,
  allowSameTeamAdjacent = true,
  statusBannerText,
  onSelectTile,
  onPlaceRoad,
  onPlaceSettlement,
  onUpgradeCity,
  onMoveRobber,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredVertexId, setHoveredVertexId] = useState<string | null>(null);

  const [zoom, setZoom] = useState<number>(1.02);
  const [tiltDeg, setTiltDeg] = useState<number>(24);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: -24 });

  const dragRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: -24,
  });

  const { vertices, edges, harbors, vertexNeighbors } = graph;

  const roadByEdge = useMemo(() => {
    const m = new Map<string, PlacedRoad>();
    roads.forEach((r) => m.set(r.edgeId, r));
    return m;
  }, [roads]);

  const buildingByVertex = useMemo(() => {
    const m = new Map<string, PlacedBuilding>();
    buildings.forEach((b) => m.set(b.vertexId, b));
    return m;
  }, [buildings]);

  const legalRoadSet = useMemo(() => new Set(legalRoadEdgeIds), [legalRoadEdgeIds]);
  const legalSettlementSet = useMemo(
    () => new Set(legalSettlementVertexIds),
    [legalSettlementVertexIds],
  );
  const legalCitySet = useMemo(() => new Set(legalCityVertexIds), [legalCityVertexIds]);
  const ownedHarborSet = useMemo(() => new Set(ownedHarborIds), [ownedHarborIds]);

  // Luật Khoảng Cách: Tùy theo cấu hình Luật của Admin (mặc định chỉ chặn sát nhà ĐỐI THỦ, nhà cùng đội được xây!)
  const distanceBlockedSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of buildings) {
      if (allowSameTeamAdjacent && b.playerId === activePlayerId) continue;
      const neighbors = vertexNeighbors[b.vertexId] ?? [];
      for (const nId of neighbors) {
        if (!buildingByVertex.has(nId)) s.add(nId);
      }
    }
    return s;
  }, [buildings, activePlayerId, allowSameTeamAdjacent, vertexNeighbors, buildingByVertex]);

  const qOffset = useMemo(
    () => computeCoordsHorizontalOffset(tiles.map((t) => t.coord)),
    [tiles],
  );

  // Tự động co giãn khung biển gỗ 3D vừa vặn với mọi kích thước cạnh Map (Cạnh 2, 3, 4, 5...)
  const { seaOuterR, seaInnerR, viewRadius } = useMemo(() => {
    let maxDist = 180;
    for (const v of vertices) {
      const d = Math.hypot(v.x, v.y);
      if (d > maxDist) maxDist = d;
    }
    const inner = Math.max(260, Math.round(maxDist + hexRadius * 1.15));
    const outer = inner + 22;
    return { seaOuterR: outer, seaInnerR: inner, viewRadius: outer + 42 };
  }, [vertices, hexRadius]);

  const unitClipVertices = useMemo(
    () => getRegularHexVertices(0, 0, hexRadius - 2.2),
    [hexRadius],
  );
  const unitClipPoints = useMemo(
    () => unitClipVertices.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '),
    [unitClipVertices],
  );

  const seaOuterPoints = Array.from({ length: 6 })
    .map((_, i) => {
      const a = (60 * i * Math.PI) / 180;
      return `${(seaOuterR * Math.cos(a)).toFixed(1)},${(seaOuterR * Math.sin(a)).toFixed(1)}`;
    })
    .join(' ');

  const seaBaseExtrudePoints = Array.from({ length: 6 })
    .map((_, i) => {
      const a = (60 * i * Math.PI) / 180;
      return `${(seaOuterR * Math.cos(a)).toFixed(1)},${(seaOuterR * Math.sin(a) + 15).toFixed(1)}`;
    })
    .join(' ');

  const seaInnerPoints = Array.from({ length: 6 })
    .map((_, i) => {
      const a = (60 * i * Math.PI) / 180;
      return `${(seaInnerR * Math.cos(a)).toFixed(1)},${(seaInnerR * Math.sin(a)).toFixed(1)}`;
    })
    .join(' ');

  // Các ô đang nổi cao 3D thu hoạch được đẩy lên vẽ sau để nổi bật đè trên các ô thường
  const depthSortedTiles = useMemo(() => {
    return [...tiles].sort((a, b) => {
      const aHit =
        harvestHighlightActive &&
        rolledSum !== null &&
        rolledSum !== 7 &&
        a.numberToken === rolledSum &&
        !a.hasRobber
          ? 1
          : 0;
      const bHit =
        harvestHighlightActive &&
        rolledSum !== null &&
        rolledSum !== 7 &&
        b.numberToken === rolledSum &&
        !b.hasRobber
          ? 1
          : 0;
      if (aHit !== bHit) return aHit - bHit;
      return a.coord.r - b.coord.r || a.coord.q - b.coord.q;
    });
  }, [tiles, harvestHighlightActive, rolledSum]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.09 : -0.09;
    setZoom((z) => Math.min(2.25, Math.max(0.62, Number((z + delta).toFixed(2)))));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    dragRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    if (dragRef.current.moved) {
      setPan({
        x: Math.max(-380, Math.min(380, dragRef.current.originX + dx)),
        y: Math.max(-300, Math.min(270, dragRef.current.originY + dy)),
      });
    }
  };

  const handleMouseUpOrLeave = () => {
    dragRef.current.dragging = false;
  };

  const resetCamera = () => {
    setZoom(1.02);
    setTiltDeg(24);
    setPan({ x: 0, y: -24 });
  };

  return (
    <div
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUpOrLeave}
      onMouseLeave={handleMouseUpOrLeave}
      className="relative flex h-full w-full cursor-grab items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_42%,#174673_0%,#0A2038_58%,#040D1A_100%)] active:cursor-grabbing"
    >
      <div style={{ perspective: '1350px' }} className="flex h-full w-full items-center justify-center">
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0px) scale(${zoom}) rotateX(${tiltDeg}deg)`,
            transformStyle: 'preserve-3d',
            transition: dragRef.current.dragging
              ? 'none'
              : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="flex items-center justify-center"
        >
          <svg
            viewBox={`${-viewRadius} ${-viewRadius + 10} ${viewRadius * 2} ${viewRadius * 2 + 10}`}
            preserveAspectRatio="xMidYMid meet"
            className="h-[min(83vh,780px)] w-[min(88vw,800px)] select-none drop-shadow-[0_32px_42px_rgba(0,0,0,0.85)]"
          >
            <defs>
              {Object.values(TERRAIN_BASE_STYLE).map((g) => (
                <linearGradient key={g.id} id={g.id} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={g.c1} />
                  <stop offset="100%" stopColor={g.c2} />
                </linearGradient>
              ))}

              <clipPath id="basicHexDioramaClip">
                <polygon points={unitClipPoints} />
              </clipPath>

              <linearGradient id="hex3dRimLight" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.9" />
                <stop offset="45%" stopColor="#E6C796" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#78350F" stopOpacity="0.95" />
              </linearGradient>

              <radialGradient id="oceanInnerGlow" cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#2677B5" stopOpacity="0.82" />
                <stop offset="72%" stopColor="#0F3960" stopOpacity="0.94" />
                <stop offset="100%" stopColor="#082038" stopOpacity="0.98" />
              </radialGradient>

              <filter id="boardPieceShadow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="3.5" stdDeviation="2.4" floodOpacity="0.68" />
              </filter>
            </defs>

            {/* 1. KHUNG BÀN GỖ ĐẠI DƯƠNG LỤC GIÁC ĐỀU DÀY 3D */}
            <polygon
              points={seaBaseExtrudePoints}
              fill="#3B1806"
              stroke="#1E0B02"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <polygon
              points={seaOuterPoints}
              fill="#8B4513"
              stroke="#FBBF24"
              strokeOpacity="0.82"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <polygon
              points={seaInnerPoints}
              fill="url(#oceanInnerGlow)"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />

            {Array.from({ length: 6 }).map((_, i) => {
              const a = (60 * i * Math.PI) / 180;
              return (
                <line
                  key={i}
                  x1={seaInnerR * Math.cos(a)}
                  y1={seaInnerR * Math.sin(a)}
                  x2={seaOuterR * Math.cos(a)}
                  y2={seaOuterR * Math.sin(a)}
                  stroke="#FDE68A"
                  strokeOpacity="0.45"
                  strokeWidth="2.5"
                />
              );
            })}

            {/* 2. 9 CẢNG THƯƠNG THUYỀN 3D DỄ NHÌN */}
            <g id="harbors-layer">
              {harbors.map((h) => (
                <HarborPort3D
                  key={h.id}
                  harbor={h}
                  isOwnedByMe={ownedHarborSet.has(h.id)}
                  isVertexHovered={hoveredVertexId === h.v1Id || hoveredVertexId === h.v2Id}
                />
              ))}
            </g>

            {/* 3. 19 KHỐI ĐẢO LỤC GIÁC ĐỀU CẠNH 3 (CÓ HIỆU ỨNG NỔI 3D LÊN TRƯỚC KHI ĐỔ TRÚNG SỐ!) */}
            <g id="hex-tiles-layer">
              {depthSortedTiles.map((tile, idx) => {
                const center = axialToPixel(tile.coord.q, tile.coord.r, hexRadius, qOffset);
                const outerPts = getRegularHexVertices(0, 0, hexRadius - 0.8)
                  .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                  .join(' ');
                const extrudeWallPts = getRegularHexVertices(0, 8, hexRadius - 0.8)
                  .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                  .join(' ');
                const deepCliffPts = getRegularHexVertices(0, 16, hexRadius - 1.5)
                  .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                  .join(' ');
                const seaFoamPts = getRegularHexVertices(0, 10.5, hexRadius + 1.5)
                  .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                  .join(' ');

                if (showEmptyFrameOnly) {
                  return (
                    <g key={tile.id} transform={`translate(${center.x}, ${center.y})`}>
                      <polygon
                        points={outerPts}
                        fill="#0B2239"
                        fillOpacity="0.72"
                        stroke="#38BDF8"
                        strokeOpacity="0.45"
                        strokeWidth="1.8"
                        strokeDasharray="5 4"
                      />
                      <text
                        x="0"
                        y="0"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#7DD3FC"
                      >
                        Ô #{idx + 1}
                      </text>
                    </g>
                  );
                }

                const baseStyle = TERRAIN_BASE_STYLE[tile.terrain];
                const isRolled =
                  rolledSum !== null &&
                  rolledSum !== 7 &&
                  tile.numberToken === rolledSum &&
                  !tile.hasRobber;
                const isElevatingNow = isRolled && harvestHighlightActive;
                const isSelected = selectedTileId === tile.id;
                const isRedNumber = tile.numberToken === 6 || tile.numberToken === 8;
                const pips = tile.numberToken ? getProbabilityPips(tile.numberToken) : 0;
                const canDropRobberHere = actionMode === 'robber' && !tile.hasRobber;

                const tokenY = hexRadius * 0.37;
                const tokenR = hexRadius * 0.285;

                return (
                  <g
                    key={tile.id}
                    transform={`translate(${center.x}, ${center.y})`}
                    className="cursor-pointer"
                    onClick={() => {
                      if (dragRef.current.moved) return;
                      if (canDropRobberHere && onMoveRobber) {
                        onMoveRobber(tile.id);
                      } else {
                        setSelectedTileId(tile.id);
                        onSelectTile?.(tile);
                      }
                    }}
                  >
                    <polygon points={seaFoamPts} fill="#020813" fillOpacity="0.65" />

                    {/* Khối đảo con thực hiện hiệu ứng NỔI BỔNG 3D khi trúng số xúc xắc! */}
                    <g
                      style={
                        isElevatingNow
                          ? {
                              animation:
                                'hexHarvestElevate 1550ms cubic-bezier(0.22, 1, 0.36, 1) both',
                            }
                          : undefined
                      }
                    >
                      {isElevatingNow && (
                        <polygon
                          points={deepCliffPts}
                          fill="#92400E"
                          stroke="#F59E0B"
                          strokeWidth="2"
                        />
                      )}

                      <polygon
                        points={extrudeWallPts}
                        fill={isElevatingNow ? '#B45309' : baseStyle.wallHex}
                        stroke="#1B0F06"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />

                      <polygon
                        points={outerPts}
                        fill={`url(#${baseStyle.id})`}
                        strokeLinejoin="round"
                      />

                      <g clipPath="url(#basicHexDioramaClip)">
                        <TerrainIllustration terrain={tile.terrain} />
                        <image
                          href={TERRAIN_3D_IMAGE[tile.terrain]}
                          x={-hexRadius * 1.04}
                          y={-hexRadius * 1.04}
                          width={hexRadius * 2.08}
                          height={hexRadius * 2.08}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      </g>

                      <polygon
                        points={outerPts}
                        fill="none"
                        stroke={
                          isElevatingNow
                            ? '#FEF08A'
                            : isRolled
                              ? '#FDE047'
                              : canDropRobberHere
                                ? '#FB923C'
                                : isSelected
                                  ? '#38BDF8'
                                  : 'url(#hex3dRimLight)'
                        }
                        strokeWidth={isElevatingNow ? 6 : isRolled ? 4.4 : canDropRobberHere ? 3.8 : 3}
                        strokeLinejoin="round"
                      />

                      {isRolled && (
                        <polygon
                          points={unitClipPoints}
                          fill="#FDE047"
                          fillOpacity={isElevatingNow ? 0.32 : 0.14}
                          stroke="#FEF08A"
                          strokeWidth="2.4"
                        />
                      )}

                      {tile.numberToken !== null && (
                        <g>
                          <circle
                            cx={0}
                            cy={tokenY + 3}
                            r={tokenR}
                            fill="#5C2D0C"
                            stroke="#291204"
                            strokeWidth="0.9"
                          />
                          <circle
                            cx={0}
                            cy={tokenY}
                            r={tokenR}
                            fill={isRolled ? '#FEF08A' : '#FFFDF5'}
                            stroke={isRedNumber ? '#DC2626' : '#B45309'}
                            strokeWidth={isRolled ? 2.4 : 1.6}
                          />
                          <text
                            x={0}
                            y={tokenY - 1.5}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontWeight="900"
                            fontSize={hexRadius * 0.265}
                            fill={isRedNumber ? '#DC2626' : '#0F172A'}
                          >
                            {tile.numberToken}
                          </text>
                          <g
                            transform={`translate(${-((pips - 1) * 3.1) / 2}, ${
                              tokenY + tokenR * 0.56
                            })`}
                          >
                            {Array.from({ length: pips }).map((_, pIdx) => (
                              <circle
                                key={pIdx}
                                cx={pIdx * 3.1}
                                cy={0}
                                r="1.15"
                                fill={isRedNumber ? '#DC2626' : '#475569'}
                              />
                            ))}
                          </g>
                        </g>
                      )}

                      {/* Huy hiệu nổ tài nguyên bay lên khi ô trúng số xúc xắc */}
                      {isElevatingNow && tile.terrain !== 'desert' && (
                        <g
                          style={{
                            animation: 'floatHarvestBadge 1550ms ease-out forwards',
                          }}
                        >
                          <rect
                            x="-30"
                            y="-28"
                            width="60"
                            height="18"
                            rx="9"
                            fill="#F59E0B"
                            stroke="#FFFBEB"
                            strokeWidth="1.6"
                          />
                          <text
                            x="0"
                            y="-18.5"
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="9.5"
                            fontWeight="900"
                            fill="#0F172A"
                          >
                            +{RESOURCE_META[tile.terrain as ResourceType].shortLabel.toUpperCase()}!
                          </text>
                        </g>
                      )}

                      {tile.hasRobber && (
                        <g
                          transform={`translate(${tile.numberToken ? hexRadius * 0.34 : 0}, ${
                            tile.numberToken ? -hexRadius * 0.28 : 2
                          })`}
                        >
                          <RobberPiece3D
                            key={`robber_${robberActionSeq}`}
                            animateSlam={robberActionSeq > 0}
                          />
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}
            </g>

            {/* 4. LỚP CON ĐƯỜNG KHỐI 3D (Rơi từ trên xuống khi mới đặt) */}
            {!showEmptyFrameOnly && (
              <g id="roads-layer">
                {edges.map((edge) => {
                  const placed = roadByEdge.get(edge.id);
                  const isLegalRoad = actionMode === 'road' && legalRoadSet.has(edge.id);
                  const isHovered = hoveredEdgeId === edge.id;

                  if (!placed && !isLegalRoad) return null;

                  return (
                    <g
                      key={edge.id}
                      className={isLegalRoad ? 'cursor-pointer' : undefined}
                      onMouseEnter={() => isLegalRoad && setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => isLegalRoad && setHoveredEdgeId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!dragRef.current.moved && isLegalRoad) onPlaceRoad?.(edge.id);
                      }}
                    >
                      {isLegalRoad && (
                        <line
                          x1={edge.x1}
                          y1={edge.y1}
                          x2={edge.x2}
                          y2={edge.y2}
                          stroke="transparent"
                          strokeWidth="22"
                          strokeLinecap="round"
                        />
                      )}

                      {placed ? (
                        <RoadPiece3D
                          key={`road_${edge.id}_${placed.actionSeq}`}
                          x1={edge.x1}
                          y1={edge.y1}
                          x2={edge.x2}
                          y2={edge.y2}
                          color={placed.playerColor}
                          animateDrop={placed.actionSeq === latestActionSeq}
                        />
                      ) : (
                        <line
                          x1={edge.x1}
                          y1={edge.y1}
                          x2={edge.x2}
                          y2={edge.y2}
                          stroke={isHovered ? PLAYER_COLOR_HEX[activePlayerColor] : '#FDE047'}
                          strokeOpacity={isHovered ? 1 : 0.88}
                          strokeWidth={isHovered ? 10 : 6.2}
                          strokeDasharray={isHovered ? undefined : '6 4'}
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* 5. LỚP KHU ĐỊNH CƯ & THÀNH PHỐ 3D ISOMETRIC */}
            {!showEmptyFrameOnly && (
              <g id="buildings-layer">
                {vertices
                  .slice()
                  .sort((a, b) => a.y - b.y)
                  .map((v) => {
                    const placed = buildingByVertex.get(v.id);
                    const isLegalSettlement =
                      actionMode === 'settlement' && legalSettlementSet.has(v.id);
                    const isLegalCity = actionMode === 'city' && legalCitySet.has(v.id);
                    const isBlockedNeighbor =
                      actionMode === 'settlement' && !placed && distanceBlockedSet.has(v.id);
                    const isInteractive = isLegalSettlement || isLegalCity;
                    const isHovered = hoveredVertexId === v.id;

                    if (!placed && !isInteractive && !isBlockedNeighbor) return null;

                    return (
                      <g
                        key={v.id}
                        transform={`translate(${v.x}, ${v.y})`}
                        className={isInteractive ? 'cursor-pointer' : undefined}
                        onMouseEnter={() => isInteractive && setHoveredVertexId(v.id)}
                        onMouseLeave={() => isInteractive && setHoveredVertexId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (dragRef.current.moved) return;
                          if (isLegalSettlement) onPlaceSettlement?.(v.id);
                          if (isLegalCity) onUpgradeCity?.(v.id);
                        }}
                      >
                        {placed?.kind === 'city' ? (
                          <CityPiece3D
                            key={`city_${v.id}_${placed.actionSeq}`}
                            color={placed.playerColor}
                            animateUpgrade={placed.actionSeq === latestActionSeq}
                          />
                        ) : placed?.kind === 'settlement' ? (
                          <SettlementPiece3D
                            key={`settle_${v.id}_${placed.actionSeq}`}
                            color={placed.playerColor}
                            animateDrop={placed.actionSeq === latestActionSeq}
                            canUpgradeHighlight={isLegalCity}
                            isHovered={isHovered}
                          />
                        ) : isBlockedNeighbor ? (
                          <g opacity="0.45">
                            <title>
                              Bị khóa bởi Luật Khoảng Cách (cách nhà khác tối thiểu 2 đoạn đường)
                            </title>
                            <circle r="4.8" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.2" />
                          </g>
                        ) : (
                          <g>
                            <circle r="18" fill="transparent" />
                            <circle
                              r={isHovered ? 12 : 8.6}
                              fill={
                                isHovered
                                  ? PLAYER_COLOR_HEX[activePlayerColor]
                                  : '#34D399'
                              }
                              fillOpacity={isHovered ? 0.98 : 0.85}
                              stroke="#FFFFFF"
                              strokeWidth="2.5"
                            />
                          </g>
                        )}
                      </g>
                    );
                  })}
              </g>
            )}
          </svg>
        </div>
      </div>

      {statusBannerText && (
        <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 max-w-[60%] -translate-x-1/2 rounded-full border border-amber-400/70 bg-slate-950/90 px-4 py-1 text-center text-[11.5px] font-extrabold text-amber-300 shadow-xl backdrop-blur">
          {statusBannerText}
        </div>
      )}

      {/* Điều khiển Camera góc phải dưới */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute right-3 bottom-24 z-20 flex flex-col items-end gap-1.5"
      >
        <div className="flex items-center gap-1 rounded-2xl border border-[#2A3F66] bg-slate-950/85 p-1 text-[11px] font-extrabold text-slate-200 shadow-xl backdrop-blur">
          <button
            onClick={() => setZoom((z) => Math.max(0.62, Number((z - 0.14).toFixed(2))))}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl bg-[#162642] hover:bg-[#223962] active:scale-90"
          >
            −
          </button>
          <span className="min-w-11 text-center text-[10.5px] font-black text-amber-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.14).toFixed(2))))}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl bg-[#162642] hover:bg-[#223962] active:scale-90"
          >
            +
          </button>

          <div className="mx-0.5 h-4 w-px bg-[#2A3F66]" />

          <button
            onClick={() => setTiltDeg((d) => (d === 0 ? 24 : d === 24 ? 34 : 0))}
            className={`cursor-pointer rounded-xl px-2.5 py-1 text-[10.5px] font-black transition ${
              tiltDeg > 0
                ? 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/50'
                : 'bg-[#162642] text-slate-300'
            }`}
          >
            3D {tiltDeg}°
          </button>

          <button
            onClick={resetCamera}
            className="cursor-pointer rounded-xl bg-[#162642] px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-[#223962]"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};
