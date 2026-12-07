import {
  buildBoardGraph,
  generateRegularHexIslandCoords,
} from '../../core/hexMath.ts';
import {
  ALL_RESOURCES,
  DEFAULT_BASIC_RULES_CONFIG,
  RESOURCE_META,
} from '../../core/types.ts';
import type {
  BasicRulesConfig,
  BoardGraph,
  CustomMapPreset,
  DevCardType,
  HarborPiece,
  HexTile,
  OwnedDevCard,
  PlacedBuilding,
  PlacedRoad,
  PlayerColor,
  ResourceType,
  TerrainType,
} from '../../core/types.ts';
import { BASIC_EDITION_CONFIG } from './config.ts';

export type BasicMatchPhase =
  | 'setup_settlement'
  | 'setup_road'
  | 'roll_dice'
  | 'robber_discard'
  | 'robber_move'
  | 'robber_steal' // Lần lượt rút 1 lá bài từ TẤT CẢ đối thủ có nhà quanh ô bị cướp!
  | 'free_roads'
  | 'main_turn'
  | 'finished';

export type ResourceHand = Record<ResourceType, number>;

export interface CatanPlayer {
  id: string;
  username: string;
  color: PlayerColor;
  isBot: boolean;
  seatIndex: number;
  resources: ResourceHand;
  devCards: OwnedDevCard[];
  knightsPlayed: number;
  longestRoadLength: number;
  roadsLeft: number;
  settlementsLeft: number;
  citiesLeft: number;
}

export interface PendingDiscard {
  playerId: string;
  requiredCount: number;
}

export interface HarvestSummaryItem {
  tileId: string;
  terrain: ResourceType;
  amount: number;
}

export interface BasicMatchState {
  edition: 'basic';
  mapName: string;
  victoryPointsToWin: number;
  rulesConfig: BasicRulesConfig;
  hexRadius: number;
  tiles: HexTile[];
  graph: BoardGraph;
  players: CatanPlayer[];
  roads: PlacedRoad[];
  buildings: PlacedBuilding[];
  devDeck: DevCardType[];

  phase: BasicMatchPhase;
  returnPhaseAfterRobber: 'roll_dice' | 'main_turn';
  turnNumber: number;
  currentPlayerIndex: number;
  actionCounter: number;
  robberActionSeq: number;

  setupQueue: number[];
  setupStepIndex: number;
  pendingSetupVertexId: string | null;

  lastDice: [number, number] | null;
  lastRollerPlayerId: string | null;
  lastHarvestTiles: HarvestSummaryItem[];
  diceRollSeq: number;

  pendingDiscards: PendingDiscard[];
  pendingStealQueue: string[]; // Hàng đợi các đối thủ quanh ô mới sẽ lần lượt bị cướp 1 lá
  lastStolenEvent: {
    seq: number;
    thiefId: string;
    victimId: string;
    resource: ResourceType;
  } | null;

  freeRoadsRemaining: number;
  devCardPlayedThisTurn: boolean;

  longestRoadHolderId: string | null;
  largestArmyHolderId: string | null;
  winnerPlayerId: string | null;

  logs: string[];
}

export const BUILDING_COSTS: Record<'road' | 'settlement' | 'city' | 'dev', ResourceHand> = {
  road: { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 },
  city: { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 },
  dev: { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 },
};

