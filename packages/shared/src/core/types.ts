export type ResourceType = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type TerrainType = ResourceType | 'desert';
export type EditorSlotTerrain = TerrainType | 'sea' | 'random';
export type EditorSlotNumber = number | 'random' | null;
export type HarborType = 'generic' | ResourceType; // generic = 3:1, ResourceType = 2:1

export type PlayerColor = 'red' | 'blue' | 'orange' | 'white';

export type DevCardType =
  | 'knight'
  | 'road_building'
  | 'year_of_plenty'
  | 'monopoly'
  | 'victory_point';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface HexTile {
  id: string;
  coord: AxialCoord;
  terrain: TerrainType;
  numberToken: number | null; // 2..12, null for desert
  hasRobber: boolean;
}

export interface BoardVertex {
  id: string;
  x: number;
  y: number;
  adjacentHexIds: string[];
}

export interface BoardEdge {
  id: string;
  v1Id: string;
  v2Id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  adjacentHexIds: string[];
}

export interface HarborPiece {
  id: string;
  type: HarborType;
  ratio: '3:1' | '2:1';
  edgeId: string;
  v1Id: string;
  v2Id: string;
  v1: Point2D;
  v2: Point2D;
  dockCenter: Point2D;
}

/**
 * Định nghĩa cấu trúc Bản Đồ Tùy Chỉnh trong Kho Map (Admin Map Studio)
 */
export interface CustomMapSlot {
  coord: AxialCoord;
  terrain: EditorSlotTerrain; // 'sea' = xóa ô thành biển, 'random' = tự bốc tài nguyên khi vào ván
  numberToken: EditorSlotNumber; // 2..12 cố định, 'random' = tự bốc số khi vào ván, null = không gắn số
  hasRobber?: boolean;
}

export interface CustomHarborPlacement {
  coastalEdgeKey: string; // Định danh cạnh bờ biển theo tọa độ tâm cạnh làm tròn
  type: HarborType;
}

export type MapGameModeId =
  | 'basic_2_4'
  | 'basic_5_6'
  | 'seafarers_2_4'
  | 'seafarers_5_6'
  | 'cities_knights_2_4'
  | 'cities_knights_5_6'
  | 'traders_barbarians_2_4'
  | 'explorers_pirates_2_4';

export const MAP_GAME_MODES: Array<{
  id: MapGameModeId;
  label: string;
  shortLabel: string;
  playerRange: string;
  accentHex: string;
}> = [
  { id: 'basic_2_4', label: 'Basic 2–4', shortLabel: 'Basic 2-4', playerRange: '2-4 người', accentHex: '#F59E0B' },
  { id: 'basic_5_6', label: 'Basic 5–6', shortLabel: 'Basic 5-6', playerRange: '5-6 người', accentHex: '#FB923C' },
  { id: 'seafarers_2_4', label: 'Seafarers 2–4', shortLabel: 'Seafarers 2-4', playerRange: '2-4 người', accentHex: '#38BDF8' },
  { id: 'seafarers_5_6', label: 'Seafarers 5–6', shortLabel: 'Seafarers 5-6', playerRange: '5-6 người', accentHex: '#0EA5E9' },
  { id: 'cities_knights_2_4', label: 'Cities & Knights 2–4', shortLabel: 'C&K 2-4', playerRange: '2-4 người', accentHex: '#A855F7' },
  { id: 'cities_knights_5_6', label: 'Cities & Knights 5–6', shortLabel: 'C&K 5-6', playerRange: '5-6 người', accentHex: '#C084FC' },
  { id: 'traders_barbarians_2_4', label: 'Traders & Barbarians', shortLabel: 'T&B 2-4', playerRange: '2-4 người', accentHex: '#10B981' },
  { id: 'explorers_pirates_2_4', label: 'Explorers & Pirates', shortLabel: 'E&P 2-4', playerRange: '2-4 người', accentHex: '#F472B6' },
];

