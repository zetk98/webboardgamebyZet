import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  Box,
  CheckCircle2,
  Grid,
  Minus,
  Play,
  Plus,
  Save,
  Shuffle,
  Trash2,
} from 'lucide-react';
import {
  axialToPixel,
  BASIC_EDITION_CONFIG,
  buildBoardGraph,
  compileCustomMapPreset,
  computeCoordsHorizontalOffset,
  CustomHarborPlacement,
  CustomMapPreset,
  CustomMapSlot,
  EditorSlotNumber,
  EditorSlotTerrain,
  generateHexGridByEdgeLengths,
  getRegularHexVertices,
  HarborType,
  HexTile,
  makeCoastalEdgeKey,
  MAP_GAME_MODES,
  MapGameModeId,
  RESOURCE_META,
  TerrainType,
} from '@zet/shared';
import { BasicBoard3D } from '../../editions/basic/BasicBoard3D';

interface MapVaultStudioViewProps {
  vaultMaps: CustomMapPreset[];
  activeMapId: string;
  onSaveMapToVault: (preset: CustomMapPreset) => void;
  onDeleteMapFromVault: (mapId: string) => void;
  onPlayMapNow: (preset: CustomMapPreset) => void;
}

type ActiveBrush =
  | { mode: 'terrain'; terrain: EditorSlotTerrain }
  | { mode: 'number'; num: EditorSlotNumber }
  | { mode: 'harbor'; harbor: HarborType | 'remove' };

const HEX_R = 54;

/**
 * Bảng màu nền Base mới đồng bộ 100% với KayKit 3D trên bàn chơi
 */
const NEW_TERRAIN_PALETTE: Record<
  TerrainType,
  { base: string; wall: string; pad: string; rim: string; shortLabel: string }
> = {
  wood: {
    base: '#2E7D32',
    wall: '#1B4D1E',
    pad: '#3B8F3F',
    rim: '#86EFAC',
    shortLabel: 'Rừng Gỗ',
  },
  brick: {
    base: '#D95D24',
    wall: '#7C2D12',
    pad: '#E36F3A',
    rim: '#FDBA74',
    shortLabel: 'Lò Gạch',
  },
  sheep: {
    base: '#84CC16',
    wall: '#3F6212',
    pad: '#99DC2E',
    rim: '#D9F99D',
    shortLabel: 'Đồng Cừu',
  },
  wheat: {
    base: '#FACC15',
    wall: '#854D0E',
    pad: '#FDE047',
    rim: '#FEF08A',
    shortLabel: 'Đồng Lúa',
  },
  ore: {
    base: '#7A869A',
    wall: '#334155',
    pad: '#94A3B8',
    rim: '#CBD5E1',
    shortLabel: 'Núi Đá',
  },
  desert: {
    base: '#C98828',
    wall: '#78480E',
    pad: '#D99B38',
    rim: '#FCD34D',
    shortLabel: 'Sa Mạc',
  },
};

const TERRAIN_TILES: Array<{
  id: EditorSlotTerrain;
  label: string;
  isBiome?: boolean;
  icon?: string;
}> = [
  { id: 'random', label: 'Ô Random', icon: '🎲' },
  { id: 'wood', label: 'Gỗ', isBiome: true },
  { id: 'brick', label: 'Gạch', isBiome: true },
  { id: 'sheep', label: 'Cừu', isBiome: true },
  { id: 'wheat', label: 'Lúa', isBiome: true },
  { id: 'ore', label: 'Đá', isBiome: true },
  { id: 'desert', label: 'Sa Mạc', isBiome: true },
  { id: 'sea', label: 'Biển / Xóa', icon: '🌊' },
];

const HARBOR_BRUSHES: Array<{
  id: HarborType | 'remove';
  label: string;
  ratio: string;
  color: string;
}> = [
  { id: 'generic', label: 'Cảng 3:1 ?', ratio: '3:1', color: '#FBBF24' },
  { id: 'wood', label: '2:1 Gỗ', ratio: '2:1', color: '#2E7D32' },
  { id: 'brick', label: '2:1 Gạch', ratio: '2:1', color: '#D95D24' },
  { id: 'sheep', label: '2:1 Cừu', ratio: '2:1', color: '#84CC16' },
  { id: 'wheat', label: '2:1 Lúa', ratio: '2:1', color: '#FACC15' },
  { id: 'ore', label: '2:1 Đá', ratio: '2:1', color: '#94A3B8' },
  { id: 'remove', label: 'Xóa Cảng', ratio: '✕', color: '#EF4444' },
];

const NUMBER_OPTIONS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12] as const;

const QUICK_SIZES: Array<{ a: number; b: number; label: string }> = [
  { a: 2, b: 2, label: '2×2 (7 ô)' },
  { a: 3, b: 3, label: '3×3 (19 ô)' },
  { a: 3, b: 4, label: '3×4 (30 ô)' },
  { a: 4, b: 4, label: '4×4 (37 ô)' },
  { a: 5, b: 5, label: '5×5 (61 ô)' },
];

function getPips(num: number): number {
  const m: Record<number, number> = {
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
  return m[num] ?? 0;
}

function clonePreset(preset: CustomMapPreset): CustomMapPreset {
  return {
    ...preset,
    gameModes:
      preset.gameModes && preset.gameModes.length > 0
        ? [...preset.gameModes]
        : [Math.max(preset.edgeLengthA, preset.edgeLengthB) >= 4 ? 'basic_5_6' : 'basic_2_4'],
    slots: preset.slots.map((s) => ({
      ...s,
      coord: { ...s.coord },
      numberToken:
        s.terrain === 'sea' || s.terrain === 'desert'
          ? null
          : (s.numberToken ?? 'random'),
    })),
    harbors: (preset.harbors ?? []).map((h) => ({ ...h })),
  };
}

function areNeighbors(a: { q: number; r: number }, b: { q: number; r: number }): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (
    (dq === 1 && dr === 0) ||
    (dq === -1 && dr === 0) ||
    (dq === 0 && dr === 1) ||
    (dq === 0 && dr === -1) ||
    (dq === 1 && dr === -1) ||
    (dq === -1 && dr === 1)
  );
}

/**
 * Vẽ chi tiết trang trí đặc trưng của Base KayKit mới (cây rừng, lò gạch + đống gạch, cừu, cối xay lúa, đỉnh đá, xương rồng sa mạc)
 * chừa trống vùng pad ở chính giữa (0, 0) cho Token số!
 */
