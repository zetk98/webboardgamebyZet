import React, { useState } from 'react';
import { DEV_CARD_META, DevCardType } from '@zet/shared';

const DEV_CARD_THEME: Record<
  DevCardType,
  {
    frameGradient: string;
    glowColor: string;
    badgeBg: string;
    innerBg: string;
  }
> = {
  knight: {
    frameGradient: 'linear-gradient(155deg, #F87171 0%, #B91C1C 48%, #450A0A 100%)',
    glowColor: 'rgba(239, 68, 68, 0.52)',
    badgeBg: 'linear-gradient(135deg, #EF4444, #991B1B)',
    innerBg: 'radial-gradient(circle at 50% 35%, #7F1D1D 0%, #2B0909 100%)',
  },
  victory_point: {
    frameGradient: 'linear-gradient(155deg, #FDE047 0%, #D97706 48%, #78350F 100%)',
    glowColor: 'rgba(245, 158, 11, 0.55)',
    badgeBg: 'linear-gradient(135deg, #F59E0B, #92400E)',
    innerBg: 'radial-gradient(circle at 50% 35%, #78350F 0%, #291405 100%)',
  },
  road_building: {
    frameGradient: 'linear-gradient(155deg, #34D399 0%, #059669 48%, #064E3B 100%)',
    glowColor: 'rgba(16, 185, 129, 0.52)',
    badgeBg: 'linear-gradient(135deg, #10B981, #065F46)',
    innerBg: 'radial-gradient(circle at 50% 35%, #065F46 0%, #022C22 100%)',
  },
  year_of_plenty: {
    frameGradient: 'linear-gradient(155deg, #7DD3FC 0%, #0284C7 48%, #0C4A6E 100%)',
    glowColor: 'rgba(56, 189, 248, 0.52)',
    badgeBg: 'linear-gradient(135deg, #0EA5E9, #075985)',
    innerBg: 'radial-gradient(circle at 50% 35%, #075985 0%, #082F49 100%)',
  },
  monopoly: {
    frameGradient: 'linear-gradient(155deg, #D8B4FE 0%, #7E22CE 48%, #3B0764 100%)',
    glowColor: 'rgba(168, 85, 247, 0.55)',
    badgeBg: 'linear-gradient(135deg, #A855F7, #6B21A8)',
    innerBg: 'radial-gradient(circle at 50% 35%, #581C87 0%, #2E1065 100%)',
  },
};

interface DevCard3DProps {
  type: DevCardType;
  count: number;
  playable: boolean;
  waitingNextTurn: boolean;
  fanAngleDeg?: number;
  onClick?: () => void;
}

