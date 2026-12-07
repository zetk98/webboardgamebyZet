import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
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
  computeCoordsHorizontalOffset,
  CustomMapPreset,
  CustomMapSlot,
  EditorSlotNumber,
  EditorSlotTerrain,
  generateHexGridByEdgeLengths,
  getRegularHexVertices,
  TerrainType,
} from '@zet/shared';
import { TERRAIN_3D_IMAGE } from '../common/ResourceCard3D';
import { TerrainIllustration } from '../common/TerrainArt';

interface MapVaultStudioViewProps {
  vaultMaps: CustomMapPreset[];
  activeMapId: string;
  onSaveMapToVault: (preset: CustomMapPreset) => void;
  onDeleteMapFromVault: (mapId: string) => void;
  onPlayMapNow: (preset: CustomMapPreset) => void;
}

type ActiveBrush =
  | { mode: 'terrain'; terrain: EditorSlotTerrain }
  | { mode: 'number'; num: EditorSlotNumber };

const HEX_R = 54;

const TERRAIN_TILES: Array<{
  id: EditorSlotTerrain;
  label: string;
  is3D?: boolean;
  icon?: string;
}> = [
  { id: 'random', label: 'Ô Random', icon: '🎲' },
  { id: 'wood', label: 'Gỗ', is3D: true },
  { id: 'brick', label: 'Gạch', is3D: true },
  { id: 'sheep', label: 'Cừu', is3D: true },
  { id: 'wheat', label: 'Lúa', is3D: true },
  { id: 'ore', label: 'Đá', is3D: true },
  { id: 'desert', label: 'Hoang Mạc', is3D: true },
  { id: 'sea', label: 'Nước / Xóa', icon: '🌊' },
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
    slots: preset.slots.map((s) => ({
      ...s,
      coord: { ...s.coord },
      numberToken:
        s.terrain === 'sea' || s.terrain === 'desert'
          ? null
          : (s.numberToken ?? 'random'),
    })),
    harbors: preset.harbors.map((h) => ({ ...h })),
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
  const [zoom, setZoom] = useState<number>(0.94);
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
    setZoom(maxE >= 5 ? 0.64 : maxE === 4 ? 0.78 : 0.94);
  };

  const handleCreateNewMap = () => {
    const coords = generateHexGridByEdgeLengths(3, 3);
    const created: CustomMapPreset = {
      id: `custom_map_${Date.now()}`,
      name: `Map Mới #${vaultMaps.filter((m) => !m.isBuiltIn).length + 1}`,
      description: 'Bản đồ tùy chỉnh trong Kho Map.',
      author: 'Admin',
      updatedAt: new Date().toISOString().slice(0, 10),
      isBuiltIn: false,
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
    setZoom(0.94);
    setToast('✨ Đã tạo khung Map mới!');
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
      };
    });

    const maxE = Math.max(a, b);
    setZoom(maxE >= 5 ? 0.64 : maxE === 4 ? 0.78 : 0.94);
  };

  const paintSlot = (q: number, r: number) => {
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

        // Chế độ đặt Số (chỉ áp dụng lên ô có tài nguyên hoặc ô Random)
        if (s.terrain === 'sea' || s.terrain === 'desert') return s;
        return {
          ...s,
          numberToken: brush.num,
        };
      });

      // Nếu vừa đặt 1 ô Hoang mạc thì chuyển Quân cướp mặc định về ô đó cho gọn
      if (brush.mode === 'terrain' && brush.terrain === 'desert') {
        nextSlots.forEach((s) => {
          s.hasRobber = s.coord.q === q && s.coord.r === r;
        });
      }

      return { ...prev, slots: nextSlots };
    });
  };

  // Nút nhanh: Đặt tất cả ô đất thành Ô Random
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

  // Nút nhanh: Rải sẵn địa hình ngẫu nhiên để xem trước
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
    setToast('🔀 Đã trộn sẵn các ô tài nguyên & hoang mạc!');
  };

  // Nút nhanh: Đặt tất cả số về Số Random (?)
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

  // Nút nhanh: Rải sẵn các con số cụ thể (né 6 & 8 đứng cạnh nhau)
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
    return {
      ...draft,
      id: isSystem ? `custom_map_${Date.now()}` : draft.id,
      name: isSystem
        ? `${draft.name} (Tùy chỉnh)`
        : draft.name.trim() || 'Bản Đồ Mới',
      author: 'Admin',
      isBuiltIn: false,
      updatedAt: new Date().toISOString().slice(0, 10),
      autoRandomizeNumbersIfEmpty: true,
      autoPlaceHarborsIfEmpty: true,
    };
  };

  const handleSave = () => {
    const landCount = draft.slots.filter((s) => s.terrain !== 'sea').length;
    if (landCount < 4) {
      setToast('⚠️ Cần ít nhất 4 ô đất để lưu bản đồ!');
      return;
    }
    const saved = buildSaveablePreset();
    setDraft(saved);
    onSaveMapToVault(saved);
    setToast(`💾 Đã lưu "${saved.name}" vào Kho Map!`);
  };

  const handlePlay = () => {
    const landCount = draft.slots.filter((s) => s.terrain !== 'sea').length;
    if (landCount < 4) {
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

  // Tọa độ lục giác chuẩn tâm (0, 0) — sửa triệt để lỗi clipPath lệch tâm!
  const unitOuterPts = useMemo(
    () =>
      getRegularHexVertices(0, 0, HEX_R - 1.4)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );
  const unitWallPts = useMemo(
    () =>
      getRegularHexVertices(0, 7, HEX_R - 1.4)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );
  const unitClipPts = useMemo(
    () =>
      getRegularHexVertices(0, 0, HEX_R - 2.2)
        .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
    [],
  );

  const qOffset = useMemo(() => {
    const land = draft.slots.filter((s) => s.terrain !== 'sea').map((s) => s.coord);
    return land.length > 0
      ? computeCoordsHorizontalOffset(land)
      : computeCoordsHorizontalOffset(draft.slots.map((s) => s.coord));
  }, [draft.slots]);

  const viewRadius = useMemo(() => {
    let maxDist = 230;
    for (const s of draft.slots) {
      const p = axialToPixel(s.coord.q, s.coord.r, HEX_R, qOffset);
      const d = Math.hypot(p.x, p.y) + HEX_R * 1.45;
      if (d > maxDist) maxDist = d;
    }
    return maxDist / zoom;
  }, [draft.slots, qOffset, zoom]);

  const landCount = draft.slots.filter((s) => s.terrain !== 'sea').length;

  return (
    <main className="flex h-full w-full flex-1 overflow-hidden">
      {/* ==================== 1. CỘT TRÁI GỌN: KHO MAP ==================== */}
      <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[#2A3F66] bg-[#0B1527] p-3">
        <div className="flex items-center justify-between pb-2.5">
          <span className="text-xs font-black tracking-wide text-white uppercase">
            Kho Map ({vaultMaps.length})
          </span>
          <button
            onClick={handleCreateNewMap}
            className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-black text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-3 w-3 stroke-[2.5]" /> Tạo Mới
          </button>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {vaultMaps.map((m) => {
            const active = m.id === draft.id;
            const tilesCnt = m.slots.filter((s) => s.terrain !== 'sea').length;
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
                <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <span>
                    Cạnh {m.edgeLengthA}×{m.edgeLengthB} • {tilesCnt} ô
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

      {/* ==================== 2. SÂN KHẤU BẢN ĐỒ 3D TRỰC QUAN Ở GIỮA ==================== */}
      <section className="relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_center,#124E82_0%,#082644_60%,#041222_100%)]">
        {/* Thanh mảnh hướng dẫn & Zoom */}
        <div className="z-10 flex items-center justify-between px-4 py-2">
          <span className="rounded-full border border-sky-300/25 bg-slate-950/75 px-3 py-1 text-[11px] font-bold text-sky-200 backdrop-blur">
            {brush.mode === 'terrain'
              ? `🖌️ Đang chọn Ô: Click hoặc Kéo chuột lên bản đồ để đặt (${landCount} ô đất)`
              : `🔢 Đang chọn Số: Click hoặc Kéo chuột lên ô để đặt số (${
                  brush.num === 'random' ? 'Số Random ?' : `Số ${brush.num}`
                })`}
          </span>

          <div className="flex items-center gap-1 rounded-xl border border-[#2A3F66] bg-slate-950/80 p-0.5">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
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
        </div>

        {toast && (
          <div className="pointer-events-none absolute top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400 bg-slate-950/95 px-4 py-1.5 text-xs font-extrabold text-amber-200 shadow-2xl">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        <div className="flex-1 overflow-hidden select-none">
          <svg
            viewBox={`${-viewRadius} ${-viewRadius} ${viewRadius * 2} ${viewRadius * 2}`}
            className="h-full w-full"
          >
            <defs>
              {/* ClipPath chuẩn hóa tại gốc (0, 0) để MỌI ô địa hình 3D hiển thị đầy đủ 100%! */}
              <clipPath id="studioUnitHexClip">
                <polygon points={unitClipPts} />
              </clipPath>
              <linearGradient id="randomHexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="50%" stopColor="#1E293B" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
            </defs>

            {draft.slots.map((slot) => {
              const center = axialToPixel(slot.coord.q, slot.coord.r, HEX_R, qOffset);
              const isSea = slot.terrain === 'sea';
              const isRandomTerrain = slot.terrain === 'random';
              const fixedTerrain =
                !isSea && !isRandomTerrain ? (slot.terrain as TerrainType) : null;

              const hasNumberChip = !isSea && slot.terrain !== 'desert' && slot.numberToken !== null;
              const isRandomNumber = slot.numberToken === 'random';
              const numericVal = typeof slot.numberToken === 'number' ? slot.numberToken : null;
              const isRedNum = numericVal === 6 || numericVal === 8;
              const pips = numericVal ? getPips(numericVal) : 0;

              return (
                <g
                  key={`${slot.coord.q}_${slot.coord.r}`}
                  transform={`translate(${center.x}, ${center.y})`}
                  onMouseDown={() => {
                    setDraggingPaint(true);
                    paintSlot(slot.coord.q, slot.coord.r);
                  }}
                  onMouseEnter={() => {
                    if (draggingPaint) paintSlot(slot.coord.q, slot.coord.r);
                  }}
                  className="cursor-pointer"
                >
                  {isSea ? (
                    <g>
                      <polygon
                        points={unitOuterPts}
                        fill="#0284C7"
                        fillOpacity="0.14"
                        stroke="#38BDF8"
                        strokeOpacity="0.38"
                        strokeWidth="1.5"
                        strokeDasharray="5 4"
                      />
                    </g>
                  ) : isRandomTerrain ? (
                    /* Ô TÀI NGUYÊN RANDOM 3D */
                    <g>
                      <polygon points={unitWallPts} fill="#451A03" stroke="#1E0B02" strokeWidth="1.2" />
                      <polygon
                        points={unitOuterPts}
                        fill="url(#randomHexGrad)"
                        stroke="#FBBF24"
                        strokeWidth="2.8"
                      />
                      <text
                        x="0"
                        y="-12"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="18"
                      >
                        🎲
                      </text>
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="8.5"
                        fontWeight="900"
                        fill="#FDE68A"
                      >
                        Ô RANDOM
                      </text>
                    </g>
                  ) : (
                    /* Ô ĐỊA HÌNH 3D THẬT (GỖ, GẠCH, CỪU, LÚA, ĐÁ, HOANG MẠC) */
                    <g>
                      <polygon points={unitWallPts} fill="#4A2810" stroke="#1C0E05" strokeWidth="1.3" />
                      <g clipPath="url(#studioUnitHexClip)">
                        <TerrainIllustration terrain={fixedTerrain!} />
                        <image
                          href={TERRAIN_3D_IMAGE[fixedTerrain!]}
                          x={-HEX_R * 1.04}
                          y={-HEX_R * 1.04}
                          width={HEX_R * 2.08}
                          height={HEX_R * 2.08}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      </g>
                      <polygon points={unitOuterPts} fill="none" stroke="#FDE68A" strokeWidth="2.8" />
                    </g>
                  )}

                  {/* ĐỒNG XU SỐ TRÊN Ô (Số cố định 2..12 HOẶC Số Random '?') */}
                  {hasNumberChip && (
                    <g transform="translate(0, 22)">
                      <circle cx="0" cy="2.2" r="14.5" fill="#020617" opacity="0.55" />
                      {isRandomNumber ? (
                        <>
                          <circle
                            cx="0"
                            cy="0"
                            r="14.5"
                            fill="#1E293B"
                            stroke="#38BDF8"
                            strokeWidth="2"
                          />
                          <text
                            x="0"
                            y="0.5"
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="12.5"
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
                            r="14.5"
                            fill="#FFFDF5"
                            stroke={isRedNum ? '#DC2626' : '#B45309'}
                            strokeWidth="2"
                          />
                          <text
                            x="0"
                            y="-1.5"
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="12.5"
                            fontWeight="900"
                            fill={isRedNum ? '#DC2626' : '#0F172A'}
                          >
                            {numericVal}
                          </text>
                          <g transform="translate(0, 8)">
                            {Array.from({ length: pips }).map((_, idx) => (
                              <circle
                                key={idx}
                                cx={(idx - (pips - 1) / 2) * 3.3}
                                cy="0"
                                r="1.2"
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
      </section>

      {/* ==================== 3. BẢNG TẠO MAP TỐI GIẢN BÊN PHẢI ==================== */}
      <aside className="flex h-full w-82 shrink-0 flex-col justify-between border-l border-[#2A3F66] bg-[#0B1527] p-3.5">
        <div className="space-y-3 overflow-y-auto pr-0.5">
          {/* MỤC 1: TÊN & KÍCH THƯỚC MAP */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <input
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="Đặt tên bản đồ..."
              className="w-full rounded-xl border border-[#2A3F66] bg-[#07111F] px-3 py-1.5 text-xs font-extrabold text-white focus:border-amber-400 focus:outline-none"
            />

            <div className="mt-2.5 flex items-center justify-between text-[10.5px] font-black text-sky-300 uppercase">
              <span>1. Kích Thước Map</span>
              <span className="text-amber-300">
                Cạnh {draft.edgeLengthA} × {draft.edgeLengthB} ({draft.slots.length} ô)
              </span>
            </div>

            <div className="mt-1.5 grid grid-cols-3 gap-1">
              {QUICK_SIZES.map((sz) => {
                const active = draft.edgeLengthA === sz.a && draft.edgeLengthB === sz.b;
                return (
                  <button
                    key={sz.label}
                    onClick={() => handleResizeMap(sz.a, sz.b)}
                    className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-extrabold transition ${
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

            {/* Chỉnh lẻ 2 cạnh gọn trên 1 hàng */}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-xl bg-[#07111F] px-2.5 py-1 text-[10.5px] font-bold text-slate-300">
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

              <div className="flex items-center justify-between rounded-xl bg-[#07111F] px-2.5 py-1 text-[10.5px] font-bold text-slate-300">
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

          {/* MỤC 2: CHỌN Ô BẢN ĐỒ (KÈM Ô RANDOM) */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-black text-amber-300 uppercase">
                2. Chọn Ô Bản Đồ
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
                  title="Trộn sẵn các ô địa hình"
                  className="cursor-pointer rounded-md bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                >
                  <Shuffle className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {TERRAIN_TILES.map((item) => {
                const selected = brush.mode === 'terrain' && brush.terrain === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setBrush({ mode: 'terrain', terrain: item.id })}
                    className={`flex cursor-pointer flex-col items-center rounded-xl border p-1.5 transition ${
                      selected
                        ? 'border-amber-300 bg-amber-400/25 ring-2 ring-amber-400/50'
                        : 'border-[#2A3F66] bg-[#07111F] hover:border-slate-500'
                    }`}
                  >
                    {item.is3D ? (
                      <img
                        src={TERRAIN_3D_IMAGE[item.id as TerrainType]}
                        alt={item.label}
                        className="h-9 w-9 rounded-lg border border-white/20 object-cover shadow"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-base">
                        {item.icon}
                      </div>
                    )}
                    <span className="mt-1 truncate text-[9.5px] font-extrabold text-white">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* MỤC 3: CHỌN SỐ TRÊN Ô (KÈM SỐ RANDOM) */}
          <div className="rounded-2xl border border-[#2A3F66] bg-[#111E35] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-black text-emerald-300 uppercase">
                3. Chọn Số Trên Ô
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

            {/* Nút Số Random (?) nổi bật giống hệt Ô Random */}
            <button
              onClick={() => setBrush({ mode: 'number', num: 'random' })}
              className={`mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-1.5 text-xs font-black transition ${
                brush.mode === 'number' && brush.num === 'random'
                  ? 'border-sky-300 bg-sky-400 text-slate-950 shadow'
                  : 'border-sky-400/40 bg-[#07111F] text-sky-300 hover:border-sky-300'
              }`}
            >
              🎲 Số Random (?) — Tự bốc khi vào trận
            </button>

            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {NUMBER_OPTIONS.map((num) => {
                const isRed = num === 6 || num === 8;
                const selected = brush.mode === 'number' && brush.num === num;
                return (
                  <button
                    key={num}
                    onClick={() => setBrush({ mode: 'number', num })}
                    className={`cursor-pointer rounded-xl border py-1.5 text-xs font-black transition ${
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
        </div>

        {/* 2 NÚT CHÍNH DƯỚI CÙNG */}
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#2A3F66] pt-2.5">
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