function emptyHand(): ResourceHand {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function totalResources(hand: ResourceHand): number {
  return hand.wood + hand.brick + hand.sheep + hand.wheat + hand.ore;
}

export function canAfford(hand: ResourceHand, cost: ResourceHand): boolean {
  return ALL_RESOURCES.every((r) => hand[r] >= cost[r]);
}

function subtractResources(hand: ResourceHand, cost: Partial<ResourceHand>): ResourceHand {
  const next = { ...hand };
  for (const r of ALL_RESOURCES) {
    next[r] = Math.max(0, next[r] - (cost[r] ?? 0));
  }
  return next;
}

function addResources(hand: ResourceHand, gain: Partial<ResourceHand>): ResourceHand {
  const next = { ...hand };
  for (const r of ALL_RESOURCES) {
    next[r] += gain[r] ?? 0;
  }
  return next;
}

export function generateBasicBoard(): HexTile[] {
  const coords = generateRegularHexIslandCoords(BASIC_EDITION_CONFIG.boardSideLength);

  const areAxialNeighbors = (a: { q: number; r: number }, b: { q: number; r: number }) => {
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
  };

  let bestTiles: HexTile[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    const terrains = shuffle(BASIC_EDITION_CONFIG.terrains);
    const numbers = shuffle(BASIC_EDITION_CONFIG.numbers);
    let numIdx = 0;

    const candidate: HexTile[] = coords.map((coord, i) => {
      const terrain = terrains[i] ?? 'desert';
      const isDesert = terrain === 'desert';
      return {
        id: `hex_${coord.q}_${coord.r}`,
        coord,
        terrain,
        numberToken: isDesert ? null : (numbers[numIdx++] ?? 5),
        hasRobber: isDesert,
      };
    });

    const redTiles = candidate.filter((t) => t.numberToken === 6 || t.numberToken === 8);
    let clumped = false;
    for (let i = 0; i < redTiles.length && !clumped; i++) {
      for (let j = i + 1; j < redTiles.length; j++) {
        if (areAxialNeighbors(redTiles[i].coord, redTiles[j].coord)) {
          clumped = true;
          break;
        }
      }
    }
    bestTiles = candidate;
    if (!clumped) break;
  }

  return bestTiles;
}

function createBasicDevDeck(): DevCardType[] {
  const deck: DevCardType[] = [];
  for (const [type, count] of Object.entries(BASIC_EDITION_CONFIG.devDeckCounts) as Array<
    [DevCardType, number]
  >) {
    for (let i = 0; i < count; i++) deck.push(type);
  }
  return shuffle(deck);
}

export interface PlayerSeatSetup {
  id: string;
  username: string;
  color: PlayerColor;
  isBot: boolean;
}

export function compileCustomMapPreset(preset: CustomMapPreset): {
  tiles: HexTile[];
  graph: BoardGraph;
  hexRadius: number;
} {
  const maxEdge = Math.max(preset.edgeLengthA, preset.edgeLengthB);
  const hexRadius = maxEdge <= 2 ? 60 : maxEdge === 3 ? 54 : maxEdge === 4 ? 43 : 35;

  const landSlots = preset.slots.filter((s) => s.terrain !== 'sea');
  const randomSlotCount = landSlots.filter((s) => s.terrain === 'random').length;
  const hasExplicitDesert = landSlots.some((s) => s.terrain === 'desert');

  // Tạo rổ tài nguyên cân bằng cho các ô đang để 'random'
  const randomTerrainPool: TerrainType[] = [];
  if (!hasExplicitDesert && randomSlotCount > 0) {
    const desertTarget = Math.max(1, Math.floor(landSlots.length / 19));
    for (let i = 0; i < Math.min(desertTarget, randomSlotCount); i++) {
      randomTerrainPool.push('desert');
    }
  }
  const baseResCycle: TerrainType[] = [
    'wood', 'sheep', 'wheat', 'brick', 'ore',
    'wood', 'sheep', 'wheat', 'brick', 'ore',
    'wood', 'sheep', 'wheat',
  ];
  let rcIdx = 0;
  while (randomTerrainPool.length < randomSlotCount) {
    randomTerrainPool.push(baseResCycle[rcIdx % baseResCycle.length]);
    rcIdx++;
  }
  const shuffledRandomTerrains = shuffle(randomTerrainPool);

  let randTerrainIdx = 0;
  const hasExplicitRobber = landSlots.some((s) => s.hasRobber);
  let robberAssigned = false;

  // Bước 1: Chốt địa hình từng ô đất
  const draftTiles = landSlots.map((slot) => {
    const resolvedTerrain: TerrainType =
      slot.terrain === 'random'
        ? (shuffledRandomTerrains[randTerrainIdx++] ?? 'wood')
        : (slot.terrain as TerrainType);

    const isDesert = resolvedTerrain === 'desert';
    const wantsRandomNum =
      !isDesert &&
      (slot.numberToken === 'random' ||
        (slot.numberToken === null && preset.autoRandomizeNumbersIfEmpty));

    let hasRobber = Boolean(slot.hasRobber);
    if (!hasExplicitRobber && !robberAssigned && isDesert) {
      hasRobber = true;
      robberAssigned = true;
    }

    return {
      coord: slot.coord,
      terrain: resolvedTerrain,
      fixedNum: !isDesert && typeof slot.numberToken === 'number' ? slot.numberToken : null,
      wantsRandomNum,
      hasRobber,
    };
  });

  // Bước 2: Phân bổ số cho các ô chọn 'Số Random' (ưu tiên tách số đỏ 6 & 8 không đứng cạnh nhau)
  const randomNumIndices = draftTiles
    .map((t, idx) => (t.wantsRandomNum ? idx : -1))
    .filter((idx) => idx >= 0);

  const baseNumbers = [...BASIC_EDITION_CONFIG.numbers];
  const rawNumPool: number[] = [];
  while (rawNumPool.length < randomNumIndices.length) {
    rawNumPool.push(baseNumbers[rawNumPool.length % baseNumbers.length]);
  }

  const isNeighborCoord = (a: { q: number; r: number }, b: { q: number; r: number }) => {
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
  };

  let chosenRandomNums = shuffle(rawNumPool);
  for (let attempt = 0; attempt < 120; attempt++) {
    const cand = shuffle(rawNumPool);
    const allNums = draftTiles.map((t) => t.fixedNum);
    randomNumIndices.forEach((tileIdx, k) => {
      allNums[tileIdx] = cand[k];
    });

    let redTouch = false;
    for (let i = 0; i < draftTiles.length; i++) {
      if (allNums[i] !== 6 && allNums[i] !== 8) continue;
      for (let j = i + 1; j < draftTiles.length; j++) {
        if (allNums[j] !== 6 && allNums[j] !== 8) continue;
        if (isNeighborCoord(draftTiles[i].coord, draftTiles[j].coord)) {
          redTouch = true;
          break;
        }
      }
      if (redTouch) break;
    }
    chosenRandomNums = cand;
    if (!redTouch) break;
  }

  let rNumCursor = 0;
  const tiles: HexTile[] = draftTiles.map((dt) => ({
    id: `hex_${dt.coord.q}_${dt.coord.r}`,
    coord: dt.coord,
    terrain: dt.terrain,
    numberToken: dt.wantsRandomNum ? (chosenRandomNums[rNumCursor++] ?? 5) : dt.fixedNum,
    hasRobber: dt.hasRobber,
  }));

  if (!tiles.some((t) => t.hasRobber) && tiles.length > 0) {
    const desertTile = tiles.find((t) => t.terrain === 'desert') ?? tiles[0];
    desertTile.hasRobber = true;
  }

  const graph = buildBoardGraph(
    tiles,
    hexRadius,
    preset.autoPlaceHarborsIfEmpty && preset.harbors.length === 0
      ? BASIC_EDITION_CONFIG.harbors
      : [],
    preset.harbors.length > 0 ? preset.harbors : undefined,
  );

  return { tiles, graph, hexRadius };
}

export function createBasicMatch(
  seats: PlayerSeatSetup[],
  customPreset?: CustomMapPreset,
  customRules?: BasicRulesConfig,
): BasicMatchState {
  const validSeats = seats.slice(0, BASIC_EDITION_CONFIG.maxPlayers);
  const rulesConfig: BasicRulesConfig = customRules
    ? { ...DEFAULT_BASIC_RULES_CONFIG, ...customRules }
    : { ...DEFAULT_BASIC_RULES_CONFIG };

  let hexRadius = BASIC_EDITION_CONFIG.hexRadius;
  let tiles: HexTile[];
  let graph: BoardGraph;
  let mapName = BASIC_EDITION_CONFIG.name;
  let victoryPointsToWin = rulesConfig.victoryPointsToWin;

  if (customPreset) {
    const compiled = compileCustomMapPreset(customPreset);
    tiles = compiled.tiles;
    graph = compiled.graph;
    hexRadius = compiled.hexRadius;
    mapName = customPreset.name;
    victoryPointsToWin = customRules
      ? rulesConfig.victoryPointsToWin
      : customPreset.victoryPointsToWin;
  } else {
    tiles = generateBasicBoard();
    graph = buildBoardGraph(tiles, hexRadius, BASIC_EDITION_CONFIG.harbors);
  }

  const players: CatanPlayer[] = validSeats.map((s, idx) => ({
    id: s.id,
    username: s.username,
    color: s.color,
    isBot: s.isBot,
    seatIndex: idx,
    resources: emptyHand(),
    devCards: [],
    knightsPlayed: 0,
    longestRoadLength: 0,
    roadsLeft: rulesConfig.maxRoadsPerPlayer,
    settlementsLeft: rulesConfig.maxSettlementsPerPlayer,
    citiesLeft: rulesConfig.maxCitiesPerPlayer,
  }));

  const forward = players.map((_, i) => i);
  const backward = [...forward].reverse();
  const setupQueue = [...forward, ...backward];

  return {
    edition: 'basic',
    mapName,
    victoryPointsToWin,
    rulesConfig,
    hexRadius,
    tiles,
    graph,
    players,
    roads: [],
    buildings: [],
    devDeck: createBasicDevDeck(),
    phase: 'setup_settlement',
    returnPhaseAfterRobber: 'main_turn',
    turnNumber: 1,
    currentPlayerIndex: setupQueue[0] ?? 0,
    actionCounter: 1,
    robberActionSeq: 0,
    setupQueue,
    setupStepIndex: 0,
    pendingSetupVertexId: null,
    lastDice: null,
    lastRollerPlayerId: null,
    lastHarvestTiles: [],
    diceRollSeq: 0,
    pendingDiscards: [],
    pendingStealQueue: [],
    lastStolenEvent: null,
    freeRoadsRemaining: 0,
    devCardPlayedThisTurn: false,
    longestRoadHolderId: null,
    largestArmyHolderId: null,
    winnerPlayerId: null,
    logs: [
      `🏁 Bắt đầu "${mapName}" (${tiles.length} Ô • ${graph.harbors.length} Cảng • Đua ${victoryPointsToWin} VP)!`,
      `👉 ${players[0]?.username}: Chọn 1 Đỉnh xanh để đặt Khu định cư đầu tiên.`,
    ],
  };
}

export function getActingPlayerId(state: BasicMatchState): string {
  if (state.phase === 'setup_settlement' || state.phase === 'setup_road') {
    const idx = state.setupQueue[state.setupStepIndex] ?? 0;
    return state.players[idx].id;
  }
  if (state.phase === 'robber_discard' && state.pendingDiscards.length > 0) {
    return state.pendingDiscards[0].playerId;
  }
  return state.players[state.currentPlayerIndex].id;
}

export function getPlayerVictoryPoints(
  state: BasicMatchState,
  playerId: string,
): { publicVP: number; totalVP: number; hiddenVP: number } {
  let publicVP = 0;
  for (const b of state.buildings) {
    if (b.playerId === playerId) publicVP += b.kind === 'city' ? 2 : 1;
  }
  if (state.longestRoadHolderId === playerId) publicVP += 2;
  if (state.largestArmyHolderId === playerId) publicVP += 2;

  const p = state.players.find((x) => x.id === playerId);
  const hiddenVP = p ? p.devCards.filter((c) => c.type === 'victory_point').length : 0;
  return { publicVP, totalVP: publicVP + hiddenVP, hiddenVP };
}

export function getPlayerHarborRates(
  state: BasicMatchState,
  playerId: string,
): {
  rates: Record<ResourceType, 2 | 3 | 4>;
  ownedHarbors: HarborPiece[];
} {
  const myVertices = new Set(
    state.buildings.filter((b) => b.playerId === playerId).map((b) => b.vertexId),
  );

  const ownedHarbors = state.graph.harbors.filter(
    (h) => myVertices.has(h.v1Id) || myVertices.has(h.v2Id),
  );

  const hasGeneric3to1 = ownedHarbors.some((h) => h.type === 'generic');
  const baseRate: 3 | 4 = hasGeneric3to1 ? 3 : 4;

  const rates: Record<ResourceType, 2 | 3 | 4> = {
    wood: baseRate,
    brick: baseRate,
    sheep: baseRate,
    wheat: baseRate,
    ore: baseRate,
  };

  for (const h of ownedHarbors) {
    if (h.type !== 'generic') rates[h.type] = 2;
  }

  return { rates, ownedHarbors };
}

/**
 * Tìm các đỉnh hợp lệ để đặt Khu Định Cư:
 * - Đỉnh phải chưa có nhà của ai.
 * - LUẬT KHOẢNG CÁCH: Chỉ chặn nếu đỉnh kề 1 cạnh có nhà ĐỐI THỦ (nhà cùng 1 đội của chính mình KHÔNG bị chặn!).
 * - Trong ván chính phải nối với Đường của chính mình.
 */
export function getAvailableSettlementSpotsOnBoard(
  state: BasicMatchState,
  playerId: string,
  isSetup: boolean,
): string[] {
  const allOccupiedVertices = new Set(state.buildings.map((b) => b.vertexId));
  const allowOwnAdj = state.rulesConfig?.allowSameTeamAdjacentSettlement ?? true;
  const distanceBlockingVertices = new Set(
    state.buildings
      .filter((b) => (allowOwnAdj ? b.playerId !== playerId : true))
      .map((b) => b.vertexId),
  );
  const myRoadVertices = new Set<string>();
  const edgeById = new Map(state.graph.edges.map((e) => [e.id, e]));

  for (const r of state.roads) {
    if (r.playerId === playerId) {
      const edge = edgeById.get(r.edgeId);
      if (edge) {
        myRoadVertices.add(edge.v1Id);
        myRoadVertices.add(edge.v2Id);
      }
    }
  }

  return state.graph.vertices
    .filter((v) => {
      if (allOccupiedVertices.has(v.id)) return false;
      const neighbors = state.graph.vertexNeighbors[v.id] ?? [];
      if (neighbors.some((nId) => distanceBlockingVertices.has(nId))) return false;
      if (!isSetup && !myRoadVertices.has(v.id)) return false;
      return true;
    })
    .map((v) => v.id);
}

export function getLegalSettlementVertices(
  state: BasicMatchState,
  playerId: string,
): string[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.settlementsLeft <= 0) return [];

  const isSetup = state.phase === 'setup_settlement';
  if (!isSetup && state.phase !== 'main_turn') return [];
  if (getActingPlayerId(state) !== playerId) return [];
  if (!isSetup && !canAfford(player.resources, BUILDING_COSTS.settlement)) return [];

  return getAvailableSettlementSpotsOnBoard(state, playerId, isSetup);
}