export const DevCard3D: React.FC<DevCard3DProps> = ({
  type,
  count,
  playable,
  waitingNextTurn,
  fanAngleDeg = 0,
  onClick,
}) => {
  const meta = DEV_CARD_META[type];
  const theme = DEV_CARD_THEME[type];

  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number; active: boolean }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 26;
    const rx = (0.5 - py) * 24;
    setTilt({ rx, ry, gx: px * 100, gy: py * 100, active: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const stackLayers = Math.min(3, Math.max(0, count - 1));
  const isVP = type === 'victory_point';

  return (
    <div
      style={{
        perspective: '750px',
        transform: tilt.active
          ? 'translateY(-16px) scale(1.12) rotate(0deg)'
          : `rotate(${fanAngleDeg}deg)`,
        zIndex: tilt.active ? 40 : 12,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={() => {
        if (playable && onClick) onClick();
      }}
      className={`relative select-none transition-transform duration-200 ease-out ${
        playable ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* Tooltip chức năng chi tiết hiển thị ngay khi rê chuột vào lá Dev */}
      {tilt.active && (
        <div
          style={{ transform: 'translateX(-50%)' }}
          className="pointer-events-none absolute bottom-[calc(100%+12px)] left-1/2 z-50 w-60 rounded-2xl border border-amber-300/70 bg-slate-950/96 p-3 text-left shadow-[0_18px_40px_rgba(0,0,0,0.9)] backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-amber-300">
              {meta.badge} {meta.title}
            </span>
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-white">
              ×{count}
            </span>
          </div>
          <p className="mt-1.5 text-[10.5px] leading-relaxed font-medium text-slate-200">
            {meta.desc}
          </p>
          <div className="mt-2 border-t border-slate-800 pt-1.5 text-[10px] font-extrabold">
            {isVP ? (
              <span className="text-amber-300">✨ Tự động cộng +1 VP ẩn vào điểm của bạn</span>
            ) : playable ? (
              <span className="text-emerald-300">▶ Bấm vào lá bài để kích hoạt ngay!</span>
            ) : waitingNextTurn ? (
              <span className="text-slate-400">⏳ Vừa mua lượt này — Chờ lượt sau mới dùng được</span>
            ) : (
              <span className="text-slate-400">🔒 Chỉ dùng trong lượt của bạn (tối đa 1 thẻ/lượt)</span>
            )}
          </div>
        </div>
      )}

      {/* Các lớp độ dày xấp bài khi cầm >= 2 lá cùng loại */}
      {Array.from({ length: stackLayers }).map((_, idx) => (
        <div
          key={idx}
          style={{
            transform: `translate(${(idx + 1) * 2.2}px, ${(idx + 1) * 2.4}px)`,
            background: theme.frameGradient,
          }}
          className="pointer-events-none absolute inset-0 rounded-2xl border border-amber-200/35 opacity-75 shadow-md"
        />
      ))}

      {/* Thân chính Lá Bài Dev 3D (đồng bộ kích thước h-23 w-16.5 như ResourceCard3D) */}
      <div
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          background: theme.frameGradient,
          boxShadow: tilt.active
            ? `0 18px 30px -6px rgba(0,0,0,0.78), 0 0 22px ${theme.glowColor}, inset 0 1.5px 2px rgba(255,255,255,0.65)`
            : playable
              ? `0 8px 18px -4px rgba(0,0,0,0.7), 0 0 10px ${theme.glowColor}, inset 0 1px 1.5px rgba(255,255,255,0.5)`
              : '0 8px 16px -4px rgba(0,0,0,0.65), inset 0 1px 1.5px rgba(255,255,255,0.35)',
        }}
        className={`relative flex h-16.5 w-11.5 flex-col justify-between overflow-hidden rounded-xl border-2 p-0.5 transition-shadow duration-200 sm:h-20 sm:w-14 sm:rounded-2xl sm:p-1 lg:h-23 lg:w-16.5 ${
          playable ? 'border-amber-200/90' : 'border-purple-200/50'
        }`}
      >
        {tilt.active && (
          <div
            style={{
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 42%, transparent 70%)`,
            }}
            className="pointer-events-none absolute inset-0 z-20 rounded-2xl mix-blend-overlay"
          />
        )}

        {/* Nhãn DEV góc trên */}
        <div
          style={{ transform: 'translateZ(14px)' }}
          className="relative z-10 flex items-center justify-between px-0.5"
        >
          <span className="truncate text-[8px] font-black tracking-tight text-white drop-shadow">
            DEV
          </span>
          {playable ? (
            <span className="rounded bg-emerald-400 px-1 py-[1px] text-[7px] font-black text-slate-950">
              DÙNG
            </span>
          ) : isVP ? (
            <span className="rounded bg-amber-300 px-1 py-[1px] text-[7px] font-black text-slate-950">
              +1VP
            </span>
          ) : null}
        </div>

        {/* Huy hiệu 3D trung tâm */}
        <div
          style={{
            transform: 'translateZ(10px)',
            background: theme.innerBg,
          }}
          className="relative z-10 mx-0.5 my-0.5 flex flex-1 flex-col items-center justify-center rounded-lg border border-white/25 shadow-inner sm:rounded-xl"
        >
          <span className="text-lg leading-none drop-shadow-[0_3px_4px_rgba(0,0,0,0.75)] sm:text-xl lg:text-2xl">
            {meta.badge}
          </span>
          <span className="mt-0.5 px-0.5 text-center text-[6.5px] leading-tight font-black text-amber-100 sm:mt-1 sm:text-[7.5px]">
            {meta.shortTitle}
          </span>
        </div>

        {/* Huy hiệu số lượng góc dưới giống ResourceCard3D */}
        <div
          style={{
            transform: 'translateZ(16px)',
            background: theme.badgeBg,
          }}
          className="relative z-10 mx-auto -mt-1 flex h-4.5 min-w-7 items-center justify-center rounded-full border border-white/60 px-1.5 text-[10px] font-black text-white shadow"
        >
          {count}
        </div>
      </div>
    </div>
  );
};
