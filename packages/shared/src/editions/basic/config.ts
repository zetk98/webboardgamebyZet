import type { DevCardType, HarborType, TerrainType } from '../../core/types.ts';

/**
 * CẤU HÌNH PHIÊN BẢN CATAN CƠ BẢN (BASIC EDITION)
 * - Bản đồ hình Lục Giác Đều cạnh 3 ô (3 - 4 - 5 - 4 - 3 = 19 ô đất)
 * - 9 Cảng biển (4 cảng 3:1 + 5 cảng chuyên biệt 2:1)
 * - 3 đến 4 người chơi, đua tới 10 Điểm Chiến Thắng
 */
export const BASIC_EDITION_CONFIG = {
  id: 'basic' as const,
  name: 'Catan Basic (Bản Cơ Bản)',
  boardSideLength: 3, // Lục giác đều mỗi cạnh 3 ô
  hexRadius: 54,
  minPlayers: 3,
  maxPlayers: 4,
  victoryPointsToWin: 10,

  // 19 tấm địa hình chuẩn bản Basic
  terrains: [
    'wood', 'wood', 'wood', 'wood',
    'sheep', 'sheep', 'sheep', 'sheep',
    'wheat', 'wheat', 'wheat', 'wheat',
    'brick', 'brick', 'brick',
    'ore', 'ore', 'ore',
    'desert',
  ] as TerrainType[],

  // 18 đồng xu số xác suất chuẩn bản Basic
  numbers: [
    2, 3, 3, 4, 4, 5, 5, 6, 6,
    8, 8, 9, 9, 10, 10, 11, 11, 12,
  ],

  // 9 cảng biển bao quanh đảo cạnh 3
  harbors: [
    'generic',
    'wood',
    'generic',
    'brick',
    'sheep',
    'generic',
    'wheat',
    'ore',
    'generic',
  ] as HarborType[],

  // 25 thẻ Phát triển chuẩn bản Basic
  devDeckCounts: {
    knight: 14,
    victory_point: 5,
    road_building: 2,
    year_of_plenty: 2,
    monopoly: 2,
  } as Record<DevCardType, number>,
};