export function getLegalRoadEdges(state: BasicMatchState, playerId: string): string[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.roadsLeft <= 0) return [];
  if (getActingPlayerId(state) !== playerId) return [];

  const isSetup = state.phase === 'setup_road';
  const isFreeRoad = state.phase === 'free_roads' && state.freeRoadsRemaining > 0;
  const isNormalBuild = state.phase === 'main_turn';

  if (!isSetup && !isFreeRoad && !isNormalBuild) return [];
  if (isNormalBuild && !canAfford(player.resources, BUILDING_COSTS.road)) return [];

  const occupiedEdges = new Set(state.roads.map((r) => r.edgeId));
  const edgeById = new Map(state.graph.edges.map((e) => [e.id, e]));

  if (isSetup) {
    if (!state.pendingSetupVertexId) return [];
    return state.graph.edges
      .filter(
        (e) =>
          !occupiedEdges.has(e.id) &&
          (e.v1Id === state.pendingSetupVertexId || e.v2Id === state.pendingSetupVertexId),
      )
      .map((e) => e.id);
  }

  const buildingAtVertex = new Map(state.buildings.map((b) => [b.vertexId, b]));
  const myEdgesAtVertex = new Map<string, number>();
  for (const r of state.roads) {
    if (r.playerId === playerId) {
      const edge = edgeById.get(r.edgeId);
      if (edge) {
        myEdgesAtVertex.set(edge.v1Id, (myEdgesAtVertex.get(edge.v1Id) ?? 0) + 1);
        myEdgesAtVertex.set(edge.v2Id, (myEdgesAtVertex.get(edge.v2Id) ?? 0) + 1);
      }
    }
  }

  const canConnectAtVertex = (vId: string): boolean => {
    const b = buildingAtVertex.get(vId);
    if (b) return b.playerId === playerId;
    return (myEdgesAtVertex.get(vId) ?? 0) > 0;
  };

  return state.graph.edges
    .filter(
      (e) => !occupiedEdges.has(e.id) && (canConnectAtVertex(e.v1Id) || canConnectAtVertex(e.v2Id)),
    )
    .map((e) => e.id);
}