const NewBiomeHexArtwork: React.FC<{
  terrain: TerrainType;
  outerPts: string;
  wallPts: string;
  padPts: string;
}> = ({ terrain, outerPts, wallPts, padPts }) => {
  const pal = NEW_TERRAIN_PALETTE[terrain];

  return (
    <g>
      {/* Đế dày 3D của khối lục giác */}
      <polygon points={wallPts} fill={pal.wall} stroke="#0F172A" strokeWidth="1.4" />
      {/* Mặt nền Base màu phân biệt rõ ràng */}
      <polygon points={outerPts} fill={pal.base} stroke={pal.rim} strokeWidth="2.4" />
      {/* Khoảng sáng trung tâm dành riêng cho Token đánh số */}
      {terrain !== 'desert' && (
        <polygon points={padPts} fill={pal.pad} opacity="0.88" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1" />
      )}

      {/* Chi tiết vật thể 3D thu nhỏ ở vành ngoài mỗi Base */}
      {terrain === 'wood' && (
        <g>
          {[
            [-24, -15],
            [2, -29],
            [24, -14],
            [-23, 15],
            [0, 29],
          ].map(([tx, ty], i) => (
            <g key={i} transform={`translate(${tx}, ${ty})`}>
              <circle cx="0" cy="2" r="7.5" fill="#14532D" />
              <circle cx="0" cy="-1" r="5.5" fill="#22C55E" />
            </g>
          ))}
          {/* Đống gỗ khúc */}
          <g transform="translate(21, 16)">
            <rect x="-7" y="-3" width="14" height="4" rx="1.5" fill="#78350F" stroke="#451A03" strokeWidth="0.8" />
            <rect x="-5" y="-6.5" width="10" height="3.8" rx="1.5" fill="#92400E" stroke="#451A03" strokeWidth="0.8" />
          </g>
        </g>
      )}

      {terrain === 'brick' && (
        <g>
          {/* Nhà lò gạch mái đỏ */}
          <g transform="translate(-21, -15)">
            <rect x="-8" y="-5" width="16" height="11" rx="1.5" fill="#FEF3C7" stroke="#7C2D12" strokeWidth="1" />
            <polygon points="-10,-5 0,-13 10,-5" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1" />
            <rect x="4" y="-12" width="3.5" height="6" fill="#57534E" />
          </g>
          {/* Đống gạch xếp tầng */}
          <g transform="translate(21, -10)">
            <rect x="-7" y="0" width="6.5" height="4" rx="0.8" fill="#B91C1C" stroke="#450A0A" strokeWidth="0.7" />
            <rect x="0.5" y="0" width="6.5" height="4" rx="0.8" fill="#DC2626" stroke="#450A0A" strokeWidth="0.7" />
            <rect x="-3.5" y="-4.2" width="7" height="4" rx="0.8" fill="#EF4444" stroke="#450A0A" strokeWidth="0.7" />
          </g>
          {/* Xe cút kít chở gạch */}
          <circle cx="18" cy="19" r="5" fill="#78350F" stroke="#FDBA74" strokeWidth="1" />
        </g>
      )}

      {terrain === 'sheep' && (
        <g>
          {/* Đồi cỏ & cây */}
          <ellipse cx="-20" cy="-18" rx="10" ry="6.5" fill="#65A30D" />
          <circle cx="22" cy="-15" r="6.5" fill="#15803D" />
          {/* Đàn cừu trắng bông */}
          {[
            [-23, 13],
            [21, 14],
            [-2, 29],
            [0, -29],
          ].map(([sx, sy], i) => (
            <g key={i} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="0" rx="5.5" ry="4.2" fill="#F8FAFC" stroke="#475569" strokeWidth="0.8" />
              <circle cx="4.5" cy="-0.5" r="2.2" fill="#1E293B" />
            </g>
          ))}
        </g>
      )}

      {terrain === 'wheat' && (
        <g>
          {/* Cối xay gió vàng */}
          <g transform="translate(-21, -16)">
            <polygon points="-5,6 -3,-7 3,-7 5,6" fill="#FEF9C3" stroke="#854D0E" strokeWidth="1" />
            <line x1="-8" y1="-9" x2="8" y2="3" stroke="#78350F" strokeWidth="1.8" />
            <line x1="8" y1="-9" x2="-8" y2="3" stroke="#78350F" strokeWidth="1.8" />
          </g>
          {/* 3 thửa ruộng lúa vàng có luống cày song song chừa tâm (0,0) */}
          {[
            { x: 22, y: -9, w: 18, h: 18, rot: -16 },
            { x: 0, y: 27, w: 26, h: 13, rot: 4 },
            { x: -23, y: 11, w: 16, h: 16, rot: 22 },
          ].map((plot, i) => (
            <g key={i} transform={`translate(${plot.x}, ${plot.y}) rotate(${plot.rot})`}>
              <rect
                x={-plot.w / 2}
                y={-plot.h / 2}
                width={plot.w}
                height={plot.h}
                rx="2"
                fill="#92581C"
                stroke="#78350F"
                strokeWidth="0.9"
              />
              {[-0.28, 0, 0.28].map((ry, rIdx) => (
                <g key={rIdx}>
                  <line
                    x1={-plot.w / 2 + 1.5}
                    y1={plot.h * ry}
                    x2={plot.w / 2 - 1.5}
                    y2={plot.h * ry}
                    stroke="#EAB308"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <line
                    x1={-plot.w / 2 + 2}
                    y1={plot.h * ry - 0.6}
                    x2={plot.w / 2 - 2}
                    y2={plot.h * ry - 0.6}
                    stroke="#FEF08A"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                  />
                </g>
              ))}
            </g>
          ))}
          {/* Hàng rào gỗ nhỏ & cuộn rơm */}
          <line x1="-14" y1="35" x2="-2" y2="36" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="14" y="18" width="6.5" height="4.2" rx="1.2" fill="#F59E0B" stroke="#78350F" strokeWidth="0.8" />
        </g>
      )}

      {terrain === 'ore' && (
        <g>
          {/* 3 Đỉnh núi đá xám chóp tuyết + mạch quặng */}
          {[
            { x: -20, y: -15, s: 1 },
            { x: 21, y: -13, s: 0.9 },
            { x: -21, y: 15, s: 0.85 },
          ].map((pk, i) => (
            <g key={i} transform={`translate(${pk.x}, ${pk.y}) scale(${pk.s})`}>
              <polygon points="-10,7 0,-11 10,7" fill="#475569" stroke="#1E293B" strokeWidth="1" />
              <polygon points="-4.2,-3.2 0,-11 4.2,-3.2" fill="#F1F5F9" />
              <circle cx="3" cy="2" r="2" fill="#38BDF8" />
            </g>
          ))}
          <rect x="14" y="12" width="11" height="7" rx="2" fill="#64748B" stroke="#1E293B" strokeWidth="1" />
        </g>
      )}

      {terrain === 'desert' && (
        <g>
          {/* Đụn cát vàng sa mạc */}
          <ellipse cx="-8" cy="6" rx="22" ry="10" fill="#D99B38" opacity="0.85" />
          <ellipse cx="10" cy="-6" rx="18" ry="8" fill="#E0A646" opacity="0.75" />
          {/* 4 Cây xương rồng Saguaro xanh */}
          {[
            [-23, -12],
            [22, -14],
            [19, 18],
            [-18, 20],
          ].map(([cx, cy], i) => (
            <g key={i} transform={`translate(${cx}, ${cy})`}>
              <rect x="-2" y="-7" width="4" height="13" rx="2" fill="#15803D" stroke="#052E16" strokeWidth="0.7" />
              <path d="M-2,-1 H-5.5 V-5.5" fill="none" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M2,1 H5.5 V-4" fill="none" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
    </g>
  );
};

/**
 * Icon lục giác thu nhỏ dùng trên bảng chọn Base bên phải
 */
const MiniBiomeBadge: React.FC<{ terrain: TerrainType }> = ({ terrain }) => {
  const pal = NEW_TERRAIN_PALETTE[terrain];
  const pts = useMemo(
    () =>
      getRegularHexVertices(18, 18, 15)
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' '),
    [],
  );
  const padPts = useMemo(
    () =>
      getRegularHexVertices(18, 18, 7.5)
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' '),
    [],
  );

  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 drop-shadow">
      <polygon points={pts} fill={pal.base} stroke={pal.rim} strokeWidth="2" />
      {terrain !== 'desert' ? (
        <polygon points={padPts} fill={pal.pad} />
      ) : (
        <g transform="translate(18, 18)">
          <rect x="-1.8" y="-6" width="3.6" height="12" rx="1.8" fill="#15803D" />
          <path d="M-1.8,0 H-5 V-4" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
          <path d="M1.8,1 H5 V-3" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

interface CoastalCandidate {
  coastalEdgeKey: string;
  v1: { x: number; y: number };
  v2: { x: number; y: number };
  mx: number;
  my: number;
  dockCenter: { x: number; y: number };
}

export const MapVaultStudioView: React.FC<MapVaultStudioViewProps> = ({
  vaultMaps,
  activeMapId,
  onSaveMapToVault,
  onDeleteMapFromVault,
  onPlayMapNow,
}) => {
  const initialTarget = useMemo(
    () => vaultMaps.find((m) => m.id === activeMapId) ?? vaultMaps[0],
    [vaultMaps, activeMapId],
  );

  const [draft, setDraft] = useState<CustomMapPreset>(() => clonePreset(initialTarget));
  const [brush, setBrush] = useState<ActiveBrush>({ mode: 'terrain', terrain: 'wood' });
  const [vaultModeFilter, setVaultModeFilter] = useState<MapGameModeId | 'all'>('all');
  const [previewMode, setPreviewMode] = useState<'2d' | '3d'>('2d');
  const [zoom, setZoom] = useState<number>(0.92);
  const [draggingPaint, setDraggingPaint] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const stop = () => setDraggingPaint(false);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const selectMapFromVault = (preset: CustomMapPreset) => {
    setDraft(clonePreset(preset));
    const maxE = Math.max(preset.edgeLengthA, preset.edgeLengthB);
    setZoom(maxE >= 5 ? 0.62 : maxE === 4 ? 0.76 : 0.92);
  };

  const qOffset = useMemo(() => {
    const land = draft.slots.filter((s) => s.terrain !== 'sea').map((s) => s.coord);
    return land.length > 0
      ? computeCoordsHorizontalOffset(land)
      : computeCoordsHorizontalOffset(draft.slots.map((s) => s.coord));
  }, [draft.slots]);

  // Tính toàn bộ cạnh bờ biển hiện tại của đảo để gắn Cảng trực quan
  const coastalCandidates = useMemo<CoastalCandidate[]>(() => {
    const landTiles: HexTile[] = draft.slots
      .filter((s) => s.terrain !== 'sea')
      .map((s) => ({
        id: `hex_${s.coord.q}_${s.coord.r}`,
        coord: s.coord,
        terrain: s.terrain === 'random' ? 'wood' : (s.terrain as TerrainType),
        numberToken: typeof s.numberToken === 'number' ? s.numberToken : null,
        hasRobber: Boolean(s.hasRobber),
      }));
    if (landTiles.length === 0) return [];

    const graph = buildBoardGraph(landTiles, HEX_R, []);
    const tileById = new Map(landTiles.map((t) => [t.id, t]));
    const dockDist = HEX_R * 0.78;

    return graph.edges
      .filter((e) => e.adjacentHexIds.length === 1)
      .map((e) => {
        const mx = (e.x1 + e.x2) / 2;
        const my = (e.y1 + e.y2) / 2;
        const angle = Math.atan2(my, mx);
        const coastalEdgeKey = makeCoastalEdgeKey(e.x1, e.y1, e.x2, e.y2, HEX_R);
        const ownerTile = tileById.get(e.adjacentHexIds[0])!;
        const hexCenter = axialToPixel(ownerTile.coord.q, ownerTile.coord.r, HEX_R, qOffset);
        const dx = mx - hexCenter.x;
        const dy = my - hexCenter.y;
        const len = Math.hypot(dx, dy) || 1;
        return {
          angle,
          coastalEdgeKey,
          v1: { x: e.x1, y: e.y1 },
          v2: { x: e.x2, y: e.y2 },
          mx,
          my,
          dockCenter: {
            x: Number((mx + (dx / len) * dockDist).toFixed(2)),
            y: Number((my + (dy / len) * dockDist).toFixed(2)),
          },
        };
      })
      .sort((a, b) => a.angle - b.angle)
      .map(({ angle: _angle, ...rest }) => rest);
  }, [draft.slots, qOffset]);

  // Danh sách cảng đang hiển thị (nếu để Auto & chưa đặt tay -> hiển thị các cảng Auto mẫu)
  const displayedHarborMap = useMemo(() => {
    const map = new Map<string, { type: HarborType; isAuto: boolean }>();
    if (draft.harbors.length > 0) {
      for (const h of draft.harbors) {
        map.set(h.coastalEdgeKey, { type: h.type, isAuto: false });
      }
    } else if (draft.autoPlaceHarborsIfEmpty && coastalCandidates.length > 0) {
      const types = BASIC_EDITION_CONFIG.harbors;
      const count = Math.min(types.length, coastalCandidates.length);
      for (let i = 0; i < count; i++) {
        const idx = Math.floor((i * coastalCandidates.length) / count);
        const cand = coastalCandidates[idx];
        if (cand) {
          map.set(cand.coastalEdgeKey, { type: types[i], isAuto: true });
        }
      }
    }
    return map;
  }, [draft.harbors, draft.autoPlaceHarborsIfEmpty, coastalCandidates]);

  // Bản biên dịch 3D trực tiếp khi bấm sang tab "3D Xem Trước"
  const compiled3DPreview = useMemo(() => {
    if (previewMode !== '3d') return null;
    const landCnt = draft.slots.filter((s) => s.terrain !== 'sea').length;
    if (landCnt === 0) return null;
    return compileCustomMapPreset(draft);
  }, [draft, previewMode]);

  const handleCreateNewMap = () => {
    const coords = generateHexGridByEdgeLengths(3, 3);
    const created: CustomMapPreset = {
      id: `custom_map_${Date.now()}`,
      name: `Map Mới #${vaultMaps.filter((m) => !m.isBuiltIn).length + 1}`,
      description: 'Bản đồ tùy chỉnh trong Kho Map.',
      author: 'Admin',
      updatedAt: new Date().toISOString().slice(0, 10),
      isBuiltIn: false,
      gameModes: ['basic_2_4'],
      edgeLengthA: 3,
      edgeLengthB: 3,
      victoryPointsToWin: 10,
      autoRandomizeNumbersIfEmpty: true,
      autoPlaceHarborsIfEmpty: true,
      slots: coords.map((coord) => {
        const isCenter = coord.q === 0 && coord.r === 0;
        return {
          coord,
          terrain: isCenter ? 'desert' : 'random',
          numberToken: isCenter ? null : 'random',
          hasRobber: isCenter,
        };
      }),
      harbors: [],
    };
    setDraft(created);
    setZoom(0.92);
    setToast('✨ Đã tạo khung Map mới!');
  };

  const toggleGameMode = (modeId: MapGameModeId) => {
    setDraft((prev) => {
      const current = prev.gameModes ?? [];
      const exists = current.includes(modeId);
      const nextModes = exists
        ? current.filter((id) => id !== modeId)
        : [...current, modeId];
      return {
        ...prev,
        gameModes: nextModes.length > 0 ? nextModes : [modeId],
      };
    });
  };

  const handleResizeMap = (nextA: number, nextB: number) => {
    const a = Math.max(2, Math.min(5, nextA));
    const b = Math.max(2, Math.min(5, nextB));
    const newCoords = generateHexGridByEdgeLengths(a, b);

    setDraft((prev) => {
      const oldByCoord = new Map<string, CustomMapSlot>();
      prev.slots.forEach((s) => oldByCoord.set(`${s.coord.q},${s.coord.r}`, s));

      const nextSlots: CustomMapSlot[] = newCoords.map((coord) => {
        const existing = oldByCoord.get(`${coord.q},${coord.r}`);
        if (existing) return { ...existing, coord };
        return {
          coord,
          terrain: 'random',
          numberToken: 'random',
          hasRobber: false,
        };
      });

      if (!nextSlots.some((s) => s.hasRobber && s.terrain !== 'sea')) {
        const center =
          nextSlots.find((s) => s.coord.q === 0 && s.coord.r === 0 && s.terrain !== 'sea') ??
          nextSlots.find((s) => s.terrain !== 'sea');
        if (center) center.hasRobber = true;
      }

      return {
        ...prev,
        edgeLengthA: a,
        edgeLengthB: b,
        victoryPointsToWin: Math.max(a, b) >= 4 ? 12 : 10,
        slots: nextSlots,
        harbors: [],
        autoPlaceHarborsIfEmpty: true,
      };
    });

    const maxE = Math.max(a, b);
    setZoom(maxE >= 5 ? 0.62 : maxE === 4 ? 0.76 : 0.92);
  };

  const paintSlot = (q: number, r: number) => {
    if (brush.mode === 'harbor') return;

    setDraft((prev) => {
      const nextSlots = prev.slots.map((s) => {
        if (s.coord.q !== q || s.coord.r !== r) return s;

        if (brush.mode === 'terrain') {
          const nextTerrain = brush.terrain;
          const noNumber = nextTerrain === 'sea' || nextTerrain === 'desert';
          return {
            ...s,
            terrain: nextTerrain,
            numberToken: noNumber ? null : (s.numberToken ?? 'random'),
            hasRobber: nextTerrain === 'desert' ? true : nextTerrain === 'sea' ? false : s.hasRobber,
          };
        }

        if (s.terrain === 'sea' || s.terrain === 'desert') return s;
        return {
          ...s,
          numberToken: brush.num,
        };
      });

      if (brush.mode === 'terrain' && brush.terrain === 'desert') {
        nextSlots.forEach((s) => {
          s.hasRobber = s.coord.q === q && s.coord.r === r;
        });
      }

      return { ...prev, slots: nextSlots };
    });
  };

  const handleClickCoastalEdge = (coastalEdgeKey: string) => {
    setDraft((prev) => {
      // Nếu đang ở chế độ Auto cảng -> bung danh sách cảng Auto ra thành cảng tùy chỉnh để sửa trực tiếp!
      let workingHarbors: CustomHarborPlacement[] =
        prev.harbors.length > 0
          ? [...prev.harbors]
          : prev.autoPlaceHarborsIfEmpty
            ? Array.from(displayedHarborMap.entries()).map(([k, v]) => ({
                coastalEdgeKey: k,
                type: v.type,
              }))
            : [];

      const activeHarborTool: HarborType | 'remove' =
        brush.mode === 'harbor' ? brush.harbor : 'generic';

      const existingIdx = workingHarbors.findIndex((h) => h.coastalEdgeKey === coastalEdgeKey);

      if (activeHarborTool === 'remove') {
        workingHarbors = workingHarbors.filter((h) => h.coastalEdgeKey !== coastalEdgeKey);
      } else if (brush.mode !== 'harbor') {
        // Nếu đang cầm cọ Ô/Số mà click thẳng vào bến cảng -> xoay vòng loại cảng nhanh
        const cycleOrder: Array<HarborType | 'none'> = [
          'generic',
          'wood',
          'brick',
          'sheep',
          'wheat',
          'ore',
          'none',
        ];
        const currType: HarborType | 'none' =
          existingIdx >= 0 ? workingHarbors[existingIdx].type : 'none';
        const nextType = cycleOrder[(cycleOrder.indexOf(currType) + 1) % cycleOrder.length];
        if (nextType === 'none') {
          workingHarbors = workingHarbors.filter((h) => h.coastalEdgeKey !== coastalEdgeKey);
        } else if (existingIdx >= 0) {
          workingHarbors[existingIdx] = { coastalEdgeKey, type: nextType };
        } else {
          workingHarbors.push({ coastalEdgeKey, type: nextType });
        }
      } else {
        if (existingIdx >= 0 && workingHarbors[existingIdx].type === activeHarborTool) {
          workingHarbors = workingHarbors.filter((h) => h.coastalEdgeKey !== coastalEdgeKey);
        } else if (existingIdx >= 0) {
          workingHarbors[existingIdx] = { coastalEdgeKey, type: activeHarborTool };
        } else {
          workingHarbors.push({ coastalEdgeKey, type: activeHarborTool });
        }
      }

      return {
        ...prev,
        autoPlaceHarborsIfEmpty: false,
        harbors: workingHarbors,
      };
    });
  };

  const setAutoHarbors = () => {
    setDraft((prev) => ({
      ...prev,
      harbors: [],
      autoPlaceHarborsIfEmpty: true,
    }));
    setToast('⚓ Đã bật tự động rải Cảng cân bằng!');
  };

  const clearAllHarbors = () => {
    setDraft((prev) => ({
      ...prev,
      harbors: [],
      autoPlaceHarborsIfEmpty: false,
    }));
    setToast('🗑️ Đã xóa toàn bộ Cảng trên bản đồ!');
  };

  const shuffleCustomHarbors = () => {
    if (coastalCandidates.length === 0) return;
    const pool: HarborType[] = [...BASIC_EDITION_CONFIG.harbors];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const count = Math.min(pool.length, coastalCandidates.length);
    const nextHarbors: CustomHarborPlacement[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i * coastalCandidates.length) / count);
      const cand = coastalCandidates[idx];
      if (cand) {
        nextHarbors.push({ coastalEdgeKey: cand.coastalEdgeKey, type: pool[i] });
      }
    }
    setDraft((prev) => ({
      ...prev,
      autoPlaceHarborsIfEmpty: false,
      harbors: nextHarbors,
    }));
    setToast('🔀 Đã rải ngẫu nhiên các Cảng quanh bờ biển!');
  };

  const setAllTerrainsRandom = () => {
    setDraft((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => {
        if (s.terrain === 'sea') return s;
        const isCenter = s.coord.q === 0 && s.coord.r === 0;
        return {
          ...s,
          terrain: isCenter ? 'desert' : 'random',
          numberToken: isCenter ? null : (s.numberToken ?? 'random'),
          hasRobber: isCenter,
        };
      }),
    }));
    setToast('🎲 Đã chuyển toàn bộ thành Ô Random!');
  };

  const shuffleTerrainsPreview = () => {
    setDraft((prev) => {
      const landIdx = prev.slots
        .map((s, i) => (s.terrain !== 'sea' ? i : -1))
        .filter((i) => i >= 0);
      if (landIdx.length === 0) return prev;

      const desertCount = Math.max(1, Math.floor(landIdx.length / 19));
      const pool: TerrainType[] = [];
      for (let i = 0; i < desertCount; i++) pool.push('desert');
      const cycle: TerrainType[] = ['wood', 'sheep', 'wheat', 'brick', 'ore'];
      let c = 0;
      while (pool.length < landIdx.length) {
        pool.push(cycle[c % cycle.length]);
        c++;
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      let robberSet = false;
      const nextSlots = prev.slots.map((s) => ({ ...s }));
      landIdx.forEach((slotIndex, k) => {
        const t = pool[k];
        const hasRobber = t === 'desert' && !robberSet;
        if (hasRobber) robberSet = true;
        nextSlots[slotIndex] = {
          ...nextSlots[slotIndex],
          terrain: t,
          numberToken: t === 'desert' ? null : (nextSlots[slotIndex].numberToken ?? 'random'),
          hasRobber,
        };
      });
      return { ...prev, slots: nextSlots };
    });
    setToast('🔀 Đã trộn sẵn các ô tài nguyên & sa mạc mới!');
  };

  const setAllNumbersRandom = () => {
    setDraft((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => ({
        ...s,
        numberToken: s.terrain === 'sea' || s.terrain === 'desert' ? null : 'random',
      })),
    }));
    setToast('🎲 Đã chuyển toàn bộ sang Số Random (?)!');
  };

  const shuffleNumbersPreview = () => {
    setDraft((prev) => {
      const resIdx = prev.slots
        .map((s, i) => (s.terrain !== 'sea' && s.terrain !== 'desert' ? i : -1))
        .filter((i) => i >= 0);
      if (resIdx.length === 0) return prev;

      const base = [...BASIC_EDITION_CONFIG.numbers];
      const pool: number[] = [];
      while (pool.length < resIdx.length) {
        pool.push(base[pool.length % base.length]);
      }

      let chosen = [...pool];
      for (let attempt = 0; attempt < 120; attempt++) {
        const cand = [...pool];
        for (let i = cand.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [cand[i], cand[j]] = [cand[j], cand[i]];
        }
        let redTouch = false;
        for (let i = 0; i < resIdx.length; i++) {
          if (cand[i] !== 6 && cand[i] !== 8) continue;
          for (let j = i + 1; j < resIdx.length; j++) {
            if (cand[j] !== 6 && cand[j] !== 8) continue;
            if (areNeighbors(prev.slots[resIdx[i]].coord, prev.slots[resIdx[j]].coord)) {
              redTouch = true;
              break;
            }
          }
          if (redTouch) break;
        }
        chosen = cand;
        if (!redTouch) break;
      }

      const nextSlots = prev.slots.map((s) => ({ ...s }));
      resIdx.forEach((slotIndex, k) => {
        nextSlots[slotIndex] = { ...nextSlots[slotIndex], numberToken: chosen[k] };
      });
      return { ...prev, slots: nextSlots };
    });
    setToast('🔢 Đã rải sẵn các số chuẩn (6 & 8 không chạm nhau)!');
  };

  const buildSaveablePreset = (): CustomMapPreset => {
    const isSystem = Boolean(draft.isBuiltIn);
    const validCoastKeys = new Set(coastalCandidates.map((c) => c.coastalEdgeKey));
    const cleanedHarbors = draft.harbors.filter((h) => validCoastKeys.has(h.coastalEdgeKey));

    return {
      ...draft,
      id: isSystem ? `custom_map_${Date.now()}` : draft.id,
      name: isSystem ? `${draft.name} (Tùy chỉnh)` : draft.name.trim() || 'Bản Đồ Mới',
      author: 'Admin',
      isBuiltIn: false,
      gameModes:
        draft.gameModes && draft.gameModes.length > 0 ? draft.gameModes : ['basic_2_4'],
      updatedAt: new Date().toISOString().slice(0, 10),
      autoRandomizeNumbersIfEmpty: true,
      autoPlaceHarborsIfEmpty: draft.autoPlaceHarborsIfEmpty,
      harbors: cleanedHarbors,
    };
  };

  const handleSave = () => {
    const landCountNow = draft.slots.filter((s) => s.terrain !== 'sea').length;
    if (landCountNow < 4) {
      setToast('⚠️ Cần ít nhất 4 ô đất để lưu bản đồ!');
      return;
    }
    const saved = buildSaveablePreset();
    setDraft(saved);
    onSaveMapToVault(saved);
    setToast(`💾 Đã lưu "${saved.name}" vào Kho Map!`);
  };

  const handlePlay = () => {
    const landCountNow = draft.slots.filter((s) => s.terrain !== 'sea').length;
    if (landCountNow < 4) {
      setToast('⚠️ Cần ít nhất 4 ô đất để vào trận!');
      return;
    }
    const target = draft.isBuiltIn ? draft : buildSaveablePreset();
    if (!draft.isBuiltIn) {
      setDraft(target);
      onSaveMapToVault(target);
    }
    onPlayMapNow(target);
  };

  const unitOuterPts = useMemo(
    () =>
      getRegularHexVertices(0, 0, HEX_R - 1.4)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );
  const unitWallPts = useMemo(
    () =>
      getRegularHexVertices(0, 6.5, HEX_R - 1.4)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );
  const unitPadPts = useMemo(
    () =>
      getRegularHexVertices(0, 0, 21)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );

  const viewRadius = useMemo(() => {
    let maxDist = 245;
    for (const s of draft.slots) {
      const p = axialToPixel(s.coord.q, s.coord.r, HEX_R, qOffset);
      const d = Math.hypot(p.x, p.y) + HEX_R * 1.75;
      if (d > maxDist) maxDist = d;
    }
    return maxDist / zoom;
  }, [draft.slots, qOffset, zoom]);

  const filteredVaultMaps = useMemo(() => {
    if (vaultModeFilter === 'all') return vaultMaps;
    return vaultMaps.filter((m) => (m.gameModes ?? ['basic_2_4']).includes(vaultModeFilter));
  }, [vaultMaps, vaultModeFilter]);

  const landCount = draft.slots.filter((s) => s.terrain !== 'sea').length;
  const activeHarborCount = displayedHarborMap.size;

  return (
    <main className="flex h-full w-full flex-1 overflow-hidden">
      {/* ==================== 1. CỘT TRÁI: KHO MAP + LỌC THEO CHẾ ĐỘ ==================== */}
      <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[#2A3F66] bg-[#0B1527] p-3">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-black tracking-wide text-white uppercase">
            Kho Map ({filteredVaultMaps.length}/{vaultMaps.length})
          </span>
          <button
            onClick={handleCreateNewMap}
            className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-black text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-3 w-3 stroke-[2.5]" /> Tạo Mới
          </button>
        </div>

        {/* Bộ lọc nhanh theo bản chơi (Basic 2-4, Basic 5-6, Seafarers...) */}
        <div className="mb-2.5 flex flex-wrap gap-1 border-b border-[#2A3F66]/70 pb-2">
          <button
            onClick={() => setVaultModeFilter('all')}
            className={`cursor-pointer rounded-md px-2 py-0.5 text-[9.5px] font-black transition ${
              vaultModeFilter === 'all'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-[#13223D] text-slate-300 hover:text-white'
            }`}
          >
            Tất cả
          </button>
          {MAP_GAME_MODES.slice(0, 6).map((gm) => (
            <button
              key={gm.id}
              onClick={() => setVaultModeFilter(gm.id)}
              className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold transition ${
                vaultModeFilter === gm.id
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-[#13223D] text-slate-300 hover:text-white'
              }`}
            >
              {gm.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {filteredVaultMaps.map((m) => {
            const active = m.id === draft.id;
            const tilesCnt = m.slots.filter((s) => s.terrain !== 'sea').length;
            const modes = m.gameModes && m.gameModes.length > 0 ? m.gameModes : ['basic_2_4'];
            return (
              <div
                key={m.id}
                onClick={() => selectMapFromVault(m)}
                className={`cursor-pointer rounded-xl border p-2.5 transition ${
                  active
                    ? 'border-amber-400 bg-[#172846] shadow'
                    : 'border-[#2A3F66]/70 bg-[#101C31] hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-extrabold text-white">{m.name}</span>
                  {!m.isBuiltIn && (
                    <button
                      title="Xóa bản đồ"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteMapFromVault(m.id);
                        if (draft.id === m.id && vaultMaps[0]) {
                          selectMapFromVault(vaultMaps[0]);
                        }
                      }}
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Huy hiệu các bản chơi áp dụng cho Map này */}
                <div className="mt-1 flex flex-wrap gap-1">
                  {modes.map((mId) => {
                    const meta = MAP_GAME_MODES.find((g) => g.id === mId);
                    if (!meta) return null;
                    return (
                      <span
                        key={mId}
                        style={{ borderColor: `${meta.accentHex}66`, color: meta.accentHex }}
                        className="rounded border bg-slate-950/70 px-1.5 py-[1px] text-[8.5px] font-black"
                      >
                        {meta.shortLabel}
                      </span>
                    );
                  })}
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span>
                    {m.edgeLengthA}×{m.edgeLengthB} • {tilesCnt} ô • {m.victoryPointsToWin}VP
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayMapNow(m);
                    }}
                    className="cursor-pointer rounded bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-black text-amber-300 hover:bg-amber-400 hover:text-slate-950"
                  >
                    ▶ Chơi
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* ==================== 2. SÂN KHẤU CHỈNH SỬA 2D BASE MỚI HOẶC XEM TRƯỚC 3D KAYKIT ==================== */}
      <section className="relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_center,#124E82_0%,#082644_60%,#041222_100%)]">
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <span className="rounded-full border border-sky-300/25 bg-slate-950/80 px-3 py-1 text-[11px] font-bold text-sky-200 backdrop-blur">
            {previewMode === '3d'
              ? `🏝️ Đang xem trước bản đồ 3D KayKit trực tiếp (${landCount} ô đất • ${activeHarborCount} cảng)`
              : brush.mode === 'terrain'
                ? `🖌️ Cọ Địa Hình: Click/kéo lên ô để đặt (${landCount} ô đất • ${activeHarborCount} cảng)`
                : brush.mode === 'number'
                  ? `🔢 Cọ Số: Click/kéo lên ô để gắn (${
                      brush.num === 'random' ? 'Số Random ?' : `Số ${brush.num}`
                    })`
                  : `⚓ Cọ Cảng: Click vào các mỏm neo ngoài rìa bờ biển để đặt / gỡ Cảng`}
          </span>

          <div className="flex items-center gap-2">
            {/* Chuyển đổi nhanh 2D Chỉnh sửa <-> 3D Xem trước */}
            <div className="flex items-center rounded-xl border border-[#2A3F66] bg-slate-950/85 p-0.5">
              <button
                onClick={() => setPreviewMode('2d')}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-black transition ${
                  previewMode === '2d'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Grid className="h-3 w-3" /> 2D Sửa Nhanh
              </button>
              <button
                onClick={() => setPreviewMode('3d')}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-black transition ${
                  previewMode === '3d'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Box className="h-3 w-3" /> 3D KayKit
              </button>
            </div>

            {previewMode === '2d' && (
              <div className="flex items-center gap-1 rounded-xl border border-[#2A3F66] bg-slate-950/80 p-0.5">
                <button
                  onClick={() => setZoom((z) => Math.max(0.48, Number((z - 0.1).toFixed(2))))}
                  className="cursor-pointer rounded-lg p-1 text-slate-300 hover:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 text-[10px] font-black text-amber-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                  className="cursor-pointer rounded-lg p-1 text-slate-300 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {toast && (
          <div className="pointer-events-none absolute top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400 bg-slate-950/95 px-4 py-1.5 text-xs font-extrabold text-amber-200 shadow-2xl">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        {previewMode === '3d' && compiled3DPreview ? (
          <div className="relative flex-1 overflow-hidden">
            <BasicBoard3D
              tiles={compiled3DPreview.tiles}
              graph={compiled3DPreview.graph}
              hexRadius={compiled3DPreview.hexRadius}
              rolledSum={null}
              harvestHighlightActive={false}
              latestActionSeq={0}
              robberActionSeq={0}
              showEmptyFrameOnly={false}
              actionMode="none"
              activePlayerId="admin_preview"
              activePlayerColor="red"
              roads={[]}
              buildings={[]}
              legalRoadEdgeIds={[]}
              legalSettlementVertexIds={[]}
              legalCityVertexIds={[]}
              ownedHarborIds={[]}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-hidden select-none">
            <svg
              viewBox={`${-viewRadius} ${-viewRadius} ${viewRadius * 2} ${viewRadius * 2}`}
              className="h-full w-full"
            >
              <defs>
                <linearGradient id="randomHexGradNew" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="50%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#0F172A" />
                </linearGradient>
              </defs>

              {/* LỚP 1: CÁC BẾN CẢNG & ĐIỂM ĐẶT CẢNG QUANH BỜ BIỂN */}
              {coastalCandidates.map((cand) => {
                const harborInfo = displayedHarborMap.get(cand.coastalEdgeKey);
                const isHarborBrush = brush.mode === 'harbor';

                if (!harborInfo && !isHarborBrush) {
                  // Chấm neo mờ nhẹ quanh bờ biển: vẫn có thể click trực tiếp để gắn nhanh cảng!
                  return (
                    <g
                      key={cand.coastalEdgeKey}
                      onClick={() => handleClickCoastalEdge(cand.coastalEdgeKey)}
                      className="cursor-pointer opacity-30 transition-opacity hover:opacity-100"
                    >
                      <title>Click để gắn Cảng vào cạnh bờ biển này</title>
                      <circle
                        cx={cand.dockCenter.x}
                        cy={cand.dockCenter.y}
                        r="8"
                        fill="#0F172A"
                        stroke="#38BDF8"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                      />
                    </g>
                  );
                }

                if (!harborInfo) {
                  return (
                    <g
                      key={cand.coastalEdgeKey}
                      onClick={() => handleClickCoastalEdge(cand.coastalEdgeKey)}
                      className="cursor-pointer"
                    >
                      <line
                        x1={cand.v1.x}
                        y1={cand.v1.y}
                        x2={cand.dockCenter.x}
                        y2={cand.dockCenter.y}
                        stroke="#38BDF8"
                        strokeOpacity="0.45"
                        strokeWidth="2.2"
                        strokeDasharray="4 3"
                      />
                      <line
                        x1={cand.v2.x}
                        y1={cand.v2.y}
                        x2={cand.dockCenter.x}
                        y2={cand.dockCenter.y}
                        stroke="#38BDF8"
                        strokeOpacity="0.45"
                        strokeWidth="2.2"
                        strokeDasharray="4 3"
                      />
                      <circle
                        cx={cand.dockCenter.x}
                        cy={cand.dockCenter.y}
                        r="13"
                        fill="#0B192E"
                        stroke="#38BDF8"
                        strokeWidth="2.2"
                      />
                      <text
                        x={cand.dockCenter.x}
                        y={cand.dockCenter.y + 0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="11"
                        fontWeight="900"
                        fill="#7DD3FC"
                      >
                        +⚓
                      </text>
                    </g>
                  );
                }

                const hType = harborInfo.type;
                const sailHex =
                  hType === 'generic' ? '#FBBF24' : NEW_TERRAIN_PALETTE[hType].base;
                const labelText =
                  hType === 'generic'
                    ? '3:1 ?'
                    : `2:1 ${RESOURCE_META[hType].shortLabel}`;

                return (
                  <g
                    key={cand.coastalEdgeKey}
                    onClick={() => handleClickCoastalEdge(cand.coastalEdgeKey)}
                    className="cursor-pointer"
                  >
                    <title>
                      {labelText} {harborInfo.isAuto ? '(Tự động)' : '(Tùy chỉnh)'} — Click để đổi hoặc xóa Cảng
                    </title>
                    {/* 2 Cầu ván gỗ bắc từ 2 đỉnh ra thuyền cảng */}
                    <line
                      x1={cand.v1.x}
                      y1={cand.v1.y}
                      x2={cand.dockCenter.x}
                      y2={cand.dockCenter.y}
                      stroke="#92400E"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <line
                      x1={cand.v1.x}
                      y1={cand.v1.y}
                      x2={cand.dockCenter.x}
                      y2={cand.dockCenter.y}
                      stroke="#D97706"
                      strokeWidth="2.4"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={cand.v2.x}
                      y1={cand.v2.y}
                      x2={cand.dockCenter.x}
                      y2={cand.dockCenter.y}
                      stroke="#92400E"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <line
                      x1={cand.v2.x}
                      y1={cand.v2.y}
                      x2={cand.dockCenter.x}
                      y2={cand.dockCenter.y}
                      stroke="#D97706"
                      strokeWidth="2.4"
                      strokeDasharray="3 3"
                    />

                    {/* Thuyền thương buôn + Nhãn tỷ lệ đổi */}
                    <g transform={`translate(${cand.dockCenter.x}, ${cand.dockCenter.y})`}>
                      <ellipse
                        cx="0"
                        cy="4"
                        rx="16"
                        ry="8"
                        fill="#6B3A1D"
                        stroke="#291405"
                        strokeWidth="1.5"
                      />
                      <polygon
                        points="0,-13 -11,2 11,2"
                        fill={sailHex}
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                      />
                      <rect
                        x="-20"
                        y="2"
                        width="40"
                        height="13"
                        rx="5"
                        fill="#0F172A"
                        stroke={harborInfo.isAuto ? '#38BDF8' : '#FBBF24'}
                        strokeWidth="1.6"
                      />
                      <text
                        x="0"
                        y="8.5"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="8.2"
                        fontWeight="900"
                        fill="#FFFFFF"
                      >
                        {labelText}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* LỚP 2: CÁC Ô ĐỊA HÌNH VỚI BASE TÀI NGUYÊN MỚI & TOKEN SỐ Ở TÂM (0, 0) */}
              {draft.slots.map((slot) => {
                const center = axialToPixel(slot.coord.q, slot.coord.r, HEX_R, qOffset);
                const isSea = slot.terrain === 'sea';
                const isRandomTerrain = slot.terrain === 'random';
                const fixedTerrain =
                  !isSea && !isRandomTerrain ? (slot.terrain as TerrainType) : null;

                const hasNumberChip =
                  !isSea && slot.terrain !== 'desert' && slot.numberToken !== null;
                const isRandomNumber = slot.numberToken === 'random';
                const numericVal = typeof slot.numberToken === 'number' ? slot.numberToken : null;
                const isRedNum = numericVal === 6 || numericVal === 8;
                const pips = numericVal ? getPips(numericVal) : 0;

                return (
                  <g
                    key={`${slot.coord.q}_${slot.coord.r}`}
                    transform={`translate(${center.x}, ${center.y})`}
                    onMouseDown={() => {
                      if (brush.mode === 'harbor') return;
                      setDraggingPaint(true);
                      paintSlot(slot.coord.q, slot.coord.r);
                    }}
                    onMouseEnter={() => {
                      if (draggingPaint && brush.mode !== 'harbor') {
                        paintSlot(slot.coord.q, slot.coord.r);
                      }
                    }}
                    className={brush.mode === 'harbor' ? 'cursor-default' : 'cursor-pointer'}
                  >
                    {isSea ? (
                      <polygon
                        points={unitOuterPts}
                        fill="#0284C7"
                        fillOpacity="0.14"
                        stroke="#38BDF8"
                        strokeOpacity="0.38"
                        strokeWidth="1.5"
                        strokeDasharray="5 4"
                      />
                    ) : isRandomTerrain ? (
                      <g>
                        <polygon
                          points={unitWallPts}
                          fill="#0F172A"
                          stroke="#020617"
                          strokeWidth="1.2"
                        />
                        <polygon
                          points={unitOuterPts}
                          fill="url(#randomHexGradNew)"
                          stroke="#FBBF24"
                          strokeWidth="2.5"
                        />
                        <text
                          x="0"
                          y="-24"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="9"
                          fontWeight="900"
                          fill="#FDE68A"
                        >
                          🎲 RANDOM
                        </text>
                      </g>
                    ) : (
                      <NewBiomeHexArtwork
                        terrain={fixedTerrain!}
                        outerPts={unitOuterPts}
                        wallPts={unitWallPts}
                        padPts={unitPadPts}
                      />
                    )}

                    {/* Token số đặt ngay vùng trống chính giữa (0, 0) đồng bộ với bàn chơi 3D */}
                    {hasNumberChip && (
                      <g transform="translate(0, 0)">
                        <circle cx="0" cy="2" r="15.5" fill="#020617" opacity="0.48" />
                        {isRandomNumber ? (
                          <>
                            <circle
                              cx="0"
                              cy="0"
                              r="15"
                              fill="#1E293B"
                              stroke="#38BDF8"
                              strokeWidth="2.2"
                            />
                            <text
                              x="0"
                              y="0.5"
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize="13.5"
                              fontWeight="900"
                              fill="#7DD3FC"
                            >
                              ?
                            </text>
                          </>
                        ) : (
                          <>
                            <circle
                              cx="0"
                              cy="0"
                              r="15"
                              fill="#FFFDF5"
                              stroke={isRedNum ? '#DC2626' : '#B45309'}
                              strokeWidth="2.2"
                            />
                            <text
                              x="0"
                              y="-1.5"
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize="13.5"
                              fontWeight="900"
                              fill={isRedNum ? '#DC2626' : '#0F172A'}
                            >
                              {numericVal}
                            </text>
                            <g transform="translate(0, 8.5)">
                              {Array.from({ length: pips }).map((_, idx) => (
                                <circle
                                  key={idx}
                                  cx={(idx - (pips - 1) / 2) * 3.4}
                                  cy="0"
                                  r="1.25"
                                  fill={isRedNum ? '#DC2626' : '#334155'}
                                />
                              ))}
                            </g>
                          </>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* ==================== 3. CỘT PHẢI: CHẾ ĐỘ MAP + KÍCH THƯỚC + BASE MỚI + SỐ + CẢNG ==================== */}
      <aside className="flex h-full w-86 shrink-0 flex-col justify-between border-l border-[#2A3F66] bg-[#0B1527] p-3.5">
        <div className="space-y-2.5 overflow-y-auto pr-0.5">
          {/* MỤC 1: TÊN MAP, CHỌN BẢN CHƠI (BASIC 2-4, 5-6, SEAFARERS...) & KÍCH THƯỚC */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex gap-2">
              <input
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder="Đặt tên bản đồ..."
                className="min-w-0 flex-1 rounded-xl border border-[#2A3F66] bg-[#07111F] px-3 py-1.5 text-xs font-extrabold text-white focus:border-amber-400 focus:outline-none"
              />
              <div
                title="Điểm Chiến Thắng (VP) mục tiêu của Map"
                className="flex items-center gap-1 rounded-xl border border-[#2A3F66] bg-[#07111F] px-2 py-1 text-[10.5px] font-black text-amber-300"
              >
                <button
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      victoryPointsToWin: Math.max(8, p.victoryPointsToWin - 1),
                    }))
                  }
                  className="cursor-pointer px-1 text-slate-300 hover:text-white"
                >
                  −
                </button>
                <span>{draft.victoryPointsToWin}VP</span>
                <button
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      victoryPointsToWin: Math.min(18, p.victoryPointsToWin + 1),
                    }))
                  }
                  className="cursor-pointer px-1 text-slate-300 hover:text-white"
                >
                  +
                </button>
              </div>
            </div>

            {/* Chọn bản mở rộng / số người chơi dùng Map này */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[10px] font-black text-purple-300 uppercase">
                <span>Dùng Cho Bản / Chế Độ Chơi</span>
                <span className="text-[9.5px] font-bold text-slate-400">Chọn 1 hoặc nhiều</span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {MAP_GAME_MODES.map((gm) => {
                  const selected = (draft.gameModes ?? []).includes(gm.id);
                  return (
                    <button
                      key={gm.id}
                      type="button"
                      onClick={() => toggleGameMode(gm.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-2 py-1 text-left text-[10px] font-extrabold transition ${
                        selected
                          ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                          : 'border-[#2A3F66] bg-[#07111F] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate">{gm.shortLabel}</span>
                      <span
                        style={{ color: gm.accentHex }}
                        className="ml-1 text-[9px] font-black"
                      >
                        {selected ? '✓' : gm.playerRange.replace(' người', 'p')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[10px] font-black text-sky-300 uppercase">
              <span>1. Kích Thước Khung</span>
              <span className="text-amber-300">
                Cạnh {draft.edgeLengthA}×{draft.edgeLengthB} ({draft.slots.length} ô)
              </span>
            </div>

            <div className="mt-1 grid grid-cols-3 gap-1">
              {QUICK_SIZES.map((sz) => {
                const active = draft.edgeLengthA === sz.a && draft.edgeLengthB === sz.b;
                return (
                  <button
                    key={sz.label}
                    onClick={() => handleResizeMap(sz.a, sz.b)}
                    className={`cursor-pointer rounded-lg py-1 text-[9.5px] font-extrabold transition ${
                      active
                        ? 'bg-sky-400 text-slate-950 shadow'
                        : 'border border-[#2A3F66] bg-[#07111F] text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {sz.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <div className="flex items-center justify-between rounded-xl bg-[#07111F] px-2.5 py-1 text-[10px] font-bold text-slate-300">
                <span>Cạnh A:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleResizeMap(draft.edgeLengthA - 1, draft.edgeLengthB)}
                    className="h-5 w-5 cursor-pointer rounded bg-[#162642] text-white"
                  >
                    −
                  </button>
                  <span className="font-black text-amber-300">{draft.edgeLengthA}</span>
                  <button
                    onClick={() => handleResizeMap(draft.edgeLengthA + 1, draft.edgeLengthB)}
                    className="h-5 w-5 cursor-pointer rounded bg-[#162642] text-white"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#07111F] px-2.5 py-1 text-[10px] font-bold text-slate-300">
                <span>Cạnh B:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleResizeMap(draft.edgeLengthA, draft.edgeLengthB - 1)}
                    className="h-5 w-5 cursor-pointer rounded bg-[#162642] text-white"
                  >
                    −
                  </button>
                  <span className="font-black text-amber-300">{draft.edgeLengthB}</span>
                  <button
                    onClick={() => handleResizeMap(draft.edgeLengthA, draft.edgeLengthB + 1)}
                    className="h-5 w-5 cursor-pointer rounded bg-[#162642] text-white"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* MỤC 2: BASE TÀI NGUYÊN MỚI (KÈM Ô RANDOM & BIỂN) */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-amber-300 uppercase">
                2. Chọn Base Tài Nguyên Mới
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={setAllTerrainsRandom}
                  className="cursor-pointer rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-300 hover:bg-amber-400 hover:text-slate-950"
                >
                  Tất cả Random
                </button>
                <button
                  onClick={shuffleTerrainsPreview}
                  title="Trộn ngẫu nhiên các ô địa hình"
                  className="cursor-pointer rounded-md bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                >
                  <Shuffle className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {TERRAIN_TILES.map((item) => {
                const selected = brush.mode === 'terrain' && brush.terrain === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setPreviewMode('2d');
                      setBrush({ mode: 'terrain', terrain: item.id });
                    }}
                    className={`flex cursor-pointer flex-col items-center rounded-xl border p-1.5 transition ${
                      selected
                        ? 'border-amber-300 bg-amber-400/25 ring-2 ring-amber-400/50'
                        : 'border-[#2A3F66] bg-[#07111F] hover:border-slate-500'
                    }`}
                  >
                    {item.isBiome ? (
                      <MiniBiomeBadge terrain={item.id as TerrainType} />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-base">
                        {item.icon}
                      </div>
                    )}
                    <span className="mt-0.5 truncate text-[9.5px] font-extrabold text-white">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* MỤC 3: CHỌN SỐ TOKEN */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-emerald-300 uppercase">
                3. Chọn Số Token
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={setAllNumbersRandom}
                  className="cursor-pointer rounded-md bg-sky-400/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-sky-300 hover:bg-sky-400 hover:text-slate-950"
                >
                  Tất cả Random
                </button>
                <button
                  onClick={shuffleNumbersPreview}
                  title="Rải sẵn các số chuẩn"
                  className="cursor-pointer rounded-md bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                >
                  <Shuffle className="h-3 w-3" />
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                setPreviewMode('2d');
                setBrush({ mode: 'number', num: 'random' });
              }}
              className={`mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-1 text-[11px] font-black transition ${
                brush.mode === 'number' && brush.num === 'random'
                  ? 'border-sky-300 bg-sky-400 text-slate-950 shadow'
                  : 'border-sky-400/40 bg-[#07111F] text-sky-300 hover:border-sky-300'
              }`}
            >
              🎲 Số Random (?) — Tự bốc khi vào trận
            </button>

            <div className="mt-1.5 grid grid-cols-5 gap-1">
              {NUMBER_OPTIONS.map((num) => {
                const isRed = num === 6 || num === 8;
                const selected = brush.mode === 'number' && brush.num === num;
                return (
                  <button
                    key={num}
                    onClick={() => {
                      setPreviewMode('2d');
                      setBrush({ mode: 'number', num });
                    }}
                    className={`cursor-pointer rounded-lg border py-1 text-[11px] font-black transition ${
                      selected
                        ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                        : isRed
                          ? 'border-red-500/45 bg-[#07111F] text-red-400 hover:border-red-400'
                          : 'border-[#2A3F66] bg-[#07111F] text-amber-100 hover:border-amber-300'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>

          {/* MỤC 4: SETUP CẢNG BIỂN (3:1 & 2:1 TÀI NGUYÊN) */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] font-black text-sky-300 uppercase">
                <Anchor className="h-3 w-3" /> 4. Setup Cảng ({activeHarborCount})
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={setAutoHarbors}
                  title="Tự động chia đều 9 Cảng chuẩn quanh đảo"
                  className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold transition ${
                    draft.autoPlaceHarborsIfEmpty && draft.harbors.length === 0
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-sky-400/15 text-sky-300 hover:bg-sky-400 hover:text-slate-950'
                  }`}
                >
                  Auto
                </button>
                <button
                  onClick={shuffleCustomHarbors}
                  title="Trộn vị trí Cảng ngẫu nhiên quanh bờ biển"
                  className="cursor-pointer rounded-md bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                >
                  <Shuffle className="h-3 w-3" />
                </button>
                <button
                  onClick={clearAllHarbors}
                  title="Xóa toàn bộ Cảng"
                  className="cursor-pointer rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-rose-300 hover:bg-rose-500 hover:text-white"
                >
                  Xóa hết
                </button>
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {HARBOR_BRUSHES.map((hb) => {
                const selected = brush.mode === 'harbor' && brush.harbor === hb.id;
                return (
                  <button
                    key={hb.id}
                    onClick={() => {
                      setPreviewMode('2d');
                      setBrush({ mode: 'harbor', harbor: hb.id });
                    }}
                    className={`flex cursor-pointer flex-col items-center rounded-lg border px-1 py-1 text-center transition ${
                      selected
                        ? 'border-sky-300 bg-sky-400/25 ring-2 ring-sky-400/50'
                        : 'border-[#2A3F66] bg-[#07111F] hover:border-slate-500'
                    }`}
                  >
                    <span
                      style={{ color: hb.color }}
                      className="text-[10px] font-black leading-tight"
                    >
                      {hb.ratio}
                    </span>
                    <span className="truncate text-[8.5px] font-bold text-slate-200">
                      {hb.label.replace('Cảng ', '').replace('2:1 ', '')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2 NÚT CHÍNH DƯỚI CÙNG */}
        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#2A3F66] pt-2.5">
          <button
            onClick={handleSave}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-400/70 bg-emerald-500/20 py-2.5 text-xs font-black text-emerald-200 hover:bg-emerald-500 hover:text-slate-950"
          >
            <Save className="h-3.5 w-3.5" /> Lưu Map
          </button>
          <button
            onClick={handlePlay}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-105"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Chơi Ngay
          </button>
        </div>
      </aside>
    </main>
  );
};
