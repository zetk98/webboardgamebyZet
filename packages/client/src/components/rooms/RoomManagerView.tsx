import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BasicMatchState,
  BasicRulesConfig,
  createBasicMatch,
  CustomMapPreset,
  MAP_GAME_MODES,
  MapGameModeId,
  PLAYER_COLOR_HEX,
  PlayerColor,
  PlayerSeatSetup,
} from '@zet/shared';
import {
  DbRoomPlayerRecord,
  DbRoomRecord,
  generateRoomCode,
  supabase,
  UserProfile,
} from '../../lib/supabase';

interface RoomManagerViewProps {
  profile: UserProfile;
  vaultMaps: CustomMapPreset[];
  activeRules: BasicRulesConfig;
  activeRoom: DbRoomRecord | null;
  setActiveRoom: React.Dispatch<React.SetStateAction<DbRoomRecord | null>>;
  initialJoinCode?: string | null;
  onClearInitialJoinCode?: () => void;
  onMatchStarted: (room: DbRoomRecord, matchState: BasicMatchState) => void;
  onBackHome: () => void;
}

const ALL_COLORS: PlayerColor[] = ['red', 'blue', 'orange', 'white'];
const BOT_NAMES = ['Bot Minh Khôi', 'Bot Hoàng Nam', 'Bot Thảo Vy'];