export function getLegalCityVertices(state: BasicMatchState, playerId: string): string[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.citiesLeft <= 0) return [];
  if (getActingPlayerId(state) !== playerId || state.phase !== 'main_turn') return [];
  if (!canAfford(player.resources, BUILDING_COSTS.city)) return [];

  return state.buildings
    .filter((b) => b.playerId === playerId && b.kind === 'settlement')
    .map((b) => b.vertexId);
}

/**
 * Giải thích chính xác bằng tiếng Việt vì sao một hành động xây dựng đang chưa thực hiện được
 */
export function explainBuildAvailability(
  state: BasicMatchState,
  playerId: string,
  kind: 'road' | 'settlement' | 'city',
): string | null {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 'Không tìm thấy người chơi.';
  if (getActingPlayerId(state) !== playerId) return 'Chưa tới lượt của bạn.';
  if (state.phase === 'roll_dice') return 'Bạn phải Đổ Xúc Xắc đầu lượt trước khi xây dựng!';
  if (state.phase !== 'main_turn') return 'Hãy hoàn tất hành động hiện tại trên bàn trước.';

  if (kind === 'road') {
    if (player.roadsLeft <= 0) return 'Bạn đã dùng hết tối đa 15 Con Đường trong kho!';
    if (!canAfford(player.resources, BUILDING_COSTS.road)) {
      return 'Chưa đủ tài nguyên xây Đường (cần 1 Gỗ + 1 Gạch).';
    }
    if (getLegalRoadEdges(state, playerId).length === 0) {
      return 'Không còn cạnh trống nào nối với mạng đường/nhà của bạn.';
    }
    return null;
  }

  if (kind === 'settlement') {
    if (player.settlementsLeft <= 0) {
      return 'Bạn đã đặt hết 5/5 Nhà trên bàn! Hãy nâng cấp 1 Nhà lên Thành Phố để thu hồi quân Nhà về kho.';
    }
    if (!canAfford(player.resources, BUILDING_COSTS.settlement)) {
      return 'Chưa đủ tài nguyên xây Nhà (cần 1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa).';
    }
    const spots = getAvailableSettlementSpotsOnBoard(state, playerId, false);
    if (spots.length === 0) {
      return 'Bạn đã đủ bài, nhưng mọi đỉnh trên mạng Đường của bạn hiện đã có nhà hoặc đang sát cạnh nhà ĐỐI THỦ! Hãy nối thêm 1 đoạn Đường ra chỗ trống nhé.';
    }
    return null;
  }

  if (player.citiesLeft <= 0) return 'Bạn đã xây tối đa 4/4 Thành Phố!';
  if (!canAfford(player.resources, BUILDING_COSTS.city)) {
    return 'Chưa đủ tài nguyên nâng cấp Thành Phố (cần 2 Lúa + 3 Đá).';
  }
  const hasSettlement = state.buildings.some(
    (b) => b.playerId === playerId && b.kind === 'settlement',
  );
  if (!hasSettlement) {
    return 'Bạn chưa có Khu Định Cư nào trên bản đồ để nâng cấp lên Thành Phố!';
  }
  return null;
}

export function computeLongestRoadLength(
  graph: BoardGraph,
  roads: PlacedRoad[],
  buildings: PlacedBuilding[],
  playerId: string,
): number {
  const myEdgeIds = new Set(roads.filter((r) => r.playerId === playerId).map((r) => r.edgeId));
  if (myEdgeIds.size === 0) return 0;

  const edgeById = new Map(graph.edges.map((e) => [e.id, e]));
  const opponentVertices = new Set(
    buildings.filter((b) => b.playerId !== playerId).map((b) => b.vertexId),
  );

  const myVertices = new Set<string>();
  for (const eId of myEdgeIds) {
    const e = edgeById.get(eId)!;
    myVertices.add(e.v1Id);
    myVertices.add(e.v2Id);
  }

  let best = 0;
  const visitedEdges = new Set<string>();

  const dfs = (currentVertexId: string, lengthSoFar: number, isStart: boolean) => {
    if (lengthSoFar > best) best = lengthSoFar;
    if (!isStart && opponentVertices.has(currentVertexId)) return;

    const adjEdges = graph.vertexEdges[currentVertexId] ?? [];
    for (const eId of adjEdges) {
      if (!myEdgeIds.has(eId) || visitedEdges.has(eId)) continue;
      const edge = edgeById.get(eId)!;
      const nextV = edge.v1Id === currentVertexId ? edge.v2Id : edge.v1Id;
      visitedEdges.add(eId);
      dfs(nextV, lengthSoFar + 1, false);
      visitedEdges.delete(eId);
    }
  };

  for (const vId of myVertices) dfs(vId, 0, true);
  return best;
}

