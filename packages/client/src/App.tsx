import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Crown,
  Dices,
  Home,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Scale,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALL_RESOURCES,
  BasicMatchState,
  BasicRulesConfig,
  buildDefaultMapVaultPresets,
  createBasicMatch,
  CustomMapPreset,
  DEFAULT_BASIC_RULES_CONFIG,
  getRegularHexVertices,
  PlayerColor,
  PlayerSeatSetup,
  TerrainType,
} from '@zet/shared';
import { AdminRulesStudioView } from './components/admin/AdminRulesStudioView';
import { MapVaultStudioView } from './components/admin/MapVaultStudioView';
import { AuthView } from './components/auth/AuthView';
import { ResourceCard3D, TERRAIN_3D_IMAGE } from './components/common/ResourceCard3D';
import { TerrainIllustration } from './components/common/TerrainArt';
import { ZetHomeView } from './components/home/ZetHomeView';
import { RoomManagerView } from './components/rooms/RoomManagerView';
import { BasicMatchScreen, BasicRulesView } from './editions/basic';
import { AppRoute, parseAppRoute, routeToPath } from './lib/router';
import {
  DbMapRecord,
  DbRoomRecord,
  DbRulesetRecord,
  dbRulesetToConfig,
  supabase,
  UserProfile,
} from './lib/supabase';
import { playClickSound, playWoodPlaceSound } from './utils/soundFx';

const BOT_NAMES = ['Minh Khôi', 'Hoàng Nam', 'Thảo Vy'];

const ALL_TERRAINS: Array<{ id: TerrainType; title: string; subtitle: string }> = [
  { id: 'wood', title: 'Rừng Già (Gỗ)', subtitle: '4 tấm trong bản Basic' },
  { id: 'brick', title: 'Đồi Đất Đỏ (Gạch)', subtitle: '3 tấm trong bản Basic' },
  { id: 'sheep', title: 'Đồng Cỏ (Cừu)', subtitle: '4 tấm trong bản Basic' },
  { id: 'wheat', title: 'Ruộng Vàng (Lúa)', subtitle: '4 tấm trong bản Basic' },
  { id: 'ore', title: 'Núi Đá (Quặng)', subtitle: '3 tấm trong bản Basic' },
  { id: 'desert', title: 'Hoang Mạc Ốc Đảo', subtitle: '1 tấm trung tâm 3D' },
];

