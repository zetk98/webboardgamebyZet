import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Crown,
  Dices,
  Home,
  Layers,
  LogIn,
  LogOut,
  Map as MapIcon,
  RefreshCw,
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
import {
  DbMapRecord,
  DbRoomRecord,
  DbRulesetRecord,
  dbRulesetToConfig,
  supabase,
  UserProfile,
} from './lib/supabase';
import { playClickSound, playWoodPlaceSound } from './utils/soundFx';

type ScreenMode =
  | 'home'
  | 'auth'
  | 'rooms'
  | 'game'
  | 'rules'
  | 'admin_maps'
  | 'admin_rules';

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
  const [screen, setScreen] = useState<ScreenMode>('home');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showModularKitModal, setShowModularKitModal] = useState(false);

  // Auth & Profile
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase() : null;
  });

  // Dữ liệu Kho Map & Bộ Luật tải từ Supabase Database
  const fallbackMaps = useMemo(() => buildDefaultMapVaultPresets(), []);
  const [dbMaps, setDbMaps] = useState<DbMapRecord[]>([]);
  const [activeRules, setActiveRules] = useState<BasicRulesConfig>(DEFAULT_BASIC_RULES_CONFIG);
  const [selectedMapId, setSelectedMapId] = useState<string>('preset_basic_3x3');
  const [homeOpenRooms, setHomeOpenRooms] = useState<
    Array<DbRoomRecord & { playerCount: number }>
  >([]);

  // Phòng Online hiện tại (nếu người chơi đang ở trong 1 phòng DB)
  const [activeRoom, setActiveRoom] = useState<DbRoomRecord | null>(null);
  const [isPlayingOnlineRoom, setIsPlayingOnlineRoom] = useState(false);
  const lastSyncedActionCounterRef = useRef<number>(0);

  // Trạng thái bàn chơi hiện tại
  const [match, setMatchState] = useState<BasicMatchState>(() =>
    createBasicMatch(buildQuickSoloSeats('Bạn (Khách)', 'red')),
  );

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

  // Tải Hồ sơ người dùng theo User ID
  const fetchUserProfile = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (data) {
      setProfile(data as UserProfile);
    }
  }, []);

  // Khởi tạo phiên Auth & lắng nghe thay đổi đăng nhập
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        fetchUserProfile(data.session.user.id);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  // Tải Kho Map, Bộ Luật & Danh sách Phòng từ Supabase Database
  const refreshGlobalDbData = useCallback(async () => {
    const [{ data: mapsRows }, { data: rulesRow }, { data: roomsRows }] = await Promise.all([
      supabase.from('maps').select('*').order('is_official', { ascending: false }).order('created_at', { ascending: false }),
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

  // Nếu có ?room=XXXX trên URL: chuyển sang đăng nhập (nếu chưa login) hoặc vào thẳng phòng!
  useEffect(() => {
    if (!pendingJoinCode) return;
    if (profile) {
      setScreen('rooms');
    } else {
      setScreen('auth');
    }
  }, [pendingJoinCode, profile]);

  // Đồng bộ ván đấu Realtime khi đang đánh trong Phòng Online!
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

  // Hàm bọc setMatch: tự động đẩy nước đi mới lên Supabase Database + Broadcast nếu đang ở Phòng Online!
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

  // Chơi nhanh với Bot AI (Offline/Instant)
  const startSoloBotMatch = useCallback(
    (presetOverride?: CustomMapPreset) => {
      playWoodPlaceSound(soundEnabled);
      setIsPlayingOnlineRoom(false);
      const pName = profile ? `${profile.display_name} (Bạn)` : 'Zet Đey (Bạn)';
      const pColor = profile?.avatar_color || 'red';
      const usePreset =
        presetOverride && presetOverride.id !== 'preset_basic_3x3'
          ? presetOverride
          : undefined;
      setMatchState(
        createBasicMatch(buildQuickSoloSeats(pName, pColor), usePreset, activeRules),
      );
      setScreen('game');
    },
    [soundEnabled, profile, activeRules],
  );

  // Admin: Lưu Map lên bảng public.maps trên Supabase Database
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

  // Admin: Xóa Map khỏi Database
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
    setScreen('home');
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#06101E] text-[#F8FAFC]">
      {/* ==================== THANH HEADER CHÍNH CỦA ZETBOARDGAME ==================== */}
      <header className="z-30 flex h-11.5 shrink-0 items-center justify-between border-b border-[#2A3F66]/80 bg-[#0B1629]/95 px-3.5 backdrop-blur">
        {/* Logo thương hiệu ZetBoardgame */}
        <button
          onClick={() => {
            playClickSound(soundEnabled);
            setScreen('home');
          }}
          className="flex cursor-pointer items-center gap-2"
        >
          <div className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow">
            <Dices className="h-4.5 w-4.5 stroke-[2.5]" />
          </div>
          <span className="text-sm font-black tracking-tight text-white">ZetBoardgame</span>
        </button>

        {/* Thanh điều hướng trung tâm */}
        <nav className="flex items-center gap-1 rounded-xl border border-[#2A3F66] bg-[#06101E] p-0.5">
          <button
            onClick={() => {
              playClickSound(soundEnabled);
              setScreen('home');
            }}
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              screen === 'home'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Home className="h-3 w-3" /> Trang Chủ
          </button>

          <button
            onClick={() => {
              playClickSound(soundEnabled);
              setScreen(profile ? 'rooms' : 'auth');
            }}
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              screen === 'rooms'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-sky-300 hover:bg-sky-500/15'
            }`}
          >
            <Users className="h-3 w-3" />
            Phòng Online {activeRoom ? `(#${activeRoom.room_code})` : ''}
          </button>

          <button
            onClick={() => {
              playClickSound(soundEnabled);
              setScreen('game');
            }}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              screen === 'game'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Bàn Chơi 3D
          </button>

          <button
            onClick={() => {
              playClickSound(soundEnabled);
              setScreen('rules');
            }}
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              screen === 'rules'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-emerald-300 hover:bg-emerald-500/15'
            }`}
          >
            <BookOpen className="h-3 w-3" /> Luật
          </button>

          {/* CHỈ HIỂN THỊ KHI TÀI KHOẢN CÓ QUYỀN ADMIN! */}
          {profile?.role === 'admin' && (
            <>
              <button
                onClick={() => {
                  playClickSound(soundEnabled);
                  setScreen('admin_maps');
                }}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  screen === 'admin_maps'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-amber-300 hover:bg-amber-500/15'
                }`}
              >
                <MapIcon className="h-3 w-3" /> Admin Map
              </button>
              <button
                onClick={() => {
                  playClickSound(soundEnabled);
                  setScreen('admin_rules');
                }}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  screen === 'admin_rules'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-purple-300 hover:bg-purple-500/15'
                }`}
              >
                <Scale className="h-3 w-3" /> Admin Luật
              </button>
            </>
          )}

          <button
            onClick={() => {
              playClickSound(soundEnabled);
              setShowModularKitModal(true);
            }}
            className="hidden cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white xl:flex"
          >
            <Layers className="h-3 w-3" /> Đồ Họa 3D
          </button>
        </nav>

        {/* Góc phải: Âm thanh + Tài khoản Đăng nhập */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled((s) => !s)}
            className="flex h-7.5 w-7.5 cursor-pointer items-center justify-center rounded-lg border border-[#2A3F66] bg-[#14233C] text-slate-200 hover:border-amber-400"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-500" />
            )}
          </button>

          {screen === 'game' && !isPlayingOnlineRoom && (
            <button
              onClick={() => startSoloBotMatch()}
              className="hidden cursor-pointer items-center gap-1 rounded-lg border border-[#2A3F66] bg-[#14233C] px-2.5 py-1 text-[11px] font-extrabold text-amber-300 hover:border-amber-400 sm:flex"
            >
              <RefreshCw className="h-3 w-3" /> Ván Mới
            </button>
          )}

          {profile ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-[#2A3F66] bg-[#111E35] px-2.5 py-1">
              {profile.role === 'admin' && (
                <span className="flex items-center gap-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase">
                  <Crown className="h-2.5 w-2.5" /> Admin
                </span>
              )}
              <span className="max-w-28 truncate text-[11px] font-extrabold text-white">
                {profile.display_name}
              </span>
              <button
                title="Đăng xuất"
                onClick={handleSignOut}
                className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setScreen('auth')}
              className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 shadow hover:bg-amber-300"
            >
              <LogIn className="h-3 w-3" /> Đăng Nhập
            </button>
          )}
        </div>
      </header>

      {/* ==================== HIỂN THỊ MÀN HÌNH TƯƠNG ỨNG ==================== */}
      {screen === 'home' && (
        <ZetHomeView
          profile={profile}
          vaultMaps={vaultMaps}
          openRooms={homeOpenRooms}
          onOpenAuth={() => setScreen('auth')}
          onOpenCreateRoom={() => setScreen(profile ? 'rooms' : 'auth')}
          onJoinRoomByCode={(code) => {
            setPendingJoinCode(code);
            setScreen(profile ? 'rooms' : 'auth');
          }}
          onQuickPlaySoloBot={() => startSoloBotMatch()}
          onOpenAdminMaps={() => setScreen('admin_maps')}
          onOpenAdminRules={() => setScreen('admin_rules')}
        />
      )}

      {screen === 'auth' && (
        <AuthView
          onSuccess={() => {
            setScreen(pendingJoinCode ? 'rooms' : 'home');
          }}
          onCancel={() => setScreen('home')}
        />
      )}

      {screen === 'rooms' &&
        (profile ? (
          <RoomManagerView
            profile={profile}
            vaultMaps={vaultMaps}
            activeRules={activeRules}
            activeRoom={activeRoom}
            setActiveRoom={setActiveRoom}
            initialJoinCode={pendingJoinCode}
            onClearInitialJoinCode={() => setPendingJoinCode(null)}
            onMatchStarted={(room, matchState) => {
              setActiveRoom(room);
              lastSyncedActionCounterRef.current = matchState.actionCounter;
              setMatchState(matchState);
              setIsPlayingOnlineRoom(true);
              setScreen('game');
            }}
            onBackHome={() => setScreen('home')}
          />
        ) : (
          <AuthView onSuccess={() => setScreen('rooms')} onCancel={() => setScreen('home')} />
        ))}

      {screen === 'admin_maps' &&
        (profile?.role === 'admin' ? (
          <MapVaultStudioView
            vaultMaps={vaultMaps}
            activeMapId={selectedMapId}
            onSaveMapToVault={handleAdminSaveMapToDb}
            onDeleteMapFromVault={handleAdminDeleteMapFromDb}
            onPlayMapNow={(preset) => startSoloBotMatch(preset)}
          />
        ) : (
          <ZetHomeView
            profile={profile}
            vaultMaps={vaultMaps}
            openRooms={homeOpenRooms}
            onOpenAuth={() => setScreen('auth')}
            onOpenCreateRoom={() => setScreen(profile ? 'rooms' : 'auth')}
            onJoinRoomByCode={(code) => {
              setPendingJoinCode(code);
              setScreen(profile ? 'rooms' : 'auth');
            }}
            onQuickPlaySoloBot={() => startSoloBotMatch()}
            onOpenAdminMaps={() => setScreen('admin_maps')}
            onOpenAdminRules={() => setScreen('admin_rules')}
          />
        ))}

      {screen === 'admin_rules' && profile?.role === 'admin' && (
        <AdminRulesStudioView
          currentRules={activeRules}
          adminProfile={profile}
          onRulesSaved={(updated) => setActiveRules(updated)}
        />
      )}

      {screen === 'rules' && (
        <BasicRulesView
          rulesConfig={activeRules}
          onBackToGame={() => setScreen('game')}
        />
      )}

      {screen === 'game' && (
        <BasicMatchScreen
          match={match}
          setMatch={handleSetMatch}
          playMode="vs_bot"
          soundEnabled={soundEnabled}
          onlineRoomCode={isPlayingOnlineRoom ? activeRoom?.room_code : null}
          onlineMyPlayerId={isPlayingOnlineRoom ? profile?.id ?? null : null}
          isOnlineRoomHost={
            isPlayingOnlineRoom ? activeRoom?.host_id === profile?.id : true
          }
          onLeaveOnlineRoom={
            isPlayingOnlineRoom
              ? () => {
                  setIsPlayingOnlineRoom(false);
                  setScreen('rooms');
                }
              : undefined
          }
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