function recalculateAwardsAndWinner(state: BasicMatchState): BasicMatchState {
  const updatedPlayers = state.players.map((p) => ({
    ...p,
    longestRoadLength: computeLongestRoadLength(state.graph, state.roads, state.buildings, p.id),
  }));

  let nextLongestHolder = state.longestRoadHolderId;
  const maxLen = Math.max(0, ...updatedPlayers.map((p) => p.longestRoadLength));
  if (maxLen < 5) {
    nextLongestHolder = null;
  } else {
    const topPlayers = updatedPlayers.filter((p) => p.longestRoadLength === maxLen);
    if (nextLongestHolder && topPlayers.some((p) => p.id === nextLongestHolder)) {
      // Giữ nguyên
    } else if (topPlayers.length === 1) {
      nextLongestHolder = topPlayers[0].id;
    } else {
      nextLongestHolder = null;
    }
  }

  let nextArmyHolder = state.largestArmyHolderId;
  const currentHolderKnights = nextArmyHolder
    ? (updatedPlayers.find((p) => p.id === nextArmyHolder)?.knightsPlayed ?? 0)
    : 2;

  for (const p of updatedPlayers) {
    if (p.knightsPlayed >= 3 && p.knightsPlayed > currentHolderKnights) {
      nextArmyHolder = p.id;
    }
  }

  const nextState: BasicMatchState = {
    ...state,
    players: updatedPlayers,
    longestRoadHolderId: nextLongestHolder,
    largestArmyHolderId: nextArmyHolder,
  };

  if (nextLongestHolder && nextLongestHolder !== state.longestRoadHolderId) {
    const holder = updatedPlayers.find((p) => p.id === nextLongestHolder);
    if (holder) {
      nextState.logs = [
        `🏆 ${holder.username} giành danh hiệu Con Đường Dài Nhất (${holder.longestRoadLength} đoạn, +2 VP)!`,
        ...nextState.logs.slice(0, 18),
      ];
    }
  }
  if (nextArmyHolder && nextArmyHolder !== state.largestArmyHolderId) {
    const holder = updatedPlayers.find((p) => p.id === nextArmyHolder);
    if (holder) {
      nextState.logs = [
        `🛡️ ${holder.username} giành danh hiệu Quân Đội Mạnh Nhất (${holder.knightsPlayed} Hiệp sĩ, +2 VP)!`,
        ...nextState.logs.slice(0, 18),
      ];
    }
  }

  const actingId = getActingPlayerId(nextState);
  const vp = getPlayerVictoryPoints(nextState, actingId);
  if (vp.totalVP >= nextState.victoryPointsToWin && nextState.phase !== 'finished') {
    const winner = nextState.players.find((p) => p.id === actingId)!;
    return {
      ...nextState,
      phase: 'finished',
      winnerPlayerId: winner.id,
      logs: [
        `🏆 ${winner.username} chạm ${vp.totalVP} VP và chiến thắng ván Catan Basic!`,
        ...nextState.logs.slice(0, 14),
      ],
    };
  }

  return nextState;
}

function appendLog(state: BasicMatchState, message: string): BasicMatchState {
  return { ...state, logs: [message, ...state.logs.slice(0, 18)] };
}

export function actionPlaceSettlement(
  state: BasicMatchState,
  playerId: string,
  vertexId: string,
): BasicMatchState {
  const legal = getLegalSettlementVertices(state, playerId);
  if (!legal.includes(vertexId)) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  const isSetup = state.phase === 'setup_settlement';
  const isSecondSetupRound = isSetup && state.setupStepIndex >= state.players.length;
  const nextSeq = state.actionCounter + 1;

  const nextHand = isSetup
    ? { ...player.resources }
    : subtractResources(player.resources, BUILDING_COSTS.settlement);

  const gainedLabels: string[] = [];
  if (isSecondSetupRound) {
    const vertex = state.graph.vertices.find((v) => v.id === vertexId)!;
    for (const hId of vertex.adjacentHexIds) {
      const tile = state.tiles.find((t) => t.id === hId);
      if (tile && tile.terrain !== 'desert') {
        nextHand[tile.terrain] += 1;
        gainedLabels.push(RESOURCE_META[tile.terrain].shortLabel);
      }
    }
  }

  const nextBuildings: PlacedBuilding[] = [
    ...state.buildings,
    {
      vertexId,
      playerId,
      playerColor: player.color,
      kind: 'settlement',
      actionSeq: nextSeq,
    },
  ];

  const nextPlayers = state.players.map((p) =>
    p.id === playerId
      ? { ...p, resources: nextHand, settlementsLeft: p.settlementsLeft - 1 }
      : p,
  );

  let next: BasicMatchState = {
    ...state,
    actionCounter: nextSeq,
    players: nextPlayers,
    buildings: nextBuildings,
    pendingSetupVertexId: isSetup ? vertexId : null,
    phase: isSetup ? 'setup_road' : state.phase,
  };

  const bonus = gainedLabels.length > 0 ? ` (+${gainedLabels.join(', ')})` : '';
  const reachedHarbor = state.graph.harbors.find(
    (h) => h.v1Id === vertexId || h.v2Id === vertexId,
  );
  next = appendLog(next, `🏠 ${player.username} xây Khu định cư${bonus}.`);
  if (reachedHarbor) {
    const harborLabel =
      reachedHarbor.type === 'generic'
        ? 'Cảng 3:1 (?)'
        : `Cảng 2:1 ${RESOURCE_META[reachedHarbor.type].shortLabel}`;
    next = appendLog(next, `⚓ ${player.username} đã tiến đến ${harborLabel}!`);
  }
  return recalculateAwardsAndWinner(next);
}

export function actionPlaceRoad(
  state: BasicMatchState,
  playerId: string,
  edgeId: string,
): BasicMatchState {
  const legal = getLegalRoadEdges(state, playerId);
  if (!legal.includes(edgeId)) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  const isSetup = state.phase === 'setup_road';
  const isFree = state.phase === 'free_roads';
  const nextSeq = state.actionCounter + 1;

  const nextHand =
    isSetup || isFree
      ? player.resources
      : subtractResources(player.resources, BUILDING_COSTS.road);

  const nextRoads: PlacedRoad[] = [
    ...state.roads,
    { edgeId, playerId, playerColor: player.color, actionSeq: nextSeq },
  ];

  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, resources: nextHand, roadsLeft: p.roadsLeft - 1 } : p,
  );

  let nextPhase: BasicMatchPhase = state.phase;
  let nextSetupStep = state.setupStepIndex;
  let nextCurrentIdx = state.currentPlayerIndex;
  let nextFreeRoads = state.freeRoadsRemaining;
  let extraLog = '';

  if (isSetup) {
    nextSetupStep += 1;
    // Nếu đã xong vòng đặt nhà khởi đầu HOẶC bản đồ nhỏ không còn đỉnh hợp lệ nào cho người kế tiếp -> vào Vòng 1 luôn!
    const tempStateCheck: BasicMatchState = {
      ...state,
      buildings: state.buildings,
      roads: nextRoads,
    };
    const nextSeatIdx = state.setupQueue[nextSetupStep] ?? 0;
    const nextSeatId = state.players[nextSeatIdx]?.id ?? state.players[0].id;
    const hasSpotsForNext =
      nextSetupStep < state.setupQueue.length &&
      getAvailableSettlementSpotsOnBoard(tempStateCheck, nextSeatId, true).length > 0;

    if (nextSetupStep >= state.setupQueue.length || !hasSpotsForNext) {
      nextPhase = 'roll_dice';
      nextCurrentIdx = 0;
      extraLog = `🎉 Bắt đầu Vòng 1 — Tới lượt ${state.players[0].username} đổ xúc xắc!`;
    } else {
      nextPhase = 'setup_settlement';
      nextCurrentIdx = nextSeatIdx;
    }
  } else if (isFree) {
    nextFreeRoads = Math.max(0, state.freeRoadsRemaining - 1);
    if (nextFreeRoads === 0 || nextPlayers.find((p) => p.id === playerId)!.roadsLeft === 0) {
      nextPhase = 'main_turn';
    }
  }

  let next: BasicMatchState = {
    ...state,
    actionCounter: nextSeq,
    players: nextPlayers,
    roads: nextRoads,
    phase: nextPhase,
    setupStepIndex: nextSetupStep,
    currentPlayerIndex: nextCurrentIdx,
    pendingSetupVertexId: null,
    freeRoadsRemaining: nextFreeRoads,
  };

  next = appendLog(next, `🛣️ ${player.username} đặt 1 Con Đường.`);
  if (extraLog) next = appendLog(next, extraLog);
  return recalculateAwardsAndWinner(next);
}

