import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Compass,
  Crown,
  Dices,
  Flame,
  Hash,
  LogIn,
  Map as MapIcon,
  PlusCircle,
  Scale,
  Sparkles,
  Users,
} from 'lucide-react';
import type { CustomMapPreset } from '@zet/shared';
import type { DbRoomRecord, UserProfile } from '../../lib/supabase';

interface ZetHomeViewProps {
  profile: UserProfile | null;
  vaultMaps: CustomMapPreset[];
  openRooms: Array<DbRoomRecord & { playerCount: number }>;
  onOpenAuth: () => void;
  onOpenCreateRoom: () => void;
  onJoinRoomByCode: (code: string) => void;
  onQuickPlaySoloBot: () => void;
  onOpenAdminMaps: () => void;
  onOpenAdminRules: () => void;
}

export const ZetHomeView: React.FC<ZetHomeViewProps> = ({
  profile,
  vaultMaps,
  openRooms,
  onOpenAuth,
  onOpenCreateRoom,
  onJoinRoomByCode,
  onQuickPlaySoloBot,
  onOpenAdminMaps,
  onOpenAdminRules,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState('');

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoomByCode(cleaned);
  };

  return (
    <main className="h-full w-full flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#163B68_0%,#09182D_52%,#050C18_100%)] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* ==================== 1. HERO BANNER ZETBOARDGAME ==================== */}
        <section className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#162B4D]/95 via-[#0E1D36]/95 to-[#091324]/95 p-6 shadow-2xl sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="space-y-3.5 lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-black tracking-wider text-amber-300 uppercase">
                <Sparkles className="h-3.5 w-3.5" /> Nền Tảng Web Boardgame 3D Trực Tuyến
              </div>

              <h1 className="text-2xl leading-tight font-black tracking-tight text-white sm:text-4xl">
                ZetBoardgame — Đấu Trí{' '}
                <span className="bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 bg-clip-text text-transparent">
                  Catan 3D
                </span>{' '}
                Cùng Bạn Bè
              </h1>

              <p className="max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                Tạo phòng trực tuyến lưu trên Database, gửi mã phòng 6 ký tự mời bạn bè vào bàn, tùy chỉnh số lượng người chơi và trải nghiệm bản đồ 3D sống động ngay trên trình duyệt.
              </p>

              {/* Cụm CTA chính */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  onClick={profile ? onOpenCreateRoom : onOpenAuth}
                  className="flex cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-xs font-black text-slate-950 shadow-xl transition hover:brightness-105 active:scale-98"
                >
                  <PlusCircle className="h-4 w-4" />
                  {profile ? 'Tạo Phòng Online Mới' : 'Đăng Nhập Để Tạo Phòng'}
                </button>

                <button
                  onClick={onQuickPlaySoloBot}
                  className="flex cursor-pointer items-center gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-500/15 px-4 py-3 text-xs font-black text-emerald-200 transition hover:bg-emerald-500 hover:text-slate-950"
                >
                  <Bot className="h-4 w-4" /> Chơi Nhanh Với Bot AI
                </button>

                {!profile && (
                  <button
                    onClick={onOpenAuth}
                    className="flex cursor-pointer items-center gap-1.5 rounded-2xl border border-[#2A3F66] bg-[#0B1629] px-4 py-3 text-xs font-bold text-slate-200 hover:border-amber-400"
                  >
                    <LogIn className="h-4 w-4 text-amber-400" /> Đăng Ký / Đăng Nhập
                  </button>
                )}
              </div>

              {/* Phím tắt Quản Trị Viên nếu tài khoản là Admin */}
              {profile?.role === 'admin' && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5">
                  <span className="flex items-center gap-1 text-[11px] font-black text-amber-300 uppercase">
                    <Crown className="h-3.5 w-3.5" /> Quyền Admin:
                  </span>
                  <button
                    onClick={onOpenAdminMaps}
                    className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
                  >
                    <MapIcon className="h-3.5 w-3.5" /> Làm Map (Kho Map DB)
                  </button>
                  <button
                    onClick={onOpenAdminRules}
                    className="flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-300"
                  >
                    <Scale className="h-3.5 w-3.5" /> Làm Luật (Engine DB)
                  </button>
                </div>
              )}
            </div>

            {/* Khối phải: Vào Phòng Bằng Mã Phòng Nhanh + Preview 3D Tiles */}
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-3xl border border-[#2A3F66] bg-[#081223]/90 p-5 shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black tracking-wide text-sky-300 uppercase">
                    🔑 Nhập Mã Phòng Vào Nhanh
                  </span>
                  <span className="text-[10.5px] font-bold text-slate-400">
                    {openRooms.length} phòng đang chờ
                  </span>
                </div>

                <form onSubmit={handleCodeSubmit} className="mt-3 flex gap-2">
                  <div className="relative flex-1">
                    <Hash className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-amber-400" />
                    <input
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      maxLength={8}
                      placeholder="VD: ZET88A"
                      className="w-full rounded-xl border border-[#2A3F66] bg-[#0F1E36] py-2.5 pr-3 pl-9 text-sm font-black tracking-widest text-white uppercase focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="flex cursor-pointer items-center gap-1 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-sky-300"
                  >
                    Vào Phòng <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </form>

                {/* Thẻ 6 màu Base KayKit 3D mới phân biệt rõ ràng */}
                <div className="mt-4 grid grid-cols-6 gap-1.5">
                  {(
                    [
                      { id: 'wood', label: 'Gỗ', bg: '#2E7D32', icon: '🌲' },
                      { id: 'brick', label: 'Gạch', bg: '#D95D24', icon: '🧱' },
                      { id: 'sheep', label: 'Cừu', bg: '#84CC16', icon: '🐑' },
                      { id: 'wheat', label: 'Lúa', bg: '#FACC15', icon: '🌾' },
                      { id: 'ore', label: 'Đá', bg: '#7A869A', icon: '⛰️' },
                      { id: 'desert', label: 'Sa mạc', bg: '#C98828', icon: '🌵' },
                    ] as const
                  ).map((t) => (
                    <div
                      key={t.id}
                      style={{ backgroundColor: t.bg }}
                      className="flex aspect-square flex-col items-center justify-center rounded-xl border border-white/30 shadow-inner"
                    >
                      <span className="text-base leading-none drop-shadow">{t.icon}</span>
                      <span className="mt-0.5 text-[8.5px] font-black text-slate-950/90 drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]">
                        {t.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. DANH SÁCH PHÒNG ĐANG MỞ & KỆ GAME ==================== */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Danh sách phòng trực tuyến trên Database */}
          <section className="rounded-3xl border border-[#2A3F66] bg-[#0D1A2F]/90 p-5 shadow-xl lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-black text-white uppercase">
                  Sảnh Phòng Trực Tuyến ({openRooms.length})
                </h2>
              </div>
              <button
                onClick={profile ? onOpenCreateRoom : onOpenAuth}
                className="cursor-pointer rounded-xl bg-amber-400/20 px-3 py-1 text-[11px] font-black text-amber-300 hover:bg-amber-400 hover:text-slate-950"
              >
                + Mở Phòng Mới
              </button>
            </div>

            {openRooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Dices className="h-9 w-9 text-slate-500" />
                <p className="mt-2 text-xs font-bold text-slate-300">
                  Hiện chưa có phòng công khai nào đang chờ.
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Hãy bấm &ldquo;Tạo Phòng Online Mới&rdquo; để lấy Mã Phòng mời bạn bè vào chơi!
                </p>
              </div>
            ) : (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {openRooms.map((r) => {
                  const isFull = r.playerCount >= r.max_players;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-2xl border border-[#2A3F66] bg-[#07111F] px-4 py-3 transition hover:border-sky-400/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10.5px] font-black tracking-wider text-amber-300">
                            #{r.room_code}
                          </span>
                          <span className="truncate text-xs font-black text-white">{r.name}</span>
                        </div>
                        <div className="mt-1 text-[10.5px] font-semibold text-slate-400">
                          🗺️ {r.map_snapshot?.name ?? 'Đảo Basic'} • 🏆{' '}
                          {r.rules_snapshot?.victoryPointsToWin ?? 10} VP
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`rounded-lg px-2 py-1 text-[11px] font-black ${
                            isFull
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {r.playerCount}/{r.max_players} Người
                        </span>
                        <button
                          disabled={isFull}
                          onClick={() => onJoinRoomByCode(r.room_code)}
                          className="cursor-pointer rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-sky-300 disabled:opacity-40"
                        >
                          {isFull ? 'Đã Đầy' : 'Vào'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Kệ Game của ZetBoardgame */}
          <section className="space-y-3 rounded-3xl border border-[#2A3F66] bg-[#0D1A2F]/90 p-5 shadow-xl lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-[#2A3F66] pb-3">
              <Compass className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-black text-white uppercase">
                Kho Game Trên ZetBoardgame
              </h2>
            </div>

            <div className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-[#1A2D4F] to-[#0B1629] p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black text-emerald-300">
                  <Flame className="h-3 w-3" /> ĐANG MỞ CHÍNH THỨC
                </span>
                <span className="text-[10.5px] font-bold text-amber-300">
                  {vaultMaps.length} Bản đồ sẵn sàng
                </span>
              </div>
              <h3 className="mt-2 text-base font-black text-white">
                Catan 3D — Đảo Định Cư (2–4 Người)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Đổ xúc xắc đa diện 3D, hiệu ứng nổi ô thu hoạch, xòe bài cướp 3D và Kho Map tùy chỉnh theo độ dài cạnh.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[#2A3F66]/60 bg-[#07111F]/75 p-3 opacity-75">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-400 uppercase">
                  Sắp ra mắt
                </span>
                <div className="mt-1.5 text-xs font-extrabold text-white">Catan: Seafarers</div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  Đóng tàu vượt biển & quần đảo sương mù
                </div>
              </div>
              <div className="rounded-2xl border border-[#2A3F66]/60 bg-[#07111F]/75 p-3 opacity-75">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-400 uppercase">
                  Sắp ra mắt
                </span>
                <div className="mt-1.5 text-xs font-extrabold text-white">Splendor Gems 3D</div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  Buôn đá quý thời Phục Hưng
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
