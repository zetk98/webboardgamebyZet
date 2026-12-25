import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Dices,
  Hammer,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Repeat,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  actionBuyDevCard,
  actionDiscardResources,
  actionEndTurn,
  actionExecutePlayerTrade,
  actionMaritimeTrade,
  actionMoveRobber,
  actionPlaceRoad,
  actionPlaceSettlement,
  actionPlayDevCard,
  actionRollDice,
  actionStealFromCurrentVictim,
  actionUpgradeCity,
  ALL_RESOURCES,
  BasicMatchState,
  BasicRulesConfig,
  BUILDING_COSTS,
  canAfford,
  DEV_CARD_META,
  DevCardType,
  explainBuildAvailability,
  findAcceptingBotForTrade,
  getActingPlayerId,
  getLegalCityVertices,
  getLegalRoadEdges,
  getLegalSettlementVertices,
  getPlayerHarborRates,
  getPlayerVictoryPoints,
  HexTile,
  PLAYER_COLOR_HEX,
  RESOURCE_META,
  ResourceHand,
  ResourceType,
  runBasicBotStep,
  totalResources,
} from '@zet/shared';
import { CardFlightItem, CardFlightOverlay } from '../../components/common/CardFlightOverlay';
import { DevCard3D } from '../../components/common/DevCard3D';
import { DiceRollOverlay } from '../../components/common/DiceRollOverlay';
import { ResourceCard3D } from '../../components/common/ResourceCard3D';
import { RobberStealOverlay } from '../../components/common/RobberStealOverlay';
import {
  playClickSound,
  playDiceRollSound,
  playHarvestChime,
  playWoodPlaceSound,
} from '../../utils/soundFx';
import { BasicBoard3D, BoardActionMode } from './BasicBoard3D';
import { BasicRulesView } from './BasicRulesView';

interface BasicMatchScreenProps {
  match: BasicMatchState;
  setMatch: React.Dispatch<React.SetStateAction<BasicMatchState>>;
  playMode: 'vs_bot' | 'hotseat';
  soundEnabled: boolean;
  onToggleSound?: () => void;
  rulesConfig?: BasicRulesConfig;
  onlineRoomCode?: string | null;
  onlineMyPlayerId?: string | null;
  isOnlineRoomHost?: boolean;
  onExitMatch: () => void;
  onStartNewMatch: () => void;
}