export function actionUpgradeCity(
  state: BasicMatchState,
  playerId: string,
  vertexId: string,
): BasicMatchState {
  const legal = getLegalCityVertices(state, playerId);
  if (!legal.includes(vertexId)) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  const nextHand = subtractResources(player.resources, BUILDING_COSTS.city);
  const nextSeq = state.actionCounter + 1;

  const nextBuildings = state.buildings.map((b) =>
    b.vertexId === vertexId ? { ...b, kind: 'city' as const, actionSeq: nextSeq } : b,
  );

  const nextPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          resources: nextHand,
          citiesLeft: p.citiesLeft - 1,
          settlementsLeft: p.settlementsLeft + 1,
        }
      : p,
  );

  let next: BasicMatchState = {
    ...state,
    actionCounter: nextSeq,
    players: nextPlayers,
    buildings: nextBuildings,
  };
  next = appendLog(next, `🏰 ${player.username} nâng cấp Nhà thành Thành Phố (+2 VP)!`);
  return recalculateAwardsAndWinner(next);
}

export function actionRollDice(
  state: BasicMatchState,
  playerId: string,
  forcedDice?: [number, number],
): BasicMatchState {
  if (state.phase !== 'roll_dice' || getActingPlayerId(state) !== playerId) return state;

  const d1 = forcedDice ? forcedDice[0] : Math.floor(Math.random() * 6) + 1;
  const d2 = forcedDice ? forcedDice[1] : Math.floor(Math.random() * 6) + 1;
  const sum = d1 + d2;
  const roller = state.players.find((p) => p.id === playerId)!;
  const nextRollSeq = state.diceRollSeq + 1;

  if (sum === 7) {
    const handLimit = state.rulesConfig?.robberHandLimit ?? 7;
    const pendingDiscards: PendingDiscard[] = state.players
      .filter((p) => totalResources(p.resources) >= handLimit)
      .map((p) => ({
        playerId: p.id,
        requiredCount: Math.floor(totalResources(p.resources) / 2),
      }));

    let next: BasicMatchState = {
      ...state,
      lastDice: [d1, d2],
      lastRollerPlayerId: playerId,
      lastHarvestTiles: [],
      diceRollSeq: nextRollSeq,
      pendingDiscards,
      returnPhaseAfterRobber: 'main_turn',
      phase: pendingDiscards.length > 0 ? 'robber_discard' : 'robber_move',
    };

    next = appendLog(
      next,
      pendingDiscards.length > 0
        ? `🦹 ${roller.username} đổ SỐ 7 (${d1}+${d2})! Ai cầm ≥${handLimit} lá phải chia bỏ 1/2 bài!`
        : `🦹 ${roller.username} đổ SỐ 7 (${d1}+${d2})! Hãy chọn ô đất để Quân Cướp nhảy tới!`,
    );
    return next;
  }

  const gainsByPlayer = new Map<string, ResourceHand>();
  state.players.forEach((p) => gainsByPlayer.set(p.id, emptyHand()));
  const harvestTiles: HarvestSummaryItem[] = [];

  const hitTiles = state.tiles.filter((t) => t.numberToken === sum && !t.hasRobber);
  for (const tile of hitTiles) {
    if (tile.terrain === 'desert') continue;
    let tileYield = 0;
    const adjVertices = state.graph.vertices.filter((v) => v.adjacentHexIds.includes(tile.id));
    for (const v of adjVertices) {
      const b = state.buildings.find((x) => x.vertexId === v.id);
      if (b) {
        const gainAmt = b.kind === 'city' ? 2 : 1;
        const g = gainsByPlayer.get(b.playerId)!;
        g[tile.terrain] += gainAmt;
        tileYield += gainAmt;
      }
    }
    harvestTiles.push({
      tileId: tile.id,
      terrain: tile.terrain,
      amount: tileYield,
    });
  }

  const gainSummaries: string[] = [];
  const nextPlayers = state.players.map((p) => {
    const g = gainsByPlayer.get(p.id)!;
    const count = totalResources(g);
    if (count > 0) gainSummaries.push(`${p.username} +${count}`);
    return { ...p, resources: addResources(p.resources, g) };
  });

  let next: BasicMatchState = {
    ...state,
    lastDice: [d1, d2],
    lastRollerPlayerId: playerId,
    lastHarvestTiles: harvestTiles,
    diceRollSeq: nextRollSeq,
    players: nextPlayers,
    phase: 'main_turn',
  };

  next = appendLog(
    next,
    gainSummaries.length > 0
      ? `🎲 ${roller.username} đổ ${sum} (${d1}+${d2}) → ${gainSummaries.join(', ')}.`
      : `🎲 ${roller.username} đổ ${sum} (${d1}+${d2}) → Không có nhà nào quanh ô số ${sum}.`,
  );
  return next;
}

export function actionDiscardResources(
  state: BasicMatchState,
  playerId: string,
  discard: ResourceHand,
): BasicMatchState {
  if (state.phase !== 'robber_discard') return state;
  const pending = state.pendingDiscards.find((d) => d.playerId === playerId);
  if (!pending) return state;

  const count = totalResources(discard);
  const player = state.players.find((p) => p.id === playerId)!;
  if (count !== pending.requiredCount || !canAfford(player.resources, discard)) return state;

  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, resources: subtractResources(p.resources, discard) } : p,
  );
  const remaining = state.pendingDiscards.filter((d) => d.playerId !== playerId);

  let next: BasicMatchState = {
    ...state,
    players: nextPlayers,
    pendingDiscards: remaining,
    phase: remaining.length > 0 ? 'robber_discard' : 'robber_move',
  };
  next = appendLog(next, `🗑️ ${player.username} bỏ ${count} lá bài (Luật số 7).`);
  return next;
}

/**
 * Tìm TẤT CẢ những người chơi khác (ngoại trừ bản thân người đi cướp) có Nhà/Thành phố quanh ô đất này và đang cầm >= 1 lá bài!
 */