export interface CustomMapPreset {
  id: string;
  name: string;
  description: string;
  author: string;
  updatedAt: string;
  isBuiltIn?: boolean;
  gameModes?: MapGameModeId[]; // Các chế độ/bản mở rộng dùng được bản đồ này (VD: basic_2_4, seafarers_5_6...)
  edgeLengthA: number; // Độ dài cạnh chính (2..5)
  edgeLengthB: number; // Độ dài cạnh mở rộng / kéo dài (2..5)
  victoryPointsToWin: number;
  autoRandomizeNumbersIfEmpty: boolean;
  autoPlaceHarborsIfEmpty: boolean;
  slots: CustomMapSlot[];
  harbors: CustomHarborPlacement[];
}

export interface BasicRulesConfig {
  edition: 'basic';
  title: string;
  victoryPointsToWin: number;
  robberHandLimit: number;
  allowSameTeamAdjacentSettlement: boolean;
  robAllOpponentsOnTile: boolean;
  maxRoadsPerPlayer: number;
  maxSettlementsPerPlayer: number;
  maxCitiesPerPlayer: number;
  turnTimerSeconds: number;
  rulesMarkdown: string;
}

export const DEFAULT_BASIC_RULES_CONFIG: BasicRulesConfig = {
  edition: 'basic',
  title: 'Luật Chính Thức Catan Basic — ZetBoardgame',
  victoryPointsToWin: 10,
  robberHandLimit: 7,
  allowSameTeamAdjacentSettlement: true,
  robAllOpponentsOnTile: true,
  maxRoadsPerPlayer: 15,
  maxSettlementsPerPlayer: 5,
  maxCitiesPerPlayer: 4,
  turnTimerSeconds: 90,
  rulesMarkdown: `# Quy Chuẩn Luật Chơi Catan Basic (ZetBoardgame)

1. **Bản Đồ & Quân Cờ:** Đảo lục giác đều cạnh 3 (19 ô đất, 9 cảng biển) hoặc bản đồ tùy chỉnh từ Kho Map Admin.
2. **Đặt Nhà Khởi Đầu (Snake Draft):** Đi xuôi 1→N rồi lùi N→1; đặt nhà thứ 2 nhận ngay tài nguyên quanh đỉnh đó.
3. **Luật Khoảng Cách Đặc Trưng:** Nhà mới phải cách **nhà đối thủ** tối thiểu 2 đoạn đường. Riêng **nhà của chính mình** không bị áp dụng luật khoảng cách (được xây cách 1 đoạn đường).
4. **Luật Số 7 & Quân Cướp:** Ai cầm nhiều hơn giới hạn bài (>7 lá) phải bỏ một nửa số bài. Quân Cướp bay tới ô mới sẽ lần lượt mở xòe bộ bài của **toàn bộ đối thủ** có nhà quanh ô đó để rút 1 lá.
5. **Thẻ Phát Triển (25 lá):** 14 Hiệp Sĩ, 5 Điểm Chiến Thắng (+1 VP ẩn), 2 Mở Đường, 2 Năm Sung Túc, 2 Độc Quyền.`,
};

export interface PlacedBuilding {
  vertexId: string;
  playerId: string;
  playerColor: PlayerColor;
  kind: 'settlement' | 'city';
  actionSeq: number;
}

export interface PlacedRoad {
  edgeId: string;
  playerId: string;
  playerColor: PlayerColor;
  actionSeq: number;
}

export interface OwnedDevCard {
  id: string;
  type: DevCardType;
  boughtTurn: number;
  played: boolean;
}

export interface BoardGraph {
  vertices: BoardVertex[];
  edges: BoardEdge[];
  harbors: HarborPiece[];
  vertexNeighbors: Record<string, string[]>;
  vertexEdges: Record<string, string[]>;
}

