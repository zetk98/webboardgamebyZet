import { ALL_RESOURCES } from '../../core/types.ts';
import {
  actionBuyDevCard,
  actionDiscardResources,
  actionEndTurn,
  actionMaritimeTrade,
  actionMoveRobber,
  actionPlaceRoad,
  actionPlaceSettlement,
  actionPlayDevCard,
  actionRollDice,
  actionStealFromCurrentVictim,
  actionUpgradeCity,
  BUILDING_COSTS,
  canAfford,
  getActingPlayerId,
  getLegalCityVertices,
  getLegalRoadEdges,
  getLegalSettlementVertices,
  getPlayerHarborRates,
  getStealablePlayersOnTile,
} from './engine.ts';
import type { BasicMatchState, CatanPlayer, ResourceHand } from './engine.ts';

function pipScore(num: number | null): number {
  if (!num) return 0;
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

function scoreVertexForBot(state: BasicMatchState, vertexId: string): number {
  const vertex = state.graph.vertices.find((v) => v.id === vertexId);
  if (!vertex) return 0;

  let score = 0;
  const seenTerrains = new Set<string>();
  for (const hId of vertex.adjacentHexIds) {
    const tile = state.tiles.find((t) => t.id === hId);
    if (tile && tile.terrain !== 'desert') {
      score += pipScore(tile.numberToken) * 2;
      seenTerrains.add(tile.terrain);
    }
  }
  score += seenTerrains.size * 1.5;

  const hasHarbor = state.graph.harbors.some(
    (h) => h.v1Id === vertexId || h.v2Id === vertexId,
  );
  if (hasHarbor) score += 2.2;
  return score;
}

/**
 * Thực thi 1 hành động của Bot (có tùy chọn truyền forcedDice khi UI vừa quay xong xúc xắc 3D cho Bot!)
 */
export function runBasicBotStep(
  state: BasicMatchState,
  options?: { forcedDice?: [number, number] },
): BasicMatchState {
  if (state.phase === 'finished') return state;

  const actingId = getActingPlayerId(state);
  const bot = state.players.find((p) => p.id === actingId);
  if (!bot || !bot.isBot) return state;

  if (state.phase === 'setup_settlement') {
    const legal = getLegalSettlementVertices(state, bot.id);
    if (legal.length === 0) return state;
    const ranked = [...legal].sort(
      (a, b) => scoreVertexForBot(state, b) - scoreVertexForBot(state, a),
    );
    const pick = ranked[Math.floor(Math.random() * Math.min(2, ranked.length))];
    return actionPlaceSettlement(state, bot.id, pick);
  }

  if (state.phase === 'setup_road' || state.phase === 'free_roads') {
    const legalEdges = getLegalRoadEdges(state, bot.id);
    if (legalEdges.length === 0) {
      return state.phase === 'free_roads'
        ? { ...state, phase: 'main_turn', freeRoadsRemaining: 0 }
        : state;
    }
    const pick = legalEdges[Math.floor(Math.random() * legalEdges.length)];
    return actionPlaceRoad(state, bot.id, pick);
  }

  if (state.phase === 'robber_discard') {
    const pending = state.pendingDiscards.find((d) => d.playerId === bot.id);
    if (!pending) return state;
    const discard: ResourceHand = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const temp = { ...bot.resources };
    let left = pending.requiredCount;

    while (left > 0) {
      const sortedRes = [...ALL_RESOURCES].sort((a, b) => temp[b] - temp[a]);
      const r = sortedRes[0];
      if (temp[r] <= 0) break;
      temp[r] -= 1;
      discard[r] += 1;
      left -= 1;
    }
    return actionDiscardResources(state, bot.id, discard);
  }

  if (state.phase === 'robber_move') {
    const myHexIds = new Set<string>();
    for (const b of state.buildings) {
      if (b.playerId === bot.id) {
        const v = state.graph.vertices.find((x) => x.id === b.vertexId);
        v?.adjacentHexIds.forEach((id) => myHexIds.add(id));
      }
    }

    const candidates = state.tiles
      .filter((t) => !t.hasRobber)
      .map((t) => {
        const victims = getStealablePlayersOnTile(state, bot.id, t.id);
        let score = pipScore(t.numberToken) * 2 + victims.length * 7;
        if (myHexIds.has(t.id)) score -= 18;
        return { tile: t, score };
      })
      .sort((a, b) => b.score - a.score);

    const chosen = candidates[0];
    if (!chosen) return state;
    return actionMoveRobber(state, bot.id, chosen.tile.id);
  }

  if (state.phase === 'robber_steal') {
    return actionStealFromCurrentVictim(state, bot.id);
  }

  if (state.phase === 'roll_dice') {
    if (!options?.forcedDice) {
      const robberTile = state.tiles.find((t) => t.hasRobber);
      const robberBlocksMe =
        robberTile &&
        state.buildings.some((b) => {
          if (b.playerId !== bot.id) return false;
          const v = state.graph.vertices.find((x) => x.id === b.vertexId);
          return v?.adjacentHexIds.includes(robberTile.id);
        });

      if (robberBlocksMe && !state.devCardPlayedThisTurn) {
        const knightCard = bot.devCards.find(
          (c) => !c.played && c.type === 'knight' && c.boughtTurn < state.turnNumber,
        );
        if (knightCard) return actionPlayDevCard(state, bot.id, knightCard.id);
      }
    }
    return actionRollDice(state, bot.id, options?.forcedDice);
  }

  if (state.phase === 'main_turn') {
    const legalCities = getLegalCityVertices(state, bot.id);
    if (legalCities.length > 0) {
      const bestCity = [...legalCities].sort(
        (a, b) => scoreVertexForBot(state, b) - scoreVertexForBot(state, a),
      )[0];
      return actionUpgradeCity(state, bot.id, bestCity);
    }

    const legalSettlements = getLegalSettlementVertices(state, bot.id);
    if (legalSettlements.length > 0) {
      const bestSpot = [...legalSettlements].sort(
        (a, b) => scoreVertexForBot(state, b) - scoreVertexForBot(state, a),
      )[0];
      return actionPlaceSettlement(state, bot.id, bestSpot);
    }

    const { rates } = getPlayerHarborRates(state, bot.id);
    const zeroRes = ALL_RESOURCES.find((r) => bot.resources[r] === 0);
    const richRes = ALL_RESOURCES.find((r) => r !== zeroRes && bot.resources[r] >= rates[r] + 1);
    if (zeroRes && richRes) {
      return actionMaritimeTrade(state, bot.id, richRes, zeroRes);
    }

    if (!state.devCardPlayedThisTurn) {
      const playable = bot.devCards.find(
        (c) => !c.played && c.type !== 'victory_point' && c.boughtTurn < state.turnNumber,
      );
      if (playable) {
        const scarce = [...ALL_RESOURCES].sort((a, b) => bot.resources[a] - bot.resources[b]);
        return actionPlayDevCard(state, bot.id, playable.id, {
          res1: scarce[0],
          res2: scarce[1],
          monopolyRes: scarce[0],
        });
      }
    }

    const legalRoads = getLegalRoadEdges(state, bot.id);
    if (
      legalRoads.length > 0 &&
      canAfford(bot.resources, BUILDING_COSTS.road) &&
      (legalSettlements.length === 0 || bot.roadsLeft > 8)
    ) {
      const scoredEdges = legalRoads
        .map((eId) => {
          const e = state.graph.edges.find((x) => x.id === eId)!;
          return {
            eId,
            score: Math.max(scoreVertexForBot(state, e.v1Id), scoreVertexForBot(state, e.v2Id)),
          };
        })
        .sort((a, b) => b.score - a.score);
      return actionPlaceRoad(state, bot.id, scoredEdges[0].eId);
    }

    if (canAfford(bot.resources, BUILDING_COSTS.dev) && state.devDeck.length > 0) {
      return actionBuyDevCard(state, bot.id);
    }

    return actionEndTurn(state, bot.id);
  }

  return state;
}

export function findAcceptingBotForTrade(
  state: BasicMatchState,
  fromPlayerId: string,
  give: Partial<ResourceHand>,
  want: Partial<ResourceHand>,
): CatanPlayer | null {
  const giveTotal = ALL_RESOURCES.reduce((s, r) => s + (give[r] ?? 0), 0);
  const wantTotal = ALL_RESOURCES.reduce((s, r) => s + (want[r] ?? 0), 0);
  if (giveTotal === 0 || wantTotal === 0) return null;

  for (const p of state.players) {
    if (p.id === fromPlayerId || !p.isBot) continue;
    const hasAllWanted = ALL_RESOURCES.every((r) => p.resources[r] >= (want[r] ?? 0));
    if (!hasAllWanted) continue;

    const botNeedsGiven = ALL_RESOURCES.some(
      (r) => (give[r] ?? 0) > 0 && p.resources[r] === 0,
    );
    const botHasSurplusWanted = ALL_RESOURCES.every(
      (r) => (want[r] ?? 0) === 0 || p.resources[r] >= (want[r] ?? 0) + 1,
    );

    if (giveTotal >= wantTotal && (botNeedsGiven || botHasSurplusWanted)) return p;
  }
  return null;
}