export function getStealablePlayersOnTile(
  state: BasicMatchState,
  moverPlayerId: string,
  tileId: string,
): CatanPlayer[] {
  const adjVertexIds = new Set(
    state.graph.vertices.filter((v) => v.adjacentHexIds.includes(tileId)).map((v) => v.id),
  );
  const victimIds = new Set<string>();
  for (const b of state.buildings) {
    if (b.playerId !== moverPlayerId && adjVertexIds.has(b.vertexId)) {
      victimIds.add(b.playerId);
    }
  }
  return state.players.filter(
    (p) => victimIds.has(p.id) && totalResources(p.resources) > 0,
  );
}

/**
 * Di chuyển Quân Cướp tới vùng đất được chọn:
 * - Kích hoạt hiệu ứng Quân Cướp bay đập xuống ô mới (`robberActionSeq`)
 * - Đưa TẤT CẢ đối thủ có nhà quanh ô đó (trừ bản thân) vào hàng đợi `pendingStealQueue` để lần lượt xòe bài cướp!
 */
export function actionMoveRobber(
  state: BasicMatchState,
  playerId: string,
  targetTileId: string,
): BasicMatchState {
  if (state.phase !== 'robber_move' || getActingPlayerId(state) !== playerId) return state;
  const targetTile = state.tiles.find((t) => t.id === targetTileId);
  if (!targetTile || targetTile.hasRobber) return state;

  const mover = state.players.find((p) => p.id === playerId)!;
  const nextSeq = state.actionCounter + 1;
  const nextTiles = state.tiles.map((t) => ({ ...t, hasRobber: t.id === targetTileId }));

  const victims = getStealablePlayersOnTile(state, playerId, targetTileId);
  const robAll = state.rulesConfig?.robAllOpponentsOnTile ?? true;
  const stealQueue = robAll
    ? victims.map((v) => v.id)
    : victims.length > 0
      ? [victims[0].id]
      : [];

  let next: BasicMatchState = {
    ...state,
    actionCounter: nextSeq,
    robberActionSeq: nextSeq,
    tiles: nextTiles,
    pendingStealQueue: stealQueue,
    phase: stealQueue.length > 0 ? 'robber_steal' : state.returnPhaseAfterRobber,
  };

  next = appendLog(
    next,
    stealQueue.length > 0
      ? `🦹 ${mover.username} đưa Quân Cướp đáp xuống ô ${
          targetTile.numberToken ? `số ${targetTile.numberToken}` : 'Sa mạc'
        } — Bắt đầu cướp bài từ ${stealQueue.length} đối thủ quanh ô!`
      : `🦹 ${mover.username} đưa Quân Cướp đáp xuống ô ${
          targetTile.numberToken ? `số ${targetTile.numberToken}` : 'Sa mạc'
        } (không có đối thủ nào có bài quanh ô).`,
  );

  return recalculateAwardsAndWinner(next);
}

/**
 * Rút 1 lá bài từ đối thủ đang đứng đầu hàng đợi `pendingStealQueue` rồi tự động chuyển sang đối thủ kế tiếp!
 */
export function actionStealFromCurrentVictim(
  state: BasicMatchState,
  thiefPlayerId: string,
  chosenResource?: ResourceType,
): BasicMatchState {
  if (state.phase !== 'robber_steal' || getActingPlayerId(state) !== thiefPlayerId) {
    return state;
  }
  const [victimId, ...restQueue] = state.pendingStealQueue;
  if (!victimId) {
    return { ...state, phase: state.returnPhaseAfterRobber };
  }

  const thief = state.players.find((p) => p.id === thiefPlayerId)!;
  const victim = state.players.find((p) => p.id === victimId);

  if (!victim || totalResources(victim.resources) === 0) {
    const filteredQueue = restQueue.filter((id) => {
      const vp = state.players.find((x) => x.id === id);
      return vp && totalResources(vp.resources) > 0;
    });
    return {
      ...state,
      pendingStealQueue: filteredQueue,
      phase: filteredQueue.length > 0 ? 'robber_steal' : state.returnPhaseAfterRobber,
    };
  }

  // Nếu UI truyền lá người chơi vừa lật từ bộ bài xòe úp (và hợp lệ trong tay nạn nhân) thì lấy đúng lá đó,
  // nếu không (ví dụ Bot rút) thì bốc ngẫu nhiên theo trọng số bài trên tay nạn nhân
  let stolenRes: ResourceType;
  if (chosenResource && victim.resources[chosenResource] > 0) {
    stolenRes = chosenResource;
  } else {
    const pool: ResourceType[] = [];
    for (const r of ALL_RESOURCES) {
      for (let i = 0; i < victim.resources[r]; i++) pool.push(r);
    }
    stolenRes = pool[Math.floor(Math.random() * pool.length)]!;
  }

  const nextPlayers = state.players.map((p) => {
    if (p.id === victim.id) {
      return { ...p, resources: subtractResources(p.resources, { [stolenRes]: 1 }) };
    }
    if (p.id === thiefPlayerId) {
      return { ...p, resources: addResources(p.resources, { [stolenRes]: 1 }) };
    }
    return p;
  });

  const validRestQueue = restQueue.filter((id) => {
    const vp = nextPlayers.find((x) => x.id === id);
    return vp && totalResources(vp.resources) > 0;
  });

  const nextSeq = state.actionCounter + 1;
  let next: BasicMatchState = {
    ...state,
    actionCounter: nextSeq,
    players: nextPlayers,
    pendingStealQueue: validRestQueue,
    lastStolenEvent: {
      seq: nextSeq,
      thiefId: thiefPlayerId,
      victimId: victim.id,
      resource: stolenRes,
    },
    phase: validRestQueue.length > 0 ? 'robber_steal' : state.returnPhaseAfterRobber,
  };

  next = appendLog(
    next,
    `🃏 ${thief.username} đã rút cướp 1 lá bài từ bộ bài của ${victim.username}!`,
  );
  return next;
}

export function actionMaritimeTrade(
  state: BasicMatchState,
  playerId: string,
  giveRes: ResourceType,
  receiveRes: ResourceType,
): BasicMatchState {
  if (state.phase !== 'main_turn' || getActingPlayerId(state) !== playerId) return state;
  if (giveRes === receiveRes) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  const { rates } = getPlayerHarborRates(state, playerId);
  const ratio = rates[giveRes];

  if (player.resources[giveRes] < ratio) return state;

  const nextPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          resources: addResources(
            subtractResources(p.resources, { [giveRes]: ratio }),
            { [receiveRes]: 1 },
          ),
        }
      : p,
  );

  let next: BasicMatchState = { ...state, players: nextPlayers };
  next = appendLog(
    next,
    `⚓ ${player.username} đổi ${ratio} ${RESOURCE_META[giveRes].shortLabel} → 1 ${RESOURCE_META[receiveRes].shortLabel}.`,
  );
  return next;
}

