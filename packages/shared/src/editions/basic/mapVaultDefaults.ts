import { generateHexGridByEdgeLengths } from '../../core/hexMath.ts';
import type { CustomMapPreset, EditorSlotTerrain } from '../../core/types.ts';

export function buildDefaultMapVaultPresets(): CustomMapPreset[] {
  // 1. Đảo Basic Chuẩn Cạnh 3 (19 ô Random tự động)
  const coords3x3 = generateHexGridByEdgeLengths(3, 3);
  const basicRandom: CustomMapPreset = {
    id: 'preset_basic_3x3',
    name: 'Đảo Basic Chuẩn (Cạnh 3 × 3)',
    description: '19 ô lục giác đều cạnh 3, tự random tài nguyên & số mỗi ván.',
    author: 'System',
    updatedAt: '2026-12-07',
    isBuiltIn: true,
    gameModes: ['basic_2_4', 'cities_knights_2_4'],
    edgeLengthA: 3,
    edgeLengthB: 3,
    victoryPointsToWin: 10,
    autoRandomizeNumbersIfEmpty: true,
    autoPlaceHarborsIfEmpty: true,
    slots: coords3x3.map((coord) => ({
      coord,
      terrain: coord.q === 0 && coord.r === 0 ? 'desert' : 'random',
      numberToken: coord.q === 0 && coord.r === 0 ? null : 'random',
      hasRobber: coord.q === 0 && coord.r === 0,
    })),
    harbors: [],
  };

  // 2. Quần Đảo Eo Biển Đôi (Cạnh 4 × 4)
  const coords4x4 = generateHexGridByEdgeLengths(4, 4);
  const twinIslands: CustomMapPreset = {
    id: 'preset_twin_archipelago_4x4',
    name: 'Quần Đảo Đôi (Cạnh 4 × 4)',
    description: 'Khung cạnh 4 có eo biển chia đôi 2 đảo lớn, số random mỗi trận.',
    author: 'Admin',
    updatedAt: '2026-12-07',
    isBuiltIn: true,
    gameModes: ['seafarers_2_4', 'seafarers_5_6'],
    edgeLengthA: 4,
    edgeLengthB: 4,
    victoryPointsToWin: 12,
    autoRandomizeNumbersIfEmpty: true,
    autoPlaceHarborsIfEmpty: true,
    slots: coords4x4.map((coord, idx) => {
      const isChannel = coord.r === 0 && coord.q !== 0;
      const isCenter = coord.q === 0 && coord.r === 0;
      const terrains: EditorSlotTerrain[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
      return {
        coord,
        terrain: isChannel ? 'sea' : isCenter ? 'desert' : terrains[idx % 5],
        numberToken: isChannel || isCenter ? null : 'random',
        hasRobber: isCenter,
      };
    }),
    harbors: [],
  };

  // 3. Đại Lục Mở Rộng (Cạnh 3 × 4 = 30 ô)
  const coords3x4 = generateHexGridByEdgeLengths(3, 4);
  const extendedContinent: CustomMapPreset = {
    id: 'preset_continent_3x4',
    name: 'Đại Lục Mở Rộng (Cạnh 3 × 4)',
    description: 'Bản đồ 30 ô tài nguyên rộng rãi.',
    author: 'Admin',
    updatedAt: '2026-12-07',
    isBuiltIn: true,
    gameModes: ['basic_5_6', 'cities_knights_5_6'],
    edgeLengthA: 3,
    edgeLengthB: 4,
    victoryPointsToWin: 12,
    autoRandomizeNumbersIfEmpty: true,
    autoPlaceHarborsIfEmpty: true,
    slots: coords3x4.map((coord) => {
      const isDesert =
        (coord.q === 0 && coord.r === 0) || (coord.q === -1 && coord.r === 2);
      return {
        coord,
        terrain: isDesert ? 'desert' : 'random',
        numberToken: isDesert ? null : 'random',
        hasRobber: coord.q === 0 && coord.r === 0,
      };
    }),
    harbors: [],
  };

  return [basicRandom, twinIslands, extendedContinent];
}