function buildQuickSoloSeats(humanName: string, humanColor: PlayerColor): PlayerSeatSetup[] {
  const allColors: PlayerColor[] = ['red', 'blue', 'orange', 'white'];
  const others = allColors.filter((c) => c !== humanColor);
  const seats: PlayerSeatSetup[] = [
    { id: 'p1', username: humanName, color: humanColor, isBot: false },
  ];
  for (let i = 0; i < 3; i++) {
    seats.push({
      id: `p${i + 2}`,
      username: `${BOT_NAMES[i]} (AI)`,
      color: others[i] ?? 'blue',
      isBot: true,
    });
  }
  return seats;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseAppRoute(window.location.pathname, window.location.search),
  );
  const [returnRouteAfterAuth, setReturnRouteAfterAuth] = useState<AppRoute | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showModularKitModal, setShowModularKitModal] = useState(false);
  const [toolMenuOpen, setToolMenuOpen] = useState(false);

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => {
    const initial = parseAppRoute(window.location.pathname, window.location.search);
    return initial.page === 'rooms' && initial.roomCode ? initial.roomCode : null;
  });

  // Supabase global data
  const fallbackMaps = useMemo(() => buildDefaultMapVaultPresets(), []);
  const [dbMaps, setDbMaps] = useState<DbMapRecord[]>([]);
  const [activeRules, setActiveRules] = useState<BasicRulesConfig>(DEFAULT_BASIC_RULES_CONFIG);
  const [selectedMapId, setSelectedMapId] = useState<string>('preset_basic_3x3');
  const [homeOpenRooms, setHomeOpenRooms] = useState<
    Array<DbRoomRecord & { playerCount: number }>
  >([]);

  // Online Room & Match state
  const [activeRoom, setActiveRoom] = useState<DbRoomRecord | null>(null);
  const [isPlayingOnlineRoom, setIsPlayingOnlineRoom] = useState(false);
  const lastSyncedActionCounterRef = useRef<number>(0);

  const [match, setMatchState] = useState<BasicMatchState>(() =>
    createBasicMatch(buildQuickSoloSeats('Bạn (Khách)', 'red')),
  );

  // Điều hướng đường dẫn chuẩn (/, /huongdan, /catan/room/1012, /admin/map, /admin/luat...)
  const navigate = useCallback((nextRoute: AppRoute, replace = false) => {
    setRoute(nextRoute);
    const nextPath = routeToPath(nextRoute);
    if (window.location.pathname !== nextPath || window.location.search) {
      if (replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      setRoute(parsed);
      if (parsed.page === 'rooms' && parsed.roomCode) {
        setPendingJoinCode(parsed.roomCode);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Cập nhật URL /catan/room/<CODE> mỗi khi tạo hoặc vào phòng thành công
  useEffect(() => {
    if (activeRoom && (route.page === 'rooms' || route.page === 'game')) {
      const expectedPath = `/catan/room/${activeRoom.room_code.toUpperCase()}`;
      if (window.location.pathname !== expectedPath) {
        window.history.replaceState(null, '', expectedPath);
      }
    }
  }, [activeRoom, route.page]);

  const vaultMaps = useMemo<CustomMapPreset[]>(() => {
    if (dbMaps.length === 0) return fallbackMaps;
    return dbMaps.map((row) => ({
      ...row.preset_data,
      id: row.slug || row.id,
      name: row.name,
      description: row.description,
      edgeLengthA: row.edge_length_a,
      edgeLengthB: row.edge_length_b,
      victoryPointsToWin: row.victory_points,
      isBuiltIn: row.is_official,
    }));
  }, [dbMaps, fallbackMaps]);

  const fetchUserProfile = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (data) setProfile(data as UserProfile);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        fetchUserProfile(data.session.user.id);
      } else {
        setAuthReady(true);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setProfile(null);
        setAuthReady(true);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [fetchUserProfile]);

  const refreshGlobalDbData = useCallback(async () => {
    const [{ data: mapsRows }, { data: rulesRow }, { data: roomsRows }] = await Promise.all([
      supabase
        .from('maps')
        .select('*')
        .order('is_official', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('game_rulesets').select('*').eq('edition', 'basic').maybeSingle(),
      supabase
        .from('rooms')
        .select('*')
        .eq('status', 'waiting')
        .eq('is_private', false)
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    if (mapsRows) setDbMaps(mapsRows as DbMapRecord[]);
    if (rulesRow) setActiveRules(dbRulesetToConfig(rulesRow as DbRulesetRecord));

    if (roomsRows) {
      const rIds = roomsRows.map((r) => r.id);
      const { data: rpRows } =
        rIds.length > 0
          ? await supabase.from('room_players').select('room_id').in('room_id', rIds)
          : { data: [] };
      const counts = new Map<string, number>();
      (rpRows ?? []).forEach((rp) =>
        counts.set(rp.room_id, (counts.get(rp.room_id) ?? 0) + 1),
      );
      setHomeOpenRooms(
        (roomsRows as DbRoomRecord[]).map((r) => ({
          ...r,
          playerCount: counts.get(r.id) ?? 0,
        })),
      );
    }
  }, []);

  useEffect(() => {
    refreshGlobalDbData();
    const ch = supabase
      .channel('global_zetboard_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maps' }, () =>
        refreshGlobalDbData(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rulesets' }, () =>
        refreshGlobalDbData(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, () =>
        refreshGlobalDbData(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players' }, () =>
        refreshGlobalDbData(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [refreshGlobalDbData]);

  // Đồng bộ ván đấu Realtime khi đang đánh trong Phòng Online
  useEffect(() => {
    if (!isPlayingOnlineRoom || !activeRoom) return;
    const roomId = activeRoom.id;
    const channel = supabase
      .channel(`live_match_${roomId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        (payload) => {
          const nextRow = payload.new as DbRoomRecord;
          if (
            nextRow.match_state &&
            nextRow.match_state.actionCounter > lastSyncedActionCounterRef.current
          ) {
            lastSyncedActionCounterRef.current = nextRow.match_state.actionCounter;
            setMatchState(nextRow.match_state);
          }
        },
      )
      .on('broadcast', { event: 'match_state_push' }, ({ payload }) => {
        const incoming = payload?.match as BasicMatchState | undefined;
        if (incoming && incoming.actionCounter > lastSyncedActionCounterRef.current) {
          lastSyncedActionCounterRef.current = incoming.actionCounter;
          setMatchState(incoming);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isPlayingOnlineRoom, activeRoom?.id]);

  const handleSetMatch: React.Dispatch<React.SetStateAction<BasicMatchState>> = useCallback(
    (updater) => {
      setMatchState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (isPlayingOnlineRoom && activeRoom && next !== prev) {
          lastSyncedActionCounterRef.current = next.actionCounter;
          const nextStatus = next.phase === 'finished' ? 'finished' : 'playing';
          supabase
            .from('rooms')
            .update({ match_state: next, status: nextStatus })
            .eq('id', activeRoom.id)
            .then(() => {});

          const ch = supabase.channel(`live_match_${activeRoom.id}`);
          ch.send({
            type: 'broadcast',
            event: 'match_state_push',
            payload: { match: next },
          }).finally(() => supabase.removeChannel(ch));
        }
        return next;
      });
    },
    [isPlayingOnlineRoom, activeRoom],
  );

  const startSoloBotMatch = useCallback(
    (presetOverride?: CustomMapPreset) => {
      playWoodPlaceSound(soundEnabled);
      setIsPlayingOnlineRoom(false);
      setActiveRoom(null);
      const pName = profile ? `${profile.display_name} (Bạn)` : 'Zet Đey (Bạn)';
      const pColor = profile?.avatar_color || 'red';
      const usePreset =
        presetOverride && presetOverride.id !== 'preset_basic_3x3'
          ? presetOverride
          : undefined;
      setMatchState(
        createBasicMatch(buildQuickSoloSeats(pName, pColor), usePreset, activeRules),
      );
      navigate({ page: 'game' });
    },
    [soundEnabled, profile, activeRules, navigate],
  );

  const handleAdminSaveMapToDb = useCallback(
    async (preset: CustomMapPreset) => {
      if (profile?.role !== 'admin') return;
      const existingRow = dbMaps.find(
        (r) => r.id === preset.id || r.slug === preset.id,
      );

      if (existingRow && !existingRow.is_official) {
        await supabase
          .from('maps')
          .update({
            name: preset.name,
            description: preset.description,
            edge_length_a: preset.edgeLengthA,
            edge_length_b: preset.edgeLengthB,
            victory_points: preset.victoryPointsToWin,
            preset_data: preset,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingRow.id);
      } else {
        const slug = `map_${Date.now()}`;
        const savedPreset = { ...preset, id: slug, isBuiltIn: false };
        await supabase.from('maps').insert({
          slug,
          name: preset.name,
          description: preset.description,
          edge_length_a: preset.edgeLengthA,
          edge_length_b: preset.edgeLengthB,
          victory_points: preset.victoryPointsToWin,
          preset_data: savedPreset,
          is_official: false,
          created_by: profile.id,
        });
        setSelectedMapId(slug);
      }
      await refreshGlobalDbData();
    },
    [profile, dbMaps, refreshGlobalDbData],
  );

  const handleAdminDeleteMapFromDb = useCallback(
    async (mapIdOrSlug: string) => {
      if (profile?.role !== 'admin') return;
      const row = dbMaps.find((r) => r.id === mapIdOrSlug || r.slug === mapIdOrSlug);
      if (!row || row.is_official) return;
      await supabase.from('maps').delete().eq('id', row.id);
      await refreshGlobalDbData();
    },
    [profile, dbMaps, refreshGlobalDbData],
  );

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setActiveRoom(null);
    setIsPlayingOnlineRoom(false);
    navigate({ page: 'home' });
  };

  const handleExitMatch = () => {
    if (isPlayingOnlineRoom && activeRoom) {
      setIsPlayingOnlineRoom(false);
      navigate({ page: 'rooms', roomCode: activeRoom.room_code });
    } else {
      navigate({ page: 'home' });
    }
  };

  const isImmersiveMatch = route.page === 'game';

  const renderAdminGuardDenied = (requiredPath: string) => {
    if (!authReady) {
      return (
        <main className="flex flex-1 items-center justify-center bg-[#06101E] text-xs font-bold text-slate-300">
          Đang kiểm tra quyền truy cập...
        </main>
      );
    }

    if (!profile) {
      return (
        <AuthView
          onSuccess={() => navigate(parseAppRoute(requiredPath, ''))}
          onCancel={() => navigate({ page: 'home' })}
        />
      );
    }

    return (
      <main className="flex flex-1 items-center justify-center bg-[#06101E] p-6">
        <div className="max-w-md rounded-3xl border border-red-400/45 bg-[#0E1A2F] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-lg font-black text-white">
            403 — Không Có Quyền Truy Cập
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Đường dẫn <code className="rounded bg-slate-950 px-1.5 py-0.5 text-amber-300">{requiredPath}</code> chỉ dành riêng cho tài khoản phân quyền <strong>👑 ADMIN</strong>.
          </p>
          <button
            onClick={() => navigate({ page: 'home' })}
            className="mt-5 cursor-pointer rounded-2xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-amber-300"
          >
            Quay Về Trang Chủ →
          </button>
        </div>
      </main>
    );
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden overscroll-none bg-[#06101E] text-[#F8FAFC]">
      {/* ==================== THANH HEADER WEB (TỰ ĐỘNG ẨN HOÀN TOÀN KHI ĐÃ VÀO TRẬN!) ==================== */}
      {!isImmersiveMatch && (
        <header
          style={{
            paddingTop: 'var(--safe-top)',
            paddingLeft: 'max(0.75rem, var(--safe-left))',
            paddingRight: 'max(0.75rem, var(--safe-right))',
          }}
          className="relative z-30 flex min-h-11.5 shrink-0 items-center justify-between border-b border-[#2A3F66]/80 bg-[#0B1629]/95 py-1.5 backdrop-blur"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={() => {
                playClickSound(soundEnabled);
                setToolMenuOpen(false);
                navigate({ page: 'home' });
              }}
              className="flex cursor-pointer items-center gap-2"
            >
              <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow">
                <Dices className="h-4.5 w-4.5 stroke-[2.5]" />
              </div>
              <span className="truncate text-sm font-black tracking-tight text-white">
                ZetBoard
              </span>
            </button>

            <span className="hidden rounded-lg border border-[#2A3F66] bg-[#06101E] px-2 py-0.5 text-[10px] font-extrabold text-amber-300 sm:inline-block">
              {route.page === 'home'
                ? 'Trang Chủ'
                : route.page === 'rooms'
                  ? `Phòng Online${activeRoom ? ` #${activeRoom.room_code}` : ''}`
                  : route.page === 'rules'
                    ? 'Hướng Dẫn'
                    : route.page === 'admin_maps'
                      ? 'Admin Map'
                      : route.page === 'admin_rules'
                        ? 'Admin Luật'
                        : 'Tài Khoản'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {profile ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-[#2A3F66] bg-[#111E35] px-2 py-1">
                {profile.role === 'admin' && (
                  <span className="flex items-center gap-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase">
                    <Crown className="h-2.5 w-2.5" /> Admin
                  </span>
                )}
                <span className="max-w-20 truncate text-[11px] font-extrabold text-white sm:max-w-28">
                  {profile.display_name}
                </span>
              </div>
            ) : (
              <button
                onClick={() => {
                  setReturnRouteAfterAuth(null);
                  setToolMenuOpen(false);
                  navigate({ page: 'auth' });
                }}
                className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 shadow hover:bg-amber-300"
              >
                <LogIn className="h-3 w-3" /> Đăng Nhập
              </button>
            )}

            <button
              onClick={() => {
                playClickSound(soundEnabled);
                setToolMenuOpen((o) => !o);
              }}
              aria-expanded={toolMenuOpen}
              className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-black transition ${
                toolMenuOpen
                  ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                  : 'border-[#2A3F66] bg-[#14233D] text-slate-100 hover:border-amber-400'
              }`}
            >
              {toolMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
              <span>Menu</span>
            </button>
          </div>

          {/* Menu Công Cụ thống nhất cho mọi trang & tiện ích */}
          {toolMenuOpen && (
            <>
              <div
                onClick={() => setToolMenuOpen(false)}
                className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px]"
              />
              <div
                style={{
                  top: 'calc(var(--safe-top) + 48px)',
                  right: 'max(0.75rem, var(--safe-right))',
                }}
                className="fixed z-40 w-64 rounded-2xl border border-[#2A3F66] bg-[#0B1629]/96 p-2.5 shadow-2xl backdrop-blur-md"
              >
                <div className="px-2 pb-1 text-[9.5px] font-black tracking-wider text-slate-400 uppercase">
                  Điều Hướng Trang
                </div>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      playClickSound(soundEnabled);
                      setToolMenuOpen(false);
                      navigate({ page: 'home' });
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                      route.page === 'home'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-200 hover:bg-[#14233D]'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" /> Trang Chủ
                  </button>

                  <button
                    onClick={() => {
                      playClickSound(soundEnabled);
                      setToolMenuOpen(false);
                      if (profile) {
                        navigate({ page: 'rooms', roomCode: activeRoom?.room_code });
                      } else {
                        setReturnRouteAfterAuth({ page: 'rooms' });
                        navigate({ page: 'auth' });
                      }
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                      route.page === 'rooms'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-sky-300 hover:bg-[#14233D]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5" /> Phòng Online
                    </span>
                    {activeRoom && (
                      <span className="rounded bg-slate-950/70 px-1.5 py-0.5 text-[9.5px] text-amber-300">
                        #{activeRoom.room_code}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      playClickSound(soundEnabled);
                      setToolMenuOpen(false);
                      navigate({ page: 'rules' });
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                      route.page === 'rules'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-300 hover:bg-[#14233D]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" /> Hướng Dẫn &amp; Luật
                  </button>

                  {profile?.role === 'admin' && (
                    <>
                      <button
                        onClick={() => {
                          playClickSound(soundEnabled);
                          setToolMenuOpen(false);
                          navigate({ page: 'admin_maps' });
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                          route.page === 'admin_maps'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-amber-300 hover:bg-[#14233D]'
                        }`}
                      >
                        <MapIcon className="h-3.5 w-3.5" /> Admin Map
                      </button>

                      <button
                        onClick={() => {
                          playClickSound(soundEnabled);
                          setToolMenuOpen(false);
                          navigate({ page: 'admin_rules' });
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                          route.page === 'admin_rules'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-purple-300 hover:bg-[#14233D]'
                        }`}
                      >
                        <Scale className="h-3.5 w-3.5" /> Admin Luật
                      </button>
                    </>
                  )}
                </div>

                <div className="my-2 border-t border-[#2A3F66]" />

                <div className="px-2 pb-1 text-[9.5px] font-black tracking-wider text-slate-400 uppercase">
                  Công Cụ &amp; Tài Khoản
                </div>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      playClickSound(soundEnabled);
                      setToolMenuOpen(false);
                      setShowModularKitModal(true);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold text-slate-200 hover:bg-[#14233D]"
                  >
                    <Layers className="h-3.5 w-3.5 text-sky-300" /> Bộ Đồ Họa 3D
                  </button>

                  <button
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-extrabold text-slate-200 hover:bg-[#14233D]"
                  >
                    <span className="flex items-center gap-2">
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      Âm Thanh
                    </span>
                    <span className="text-[10px] font-black text-amber-300">
                      {soundEnabled ? 'Đang Bật' : 'Đang Tắt'}
                    </span>
                  </button>

                  {profile ? (
                    <button
                      onClick={() => {
                        setToolMenuOpen(false);
                        handleSignOut();
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-extrabold text-rose-300 hover:bg-rose-500/15"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Đăng Xuất ({profile.display_name})
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setToolMenuOpen(false);
                        setReturnRouteAfterAuth(null);
                        navigate({ page: 'auth' });
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-amber-400/15 px-2.5 py-2 text-xs font-extrabold text-amber-300 hover:bg-amber-400/25"
                    >
                      <LogIn className="h-3.5 w-3.5" /> Đăng Nhập / Đăng Ký
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </header>
      )}

      {/* ==================== HIỂN THỊ TRANG THEO ĐƯỜNG DẪN URL ==================== */}
      {route.page === 'home' && (
        <ZetHomeView
          profile={profile}
          vaultMaps={vaultMaps}
          openRooms={homeOpenRooms}
          onOpenAuth={() => {
            setReturnRouteAfterAuth(null);
            navigate({ page: 'auth' });
          }}
          onOpenCreateRoom={() => {
            if (profile) {
              navigate({ page: 'rooms' });
            } else {
              setReturnRouteAfterAuth({ page: 'rooms' });
              navigate({ page: 'auth' });
            }
          }}
          onJoinRoomByCode={(code) => {
            setPendingJoinCode(code);
            if (profile) {
              navigate({ page: 'rooms', roomCode: code });
            } else {
              setReturnRouteAfterAuth({ page: 'rooms', roomCode: code });
              navigate({ page: 'auth' });
            }
          }}
          onQuickPlaySoloBot={() => startSoloBotMatch()}
          onOpenAdminMaps={() => navigate({ page: 'admin_maps' })}
          onOpenAdminRules={() => navigate({ page: 'admin_rules' })}
        />
      )}

      {route.page === 'auth' && (
        <AuthView
          onSuccess={() => {
            const target = returnRouteAfterAuth ?? (pendingJoinCode ? { page: 'rooms' as const, roomCode: pendingJoinCode } : { page: 'home' as const });
            setReturnRouteAfterAuth(null);
            navigate(target);
          }}
          onCancel={() => navigate({ page: 'home' })}
        />
      )}

      {route.page === 'rooms' &&
        (profile ? (
          <RoomManagerView
            profile={profile}
            vaultMaps={vaultMaps}
            activeRules={activeRules}
            activeRoom={activeRoom}
            setActiveRoom={setActiveRoom}
            initialJoinCode={pendingJoinCode || route.roomCode || null}
            onClearInitialJoinCode={() => setPendingJoinCode(null)}
            onMatchStarted={(room, matchState) => {
              setActiveRoom(room);
              lastSyncedActionCounterRef.current = matchState.actionCounter;
              setMatchState(matchState);
              setIsPlayingOnlineRoom(true);
              navigate({ page: 'game', roomCode: room.room_code });
            }}
            onBackHome={() => navigate({ page: 'home' })}
          />
        ) : authReady ? (
          <AuthView
            onSuccess={() => navigate(route)}
            onCancel={() => navigate({ page: 'home' })}
          />
        ) : (
          <main className="flex flex-1 items-center justify-center text-xs font-bold text-slate-300">
            Đang tải phòng...
          </main>
        ))}

      {route.page === 'admin_maps' &&
        (profile?.role === 'admin' ? (
          <MapVaultStudioView
            vaultMaps={vaultMaps}
            activeMapId={selectedMapId}
            onSaveMapToVault={handleAdminSaveMapToDb}
            onDeleteMapFromVault={handleAdminDeleteMapFromDb}
            onPlayMapNow={(preset) => startSoloBotMatch(preset)}
          />
        ) : (
          renderAdminGuardDenied('/admin/map')
        ))}

      {route.page === 'admin_rules' &&
        (profile?.role === 'admin' ? (
          <AdminRulesStudioView
            currentRules={activeRules}
            adminProfile={profile}
            onRulesSaved={(updated) => setActiveRules(updated)}
          />
        ) : (
          renderAdminGuardDenied('/admin/luat')
        ))}

      {route.page === 'rules' && (
        <BasicRulesView
          rulesConfig={activeRules}
          onBackToGame={() => navigate({ page: 'home' })}
        />
      )}

      {route.page === 'game' && (
        <BasicMatchScreen
          match={match}
          setMatch={handleSetMatch}
          playMode="vs_bot"
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          rulesConfig={activeRules}
          onlineRoomCode={isPlayingOnlineRoom ? activeRoom?.room_code : null}
          onlineMyPlayerId={isPlayingOnlineRoom ? (profile?.id ?? null) : null}
          isOnlineRoomHost={
            isPlayingOnlineRoom ? activeRoom?.host_id === profile?.id : true
          }
          onExitMatch={handleExitMatch}
          onStartNewMatch={() => startSoloBotMatch()}
        />
      )}

      {/* ==================== MODAL BỘ ĐỒ HỌA 3D ==================== */}
      {showModularKitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-amber-400/40 bg-[#0E1A2F] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3.5">
              <h2 className="text-base font-black text-white">
                Bộ Đồ Họa 3D ZetBoardgame (5 Lá Bài 3D + 6 Khối Đảo Diorama)
              </h2>
              <button
                onClick={() => setShowModularKitModal(false)}
                className="cursor-pointer rounded-xl bg-[#192945] p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-5 rounded-2xl border border-[#2A3F66] bg-[#07111F]/70 py-5">
              {ALL_RESOURCES.map((res) => (
                <ResourceCard3D
                  key={res}
                  resource={res}
                  count={3}
                  harborRate={2}
                  size="showcase"
                />
              ))}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              {ALL_TERRAINS.map((t) => {
                const pts = getRegularHexVertices(0, 0, 44)
                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(' ');
                const wallPts = getRegularHexVertices(0, 6, 44)
                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(' ');
                return (
                  <div
                    key={t.id}
                    className="flex flex-col items-center rounded-2xl border border-[#2A3F66] bg-[#14233C] p-3.5"
                  >
                    <svg viewBox="-52 -52 104 110" className="h-28 w-28 drop-shadow-2xl">
                      <defs>
                        <clipPath id={`kit_clip_${t.id}`}>
                          <polygon points={pts} />
                        </clipPath>
                      </defs>
                      <polygon points={wallPts} fill="#422611" stroke="#1E1208" strokeWidth="1.5" />
                      <g clipPath={`url(#kit_clip_${t.id})`}>
                        <TerrainIllustration terrain={t.id} />
                        <image
                          href={TERRAIN_3D_IMAGE[t.id]}
                          x="-46"
                          y="-46"
                          width="92"
                          height="92"
                          preserveAspectRatio="xMidYMid slice"
                        />
                      </g>
                      <polygon points={pts} fill="none" stroke="#FCD34D" strokeWidth="2.8" />
                    </svg>
                    <div className="mt-1.5 text-xs font-extrabold text-white">{t.title}</div>
                    <div className="text-[10.5px] text-slate-400">{t.subtitle}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
