import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Save,
  Scale,
  Shield,
  Users,
} from 'lucide-react';
import type { BasicRulesConfig } from '@zet/shared';
import { supabase, UserProfile } from '../../lib/supabase';

interface AdminRulesStudioViewProps {
  currentRules: BasicRulesConfig;
  adminProfile: UserProfile;
  onRulesSaved: (updated: BasicRulesConfig) => void;
}

export const AdminRulesStudioView: React.FC<AdminRulesStudioViewProps> = ({
  currentRules,
  adminProfile,
  onRulesSaved,
}) => {
  const [draft, setDraft] = useState<BasicRulesConfig>(currentRules);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    setDraft(currentRules);
  }, [currentRules]);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(30)
      .then(({ data }) => {
        if (data) setUsers(data as UserProfile[]);
      });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleSaveRules = async () => {
    setSaving(true);
    const payload = {
      edition: 'basic',
      title: draft.title.trim() || 'Luật Chính Thức Catan Basic',
      victory_points_to_win: draft.victoryPointsToWin,
      robber_hand_limit: draft.robberHandLimit,
      allow_same_team_adjacent_settlement: draft.allowSameTeamAdjacentSettlement,
      rob_all_opponents_on_tile: draft.robAllOpponentsOnTile,
      max_roads_per_player: draft.maxRoadsPerPlayer,
      max_settlements_per_player: draft.maxSettlementsPerPlayer,
      max_cities_per_player: draft.maxCitiesPerPlayer,
      turn_timer_seconds: draft.turnTimerSeconds,
      rules_markdown: draft.rulesMarkdown,
      updated_by: adminProfile.id,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('game_rulesets')
      .upsert(payload, { onConflict: 'edition' });

    setSaving(false);
    if (error) {
      setToast(`⚠️ Lỗi lưu luật: ${error.message}`);
      return;
    }

    onRulesSaved(draft);
    setToast('💾 Đã lưu Bộ Luật mới lên Database! Mọi phòng mới sẽ áp dụng ngay.');
  };

  const handleToggleUserRole = async (target: UserProfile) => {
    if (target.id === adminProfile.id) return;
    const nextRole = target.role === 'admin' ? 'player' : 'admin';
    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', target.id);

    if (!error) {
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)),
      );
      setToast(`👑 Đã cập nhật quyền của @${target.username} thành ${nextRole.toUpperCase()}!`);
    } else {
      setToast(`⚠️ ${error.message}`);
    }
  };

  return (
    <main className="mx-auto grid h-full w-full max-w-6xl flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
      {toast && (
        <div className="fixed top-14 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-400 bg-slate-950/95 px-4 py-2 text-xs font-black text-emerald-200 shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Cột trái: Cấu hình thông số Engine trực tiếp */}
      <section className="space-y-3.5 rounded-3xl border border-[#2A3F66] bg-[#0F1B31] p-5 shadow-xl lg:col-span-5">
        <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-amber-400" />
            <div>
              <h1 className="text-sm font-black text-white uppercase">
                Quản Trị Thông Số Luật (Engine)
              </h1>
              <p className="text-[11px] text-slate-400">
                Thay đổi tại đây áp dụng thẳng vào logic bàn chơi trên toàn hệ thống
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3">
            <label className="text-[10.5px] font-bold text-slate-400">
              Điểm Chiến Thắng (VP)
            </label>
            <input
              type="number"
              min={6}
              max={20}
              value={draft.victoryPointsToWin}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  victoryPointsToWin: Math.max(6, Math.min(20, Number(e.target.value) || 10)),
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#2A3F66] bg-[#111E35] px-3 py-1.5 text-sm font-black text-amber-300"
            />
          </div>

          <div className="rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3">
            <label className="text-[10.5px] font-bold text-slate-400">
              Giới hạn bài Số 7 (&gt; X lá)
            </label>
            <input
              type="number"
              min={4}
              max={20}
              value={draft.robberHandLimit}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  robberHandLimit: Math.max(4, Math.min(20, Number(e.target.value) || 7)),
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#2A3F66] bg-[#111E35] px-3 py-1.5 text-sm font-black text-red-300"
            />
          </div>
        </div>

        {/* 2 Công tắc Luật đặc trưng */}
        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3">
            <input
              type="checkbox"
              checked={draft.allowSameTeamAdjacentSettlement}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  allowSameTeamAdjacentSettlement: e.target.checked,
                }))
              }
              className="mt-0.5 h-4 w-4 accent-emerald-400"
            />
            <div>
              <div className="text-xs font-extrabold text-white">
                Miễn Luật Khoảng Cách Với Nhà Của Chính Mình
              </div>
              <div className="text-[10.5px] text-slate-400">
                Bật: Được xây nhà mới cách nhà cũ của mình 1 cạnh đường (chỉ chặn sát nhà đối thủ).
              </div>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3">
            <input
              type="checkbox"
              checked={draft.robAllOpponentsOnTile}
              onChange={(e) =>
                setDraft((p) => ({ ...p, robAllOpponentsOnTile: e.target.checked }))
              }
              className="mt-0.5 h-4 w-4 accent-amber-400"
            />
            <div>
              <div className="text-xs font-extrabold text-white">
                Quân Cướp Bốc Bài Toàn Bộ Đối Thủ Quanh Ô Đất
              </div>
              <div className="text-[10.5px] text-slate-400">
                Bật: Lần lượt xòe bài tất cả đối thủ quanh ô bị cướp. Tắt: Chỉ cướp 1 đối thủ.
              </div>
            </div>
          </label>
        </div>

        {/* Giới hạn kho quân cờ */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#2A3F66] bg-[#07111F] p-2.5 text-center">
            <div className="text-[10px] font-bold text-slate-400">Đường tối đa</div>
            <input
              type="number"
              min={5}
              max={30}
              value={draft.maxRoadsPerPlayer}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxRoadsPerPlayer: Math.max(5, Math.min(30, Number(e.target.value) || 15)),
                }))
              }
              className="mt-1 w-full rounded-lg bg-[#111E35] py-1 text-center text-xs font-black text-white"
            />
          </div>
          <div className="rounded-xl border border-[#2A3F66] bg-[#07111F] p-2.5 text-center">
            <div className="text-[10px] font-bold text-slate-400">Nhà tối đa</div>
            <input
              type="number"
              min={2}
              max={12}
              value={draft.maxSettlementsPerPlayer}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxSettlementsPerPlayer: Math.max(2, Math.min(12, Number(e.target.value) || 5)),
                }))
              }
              className="mt-1 w-full rounded-lg bg-[#111E35] py-1 text-center text-xs font-black text-white"
            />
          </div>
          <div className="rounded-xl border border-[#2A3F66] bg-[#07111F] p-2.5 text-center">
            <div className="text-[10px] font-bold text-slate-400">TP tối đa</div>
            <input
              type="number"
              min={1}
              max={10}
              value={draft.maxCitiesPerPlayer}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxCitiesPerPlayer: Math.max(1, Math.min(10, Number(e.target.value) || 4)),
                }))
              }
              className="mt-1 w-full rounded-lg bg-[#111E35] py-1 text-center text-xs font-black text-white"
            />
          </div>
        </div>

        {/* Phân quyền tài khoản Admin */}
        <div className="rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-purple-300 uppercase">
            <Users className="h-3.5 w-3.5" /> Quản Lý Phân Quyền Tài Khoản ({users.length})
          </div>
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-xl bg-[#111E35] px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-extrabold text-white">{u.display_name}</span>
                  <span className="ml-1.5 text-[10px] text-slate-400">@{u.username}</span>
                </div>
                {u.id === adminProfile.id ? (
                  <span className="flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                    <Crown className="h-3 w-3" /> Bạn (Admin)
                  </span>
                ) : (
                  <button
                    onClick={() => handleToggleUserRole(u)}
                    className={`cursor-pointer rounded-lg px-2 py-0.5 text-[10px] font-black ${
                      u.role === 'admin'
                        ? 'bg-amber-400 text-slate-950'
                        : 'border border-[#2A3F66] bg-[#07111F] text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    {u.role === 'admin' ? '👑 Admin' : 'Cấp Admin'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cột phải: Soạn thảo văn bản Trang Luật Công Khai */}
      <section className="flex flex-col justify-between rounded-3xl border border-[#2A3F66] bg-[#0F1B31] p-5 shadow-xl lg:col-span-7">
        <div className="flex flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[#2A3F66] pb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="text-sm font-black text-white uppercase">
                  Soạn Thảo Nội Dung Trang Luật Chính Thức
                </h2>
                <p className="text-[11px] text-slate-400">
                  Văn bản này hiển thị trực tiếp cho toàn bộ người chơi ở mục Trang Luật
                </p>
              </div>
            </div>
          </div>

          <input
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
            className="mt-3 w-full rounded-xl border border-[#2A3F66] bg-[#07111F] px-3 py-2 text-xs font-black text-amber-300 focus:border-amber-400 focus:outline-none"
          />

          <textarea
            value={draft.rulesMarkdown}
            onChange={(e) => setDraft((p) => ({ ...p, rulesMarkdown: e.target.value }))}
            rows={14}
            className="mt-2.5 w-full flex-1 resize-none rounded-2xl border border-[#2A3F66] bg-[#07111F] p-3.5 font-mono text-xs leading-relaxed text-slate-200 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <button
          onClick={handleSaveRules}
          disabled={saving}
          className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 py-3 text-xs font-black text-slate-950 shadow-xl hover:brightness-105 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Đang lưu lên Database...' : 'Lưu Toàn Bộ Luật Lên Database'}
        </button>
      </section>
    </main>
  );
};