export const ALL_RESOURCES: ResourceType[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const RESOURCE_META: Record<
  ResourceType,
  {
    label: string;
    shortLabel: string;
    terrainName: string;
    colorHex: string;
    accentHex: string;
    darkHex: string;
  }
> = {
  wood: {
    label: 'Gỗ Tùng',
    shortLabel: 'Gỗ',
    terrainName: 'Rừng Già',
    colorHex: '#1E6B4B',
    accentHex: '#40916C',
    darkHex: '#12402D',
  },
  brick: {
    label: 'Gạch Nung',
    shortLabel: 'Gạch',
    terrainName: 'Đồi Đất Đỏ',
    colorHex: '#B84A27',
    accentHex: '#E07A5F',
    darkHex: '#7C2D12',
  },
  sheep: {
    label: 'Cừu Non',
    shortLabel: 'Cừu',
    terrainName: 'Đồng Thảo Nguyên',
    colorHex: '#5BB36E',
    accentHex: '#95D5B2',
    darkHex: '#2D6A4F',
  },
  wheat: {
    label: 'Lúa Mạch',
    shortLabel: 'Lúa',
    terrainName: 'Cánh Đồng Vàng',
    colorHex: '#D99B26',
    accentHex: '#FACC15',
    darkHex: '#925E0C',
  },
  ore: {
    label: 'Đá Quặng',
    shortLabel: 'Đá',
    terrainName: 'Đỉnh Núi Xám',
    colorHex: '#56637A',
    accentHex: '#94A3B8',
    darkHex: '#334155',
  },
};

export const DEV_CARD_META: Record<
  DevCardType,
  {
    title: string;
    shortTitle: string;
    basicCount: number;
    timing: string;
    desc: string;
    badge: string;
    themeHex: string;
  }
> = {
  knight: {
    title: 'Hiệp Sĩ (Knight)',
    shortTitle: 'Hiệp Sĩ',
    basicCount: 14,
    timing: 'Đánh trước hoặc sau khi đổ xúc xắc (không dùng ngay trong lượt vừa mua)',
    desc: 'Di chuyển Quân Cướp sang ô đất mới & lần lượt bốc cướp 1 lá bài từ mọi đối thủ có nhà quanh ô đó. Lật đủ ≥ 3 thẻ nhận Quân Đội Mạnh Nhất (+2 VP).',
    badge: '⚔️',
    themeHex: '#EF4444',
  },
  victory_point: {
    title: 'Công Trình Điểm Chiến Thắng (+1 VP)',
    shortTitle: '+1 VP Ẩn',
    basicCount: 5,
    timing: 'Tự động cộng điểm ẩn ngay khi mua (gồm: Thư Viện, Quảng Trường, Tòa Thị Chính, Nhà Thờ, Đại Học)',
    desc: 'Cộng thẳng +1 Điểm Chiến Thắng cho bạn (ẩn với đối thủ cho tới khi bạn đủ 10 VP thắng cuộc). Không tính vào giới hạn 1 thẻ/lượt.',
    badge: '🏛️',
    themeHex: '#F59E0B',
  },
  road_building: {
    title: 'Mở Đường (Road Building)',
    shortTitle: 'Xây 2 Đường',
    basicCount: 2,
    timing: 'Đánh trong lượt chính (không dùng ngay lượt vừa mua)',
    desc: 'Đặt ngay lập tức 2 Con Đường mới hoàn toàn miễn phí trên bản đồ theo đúng luật nối đường.',
    badge: '🛣️',
    themeHex: '#10B981',
  },
  year_of_plenty: {
    title: 'Năm Sung Túc (Year of Plenty)',
    shortTitle: 'Năm Sung Túc',
    basicCount: 2,
    timing: 'Đánh trong lượt chính (không dùng ngay lượt vừa mua)',
    desc: 'Rút ngay lập tức 2 lá tài nguyên bất kỳ (cùng loại hoặc khác loại đều được) từ Ngân hàng về tay để xây dựng ngay trong lượt.',
    badge: '🎁',
    themeHex: '#38BDF8',
  },
  monopoly: {
    title: 'Độc Quyền Thương Mại (Monopoly)',
    shortTitle: 'Độc Quyền',
    basicCount: 2,
    timing: 'Đánh trong lượt chính (không dùng ngay lượt vừa mua)',
    desc: 'Chỉ định 1 loại tài nguyên — tất cả người chơi khác trên bàn bắt buộc phải giao nộp toàn bộ số lá tài nguyên loại đó đang cầm trên tay cho bạn!',
    badge: '👑',
    themeHex: '#A855F7',
  },
};

export const PLAYER_COLOR_HEX: Record<PlayerColor, string> = {
  red: '#EF4444',
  blue: '#3B82F6',
  orange: '#F97316',
  white: '#F1F5F9',
};
