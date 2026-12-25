import React, { useState } from 'react';
import { RESOURCE_META, ResourceType } from '@zet/shared';

export const TERRAIN_3D_IMAGE: Record<ResourceType | 'desert', string> = {
  wood: '/assets/3d/terrain_wood.jpg',
  brick: '/assets/3d/terrain_brick.jpg',
  sheep: '/assets/3d/terrain_sheep.jpg',
  wheat: '/assets/3d/terrain_wheat.jpg',
  ore: '/assets/3d/terrain_ore.jpg',
  desert: '/assets/3d/terrain_desert.jpg',
};

export const CARD_3D_IMAGE: Record<ResourceType, string> = {
  wood: '/assets/3d/card_wood.jpg',
  brick: '/assets/3d/card_brick.jpg',
  sheep: '/assets/3d/card_sheep.jpg',
  wheat: '/assets/3d/card_wheat.jpg',
  ore: '/assets/3d/card_ore.jpg',
};

const CARD_THEME: Record<
  ResourceType,
  {
    frameGradient: string;
    glowColor: string;
    badgeBg: string;
    rimColor: string;
  }
> = {
  wood: {
    frameGradient: 'linear-gradient(155deg, #34D399 0%, #15803D 48%, #064E3B 100%)',
    glowColor: 'rgba(52, 211, 153, 0.48)',
    badgeBg: 'linear-gradient(135deg, #10B981, #065F46)',
    rimColor: '#6EE7B7',
  },
  brick: {
    frameGradient: 'linear-gradient(155deg, #FB923C 0%, #C2410C 48%, #7C2D12 100%)',
    glowColor: 'rgba(251, 146, 60, 0.48)',
    badgeBg: 'linear-gradient(135deg, #F97316, #9A3412)',
    rimColor: '#FDBA74',
  },
  sheep: {
    frameGradient: 'linear-gradient(155deg, #86EFAC 0%, #22C55E 48%, #14532D 100%)',
    glowColor: 'rgba(134, 239, 172, 0.48)',
    badgeBg: 'linear-gradient(135deg, #4ADE80, #166534)',
    rimColor: '#BBF7D0',
  },
  wheat: {
    frameGradient: 'linear-gradient(155deg, #FDE047 0%, #D97706 48%, #78350F 100%)',
    glowColor: 'rgba(250, 204, 21, 0.52)',
    badgeBg: 'linear-gradient(135deg, #FACC15, #92400E)',
    rimColor: '#FEF08A',
  },
  ore: {
    frameGradient: 'linear-gradient(155deg, #CBD5E1 0%, #475569 48%, #1E293B 100%)',
    glowColor: 'rgba(148, 163, 184, 0.48)',
    badgeBg: 'linear-gradient(135deg, #64748B, #1E293B)',
    rimColor: '#E2E8F0',
  },
};

interface ResourceCard3DProps {
  resource: ResourceType;
  count: number;
  harborRate: 2 | 3 | 4;
  fanAngleDeg?: number;
  size?: 'hand' | 'showcase';
  onClick?: () => void;
}