export const BasicMatchScreen: React.FC<BasicMatchScreenProps> = ({
  match,
  setMatch,
  playMode,
  soundEnabled,
  onToggleSound,
  rulesConfig,
  onlineRoomCode,
  onlineMyPlayerId,
  isOnlineRoomHost = true,
  onExitMatch,
  onStartNewMatch,
}) => {
  const [manualBuildMode, setManualBuildMode] = useState<'none' | 'road' | 'settlement' | 'city'>('none');
  const [opponentsCollapsed, setOpponentsCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [taskbarCompact, setTaskbarCompact] = useState(false);
  const [matchMenuOpen, setMatchMenuOpen] = useState(false);
  const [showLogPanel, setShowLogPanel] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [selectedTile, setSelectedTile] = useState<HexTile | null>(null);
  const [pacingSpeed] = useState<'relaxed' | 'normal'>('relaxed');
  const [ruleToast, setRuleToast] = useState<string | null>(null);
  const [cardFlights, setCardFlights] = useState<CardFlightItem[]>([]);
  const [actionToasts, setActionToasts] = useState<Array<{ id: string; text: string }>>([]);

  const prevHandsRef = useRef<Record<string, ResourceHand>>({});
  const prevTopLogRef = useRef<string>('');
  const toastTimersRef = useRef<number[]>([]);

  // Sân khấu Đổ Xúc Xắc 3D (Dùng chung cho MỌI người chơi trên bàn!)
  const [diceStage, setDiceStage] = useState<{
    open: boolean;
    dice: [number, number];
    rollerId: string;
    rollerName: string;
    rollerColorHex: string;
    rollKey: number;
    isBotRoll: boolean;
  }>({
    open: false,
    dice: [4, 4],
    rollerId: 'p1',
    rollerName: '',
    rollerColorHex: '#EF4444',
    rollKey: 0,
    isBotRoll: false,
  });

  // Trạng thái nâng khối 3D các ô vừa nổ tài nguyên (tạm dừng hành động kế tiếp để mọi người kịp nhìn!)
  const [harvestHighlightActive, setHarvestHighlightActive] = useState(false);

  // Chờ 700ms sau khi Quân Cướp nhảy đập xuống đất rồi mới bung bộ bài úp đối phương lên!
  const [stealOverlayReady, setStealOverlayReady] = useState(false);

  // Modals
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [discardPick, setDiscardPick] = useState<ResourceHand>({
    wood: 0,
    brick: 0,
    sheep: 0,
    wheat: 0,
    ore: 0,
  });
  const [pendingDevCardId, setPendingDevCardId] = useState<string | null>(null);
  const [devRes1, setDevRes1] = useState<ResourceType>('wheat');
  const [devRes2, setDevRes2] = useState<ResourceType>('ore');

  const [maritimeGive, setMaritimeGive] = useState<ResourceType>('wood');
  const [maritimeWant, setMaritimeWant] = useState<ResourceType>('ore');
  const [pTradeGiveRes, setPTradeGiveRes] = useState<ResourceType>('sheep');
  const [pTradeGiveCount, setPTradeGiveCount] = useState<number>(1);
  const [pTradeWantRes, setPTradeWantRes] = useState<ResourceType>('brick');
  const [pTradeWantCount, setPTradeWantCount] = useState<number>(1);
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  const pendingRollAppliedRef = useRef(false);
  const lastObservedDiceSeqRef = useRef(match.diceRollSeq);

  const actingPlayerId = getActingPlayerId(match);
  const actingPlayer = match.players.find((p) => p.id === actingPlayerId) ?? match.players[0];
  const viewingPlayer = onlineMyPlayerId
    ? (match.players.find((p) => p.id === onlineMyPlayerId) ?? match.players[0])
    : playMode === 'vs_bot'
      ? match.players[0]
      : actingPlayer;
  const isHumanTurnNow = onlineMyPlayerId
    ? !actingPlayer.isBot && actingPlayerId === onlineMyPlayerId
    : !actingPlayer.isBot;
  const canDriveBots = onlineMyPlayerId ? Boolean(isOnlineRoomHost) : true;
  const robberHandLimit = match.rulesConfig?.robberHandLimit ?? 7;

  // Nếu đánh Phòng Online và người chơi ở máy khác vừa tung xúc xắc -> Hiển thị xúc xắc 3D đồng bộ cho cả bàn!
  useEffect(() => {
    if (match.diceRollSeq > lastObservedDiceSeqRef.current) {
      const prevSeq = lastObservedDiceSeqRef.current;
      lastObservedDiceSeqRef.current = match.diceRollSeq;
      if (
        prevSeq >= 0 &&
        onlineMyPlayerId &&
        !diceStage.open &&
        match.lastDice &&
        match.lastRollerPlayerId &&
        match.lastRollerPlayerId !== onlineMyPlayerId
      ) {
        const roller = match.players.find((p) => p.id === match.lastRollerPlayerId);
        if (roller) {
          pendingRollAppliedRef.current = true;
          playDiceRollSound(soundEnabled);
          setDiceStage((prev) => ({
            open: true,
            dice: match.lastDice!,
            rollerId: roller.id,
            rollerName: roller.username,
            rollerColorHex: PLAYER_COLOR_HEX[roller.color],
            rollKey: prev.rollKey + 1,
            isBotRoll: roller.isBot,
          }));
          const s = match.lastDice[0] + match.lastDice[1];
          if (s !== 7) {
            setTimeout(() => {
              setHarvestHighlightActive(true);
              setTimeout(() => setHarvestHighlightActive(false), 1550);
            }, 1250);
          }
        }
      }
    }
  }, [
    match.diceRollSeq,
    match.lastDice,
    match.lastRollerPlayerId,
    match.players,
    onlineMyPlayerId,
    diceStage.open,
    soundEnabled,
  ]);

  // Tự ẩn thông báo giải thích luật sau 4 giây
  useEffect(() => {
    if (!ruleToast) return;
    const t = setTimeout(() => setRuleToast(null), 4200);
    return () => clearTimeout(t);
  }, [ruleToast]);

  // Dọn các timer thông báo khi rời màn hình
  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((id) => window.clearTimeout(id));
      toastTimersRef.current = [];
    };
  }, []);

  // Phát thông báo nổi trực tiếp cho MỌI hành động mới (xây nhà, xây đường, lên TP, tiến đến cảng, cướp...)
  useEffect(() => {
    if (match.logs.length === 0) return;
    const prevTop = prevTopLogRef.current;
    const latestTop = match.logs[0];
    if (!prevTop) {
      prevTopLogRef.current = latestTop;
      return;
    }
    if (latestTop === prevTop) return;

    const matchIdx = match.logs.indexOf(prevTop);
    const freshEntries =
      matchIdx > 0 ? match.logs.slice(0, Math.min(matchIdx, 4)) : [latestTop];
    prevTopLogRef.current = latestTop;

    const created = freshEntries.map((text, idx) => ({
      id: `act_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      text,
    }));

    setActionToasts((prev) => [...created, ...prev].slice(0, 4));
    created.forEach((item) => {
      const timerId = window.setTimeout(() => {
        setActionToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
      toastTimersRef.current.push(timerId);
    });
  }, [match.logs]);

  // Tự động phát hiệu ứng lá bài bay 3D khi được thêm bài, bỏ bài lên trời, hoặc chuyển bài giữa người chơi
  useEffect(() => {
    const prevHands = prevHandsRef.current;
    const nextHands: Record<string, ResourceHand> = {};
    match.players.forEach((p) => {
      nextHands[p.id] = { ...p.resources };
    });

    if (Object.keys(prevHands).length === 0) {
      prevHandsRef.current = nextHands;
      return;
    }

    const spawned: CardFlightItem[] = [];
    const myPrev = prevHands[viewingPlayer.id];
    const myCurr = viewingPlayer.resources;

    if (myPrev) {
      let idx = 0;
      for (const res of ALL_RESOURCES) {
        const myDelta = myCurr[res] - myPrev[res];
        const oppDelta = match.players
          .filter((p) => p.id !== viewingPlayer.id)
          .reduce((sum, p) => sum + (p.resources[res] - (prevHands[p.id]?.[res] ?? 0)), 0);

        if (myDelta > 0) {
          const count = Math.min(4, myDelta);
          const kind = oppDelta < 0 ? 'opponent_to_hand' : 'board_to_hand';
          for (let i = 0; i < count; i++) {
            spawned.push({
              id: `fly_gain_${Date.now()}_${res}_${idx++}`,
              resource: res,
              kind,
              delayMs: idx * 90,
              spreadX: (idx - 1) * 44,
              badgeText: '+1',
            });
          }
        } else if (myDelta < 0) {
          const count = Math.min(4, Math.abs(myDelta));
          const kind = oppDelta > 0 ? 'hand_to_opponent' : 'hand_to_sky';
          for (let i = 0; i < count; i++) {
            spawned.push({
              id: `fly_loss_${Date.now()}_${res}_${idx++}`,
              resource: res,
              kind,
              delayMs: idx * 85,
              spreadX: (idx - 1) * 42,
              badgeText: '−1',
            });
          }
        } else if (oppDelta > 0 && spawned.length < 3) {
          spawned.push({
            id: `fly_opp_${Date.now()}_${res}_${idx++}`,
            resource: res,
            kind: 'board_to_opponent',
            delayMs: idx * 100,
            spreadX: (idx - 1) * 34,
            badgeText: `+${oppDelta}`,
          });
        }
      }
    }

    prevHandsRef.current = nextHands;

    if (spawned.length > 0) {
      const ids = new Set(spawned.map((s) => s.id));
      setCardFlights((prev) => [...prev, ...spawned].slice(-12));
      setTimeout(() => {
        setCardFlights((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1500);
    }
  }, [match.players, viewingPlayer.id, viewingPlayer.resources]);

  // Kích hoạt độ trễ mở màn xòe bài cướp (cho CẢ khi mình đi cướp LẪN khi mình bị đối thủ/Bot cướp!)
  useEffect(() => {
    if (match.phase === 'robber_steal') {
      setStealOverlayReady(false);
      const t = setTimeout(() => setStealOverlayReady(true), 720);
      return () => clearTimeout(t);
    }
    setStealOverlayReady(false);
  }, [match.phase, match.robberActionSeq, match.pendingStealQueue.length]);

  // Hàm mở màn tung xúc xắc 3D chung cho cả Người & Bot
  const launchSharedDiceRoll = useCallback(
    (rollerId: string, isBotRoll: boolean) => {
      const roller = match.players.find((p) => p.id === rollerId);
      if (!roller) return;
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      pendingRollAppliedRef.current = false;

      playDiceRollSound(soundEnabled);
      setDiceStage((prev) => ({
        open: true,
        dice: [d1, d2],
        rollerId,
        rollerName: roller.username,
        rollerColorHex: PLAYER_COLOR_HEX[roller.color],
        rollKey: prev.rollKey + 1,
        isBotRoll,
      }));
    },
    [match.players, soundEnabled],
  );

  // Khi màn tung xúc xắc 3D đóng lại -> Áp dụng kết quả & kích hoạt hiệu ứng Ô 3D Nổi Bổng Thu Hoạch!
  const handleDiceStageClose = useCallback(() => {
    setDiceStage((prev) => {
      if (!prev.open) return prev;
      if (!pendingRollAppliedRef.current) {
        pendingRollAppliedRef.current = true;
        const [d1, d2] = prev.dice;
        const sum = d1 + d2;
        playHarvestChime(sum === 7, soundEnabled);

        setMatch((m) =>
          prev.isBotRoll
            ? runBasicBotStep(m, { forcedDice: [d1, d2] })
            : actionRollDice(m, prev.rollerId, [d1, d2]),
        );
        setDiscardPick({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });

        // Nếu tổng khác 7: Cho các ô trúng số nổi bổng 3D trong 1.55 giây để mọi người chơi nhìn rõ!
        if (sum !== 7) {
          setHarvestHighlightActive(true);
          setTimeout(() => setHarvestHighlightActive(false), 1550);
        }
      }
      return { ...prev, open: false };
    });
  }, [soundEnabled, setMatch]);

  // Nhịp độ điều khiển Bot AI chậm rãi, tuần tự (nhường sân khấu cho Xúc xắc 3D, Ô nổi 3D & Bốc bài cướp 3D!)
  useEffect(() => {
    if (
      match.phase === 'finished' ||
      match.phase === 'robber_steal' ||
      diceStage.open ||
      harvestHighlightActive
    ) {
      return;
    }
    if (!actingPlayer.isBot || !canDriveBots) return;

    const isSetup = match.phase === 'setup_settlement' || match.phase === 'setup_road';
    const stepDelay =
      pacingSpeed === 'relaxed'
        ? isSetup
          ? 1050
          : 1350
        : isSetup
          ? 520
          : 750;

    const timer = setTimeout(() => {
      // Nếu tới đầu lượt Bot cần đổ xúc xắc -> Mở màn hình Xúc xắc 3D cho cả bàn cùng xem!
      if (match.phase === 'roll_dice') {
        launchSharedDiceRoll(actingPlayer.id, true);
        return;
      }

      playWoodPlaceSound(soundEnabled);
      setMatch((prev) => runBasicBotStep(prev));
    }, stepDelay);

    return () => clearTimeout(timer);
  }, [
    match,
    actingPlayer.isBot,
    canDriveBots,
    actingPlayer.id,
    diceStage.open,
    harvestHighlightActive,
    pacingSpeed,
    launchSharedDiceRoll,
    soundEnabled,
    setMatch,
  ]);

  const legalSettlementIds = useMemo(
    () => (isHumanTurnNow ? getLegalSettlementVertices(match, actingPlayerId) : []),
    [match, isHumanTurnNow, actingPlayerId],
  );

  const legalRoadIds = useMemo(
    () => (isHumanTurnNow ? getLegalRoadEdges(match, actingPlayerId) : []),
    [match, isHumanTurnNow, actingPlayerId],
  );

  const legalCityIds = useMemo(
    () => (isHumanTurnNow ? getLegalCityVertices(match, actingPlayerId) : []),
    [match, isHumanTurnNow, actingPlayerId],
  );

  const viewingHarborInfo = useMemo(
    () => getPlayerHarborRates(match, viewingPlayer.id),
    [match, viewingPlayer.id],
  );

  const actingHarborInfo = useMemo(
    () => getPlayerHarborRates(match, actingPlayerId),
    [match, actingPlayerId],
  );

  const effectiveBoardMode: BoardActionMode = useMemo(() => {
    if (!isHumanTurnNow) return 'none';
    if (match.phase === 'setup_settlement') return 'settlement';
    if (match.phase === 'setup_road' || match.phase === 'free_roads') return 'road';
    if (match.phase === 'robber_move') return 'robber';
    if (match.phase === 'main_turn') return manualBuildMode;
    return 'none';
  }, [isHumanTurnNow, match.phase, manualBuildMode]);

  const statusBannerText = useMemo(() => {
    if (match.phase === 'finished') return null;
    if (harvestHighlightActive && match.lastDice) {
      const s = match.lastDice[0] + match.lastDice[1];
      return `✨ Ô số ${s} đang nổi khối 3D phát tài nguyên cho các nhà xung quanh!`;
    }
    if (match.phase === 'robber_steal') {
      return isHumanTurnNow
        ? `🃏 Chọn 1 lá bài úp từ bộ bài đối thủ quanh ô bị cướp!`
        : `🚨 ${actingPlayer.username} đang bốc bài từ người chơi quanh ô bị cướp...`;
    }
    if (!isHumanTurnNow) return `🤖 Lượt của ${actingPlayer.username} — hãy quan sát nước đi trên bàn...`;
    if (match.phase === 'setup_settlement') {
      const isRound2 = match.setupStepIndex >= match.players.length;
      return `🏗️ Đặt Nhà Khởi Đầu (${isRound2 ? 'Lần 2 - Nhận bài!' : 'Lần 1'}): Chọn 1 Đỉnh xanh lá`;
    }
    if (match.phase === 'setup_road') {
      return `🛣️ Chọn 1 Cạnh vàng nối sát ngôi nhà vừa xây!`;
    }
    if (match.phase === 'roll_dice') {
      return `🎲 Đầu lượt của ${actingPlayer.username}: Hãy bấm "Đổ Xúc Xắc"!`;
    }
    if (match.phase === 'robber_move') {
      return `🦹 Chọn 1 Ô đất mới để Quân Cướp nhảy tới & cướp TẤT CẢ đối thủ quanh ô đó!`;
    }
    if (match.phase === 'free_roads') {
      return `🛣️ Thẻ Xây Đường: Chọn cạnh hợp lệ (Còn ${match.freeRoadsRemaining} đường)!`;
    }
    if (manualBuildMode === 'road') return `🛣️ Click vào 1 Cạnh vàng trên bản đồ để thả Đường 3D xuống`;
    if (manualBuildMode === 'settlement') return `🏠 Click vào 1 Đỉnh xanh lá để thả Nhà 3D xuống`;
    if (manualBuildMode === 'city') return `🏰 Click vào Nhà đang phát sáng tím để nâng cấp lên Thành Phố 3D`;
    return null;
  }, [match, harvestHighlightActive, isHumanTurnNow, actingPlayer, manualBuildMode]);

  const handleClickBuildBtn = (kind: 'road' | 'settlement' | 'city') => {
    playClickSound(soundEnabled);
    const reason = explainBuildAvailability(match, actingPlayerId, kind);
    if (reason) {
      setManualBuildMode('none');
      setRuleToast(reason);
      return;
    }
    setRuleToast(null);
    setManualBuildMode((prev) => (prev === kind ? 'none' : kind));
  };

  const handleBoardPlaceSettlement = (vertexId: string) => {
    playWoodPlaceSound(soundEnabled);
    setManualBuildMode('none');
    setMatch((prev) => actionPlaceSettlement(prev, actingPlayerId, vertexId));
  };

  const handleBoardPlaceRoad = (edgeId: string) => {
    playWoodPlaceSound(soundEnabled);
    setManualBuildMode('none');
    setMatch((prev) => actionPlaceRoad(prev, actingPlayerId, edgeId));
  };

  const handleBoardUpgradeCity = (vertexId: string) => {
    playHarvestChime(false, soundEnabled);
    setManualBuildMode('none');
    setMatch((prev) => actionUpgradeCity(prev, actingPlayerId, vertexId));
  };

  const handleBoardMoveRobber = (tileId: string) => {
    playWoodPlaceSound(soundEnabled);
    setMatch((prev) => actionMoveRobber(prev, actingPlayerId, tileId));
  };

  const canAffordRoad = canAfford(actingPlayer.resources, BUILDING_COSTS.road);
  const canAffordSettlement = canAfford(actingPlayer.resources, BUILDING_COSTS.settlement);
  const canAffordCity = canAfford(actingPlayer.resources, BUILDING_COSTS.city);
  const canAffordDev =
    isHumanTurnNow &&
    match.phase === 'main_turn' &&
    canAfford(actingPlayer.resources, BUILDING_COSTS.dev) &&
    match.devDeck.length > 0;

  const roadReady = isHumanTurnNow && match.phase === 'main_turn' && canAffordRoad && legalRoadIds.length > 0;
  const settlementReady =
    isHumanTurnNow && match.phase === 'main_turn' && canAffordSettlement && legalSettlementIds.length > 0;
  const cityReady = isHumanTurnNow && match.phase === 'main_turn' && canAffordCity && legalCityIds.length > 0;
  const tradeBtnDisabled = !isHumanTurnNow || match.phase !== 'main_turn';

  const activePendingDiscard =
    match.phase === 'robber_discard' && isHumanTurnNow
      ? match.pendingDiscards.find((d) => d.playerId === actingPlayerId) ?? null
      : null;

  // Nạn nhân hiện tại đang bị xòe bộ bài để cướp (hỗ trợ cả khi mình đi cướp lẫn khi bị đối thủ/Bot cướp)
  const currentStealVictim =
    match.phase === 'robber_steal' &&
    stealOverlayReady &&
    match.pendingStealQueue.length > 0
      ? match.players.find((p) => p.id === match.pendingStealQueue[0]) ?? null
      : null;

  const rolledSum = match.lastDice ? match.lastDice[0] + match.lastDice[1] : null;
  const pendingDevCard = viewingPlayer.devCards.find((c) => c.id === pendingDevCardId) ?? null;
  const unplayedDevCards = viewingPlayer.devCards.filter((c) => !c.played);
  const viewingPlayerVP = getPlayerVictoryPoints(match, viewingPlayer.id);
  const opponents = match.players.filter((p) => p.id !== viewingPlayer.id);
  const isSetupPhase = match.phase === 'setup_settlement' || match.phase === 'setup_road';
  const currentRound = isSetupPhase
    ? 0
    : Math.floor((match.turnNumber - 1) / Math.max(1, match.players.length)) + 1;
  const roundLabel = currentRound === 0 ? 'Khởi tạo' : `Round ${currentRound}`;

  const devCardOrder: DevCardType[] = [
    'knight',
    'road_building',
    'year_of_plenty',
    'monopoly',
    'victory_point',
  ];
  const ownedDevStacks = devCardOrder
    .map((type) => {
      const cardsOfType = unplayedDevCards.filter((c) => c.type === type);
      if (cardsOfType.length === 0) return null;
      const playableCard = cardsOfType.find(
        (c) =>
          isHumanTurnNow &&
          viewingPlayer.id === actingPlayerId &&
          c.type !== 'victory_point' &&
          c.boughtTurn !== match.turnNumber &&
          !match.devCardPlayedThisTurn &&
          (match.phase === 'main_turn' ||
            (match.phase === 'roll_dice' && c.type === 'knight')),
      );
      const allBoughtSameTurn = cardsOfType.every((c) => c.boughtTurn === match.turnNumber);
      return {
        type,
        count: cardsOfType.length,
        playableCard: playableCard ?? null,
        waitingNextTurn: !playableCard && allBoughtSameTurn && type !== 'victory_point',
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="relative h-full w-full flex-1 touch-none overflow-hidden overscroll-none select-none">
      {/* ==================== 1. BẢN ĐỒ FULL-SCREEN 100% KHUNG HÌNH ==================== */}
      <div className="absolute inset-0">
        <BasicBoard3D
          tiles={match.tiles}
          graph={match.graph}
          hexRadius={match.hexRadius}
          rolledSum={rolledSum}
          harvestHighlightActive={harvestHighlightActive}
          latestActionSeq={match.actionCounter}
          robberActionSeq={match.robberActionSeq}
          showEmptyFrameOnly={false}
          actionMode={effectiveBoardMode}
          activePlayerId={actingPlayerId}
          activePlayerColor={actingPlayer.color}
          roads={match.roads}
          buildings={match.buildings}
          legalRoadEdgeIds={legalRoadIds}
          legalSettlementVertexIds={legalSettlementIds}
          legalCityVertexIds={legalCityIds}
          ownedHarborIds={viewingHarborInfo.ownedHarbors.map((h) => h.id)}
          allowSameTeamAdjacent={match.rulesConfig?.allowSameTeamAdjacentSettlement ?? true}
          statusBannerText={statusBannerText}
          onSelectTile={(t) => setSelectedTile(t)}
          onPlaceRoad={handleBoardPlaceRoad}
          onPlaceSettlement={handleBoardPlaceSettlement}
          onUpgradeCity={handleBoardUpgradeCity}
          onMoveRobber={handleBoardMoveRobber}
        />

        <DiceRollOverlay
          visible={diceStage.open}
          dice={diceStage.dice}
          rollerName={diceStage.rollerName}
          rollerColorHex={diceStage.rollerColorHex}
          rollKey={diceStage.rollKey}
          onClose={handleDiceStageClose}
        />

        <CardFlightOverlay flights={cardFlights} />
      </div>

      {/* ==================== 2. GÓC TRÁI TRÊN: BẢNG ĐỐI THỦ + ROUND + THÔNG BÁO HÀNH ĐỘNG ==================== */}
      <aside
        style={{
          top: 'calc(var(--safe-top) + 10px)',
          left: 'calc(var(--safe-left) + 12px)',
        }}
        className="absolute z-20 w-44 sm:w-58"
      >
        <div className="rounded-2xl border border-[#2A3F66]/85 bg-slate-950/84 p-1.5 shadow-xl backdrop-blur-md sm:p-2">
          <div className="flex items-center justify-between px-1 pb-1">
            <div className="min-w-0">
              <div className="text-[10.5px] font-black tracking-wider text-amber-300 uppercase">
                {onlineRoomCode ? `#${onlineRoomCode} • ` : ''}
                {roundLabel} • Mục tiêu {match.victoryPointsToWin} VP
              </div>
              <div className="truncate text-[9.5px] font-semibold text-slate-400">
                Đối thủ ({opponents.length})
              </div>
            </div>
            <button
              onClick={() => setOpponentsCollapsed((c) => !c)}
              className="cursor-pointer rounded-md p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              {opponentsCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {!opponentsCollapsed ? (
            <div className="space-y-1">
              {opponents.map((p) => {
                const isActing = p.id === actingPlayerId;
                const vp = getPlayerVictoryPoints(match, p.id);
                const cardsCount = totalResources(p.resources);
                const oppDevCount = p.devCards.filter((c) => !c.played).length;
                const oppSettlements = match.buildings.filter(
                  (b) => b.playerId === p.id && b.kind === 'settlement',
                ).length;
                const oppCities = match.buildings.filter(
                  (b) => b.playerId === p.id && b.kind === 'city',
                ).length;

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border px-2.5 py-1.5 transition ${
                      isActing
                        ? 'border-amber-400 bg-amber-500/18 shadow'
                        : 'border-[#2A3F66]/60 bg-[#0D192D]/82'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/80"
                          style={{ backgroundColor: PLAYER_COLOR_HEX[p.color] }}
                        />
                        <span className="truncate text-[11px] font-extrabold text-white">
                          {p.username}
                        </span>
                      </div>
                      <span
                        title="Điểm tạm tính công khai"
                        className="ml-1 flex shrink-0 items-center gap-0.5 rounded bg-slate-950/90 px-1.5 py-0.5 text-[10.5px] font-black text-amber-400"
                      >
                        <Crown className="h-2.5 w-2.5" />
                        {vp.publicVP}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between text-[9.5px] font-semibold text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span
                          title="Số lá tài nguyên trên tay"
                          className={cardsCount >= robberHandLimit ? 'font-bold text-red-400' : ''}
                        >
                          🃏{cardsCount}
                        </span>
                        <span title="Số Nhà (Settlement)">🏠{oppSettlements}</span>
                        <span title="Số Thành Phố (City)">🏰{oppCities}</span>
                        <span title="Số thẻ Dev chưa dùng">📜{oppDevCount}</span>
                        <span title="Số thẻ Hiệp Sĩ đã xài">⚔️{p.knightsPlayed}</span>
                      </span>
                      <span className="flex gap-0.5">
                        {match.longestRoadHolderId === p.id && (
                          <span title="Đường dài nhất (+2 VP)">🏆</span>
                        )}
                        {match.largestArmyHolderId === p.id && (
                          <span title="Quân đội mạnh nhất (+2 VP)">🛡️</span>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-around pt-0.5">
              {opponents.map((p) => {
                const vp = getPlayerVictoryPoints(match, p.id);
                return (
                  <div key={p.id} className="flex items-center gap-1 text-[10.5px] font-black">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: PLAYER_COLOR_HEX[p.color] }}
                    />
                    <span className="text-amber-300">{vp.publicVP}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Chuỗi Thông Báo Hành Động Trực Tiếp (Xây nhà, xây đường, lên TP, tiến đến cảng, cướp...) */}
        {actionToasts.length > 0 && (
          <div className="pointer-events-none mt-2 space-y-1.5">
            {actionToasts.map((toast) => (
              <div
                key={toast.id}
                style={{ animation: 'bannerPop 220ms cubic-bezier(0.22, 1, 0.36, 1) both' }}
                className="w-64 rounded-xl border border-amber-400/45 bg-slate-950/92 px-3 py-1.5 text-[10.5px] leading-snug font-bold text-amber-100 shadow-xl backdrop-blur"
              >
                {toast.text}
              </div>
            ))}
          </div>
        )}
      </aside>

      {/* ==================== 3. GÓC PHẢI TRÊN: MENU CÔNG CỤ GỌN (HƯỚNG DẪN + ÂM THANH + LOG + THOÁT) ==================== */}
      <aside
        style={{
          top: 'calc(var(--safe-top) + 10px)',
          right: 'calc(var(--safe-right) + 12px)',
        }}
        className="absolute z-30 flex flex-col items-end gap-1.5"
      >
        <button
          onClick={() => {
            playClickSound(soundEnabled);
            setMatchMenuOpen((o) => !o);
          }}
          className={`flex cursor-pointer items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-[11px] font-black shadow-xl backdrop-blur-md transition ${
            matchMenuOpen
              ? 'border-amber-300 bg-amber-400 text-slate-950'
              : 'border-[#2A3F66]/85 bg-slate-950/86 text-slate-100 hover:border-amber-400'
          }`}
        >
          {matchMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          <span>Công cụ</span>
        </button>

        {matchMenuOpen && (
          <div className="w-52 rounded-2xl border border-[#2A3F66] bg-slate-950/95 p-2 shadow-2xl backdrop-blur-md">
            <div className="space-y-1">
              <button
                onClick={() => {
                  playClickSound(soundEnabled);
                  setMatchMenuOpen(false);
                  setShowGuideModal(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold text-sky-300 hover:bg-[#14233D]"
              >
                <BookOpen className="h-3.5 w-3.5" /> Hướng dẫn &amp; Luật
              </button>

              {onToggleSound && (
                <button
                  onClick={onToggleSound}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-extrabold text-slate-200 hover:bg-[#14233D]"
                >
                  <span className="flex items-center gap-2">
                    {soundEnabled ? (
                      <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    Âm thanh
                  </span>
                  <span className="text-[10px] font-black text-amber-300">
                    {soundEnabled ? 'Bật' : 'Tắt'}
                  </span>
                </button>
              )}

              <button
                onClick={() => {
                  playClickSound(soundEnabled);
                  setMatchMenuOpen(false);
                  setShowLogPanel((v) => !v);
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-extrabold text-amber-300 hover:bg-[#14233D]"
              >
                <span className="flex items-center gap-2">
                  <MessageSquare className="h-3.5 w-3.5" /> Nhật ký ván đấu
                </span>
                <span className="text-[10px] text-slate-400">{showLogPanel ? 'Ẩn' : 'Xem'}</span>
              </button>

              <div className="my-1 border-t border-[#2A3F66]" />

              <button
                onClick={() => {
                  playClickSound(soundEnabled);
                  setMatchMenuOpen(false);
                  onExitMatch();
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-rose-500/15 px-2.5 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" /> Thoát trận
              </button>
            </div>
          </div>
        )}

        {showLogPanel && (
          <div className="w-68 rounded-2xl border border-[#2A3F66] bg-slate-950/92 p-3 shadow-2xl backdrop-blur-md sm:w-72">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-black text-amber-300 uppercase">
              <span>💬 Nhật Ký Ván Đấu</span>
              <button onClick={() => setShowLogPanel(false)} className="cursor-pointer text-slate-400 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-52 space-y-1 overflow-y-auto pr-1 text-[10.5px] text-slate-200">
              {match.logs.map((item, i) => (
                <div key={i} className="rounded-lg bg-[#0B1629] px-2 py-1 leading-snug">
                  {item}
                </div>
              ))}
            </div>
            {selectedTile && (
              <div className="mt-2 rounded-lg bg-sky-950/40 px-2 py-1 text-[10px] text-sky-200">
                Ô đang chọn: <strong className="uppercase">{selectedTile.terrain}</strong> • Số{' '}
                <strong>{selectedTile.numberToken ?? 'Sa mạc'}</strong>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* ==================== THÔNG BÁO GIẢI THÍCH LUẬT KHI BẤM NÚT CHƯA HỢP LỆ ==================== */}
      {ruleToast && (
        <div
          style={{ bottom: 'calc(var(--safe-bottom) + 116px)' }}
          className="absolute left-1/2 z-30 flex max-w-lg -translate-x-1/2 items-center gap-2 rounded-2xl border border-amber-400/80 bg-slate-950/95 px-4 py-2.5 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{ruleToast}</span>
        </div>
      )}

      {/* ==================== 4. THANH TASKBAR DƯỚI: TỰ CO GIÃN & THU GỌN/PHÓNG TO LINH HOẠT ==================== */}
      <div
        style={{
          bottom: 'calc(var(--safe-bottom) + 10px)',
          paddingLeft: 'calc(var(--safe-left) + 10px)',
          paddingRight: 'calc(var(--safe-right) + 10px)',
        }}
        className="pointer-events-none absolute right-0 left-0 z-20 flex items-end justify-center"
      >
        {taskbarCompact ? (
          <div className="pointer-events-auto flex touch-none items-center gap-2 rounded-2xl border border-[#2A3F66]/90 bg-slate-950/90 px-3 py-1.5 shadow-2xl backdrop-blur-md">
            <span className="flex items-center gap-1 text-xs font-black text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              {viewingPlayerVP.totalVP}/{match.victoryPointsToWin}
            </span>
            <span className="text-[11px] font-bold text-slate-300">
              🃏 {totalResources(viewingPlayer.resources)}
            </span>
            {isHumanTurnNow && match.phase === 'roll_dice' ? (
              <button
                disabled={diceStage.open}
                onClick={() => launchSharedDiceRoll(actingPlayerId, false)}
                className="flex cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[11px] font-black text-slate-950"
              >
                <Dices className="h-3.5 w-3.5" /> Đổ
              </button>
            ) : (
              <button
                disabled={!isHumanTurnNow || match.phase !== 'main_turn'}
                onClick={() => {
                  playClickSound(soundEnabled);
                  setManualBuildMode('none');
                  setMatch((prev) => actionEndTurn(prev, actingPlayerId));
                }}
                className="cursor-pointer rounded-xl bg-emerald-400 px-2.5 py-1 text-[11px] font-black text-slate-950 disabled:opacity-35"
              >
                Qua lượt →
              </button>
            )}
            <button
              onClick={() => setTaskbarCompact(false)}
              title="Mở rộng thanh bài & chức năng"
              className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#2A3F66] bg-[#14233D] px-2 py-1 text-[10.5px] font-extrabold text-sky-300 hover:bg-[#1E3358]"
            >
              <ChevronUp className="h-3.5 w-3.5" /> Mở rộng
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto flex max-w-[calc(100vw-20px)] touch-none flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[#2A3F66]/90 bg-slate-950/88 px-2 py-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.85)] backdrop-blur-md sm:gap-2.5 sm:rounded-3xl sm:px-3.5 sm:py-2">
            {/* 4.1 Điểm VP x/10 (hoặc x/12 tùy trận) + Round + Nút thu gọn */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-amber-400/45 bg-gradient-to-b from-amber-500/18 to-[#0B1526] px-2 py-1 text-center sm:rounded-2xl sm:px-3 sm:py-1.5">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span
                  className="h-2 w-2 rounded-full border border-white/80 sm:h-2.5 sm:w-2.5"
                  style={{ backgroundColor: PLAYER_COLOR_HEX[viewingPlayer.color] }}
                />
                <Crown className="h-3 w-3 text-amber-400 sm:h-3.5 sm:w-3.5" />
                <span className="text-xs font-black tracking-tight text-amber-300 sm:text-sm">
                  {viewingPlayerVP.totalVP}/{match.victoryPointsToWin}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[8.5px] font-bold text-slate-300 sm:text-[9.5px]">
                <span>{roundLabel}</span>
                {match.longestRoadHolderId === viewingPlayer.id && <span title="Đường dài nhất (+2 VP)">🏆</span>}
                {match.largestArmyHolderId === viewingPlayer.id && <span title="Quân đội mạnh nhất (+2 VP)">🛡️</span>}
                <button
                  onClick={() => setTaskbarCompact(true)}
                  title="Thu gọn thanh bài để nhìn bản đồ rộng hơn"
                  className="ml-0.5 cursor-pointer rounded bg-[#162642] p-0.5 text-slate-300 hover:text-white"
                >
                  <ChevronDown className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            <div className="hidden h-10 w-px bg-[#2A3F66] sm:block" />

            {/* 4.2 5 Loại Tài Nguyên + Các Lá Dev Đang Có (tự co giãn theo màn hình) */}
            <div className="-mt-4 flex items-end gap-1 sm:-mt-6 sm:gap-1.5">
              {ALL_RESOURCES.map((res, idx) => (
                <ResourceCard3D
                  key={res}
                  resource={res}
                  count={viewingPlayer.resources[res]}
                  harborRate={viewingHarborInfo.rates[res]}
                  fanAngleDeg={(idx - 2) * 2.0}
                  size="hand"
                />
              ))}

              {ownedDevStacks.length > 0 && (
                <>
                  <div className="mx-0.5 mb-2 h-10 w-px bg-purple-400/45 sm:h-12" />
                  {ownedDevStacks.map((stack, idx) => (
                    <DevCard3D
                      key={stack.type}
                      type={stack.type}
                      count={stack.count}
                      playable={Boolean(stack.playableCard)}
                      waitingNextTurn={stack.waitingNextTurn}
                      fanAngleDeg={(idx - (ownedDevStacks.length - 1) / 2) * 2.2}
                      onClick={() => {
                        if (!stack.playableCard) return;
                        playClickSound(soundEnabled);
                        if (
                          stack.playableCard.type === 'year_of_plenty' ||
                          stack.playableCard.type === 'monopoly'
                        ) {
                          setPendingDevCardId(stack.playableCard.id);
                        } else {
                          setMatch((prev) =>
                            actionPlayDevCard(prev, actingPlayerId, stack.playableCard!.id),
                          );
                        }
                      }}
                    />
                  ))}
                </>
              )}
            </div>

            <div className="hidden h-10 w-px bg-[#2A3F66] sm:block" />

            {/* 4.3 Cụm Chức Năng Gọn Gàng (tự co giãn nút theo kích thước màn hình) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1">
                <button
                  disabled={!isHumanTurnNow || match.phase !== 'roll_dice' || diceStage.open}
                  onClick={() => launchSharedDiceRoll(actingPlayerId, false)}
                  className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:rounded-xl sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                    isHumanTurnNow && match.phase === 'roll_dice'
                      ? 'animate-pulse bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-slate-950 shadow-md shadow-amber-500/40'
                      : 'border border-[#2A3F66] bg-[#14233D] text-amber-300'
                  }`}
                >
                  <Dices className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  {match.lastDice && match.phase !== 'roll_dice'
                    ? `${match.lastDice[0]}+${match.lastDice[1]}=${rolledSum}`
                    : 'Đổ'}
                </button>

                <button
                  onClick={() => handleClickBuildBtn('road')}
                  title="Xây Đường (1 Gỗ + 1 Gạch)"
                  className={`flex cursor-pointer items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-extrabold transition active:scale-95 sm:rounded-xl sm:px-2 sm:py-1.5 sm:text-[11px] ${
                    manualBuildMode === 'road'
                      ? 'border-emerald-300 bg-emerald-500 text-slate-950 shadow'
                      : roadReady
                        ? 'border-emerald-400/60 bg-[#162642] text-white hover:border-emerald-300'
                        : 'border-[#2A3F66] bg-[#162642]/60 text-slate-400'
                  }`}
                >
                  <Hammer className="h-3 w-3" /> Đường
                </button>

                <button
                  onClick={() => handleClickBuildBtn('settlement')}
                  title="Xây Nhà (1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa)"
                  className={`flex cursor-pointer items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-extrabold transition active:scale-95 sm:rounded-xl sm:px-2 sm:py-1.5 sm:text-[11px] ${
                    manualBuildMode === 'settlement'
                      ? 'border-sky-300 bg-sky-400 text-slate-950 shadow'
                      : settlementReady
                        ? 'border-sky-400/70 bg-[#162642] text-white hover:border-sky-300'
                        : 'border-[#2A3F66] bg-[#162642]/60 text-slate-400'
                  }`}
                >
                  <Home className="h-3 w-3" /> Nhà
                </button>

                <button
                  onClick={() => handleClickBuildBtn('city')}
                  title="Nâng Thành Phố (2 Lúa + 3 Đá)"
                  className={`flex cursor-pointer items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-extrabold transition active:scale-95 sm:rounded-xl sm:px-2 sm:py-1.5 sm:text-[11px] ${
                    manualBuildMode === 'city'
                      ? 'border-purple-300 bg-purple-400 text-slate-950 shadow'
                      : cityReady
                        ? 'border-purple-400/70 bg-[#162642] text-white hover:border-purple-300'
                        : 'border-[#2A3F66] bg-[#162642]/60 text-slate-400'
                  }`}
                >
                  <Building2 className="h-3 w-3" /> TP
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  disabled={tradeBtnDisabled}
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setTradeFeedback(null);
                    setShowTradeModal(true);
                  }}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#2A3F66] bg-[#162642] px-1.5 py-1 text-[10px] font-extrabold text-slate-100 transition hover:border-amber-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:rounded-xl sm:px-2 sm:text-[11px]"
                >
                  <Repeat className="h-3 w-3 text-amber-400" /> Đổi
                </button>

                <button
                  disabled={!canAffordDev}
                  onClick={() => {
                    playWoodPlaceSound(soundEnabled);
                    setMatch((prev) => actionBuyDevCard(prev, actingPlayerId));
                  }}
                  title={`Mua thẻ Dev (1 Cừu + 1 Lúa + 1 Đá) • Kho còn ${match.devDeck.length}`}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#2A3F66] bg-[#162642] px-1.5 py-1 text-[10px] font-extrabold text-slate-100 transition hover:border-purple-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:rounded-xl sm:px-2 sm:text-[11px]"
                >
                  <Shield className="h-3 w-3 text-purple-400" /> +Dev ({match.devDeck.length})
                </button>

                <button
                  disabled={!isHumanTurnNow || match.phase !== 'main_turn'}
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setManualBuildMode('none');
                    setMatch((prev) => actionEndTurn(prev, actingPlayerId));
                  }}
                  className="flex-1 cursor-pointer rounded-lg bg-gradient-to-r from-emerald-400 to-emerald-500 px-2 py-1 text-[10px] font-black text-slate-950 shadow transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:rounded-xl sm:px-2.5 sm:text-[11px]"
                >
                  Qua lượt →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ==================== MODAL HƯỚNG DẪN TRONG TRẬN ==================== */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[88vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-[#2A3F66] bg-[#091326] shadow-2xl">
            <button
              onClick={() => setShowGuideModal(false)}
              className="sticky top-3 right-3 z-10 float-right mr-3 mt-3 cursor-pointer rounded-xl bg-[#192945] p-2 text-slate-200 hover:bg-rose-500/30 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <BasicRulesView
              rulesConfig={rulesConfig}
              onBackToGame={() => setShowGuideModal(false)}
            />
          </div>
        </div>
      )}

      {/* ==================== SÂN KHẤU XÒE BỘ BÀI 3D KHI CƯỚP & KHI BỊ CƯỚP ==================== */}
      {currentStealVictim && (
        <RobberStealOverlay
          mode={isHumanTurnNow ? 'human_stealing' : 'opponent_stealing'}
          thief={actingPlayer}
          victim={currentStealVictim}
          isVictimViewingSelf={currentStealVictim.id === viewingPlayer.id}
          remainingVictimsCount={match.pendingStealQueue.length}
          shouldAutoDispatchBotSteal={actingPlayer.isBot && canDriveBots}
          onCompleteSteal={(chosenResource) => {
            playHarvestChime(false, soundEnabled);
            setMatch((prev) =>
              actionStealFromCurrentVictim(prev, actingPlayerId, chosenResource),
            );
          }}
        />
      )}

      {/* ==================== MODAL LUẬT SỐ 7: BỎ 1/2 BÀI ==================== */}
      {activePendingDiscard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border-2 border-red-400/70 bg-[#0E1A2F] p-5 shadow-2xl">
            <div className="text-xs font-extrabold text-red-400 uppercase">
              🦹 Luật Số 7 — Chia Bỏ Một Nửa Bài (≥ {robberHandLimit} Lá)
            </div>
            <h3 className="mt-1 text-base font-black text-white">
              Chọn đúng {activePendingDiscard.requiredCount} lá bài để bỏ
            </h3>
            <div className="mt-3 space-y-1.5">
              {ALL_RESOURCES.map((r) => {
                const owned = actingPlayer.resources[r];
                const picked = discardPick[r];
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between rounded-xl border border-[#2A3F66] bg-[#14233C] px-3 py-1.5"
                  >
                    <span className="text-xs font-bold text-white">
                      {RESOURCE_META[r].label} ({owned})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setDiscardPick((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))
                        }
                        className="h-6.5 w-6.5 cursor-pointer rounded-lg bg-[#07111F] font-black text-white"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-black text-amber-300">
                        {picked}
                      </span>
                      <button
                        onClick={() =>
                          setDiscardPick((p) => ({
                            ...p,
                            [r]:
                              p[r] < owned &&
                              totalResources(p) < activePendingDiscard.requiredCount
                                ? p[r] + 1
                                : p[r],
                          }))
                        }
                        className="h-6.5 w-6.5 cursor-pointer rounded-lg bg-[#07111F] font-black text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              disabled={totalResources(discardPick) !== activePendingDiscard.requiredCount}
              onClick={() => {
                playWoodPlaceSound(soundEnabled);
                setMatch((prev) => actionDiscardResources(prev, actingPlayerId, discardPick));
                setDiscardPick({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
              }}
              className="mt-4 w-full cursor-pointer rounded-2xl bg-red-500 py-2.5 text-xs font-black text-white disabled:opacity-40"
            >
              Xác Nhận Bỏ {totalResources(discardPick)} / {activePendingDiscard.requiredCount} Lá
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODAL DÙNG THẺ DEV ==================== */}
      {pendingDevCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-purple-400/50 bg-[#0E1A2F] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                {DEV_CARD_META[pendingDevCard.type].badge} {DEV_CARD_META[pendingDevCard.type].title}
              </h3>
              <button
                onClick={() => setPendingDevCardId(null)}
                className="cursor-pointer rounded-lg bg-[#192945] p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-xs">
              <div className="grid grid-cols-5 gap-1.5">
                {ALL_RESOURCES.map((r) => (
                  <button
                    key={r}
                    onClick={() => setDevRes1(r)}
                    className={`cursor-pointer rounded-xl py-2 font-extrabold ${
                      devRes1 === r ? 'bg-amber-500 text-slate-950' : 'bg-[#14233C] text-slate-200'
                    }`}
                  >
                    {RESOURCE_META[r].shortLabel}
                  </button>
                ))}
              </div>

              {pendingDevCard.type === 'year_of_plenty' && (
                <div className="grid grid-cols-5 gap-1.5">
                  {ALL_RESOURCES.map((r) => (
                    <button
                      key={r}
                      onClick={() => setDevRes2(r)}
                      className={`cursor-pointer rounded-xl py-2 font-extrabold ${
                        devRes2 === r ? 'bg-amber-500 text-slate-950' : 'bg-[#14233C] text-slate-200'
                      }`}
                    >
                      {RESOURCE_META[r].shortLabel}
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={() => {
                  playHarvestChime(false, soundEnabled);
                  const cId = pendingDevCard.id;
                  setPendingDevCardId(null);
                  setMatch((prev) =>
                    actionPlayDevCard(prev, actingPlayerId, cId, {
                      res1: devRes1,
                      res2: devRes2,
                      monopolyRes: devRes1,
                    }),
                  );
                }}
                className="w-full cursor-pointer rounded-2xl bg-purple-500 py-2.5 font-black text-white"
              >
                Kích Hoạt Ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL ĐỔI ĐỒ CẢNG BIỂN & NGƯỜI CHƠI ==================== */}
      {showTradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-amber-400/40 bg-[#0E1A2F] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3">
              <h3 className="text-sm font-black text-white">
                ⚓ Đổi Đồ Cảng Biển ({actingHarborInfo.rates[maritimeGive]}:1) & Thương Lượng
              </h3>
              <button
                onClick={() => setShowTradeModal(false)}
                className="cursor-pointer rounded-xl bg-[#192945] p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-2xl border border-[#2A3F66] bg-[#14233C] p-3.5 text-xs">
              <div className="mb-2 flex justify-between font-bold text-slate-200">
                <span>1. Ngân Hàng / Cảng Đã Chiếm</span>
                <span className="text-emerald-300">
                  Mức {RESOURCE_META[maritimeGive].shortLabel}:{' '}
                  {actingHarborInfo.rates[maritimeGive]}:1
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">Đưa ra:</div>
                  <div className="grid grid-cols-5 gap-1">
                    {ALL_RESOURCES.map((r) => (
                      <button
                        key={r}
                        onClick={() => setMaritimeGive(r)}
                        className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-extrabold ${
                          maritimeGive === r
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#07111F] text-slate-300'
                        }`}
                      >
                        {RESOURCE_META[r].shortLabel}({actingPlayer.resources[r]})
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-slate-400">Nhận 1 lá:</div>
                  <div className="grid grid-cols-5 gap-1">
                    {ALL_RESOURCES.map((r) => (
                      <button
                        key={r}
                        onClick={() => setMaritimeWant(r)}
                        className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-extrabold ${
                          maritimeWant === r
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-[#07111F] text-slate-300'
                        }`}
                      >
                        {RESOURCE_META[r].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                disabled={
                  maritimeGive === maritimeWant ||
                  actingPlayer.resources[maritimeGive] < actingHarborInfo.rates[maritimeGive]
                }
                onClick={() => {
                  playHarvestChime(false, soundEnabled);
                  setMatch((prev) =>
                    actionMaritimeTrade(prev, actingPlayerId, maritimeGive, maritimeWant),
                  );
                  setTradeFeedback(
                    `Đã đổi ${actingHarborInfo.rates[maritimeGive]} ${RESOURCE_META[maritimeGive].shortLabel} → 1 ${RESOURCE_META[maritimeWant].shortLabel}!`,
                  );
                }}
                className="mt-2.5 w-full cursor-pointer rounded-xl bg-amber-500 py-2 text-xs font-black text-slate-950 disabled:opacity-35"
              >
                Đổi {actingHarborInfo.rates[maritimeGive]} {RESOURCE_META[maritimeGive].shortLabel}{' '}
                → 1 {RESOURCE_META[maritimeWant].shortLabel}
              </button>
            </div>

            <div className="mt-3 rounded-2xl border border-[#2A3F66] bg-[#14233C] p-3.5 text-xs">
              <div className="mb-2 font-bold text-white">2. Đổi Với Đối Thủ Trên Bàn</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>Đưa:</span>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={pTradeGiveCount}
                      onChange={(e) => setPTradeGiveCount(Math.max(1, Number(e.target.value)))}
                      className="w-10 rounded bg-[#07111F] text-center font-bold text-amber-300"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {ALL_RESOURCES.map((r) => (
                      <button
                        key={r}
                        onClick={() => setPTradeGiveRes(r)}
                        className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-extrabold ${
                          pTradeGiveRes === r
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#07111F] text-slate-300'
                        }`}
                      >
                        {RESOURCE_META[r].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>Nhận:</span>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={pTradeWantCount}
                      onChange={(e) => setPTradeWantCount(Math.max(1, Number(e.target.value)))}
                      className="w-10 rounded bg-[#07111F] text-center font-bold text-emerald-300"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {ALL_RESOURCES.map((r) => (
                      <button
                        key={r}
                        onClick={() => setPTradeWantRes(r)}
                        className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-extrabold ${
                          pTradeWantRes === r
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-[#07111F] text-slate-300'
                        }`}
                      >
                        {RESOURCE_META[r].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                disabled={
                  pTradeGiveRes === pTradeWantRes ||
                  actingPlayer.resources[pTradeGiveRes] < pTradeGiveCount
                }
                onClick={() => {
                  const give = { [pTradeGiveRes]: pTradeGiveCount };
                  const want = { [pTradeWantRes]: pTradeWantCount };
                  const botPartner = findAcceptingBotForTrade(match, actingPlayerId, give, want);
                  const hotseatPartner =
                    playMode === 'hotseat'
                      ? match.players.find(
                          (p) =>
                            p.id !== actingPlayerId && p.resources[pTradeWantRes] >= pTradeWantCount,
                        )
                      : null;
                  const partner = botPartner ?? hotseatPartner;
                  if (!partner) {
                    setTradeFeedback('Chưa có đối thủ nào đồng ý tỷ lệ này.');
                    return;
                  }
                  playHarvestChime(false, soundEnabled);
                  setMatch((prev) =>
                    actionExecutePlayerTrade(prev, actingPlayerId, partner.id, give, want),
                  );
                  setTradeFeedback(`🤝 Đã trao đổi thành công với ${partner.username}!`);
                }}
                className="mt-2.5 w-full cursor-pointer rounded-xl bg-sky-400 py-2 text-xs font-black text-slate-950 disabled:opacity-35"
              >
                Mời Đối Thủ Đổi Bài
              </button>
            </div>

            {tradeFeedback && (
              <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#07111F] px-3 py-2 text-[11px] font-bold text-amber-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" />
                {tradeFeedback}
              </div>
            )}
          </div>
        </div>
      )}

      {match.phase === 'finished' && match.winnerPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border-2 border-amber-400 bg-gradient-to-b from-[#1A2D4D] to-[#0B1526] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-xl">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="mt-2 text-2xl font-black text-white">
              {match.players.find((p) => p.id === match.winnerPlayerId)?.username} Chiến Thắng!
            </h2>
            <div className="mt-4 space-y-1.5 text-left text-xs">
              {[...match.players]
                .sort(
                  (a, b) =>
                    getPlayerVictoryPoints(match, b.id).totalVP -
                    getPlayerVictoryPoints(match, a.id).totalVP,
                )
                .map((p, idx) => {
                  const vp = getPlayerVictoryPoints(match, p.id);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-[#2A3F66] bg-[#07111F]/80 px-3 py-2"
                    >
                      <span className="font-bold text-white">
                        #{idx + 1} {p.username}
                      </span>
                      <span className="font-black text-amber-300">{vp.totalVP} VP</span>
                    </div>
                  );
                })}
            </div>
            <div className="mt-5 flex gap-2">
              <button
                onClick={onExitMatch}
                className="flex flex-1 cursor-pointer items-center justify-center rounded-2xl border border-[#2A3F66] bg-[#14233C] py-3 text-sm font-black text-slate-200"
              >
                {onlineRoomCode ? 'Về Phòng' : 'Thoát Trận'}
              </button>
              <button
                onClick={onStartNewMatch}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 text-sm font-black text-slate-950"
              >
                <Sparkles className="h-4 w-4" /> Ván Mới
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