export const RoomManagerView: React.FC<RoomManagerViewProps> = ({
  profile,
  vaultMaps,
  activeRules,
  activeRoom,
  setActiveRoom,
  initialJoinCode,
  onClearInitialJoinCode,
  onMatchStarted,
  onBackHome,
}) => {
  // State tạo phòng mới
  const [roomName, setRoomName] = useState(`Phòng của ${profile.display_name}`);
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(4);
  const [selectedMapId, setSelectedMapId] = useState<string>(vaultMaps[0]?.id ?? 'preset_basic_3x3');
  const [mapModeFilter, setMapModeFilter] = useState<MapGameModeId | 'all'>('all');
  const [isPrivate, setIsPrivate] = useState(false);
  const [hostColor, setHostColor] = useState<PlayerColor>(profile.avatar_color || 'red');

  // State vào phòng bằng mã
  const [joinCode, setJoinCode] = useState('');
  const [openRooms, setOpenRooms] = useState<Array<DbRoomRecord & { count: number }>>([]);

  // State bên trong Phòng Chờ
  const [seats, setSeats] = useState<DbRoomPlayerRecord[]>([]);
  const [inviteUsername, setInviteUsername] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const showMsg = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((curr) => (curr === msg ? null : curr)), 4000);
  };

  const fetchOpenRooms = useCallback(async () => {
    const { data: roomsData } = await supabase
      .from('rooms')
      .select('*')
      .eq('status', 'waiting')
      .eq('is_private', false)
      .order('created_at', { ascending: false })
      .limit(15);

    if (!roomsData) return;
    const ids = roomsData.map((r) => r.id);
    const { data: playersData } =
      ids.length > 0
        ? await supabase.from('room_players').select('room_id').in('room_id', ids)
        : { data: [] };

    const countMap = new Map<string, number>();
    (playersData ?? []).forEach((rp) => {
      countMap.set(rp.room_id, (countMap.get(rp.room_id) ?? 0) + 1);
    });

    setOpenRooms(
      (roomsData as DbRoomRecord[]).map((r) => ({
        ...r,
        count: countMap.get(r.id) ?? 0,
      })),
    );
  }, []);

  useEffect(() => {
    if (!activeRoom) {
      fetchOpenRooms();
    }
  }, [activeRoom, fetchOpenRooms]);

  // Tham gia phòng bằng Mã Phòng
  const handleJoinByCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;
      setBusy(true);
      setFeedback(null);

      try {
        const { data: roomRow, error: roomErr } = await supabase
          .from('rooms')
          .select('*')
          .eq('room_code', code)
          .maybeSingle();

        if (roomErr || !roomRow) {
          showMsg(`⚠️ Không tìm thấy phòng nào có mã #${code}.`);
          return;
        }

        const room = roomRow as DbRoomRecord;
        if (room.kicked_user_ids?.includes(profile.id) && room.host_id !== profile.id) {
          showMsg('🚫 Bạn đã bị Chủ phòng mời ra khỏi phòng này.');
          return;
        }

        const { data: existingSeats } = await supabase
          .from('room_players')
          .select('*')
          .eq('room_id', room.id)
          .order('seat_index', { ascending: true });

        const currentSeats = (existingSeats ?? []) as DbRoomPlayerRecord[];
        const alreadyIn = currentSeats.find((s) => s.user_id === profile.id);

        if (room.status === 'playing' && room.match_state && alreadyIn) {
          setActiveRoom(room);
          onMatchStarted(room, room.match_state);
          return;
        }

        if (room.status !== 'waiting') {
          showMsg('⚠️ Phòng này đã bắt đầu ván đấu hoặc đã đóng.');
          return;
        }

        if (!alreadyIn) {
          if (currentSeats.length >= room.max_players) {
            showMsg(`⚠️ Phòng #${code} đã đủ ${room.max_players}/${room.max_players} người chơi!`);
            return;
          }

          const usedIndices = new Set(currentSeats.map((s) => s.seat_index));
          const usedColors = new Set(currentSeats.map((s) => s.player_color));
          const nextSeatIdx = [0, 1, 2, 3].find((i) => !usedIndices.has(i)) ?? 0;
          const nextColor =
            ALL_COLORS.find((c) => !usedColors.has(c)) ?? 'blue';

          const { error: joinErr } = await supabase.from('room_players').insert({
            room_id: room.id,
            user_id: profile.id,
            seat_index: nextSeatIdx,
            display_name: profile.display_name,
            player_color: nextColor,
            is_bot: false,
            is_ready: true,
          });

          if (joinErr) {
            showMsg(`⚠️ ${joinErr.message}`);
            return;
          }
        }

        setActiveRoom(room);
      } finally {
        setBusy(false);
      }
    },
    [profile, setActiveRoom, onMatchStarted],
  );

  // Tự động vào phòng nếu người chơi nhập mã từ Trang Chủ hoặc qua Link ?room=XXXX
  useEffect(() => {
    if (initialJoinCode && !activeRoom) {
      const code = initialJoinCode;
      onClearInitialJoinCode?.();
      handleJoinByCode(code);
    }
  }, [initialJoinCode, activeRoom, handleJoinByCode, onClearInitialJoinCode]);

  // Đồng bộ Realtime khi đang ở trong Phòng Chờ
  const refreshActiveRoomState = useCallback(
    async (roomId: string) => {
      const [{ data: rData }, { data: pData }] = await Promise.all([
        supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
        supabase
          .from('room_players')
          .select('*')
          .eq('room_id', roomId)
          .order('seat_index', { ascending: true }),
      ]);

      if (!rData) {
        setActiveRoom(null);
        showMsg('Phòng đã được chủ phòng đóng lại.');
        return;
      }

      const updatedRoom = rData as DbRoomRecord;
      const updatedSeats = (pData ?? []) as DbRoomPlayerRecord[];

      // Kiểm tra nếu mình vừa bị Chủ phòng Kick!
      if (
        updatedRoom.host_id !== profile.id &&
        !updatedSeats.some((s) => s.user_id === profile.id)
      ) {
        setActiveRoom(null);
        showMsg('👢 Bạn đã được Chủ phòng mời rời khỏi phòng.');
        return;
      }

      setActiveRoom(updatedRoom);
      setSeats(updatedSeats);

      // Nếu Chủ phòng vừa bấm Bắt Đầu Ván Đấu -> chuyển thẳng vào bàn chơi 3D!
      if (updatedRoom.status === 'playing' && updatedRoom.match_state) {
        onMatchStarted(updatedRoom, updatedRoom.match_state);
      }
    },
    [profile.id, setActiveRoom, onMatchStarted],
  );

  useEffect(() => {
    if (!activeRoom) return;
    refreshActiveRoomState(activeRoom.id);

    const channel = supabase
      .channel(`waiting_room_${activeRoom.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${activeRoom.id}` },
        () => refreshActiveRoomState(activeRoom.id),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'room_players',
          filter: `room_id=eq.${activeRoom.id}`,
        },
        () => refreshActiveRoomState(activeRoom.id),
      )
      .on('broadcast', { event: 'room_ping' }, () => refreshActiveRoomState(activeRoom.id))
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeRoom?.id, refreshActiveRoomState]);

  const pingRoomChannel = async (roomId: string) => {
    const ch = supabase.channel(`waiting_room_${roomId}`);
    await ch.send({ type: 'broadcast', event: 'room_ping', payload: {} });
    supabase.removeChannel(ch);
  };

  // Tạo Phòng Mới lưu lên Database
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);

    try {
      const chosenMap =
        vaultMaps.find((m) => m.id === selectedMapId) ?? vaultMaps[0];
      const code = generateRoomCode();

      const { data: createdRoom, error: createErr } = await supabase
        .from('rooms')
        .insert({
          room_code: code,
          name: roomName.trim() || `Phòng #${code}`,
          host_id: profile.id,
          map_snapshot: chosenMap,
          rules_snapshot: activeRules,
          max_players: maxPlayers,
          is_private: isPrivate,
          status: 'waiting',
        })
        .select('*')
        .single();

      if (createErr || !createdRoom) {
        showMsg(`⚠️ Không thể tạo phòng: ${createErr?.message ?? 'Lỗi không xác định'}`);
        return;
      }

      const { error: seatErr } = await supabase.from('room_players').insert({
        room_id: createdRoom.id,
        user_id: profile.id,
        seat_index: 0,
        display_name: profile.display_name,
        player_color: hostColor,
        is_bot: false,
        is_ready: true,
      });

      if (seatErr) {
        showMsg(`⚠️ ${seatErr.message}`);
        return;
      }

      setActiveRoom(createdRoom as DbRoomRecord);
    } finally {
      setBusy(false);
    }
  };

  // Chủ phòng Kick người chơi hoặc gỡ Bot
  const handleKickSeat = async (seat: DbRoomPlayerRecord) => {
    if (!activeRoom || activeRoom.host_id !== profile.id) return;
    if (seat.user_id === profile.id) return;

    if (seat.user_id) {
      const nextKicked = Array.from(
        new Set([...(activeRoom.kicked_user_ids ?? []), seat.user_id]),
      );
      await supabase
        .from('rooms')
        .update({ kicked_user_ids: nextKicked })
        .eq('id', activeRoom.id);
    }

    await supabase.from('room_players').delete().eq('id', seat.id);
    await pingRoomChannel(activeRoom.id);
    refreshActiveRoomState(activeRoom.id);
    showMsg(`👢 Đã mời "${seat.display_name}" rời khỏi phòng.`);
  };

  // Chủ phòng Thêm Người Chơi theo Username
  const handleHostAddPlayerByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || activeRoom.host_id !== profile.id) return;
    const uname = inviteUsername.trim().toLowerCase().replace(/^@/, '');
    if (!uname) return;

    if (seats.length >= activeRoom.max_players) {
      showMsg('⚠️ Phòng đã đủ số lượng người tối đa!');
      return;
    }

    const { data: targetUser } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', uname)
      .maybeSingle();

    if (!targetUser) {
      showMsg(`⚠️ Không tìm thấy người chơi có username "@${uname}".`);
      return;
    }

    if (seats.some((s) => s.user_id === targetUser.id)) {
      showMsg(`⚠️ ${targetUser.display_name} đã có mặt trong phòng rồi!`);
      return;
    }

    const usedIdx = new Set(seats.map((s) => s.seat_index));
    const usedCol = new Set(seats.map((s) => s.player_color));
    const seatIdx = [0, 1, 2, 3].find((i) => !usedIdx.has(i)) ?? 0;
    const col = ALL_COLORS.find((c) => !usedCol.has(c)) ?? 'blue';

    const { error } = await supabase.from('room_players').insert({
      room_id: activeRoom.id,
      user_id: targetUser.id,
      seat_index: seatIdx,
      display_name: targetUser.display_name,
      player_color: col,
      is_bot: false,
      is_ready: true,
    });

    if (error) {
      showMsg(`⚠️ ${error.message}`);
      return;
    }

    setInviteUsername('');
    await pingRoomChannel(activeRoom.id);
    refreshActiveRoomState(activeRoom.id);
    showMsg(`✅ Đã thêm "${targetUser.display_name}" (@${uname}) vào phòng!`);
  };

  // Chủ phòng Thêm Bot AI vào ghế trống
  const handleHostAddBot = async () => {
    if (!activeRoom || activeRoom.host_id !== profile.id) return;
    if (seats.length >= activeRoom.max_players) {
      showMsg('⚠️ Phòng đã đầy ghế!');
      return;
    }

    const usedIdx = new Set(seats.map((s) => s.seat_index));
    const usedCol = new Set(seats.map((s) => s.player_color));
    const seatIdx = [0, 1, 2, 3].find((i) => !usedIdx.has(i)) ?? 1;
    const col = ALL_COLORS.find((c) => !usedCol.has(c)) ?? 'orange';
    const botCount = seats.filter((s) => s.is_bot).length;

    const { error } = await supabase.from('room_players').insert({
      room_id: activeRoom.id,
      user_id: null,
      seat_index: seatIdx,
      display_name: `${BOT_NAMES[botCount % BOT_NAMES.length]} (AI)`,
      player_color: col,
      is_bot: true,
      is_ready: true,
    });

    if (!error) {
      await pingRoomChannel(activeRoom.id);
      refreshActiveRoomState(activeRoom.id);
    } else {
      showMsg(`⚠️ ${error.message}`);
    }
  };

  // Chủ phòng đổi giới hạn số lượng người tối đa (2, 3, 4)
  const handleHostChangeMaxPlayers = async (nextMax: 2 | 3 | 4) => {
    if (!activeRoom || activeRoom.host_id !== profile.id) return;
    if (nextMax < seats.length) {
      showMsg(`⚠️ Đang có ${seats.length} người trong phòng — hãy Kick bớt trước khi giảm giới hạn!`);
      return;
    }
    const { error } = await supabase
      .from('rooms')
      .update({ max_players: nextMax })
      .eq('id', activeRoom.id);
    if (!error) {
      await pingRoomChannel(activeRoom.id);
      refreshActiveRoomState(activeRoom.id);
    }
  };

  // Rời phòng (nếu Chủ phòng rời thì đóng phòng luôn)
  const handleLeaveRoom = async () => {
    if (!activeRoom) return;
    if (activeRoom.host_id === profile.id) {
      await supabase.from('rooms').delete().eq('id', activeRoom.id);
    } else {
      await supabase
        .from('room_players')
        .delete()
        .eq('room_id', activeRoom.id)
        .eq('user_id', profile.id);
    }
    await pingRoomChannel(activeRoom.id);
    setActiveRoom(null);
    fetchOpenRooms();
  };

  // Chủ phòng Bắt Đầu Trận Đấu!
  const handleStartRoomMatch = async () => {
    if (!activeRoom || activeRoom.host_id !== profile.id) return;
    if (seats.length < 2) {
      showMsg('⚠️ Cần ít nhất 2 người chơi (hoặc bấm "+ Thêm Bot AI") để bắt đầu trận đấu!');
      return;
    }

    setBusy(true);
    try {
      const sortedSeats = [...seats].sort((a, b) => a.seat_index - b.seat_index);
      const matchSeats: PlayerSeatSetup[] = sortedSeats.map((s) => ({
        id: s.user_id ?? `bot_seat_${s.seat_index}`,
        username: s.display_name,
        color: s.player_color,
        isBot: s.is_bot,
      }));

      const usePreset =
        activeRoom.map_snapshot?.id === 'preset_basic_3x3'
          ? undefined
          : activeRoom.map_snapshot;

      const initialMatch = createBasicMatch(
        matchSeats,
        usePreset,
        activeRoom.rules_snapshot ?? activeRules,
      );

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          status: 'playing',
          match_state: initialMatch,
        })
        .eq('id', activeRoom.id)
        .select('*')
        .single();

      if (error || !updated) {
        showMsg(`⚠️ Không thể khởi chạy ván đấu: ${error?.message}`);
        return;
      }

      await pingRoomChannel(activeRoom.id);
      onMatchStarted(updated as DbRoomRecord, initialMatch);
    } finally {
      setBusy(false);
    }
  };

  const copyRoomCode = () => {
    if (!activeRoom) return;
    navigator.clipboard.writeText(activeRoom.room_code);
    setCopiedType('code');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const copyInviteLink = () => {
    if (!activeRoom) return;
    const url = `${window.location.origin}/catan/room/${activeRoom.room_code}`;
    navigator.clipboard.writeText(url);
    setCopiedType('link');
    setTimeout(() => setCopiedType(null), 2000);
  };

  // ==================== GIAO DIỆN KHI ĐANG Ở TRONG PHÒNG CHỜ ====================
  if (activeRoom) {
    const isHost = activeRoom.host_id === profile.id;

    return (
      <main className="mx-auto flex h-full w-full max-w-5xl flex-1 flex-col justify-center overflow-y-auto p-4 sm:p-6">
        <div className="rounded-3xl border border-amber-400/40 bg-[#0E1B31]/95 p-6 shadow-2xl">
          {/* Header Phòng & Mã Phòng Cực Rõ */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A3F66] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border border-amber-400 bg-amber-400/20 px-3 py-1 text-sm font-black tracking-widest text-amber-300">
                  MÃ PHÒNG: #{activeRoom.room_code}
                </span>
                <button
                  onClick={copyRoomCode}
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#2A3F66] bg-[#07111F] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400"
                >
                  {copiedType === 'code' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {copiedType === 'code' ? 'Đã chép mã!' : 'Lấy Mã'}
                </button>
                <button
                  onClick={copyInviteLink}
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#2A3F66] bg-[#07111F] px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:border-sky-400"
                >
                  {copiedType === 'link' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  {copiedType === 'link' ? 'Đã chép Link!' : 'Link Mời'}
                </button>
              </div>
              <h1 className="mt-2 text-xl font-black text-white">{activeRoom.name}</h1>
              <p className="text-xs text-slate-400">
                🗺️ Bản đồ: <strong className="text-slate-200">{activeRoom.map_snapshot?.name}</strong> • 🏆 Đích thắng:{' '}
                <strong className="text-amber-300">
                  {activeRoom.rules_snapshot?.victoryPointsToWin ?? 10} VP
                </strong>
              </p>
            </div>

            <button
              onClick={handleLeaveRoom}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/40 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-500 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isHost ? 'Đóng Phòng' : 'Rời Phòng'}
            </button>
          </div>

          {feedback && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-950/50 px-3.5 py-2 text-xs font-bold text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Thanh Công Cụ Của Chủ Phòng: Giới hạn người + Thêm Người Chơi + Thêm Bot */}
          {isHost && (
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3.5 md:grid-cols-12">
              <div className="flex items-center justify-between gap-2 md:col-span-4">
                <span className="text-xs font-extrabold text-slate-300">Giới hạn người:</span>
                <div className="flex gap-1">
                  {([2, 3, 4] as const).map((n) => (
                    <button
                      key={n}
                      onClick={() => handleHostChangeMaxPlayers(n)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-black ${
                        activeRoom.max_players === n
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[#162642] text-slate-300'
                      }`}
                    >
                      {n} Người
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleHostAddPlayerByUsername}
                className="flex gap-1.5 md:col-span-5"
              >
                <input
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  placeholder="Nhập @username để thêm vào phòng..."
                  className="flex-1 rounded-xl border border-[#2A3F66] bg-[#111E35] px-3 py-1.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-300"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Thêm
                </button>
              </form>

              <div className="md:col-span-3">
                <button
                  type="button"
                  disabled={seats.length >= activeRoom.max_players}
                  onClick={handleHostAddBot}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 py-1.5 text-xs font-black text-sky-200 hover:bg-sky-400 hover:text-slate-950 disabled:opacity-35"
                >
                  <Bot className="h-3.5 w-3.5" /> + Thêm Bot AI
                </button>
              </div>
            </div>
          )}

          {/* Lưới 4 Ghế Trong Phòng */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => {
              const isLockedByLimit = idx >= activeRoom.max_players;
              const occupant = seats.find((s) => s.seat_index === idx);
              const isSeatHost = occupant?.user_id === activeRoom.host_id;

              if (isLockedByLimit) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/50 px-4 py-4 opacity-50"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                      <Lock className="h-4 w-4" />
                      <span>Ghế #{idx + 1} — Đã khóa theo giới hạn {activeRoom.max_players} người</span>
                    </div>
                  </div>
                );
              }

              if (!occupant) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-dashed border-[#2A3F66] bg-[#07111F]/60 px-4 py-4"
                  >
                    <span className="text-xs font-bold text-slate-400">
                      Ghế #{idx + 1} — Đang trống (gửi mã #{activeRoom.room_code} để mời bạn)
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-2xl border border-[#2A3F66] bg-[#13223D] px-4 py-3.5 shadow"
                >
                  <div className="flex items-center gap-3">
                    <span
                      style={{ backgroundColor: PLAYER_COLOR_HEX[occupant.player_color] }}
                      className="h-5 w-5 rounded-full border-2 border-white shadow"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-black text-white">
                        <span>{occupant.display_name}</span>
                        {isSeatHost && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-black text-amber-300">
                            <Crown className="h-2.5 w-2.5" /> Chủ Phòng
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-emerald-300">
                        {occupant.is_bot ? '🤖 Máy AI sẵn sàng' : '✅ Người chơi đã sẵn sàng'}
                      </div>
                    </div>
                  </div>

                  {/* Nút Kick dành cho Chủ Phòng */}
                  {isHost && !isSeatHost && (
                    <button
                      onClick={() => handleKickSeat(occupant)}
                      title="Kick khỏi phòng"
                      className="flex cursor-pointer items-center gap-1 rounded-xl border border-red-400/40 bg-red-950/60 px-2.5 py-1.5 text-[10.5px] font-black text-red-200 hover:bg-red-500 hover:text-white"
                    >
                      <UserMinus className="h-3.5 w-3.5" /> Kick
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Nút Bắt Đầu Trận Đấu */}
          <div className="mt-5 flex items-center justify-between border-t border-[#2A3F66] pt-4">
            <span className="text-xs font-bold text-slate-300">
              Quân số hiện tại: <strong className="text-amber-300">{seats.length}/{activeRoom.max_players}</strong> người chơi
            </span>

            {isHost ? (
              <button
                disabled={busy || seats.length < 2}
                onClick={handleStartRoomMatch}
                className="flex cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-3 text-xs font-black text-slate-950 shadow-xl hover:brightness-105 disabled:opacity-45"
              >
                <Play className="h-4 w-4 fill-current" />
                {busy ? 'Đang khởi tạo bàn 3D...' : 'Bắt Đầu Trận Đấu Ngay →'}
              </button>
            ) : (
              <span className="rounded-xl bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300">
                ⏳ Đang chờ Chủ phòng bắt đầu trận đấu...
              </span>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ==================== GIAO DIỆN TẠO PHÒNG MỚI HOẶC VÀO PHÒNG BẰNG MÃ ====================
  return (
    <main className="mx-auto grid h-full w-full max-w-6xl flex-1 grid-cols-1 items-start gap-5 overflow-y-auto p-4 sm:p-6 lg:grid-cols-12">
      {feedback && (
        <div className="col-span-full flex items-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-950/60 px-4 py-2.5 text-xs font-bold text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Cột trái: Tạo Phòng Mới Lưu Database */}
      <form
        onSubmit={handleCreateRoom}
        className="space-y-4 rounded-3xl border border-[#2A3F66] bg-[#0E1B31] p-6 shadow-2xl lg:col-span-6"
      >
        <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3">
          <div>
            <span className="text-[10.5px] font-black text-amber-400 uppercase">
              Mở Bàn Trực Tuyến
            </span>
            <h1 className="text-lg font-black text-white">Tạo Phòng Mới & Lấy Mã Phòng</h1>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="cursor-pointer text-xs font-bold text-slate-400 hover:text-white"
          >
            ← Trang Chủ
          </button>
        </div>

        <div>
          <label className="text-xs font-extrabold text-slate-300">Tên phòng</label>
          <input
            required
            maxLength={48}
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#2A3F66] bg-[#07111F] px-3.5 py-2 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-extrabold text-slate-300">
              Giới hạn số lượng người
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setMaxPlayers(cnt)}
                  className={`cursor-pointer rounded-xl py-2 text-xs font-black ${
                    maxPlayers === cnt
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'border border-[#2A3F66] bg-[#07111F] text-slate-300'
                  }`}
                >
                  {cnt} Người
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-extrabold text-slate-300">Màu quân của bạn</label>
            <div className="mt-2 flex items-center gap-2.5">
              {ALL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setHostColor(c)}
                  style={{ backgroundColor: PLAYER_COLOR_HEX[c] }}
                  className={`h-7 w-7 cursor-pointer rounded-full transition ${
                    hostColor === c
                      ? 'scale-115 ring-3 ring-amber-400 ring-offset-2 ring-offset-[#0E1B31]'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <label className="text-xs font-extrabold text-slate-300">
              Chọn Bản Đồ ({vaultMaps.length} map)
            </label>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setMapModeFilter('all')}
                className={`cursor-pointer rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                  mapModeFilter === 'all'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#07111F] text-slate-300'
                }`}
              >
                Tất cả
              </button>
              {MAP_GAME_MODES.slice(0, 4).map((gm) => (
                <button
                  key={gm.id}
                  type="button"
                  onClick={() => setMapModeFilter(gm.id)}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                    mapModeFilter === gm.id
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-[#07111F] text-slate-300'
                  }`}
                >
                  {gm.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-1.5 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {vaultMaps
              .filter(
                (m) =>
                  mapModeFilter === 'all' ||
                  (m.gameModes ?? ['basic_2_4']).includes(mapModeFilter),
              )
              .map((m) => {
                const active = m.id === selectedMapId;
                const landCnt = m.slots.filter((s) => s.terrain !== 'sea').length;
                const modes = m.gameModes && m.gameModes.length > 0 ? m.gameModes : ['basic_2_4'];
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMapId(m.id)}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-400/15'
                        : 'border-[#2A3F66] bg-[#07111F] hover:border-slate-500'
                    }`}
                  >
                    <div className="truncate text-xs font-black text-white">{m.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {modes.map((mId) => {
                        const meta = MAP_GAME_MODES.find((g) => g.id === mId);
                        if (!meta) return null;
                        return (
                          <span
                            key={mId}
                            style={{ borderColor: `${meta.accentHex}66`, color: meta.accentHex }}
                            className="rounded border bg-slate-950/70 px-1 py-[0.5px] text-[8.5px] font-black"
                          >
                            {meta.shortLabel}
                          </span>
                        );
                      })}
                    </div>
                    <div className="mt-1 text-[10px] font-bold text-slate-400">
                      Cạnh {m.edgeLengthA}×{m.edgeLengthB} • {landCnt} ô • {m.victoryPointsToWin}VP
                    </div>
                  </button>
                );
              })}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-300">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="accent-amber-400"
          />
          <span>Phòng Riêng Tư (ẩn khỏi sảnh chung, chỉ vào được bằng Mã Phòng)</span>
        </label>

        <button
          type="submit"
          disabled={busy}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-xs font-black text-slate-950 shadow-xl hover:brightness-105 disabled:opacity-50"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          {busy ? 'Đang tạo phòng...' : 'Tạo Phòng & Lấy Mã Phòng Ngay'}
        </button>
      </form>

      {/* Cột phải: Vào Phòng Bằng Mã & Danh Sách Phòng Công Khai */}
      <section className="space-y-4 rounded-3xl border border-[#2A3F66] bg-[#0E1B31] p-6 shadow-2xl lg:col-span-6">
        <div className="border-b border-[#2A3F66] pb-3">
          <span className="text-[10.5px] font-black text-sky-300 uppercase">Tham Gia Bàn</span>
          <h2 className="text-lg font-black text-white">Nhập Mã Phòng Hoặc Chọn Bàn Trống</h2>
        </div>

        <div className="flex gap-2">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={8}
            placeholder="Nhập mã phòng 6 ký tự (VD: ZET88A)"
            className="flex-1 rounded-xl border border-[#2A3F66] bg-[#07111F] px-3.5 py-2.5 text-xs font-black tracking-widest text-white uppercase focus:border-sky-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !joinCode.trim()}
            onClick={() => handleJoinByCode(joinCode)}
            className="cursor-pointer rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-sky-300 disabled:opacity-45"
          >
            Vào Ngay
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-emerald-400" /> Phòng Công Khai Đang Mở ({openRooms.length})
            </span>
            <button
              type="button"
              onClick={fetchOpenRooms}
              className="cursor-pointer text-[11px] font-bold text-amber-300 hover:underline"
            >
              Làm mới
            </button>
          </div>

          {openRooms.length === 0 ? (
            <div className="rounded-2xl border border-[#2A3F66]/60 bg-[#07111F] py-8 text-center text-xs text-slate-400">
              Chưa có phòng công khai nào — hãy tạo phòng đầu tiên ở cột bên trái!
            </div>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {openRooms.map((r) => {
                const full = r.count >= r.max_players;
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-2xl border border-[#2A3F66] bg-[#07111F] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                          #{r.room_code}
                        </span>
                        <span className="truncate text-xs font-black text-white">{r.name}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {r.map_snapshot?.name ?? 'Đảo Basic'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-black text-emerald-300">
                        {r.count}/{r.max_players}
                      </span>
                      <button
                        disabled={full || busy}
                        onClick={() => handleJoinByCode(r.room_code)}
                        className="cursor-pointer rounded-lg bg-sky-400 px-3 py-1 text-[11px] font-black text-slate-950 disabled:opacity-40"
                      >
                        {full ? 'Đầy' : 'Vào'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
};