export const ResourceCard3D: React.FC<ResourceCard3DProps> = ({
  resource,
  count,
  harborRate,
  fanAngleDeg = 0,
  size = 'hand',
  onClick,
}) => {
  const meta = RESOURCE_META[resource];
  const theme = CARD_THEME[resource];

  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number; active: boolean }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width; // 0..1
    const py = (e.clientY - rect.top) / rect.height; // 0..1
    const ry = (px - 0.5) * 26;
    const rx = (0.5 - py) * 24;
    setTilt({ rx, ry, gx: px * 100, gy: py * 100, active: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const stackLayers = Math.min(3, Math.max(0, count - 1));

  return (
    <div
      style={{
        perspective: '750px',
        transform: tilt.active
          ? 'translateY(-16px) scale(1.12) rotate(0deg)'
          : `rotate(${fanAngleDeg}deg)`,
        zIndex: tilt.active ? 30 : 10,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      title={`${meta.label}: Đang cầm ${count} lá (Tỷ lệ đổi Cảng: ${harborRate}:1)`}
      className={`relative select-none transition-transform duration-200 ease-out ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      } ${count === 0 ? 'opacity-50 grayscale-[45%]' : ''}`}
    >
      {/* Các lớp độ dày xấp bài khi cầm >= 2 lá */}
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

      {/* Thân chính của Lá Bài 3D */}
      <div
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          background: theme.frameGradient,
          boxShadow: tilt.active
            ? `0 18px 30px -6px rgba(0,0,0,0.75), 0 0 22px ${theme.glowColor}, inset 0 1.5px 2px rgba(255,255,255,0.65)`
            : '0 8px 16px -4px rgba(0,0,0,0.65), inset 0 1px 1.5px rgba(255,255,255,0.45)',
        }}
        className={`relative flex ${
          size === 'showcase'
            ? 'h-32 w-23'
            : 'h-16.5 w-11.5 sm:h-20 sm:w-14 lg:h-23 lg:w-16.5'
        } flex-col justify-between overflow-hidden rounded-xl border-2 border-amber-200/65 p-0.5 transition-shadow duration-200 sm:rounded-2xl sm:p-1`}
      >
        {/* Lớp ánh kim loại Holographic chạy theo góc nghiêng chuột */}
        {tilt.active && (
          <div
            style={{
              background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 42%, transparent 70%)`,
            }}
            className="pointer-events-none absolute inset-0 z-20 rounded-2xl mix-blend-overlay"
          />
        )}

        {/* Dải tên lá bài & Huy hiệu Cảng 2:1 / 3:1 ở góc trên */}
        <div
          style={{ transform: 'translateZ(14px)' }}
          className="relative z-10 flex items-center justify-between rounded-md bg-slate-950/65 px-1 py-0.5 backdrop-blur-[2px] sm:rounded-lg sm:px-1.5"
        >
          <span className="text-[7.5px] font-black tracking-tight text-amber-100 uppercase sm:text-[9.5px]">
            {meta.shortLabel}
          </span>
          {harborRate < 4 && (
            <span className="rounded bg-amber-400 px-0.5 text-[7px] font-black text-slate-950 shadow sm:px-1 sm:text-[8px]">
              {harborRate}:1
            </span>
          )}
        </div>

        {/* Khung cửa sổ tranh 3D nổi ở trung tâm */}
        <div
          style={{ transform: 'translateZ(18px)' }}
          className="relative z-10 my-1 flex-1 overflow-hidden rounded-xl border border-amber-100/40 bg-slate-950/60 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]"
        >
          <img
            src={CARD_3D_IMAGE[resource]}
            alt={meta.label}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
          />
          {/* Viền sáng kính vát cạnh trên cửa sổ tranh */}
          <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/25" />
        </div>

        {/* Ngọc đếm số lượng lá bài dập nổi 3D ở đáy thẻ */}
        <div
          style={{ transform: 'translateZ(22px)' }}
          className="relative z-10 flex items-center justify-center"
        >
          <div
            style={{ background: theme.badgeBg, borderColor: theme.rimColor }}
            className="flex min-w-6 items-center justify-center rounded-full border px-1.5 py-0 text-[10px] font-black text-white shadow-[0_3px_6px_rgba(0,0,0,0.6),inset_0_1px_2px_rgba(255,255,255,0.5)] sm:min-w-9 sm:px-2 sm:py-0.5 sm:text-xs"
          >
            {count}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Thẻ 3D thu gọn dùng trong bảng Giao dịch / Bỏ bài Số 7
 */
export const ResourceBadge3D: React.FC<{
  resource: ResourceType;
  selected?: boolean;
  subtitle?: string;
  onClick?: () => void;
}> = ({ resource, selected, subtitle, onClick }) => {
  const meta = RESOURCE_META[resource];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex cursor-pointer flex-col items-center rounded-xl border p-1.5 transition active:scale-95 ${
        selected
          ? 'border-amber-300 bg-amber-500/25 ring-2 ring-amber-400/50'
          : 'border-[#2A3F66] bg-[#0B1629] hover:border-slate-500'
      }`}
    >
      <div className="h-10 w-10 overflow-hidden rounded-lg border border-white/20 shadow">
        <img
          src={CARD_3D_IMAGE[resource]}
          alt={meta.label}
          className="h-full w-full object-cover"
        />
      </div>
      <span className="mt-1 text-[10px] font-extrabold text-white">{meta.shortLabel}</span>
      {subtitle !== undefined && (
        <span className="text-[9.5px] font-bold text-amber-300">{subtitle}</span>
      )}
    </button>
  );
};