export function actionExecutePlayerTrade(
  state: BasicMatchState,
  fromPlayerId: string,
  toPlayerId: string,
  give: Partial<ResourceHand>,
  want: Partial<ResourceHand>,
): BasicMatchState {
  if (state.phase !== 'main_turn' || getActingPlayerId(state) !== fromPlayerId) return state;
  if (fromPlayerId === toPlayerId) return state;

  const pFrom = state.players.find((p) => p.id === fromPlayerId);
  const pTo = state.players.find((p) => p.id === toPlayerId);
  if (!pFrom || !pTo) return state;

  const fullGive: ResourceHand = { ...emptyHand(), ...give };
  const fullWant: ResourceHand = { ...emptyHand(), ...want };

  if (totalResources(fullGive) === 0 || totalResources(fullWant) === 0) return state;
  if (ALL_RESOURCES.some((r) => fullGive[r] > 0 && fullWant[r] > 0)) return state;
  if (!canAfford(pFrom.resources, fullGive) || !canAfford(pTo.resources, fullWant)) return state;

  const nextPlayers = state.players.map((p) => {
    if (p.id === fromPlayerId) {
      return { ...p, resources: addResources(subtractResources(p.resources, fullGive), fullWant) };
    }
    if (p.id === toPlayerId) {
      return { ...p, resources: addResources(subtractResources(p.resources, fullWant), fullGive) };
    }
    return p;
  });

  let next: BasicMatchState = { ...state, players: nextPlayers };
  next = appendLog(next, `🤝 ${pFrom.username} trao đổi bài với ${pTo.username}.`);
  return next;
}

export function actionBuyDevCard(state: BasicMatchState, playerId: string): BasicMatchState {
  if (state.phase !== 'main_turn' || getActingPlayerId(state) !== playerId) return state;
  if (state.devDeck.length === 0) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  if (!canAfford(player.resources, BUILDING_COSTS.dev)) return state;

  const [drawnType, ...restDeck] = state.devDeck;
  const newCard: OwnedDevCard = {
    id: `dev_${state.turnNumber}_${Math.random().toString(36).slice(2, 7)}`,
    type: drawnType,
    boughtTurn: state.turnNumber,
    played: false,
  };

  const nextPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          resources: subtractResources(p.resources, BUILDING_COSTS.dev),
          devCards: [...p.devCards, newCard],
        }
      : p,
  );

  let next: BasicMatchState = { ...state, devDeck: restDeck, players: nextPlayers };
  next = appendLog(next, `📜 ${player.username} mua 1 Thẻ Phát Triển.`);
  return recalculateAwardsAndWinner(next);
}

export function actionPlayDevCard(
  state: BasicMatchState,
  playerId: string,
  cardId: string,
  payload?: {
    res1?: ResourceType;
    res2?: ResourceType;
    monopolyRes?: ResourceType;
  },
): BasicMatchState {
  if (state.phase !== 'roll_dice' && state.phase !== 'main_turn') return state;
  if (getActingPlayerId(state) !== playerId || state.devCardPlayedThisTurn) return state;

  const player = state.players.find((p) => p.id === playerId)!;
  const card = player.devCards.find((c) => c.id === cardId);
  if (!card || card.played || card.type === 'victory_point') return state;
  if (card.boughtTurn === state.turnNumber) return state;
  if (state.phase === 'roll_dice' && card.type !== 'knight') return state;

  let nextPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          knightsPlayed: card.type === 'knight' ? p.knightsPlayed + 1 : p.knightsPlayed,
          devCards: p.devCards.map((c) => (c.id === cardId ? { ...c, played: true } : c)),
        }
      : p,
  );

  let nextPhase: BasicMatchPhase = state.phase;
  let returnAfterRobber = state.returnPhaseAfterRobber;
  let freeRoads = state.freeRoadsRemaining;
  let logText = '';

  if (card.type === 'knight') {
    returnAfterRobber = state.phase === 'roll_dice' ? 'roll_dice' : 'main_turn';
    nextPhase = 'robber_move';
    logText = `⚔️ ${player.username} lật thẻ HIỆP SĨ! Hãy chọn ô đất để Quân Cướp nhảy tới!`;
  } else if (card.type === 'road_building') {
    freeRoads = Math.min(2, player.roadsLeft);
    nextPhase = freeRoads > 0 ? 'free_roads' : 'main_turn';
    logText = `🛣️ ${player.username} dùng thẻ XÂY 2 ĐƯỜNG!`;
  } else if (card.type === 'year_of_plenty') {
    const r1 = payload?.res1 ?? 'wheat';
    const r2 = payload?.res2 ?? 'ore';
    nextPlayers = nextPlayers.map((p) =>
      p.id === playerId
        ? { ...p, resources: addResources(addResources(p.resources, { [r1]: 1 }), { [r2]: 1 }) }
        : p,
    );
    logText = `🎁 ${player.username} dùng NĂM SUNG TÚC (+${RESOURCE_META[r1].shortLabel}, +${RESOURCE_META[r2].shortLabel})!`;
  } else if (card.type === 'monopoly') {
    const targetRes = payload?.monopolyRes ?? 'wheat';
    let totalTaken = 0;
    nextPlayers = nextPlayers.map((p) => {
      if (p.id !== playerId) {
        totalTaken += p.resources[targetRes];
        return { ...p, resources: { ...p.resources, [targetRes]: 0 } };
      }
      return p;
    });
    nextPlayers = nextPlayers.map((p) =>
      p.id === playerId
        ? { ...p, resources: addResources(p.resources, { [targetRes]: totalTaken }) }
        : p,
    );
    logText = `👑 ${player.username} ĐỘC QUYỀN thu ${totalTaken} ${RESOURCE_META[targetRes].shortLabel}!`;
  }

  let next: BasicMatchState = {
    ...state,
    players: nextPlayers,
    phase: nextPhase,
    returnPhaseAfterRobber: returnAfterRobber,
    freeRoadsRemaining: freeRoads,
    devCardPlayedThisTurn: true,
  };
  next = appendLog(next, logText);
  return recalculateAwardsAndWinner(next);
}

export function actionEndTurn(state: BasicMatchState, playerId: string): BasicMatchState {
  if (state.phase !== 'main_turn' || getActingPlayerId(state) !== playerId) return state;

  const n = state.players.length;
  const nextIdx = (state.currentPlayerIndex + 1) % n;
  const nextPlayer = state.players[nextIdx];
  return appendLog(
    {
      ...state,
      phase: 'roll_dice',
      currentPlayerIndex: nextIdx,
      turnNumber: state.turnNumber + 1,
      devCardPlayedThisTurn: false,
      lastHarvestTiles: [],
    },
    `➡️ Lượt ${state.turnNumber + 1}: Tới lượt ${nextPlayer.username}`,
  );
}
