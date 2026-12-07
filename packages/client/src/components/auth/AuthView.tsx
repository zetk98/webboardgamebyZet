import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Dices,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { registerNewAccount, supabase } from '../../lib/supabase';

interface AuthViewProps {
  onSuccess: () => void;
  onCancel?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ onSuccess, onCancel }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) {
          setErrorMsg(
            error.message.includes('Invalid login')
              ? 'Email hoặc mật khẩu chưa chính xác.'
              : error.message,
          );
        } else {
          setSuccessMsg('Đăng nhập thành công!');
          onSuccess();
        }
      } else {
        const { error } = await registerNewAccount({
          email: email.trim().toLowerCase(),
          password,
          username: username.trim().toLowerCase(),
          displayName: displayName.trim() || username.trim(),
        });
        if (error) {
          setErrorMsg(error);
        } else {
          setSuccessMsg('Tạo tài khoản & đăng nhập thành công!');
          onSuccess();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex h-full w-full flex-1 items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,#173D6B_0%,#09182C_58%,#050C17_100%)] p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#2A3F66] bg-[#0D1A2F]/95 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-md">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg">
            <Dices className="h-7 w-7 stroke-[2.5]" />
          </div>
          <h1 className="mt-3 text-xl font-black tracking-tight text-white">
            Chào mừng tới ZetBoardgame
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Đăng nhập để tạo phòng trực tuyến, lấy mã phòng mời bạn bè và đồng bộ thành tích!
          </p>
        </div>

        {/* Chuyển Tab Đăng Nhập / Đăng Ký */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-[#2A3F66] bg-[#07111F] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              mode === 'login'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> Đăng Nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              mode === 'register'
                ? 'bg-emerald-400 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Đăng Ký Mới
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="text-[11px] font-extrabold text-slate-300">Địa chỉ Email</label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@gmail.com"
                className="w-full rounded-xl border border-[#2A3F66] bg-[#07111F] py-2 pr-3 pl-9 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-extrabold text-slate-300">
                  Username định danh
                </label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                    }
                    placeholder="zetk98"
                    className="w-full rounded-xl border border-[#2A3F66] bg-[#07111F] py-2 pr-2.5 pl-9 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-extrabold text-slate-300">Tên hiển thị</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Zet Đey"
                  className="mt-1 w-full rounded-xl border border-[#2A3F66] bg-[#07111F] px-3 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-extrabold text-slate-300">Mật khẩu</label>
            <div className="relative mt-1">
              <KeyRound className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full rounded-xl border border-[#2A3F66] bg-[#07111F] py-2 pr-3 pl-9 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-400/50 bg-red-950/60 px-3 py-2 text-xs font-bold text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full cursor-pointer rounded-2xl py-3 text-xs font-black shadow-xl transition active:scale-98 disabled:opacity-50 ${
              mode === 'login'
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                : 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950'
            }`}
          >
            {loading
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Đăng Nhập Vào ZetBoardgame →'
                : 'Tạo Tài Khoản & Vào Ngay →'}
          </button>
        </form>

        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Phân quyền Admin tự động:</strong> Tài khoản đầu tiên đăng ký trên hệ thống (hoặc email chủ dự án) tự động được cấp quyền <strong>👑 ADMIN</strong> để tạo Map & chỉnh Luật trên Database!
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-3 w-full cursor-pointer py-1.5 text-center text-xs font-bold text-slate-400 hover:text-white"
          >
            ← Quay lại Trang Chủ
          </button>
        )}
      </div>
    </main>
  );
};
