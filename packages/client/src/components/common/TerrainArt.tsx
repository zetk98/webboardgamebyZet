import React from 'react';
import { HarborType, ResourceType, TerrainType } from '@zet/shared';

/**
 * Minh họa Vector đa lớp cho từng loại Tấm Tài Nguyên Lục Giác (Tách rời hoàn toàn khỏi vị trí ô)
 * Khi ván mới random bản đồ, từng ô chỉ việc gọi <TerrainIllustration terrain={tile.terrain} />!
 */
export const TerrainIllustration: React.FC<{ terrain: TerrainType }> = ({ terrain }) => {
  switch (terrain) {
    case 'wood':
      return (
        <g pointerEvents="none">
          <ellipse cx="0" cy="6" rx="28" ry="18" fill="#12402D" opacity="0.55" />
          {/* Cây thông bên trái */}
          <polygon points="-22,4 -14,-13 -6,4" fill="#144930" />
          <polygon points="-20,9 -14,-5 -8,9" fill="#2D8A5E" />
          <rect x="-15.5" y="9" width="3" height="5" rx="0.8" fill="#6D4C3D" />
          {/* Cây thông lớn trung tâm */}
          <polygon points="-10,-2 0,-25 10,-2" fill="#0F3B26" />
          <polygon points="-9,5 0,-15 9,5" fill="#1F6F4A" />
          <polygon points="-7,10 0,-6 7,10" fill="#379B6C" />
          <rect x="-2" y="10" width="4" height="6" rx="1" fill="#5C3D2E" />
          {/* Cây thông bên phải */}
          <polygon points="7,4 16,-15 25,4" fill="#144930" />
          <polygon points="9,9 16,-6 23,9" fill="#2D8A5E" />
          <rect x="14.5" y="9" width="3" height="5" rx="0.8" fill="#6D4C3D" />
        </g>
      );

    case 'brick':
      return (
        <g pointerEvents="none">
          {/* Đồi đất sét xếp tầng */}
          <path
            d="M-28,10 Q-14,-16 2,4 T28,8 L24,20 L-24,20 Z"
            fill="#7C2D12"
            opacity="0.7"
          />
          <path
            d="M-20,-4 Q-4,-22 14,-3"
            stroke="#F29E82"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
          {/* Khối gạch nung */}
          <rect
            x="-16"
            y="-18"
            width="13"
            height="6.5"
            rx="1.2"
            fill="#E06D48"
            stroke="#5C1D0C"
            strokeWidth="1"
          />
          <rect
            x="-1"
            y="-18"
            width="13"
            height="6.5"
            rx="1.2"
            fill="#EB8260"
            stroke="#5C1D0C"
            strokeWidth="1"
          />
          <rect
            x="-9"
            y="-10.5"
            width="14"
            height="6.5"
            rx="1.2"
            fill="#C94A29"
            stroke="#5C1D0C"
            strokeWidth="1"
          />
        </g>
      );

    case 'sheep':
      return (
        <g pointerEvents="none">
          {/* Đồi cỏ non */}
          <ellipse cx="0" cy="8" rx="28" ry="16" fill="#2D7A47" opacity="0.55" />
          <path
            d="M-22,2 Q-6,-8 18,3"
            stroke="#B7F0C8"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            opacity="0.55"
          />
          {/* Đàn cừu bông */}
          <g transform="translate(-11, -12)">
            <circle cx="-4" cy="1" r="4.8" fill="#E2E8F0" />
            <circle cx="0" cy="-1" r="5.8" fill="#FFFFFF" />
            <circle cx="5" cy="1" r="4.8" fill="#F8FAFC" />
            <circle cx="8" cy="0" r="3" fill="#1E293B" />
          </g>
          <g transform="translate(11, -7)">
            <circle cx="-3.5" cy="1" r="4.2" fill="#E2E8F0" />
            <circle cx="0.5" cy="-1" r="5" fill="#FFFFFF" />
            <circle cx="4.5" cy="1" r="4" fill="#F8FAFC" />
            <circle cx="7" cy="0.5" r="2.6" fill="#1E293B" />
          </g>
        </g>
      );

    case 'wheat':
      return (
        <g pointerEvents="none">
          <ellipse cx="0" cy="9" rx="27" ry="15" fill="#9E650E" opacity="0.5" />
          {/* 3 Bông lúa mạch vàng óng */}
          <path
            d="M-12,6 L-12,-20 M-12,-16 L-16,-21 M-12,-11 L-8,-16 M-12,-6 L-16,-11"
            stroke="#FEF08A"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M0,8 L0,-23 M0,-19 L-4.5,-24.5 M0,-13 L4.5,-18.5 M0,-7 L-4.5,-12.5"
            stroke="#FEF9C3"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <path
            d="M12,6 L12,-19 M12,-15 L8,-20 M12,-10 L16,-15 M12,-5 L8,-10"
            stroke="#FDE047"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      );

    case 'ore':
      return (
        <g pointerEvents="none">
          {/* Dãy núi đá & chỏm tuyết + tinh thể quặng */}
          <polygon points="-26,12 -8,-23 8,12" fill="#2B3648" />
          <polygon points="-8,-23 -2.5,-12 -8,-9.5 -13.5,-12" fill="#F1F5F9" />
          <polygon points="-4,14 13,-18 27,14" fill="#475569" />
          <polygon points="13,-18 17.5,-9 13,-7 8.5,-9" fill="#E2E8F0" />
          <polygon
            points="-3,0 2,-7 7,0 2,6"
            fill="#38BDF8"
            stroke="#BAE6FD"
            strokeWidth="0.9"
          />
        </g>
      );

    case 'desert':
      return (
        <g pointerEvents="none">
          {/* Cồn cát, mặt trời & ốc đảo xương rồng */}
          <path
            d="M-30,6 Q-10,-8 8,5 T30,4 L25,22 L-25,22 Z"
            fill="#B5894F"
            opacity="0.65"
          />
          <circle cx="14" cy="-16" r="5.5" fill="#FDE047" opacity="0.9" />
          <ellipse cx="10" cy="8" rx="10" ry="4.2" fill="#0EA5E9" opacity="0.85" />
          <path
            d="M-11,8 L-11,-14 M-11,-5 L-16,-5 L-16,-11 M-11,-8 L-6,-8 L-6,-13"
            stroke="#15803D"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );
  }
};

export const ResourceCardEmblem: React.FC<{ resource: ResourceType }> = ({ resource }) => {
  switch (resource) {
    case 'wood':
      return (
        <svg viewBox="-20 -20 40 40" className="h-7 w-7 drop-shadow">
          <polygon points="0,-16 12,4 -12,4" fill="#34D399" />
          <polygon points="0,-8 14,11 -14,11" fill="#10B981" />
          <rect x="-3" y="11" width="6" height="6" rx="1" fill="#78350F" />
        </svg>
      );
    case 'brick':
      return (
        <svg viewBox="-20 -20 40 40" className="h-7 w-7 drop-shadow">
          <rect x="-15" y="-10" width="14" height="8" rx="1.5" fill="#FDBA74" />
          <rect x="1" y="-10" width="14" height="8" rx="1.5" fill="#FB923C" />
          <rect x="-8" y="0" width="16" height="8" rx="1.5" fill="#EA580C" />
        </svg>
      );
    case 'sheep':
      return (
        <svg viewBox="-20 -20 40 40" className="h-7 w-7 drop-shadow">
          <circle cx="-6" cy="2" r="7" fill="#E2E8F0" />
          <circle cx="0" cy="-2" r="8.5" fill="#FFFFFF" />
          <circle cx="7" cy="2" r="6.5" fill="#F8FAFC" />
          <circle cx="10" cy="0" r="4" fill="#1E293B" />
        </svg>
      );
    case 'wheat':
      return (
        <svg viewBox="-20 -20 40 40" className="h-7 w-7 drop-shadow">
          <path
            d="M-6,13 L-6,-12 M0,15 L0,-15 M6,13 L6,-12"
            stroke="#FEF08A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'ore':
      return (
        <svg viewBox="-20 -20 40 40" className="h-7 w-7 drop-shadow">
          <polygon points="-14,12 -3,-12 8,12" fill="#CBD5E1" />
          <polygon points="-2,12 8,-8 16,12" fill="#94A3B8" />
          <polygon points="-2,2 3,-6 8,2 3,9" fill="#38BDF8" />
        </svg>
      );
  }
};

export function getHarborVisual(type: HarborType): {
  badgeFill: string;
  badgeStroke: string;
  textColor: string;
  shortTag: string;
} {
  if (type === 'generic') {
    return {
      badgeFill: '#FFFBEB',
      badgeStroke: '#F59E0B',
      textColor: '#78350F',
      shortTag: '?',
    };
  }
  const map: Record<
    ResourceType,
    { badgeFill: string; badgeStroke: string; textColor: string; shortTag: string }
  > = {
    wood: {
      badgeFill: '#ECFDF5',
      badgeStroke: '#10B981',
      textColor: '#065F46',
      shortTag: 'GỖ',
    },
    brick: {
      badgeFill: '#FFF7ED',
      badgeStroke: '#F97316',
      textColor: '#9A3412',
      shortTag: 'GẠCH',
    },
    sheep: {
      badgeFill: '#F0FDF4',
      badgeStroke: '#4ADE80',
      textColor: '#166534',
      shortTag: 'CỪU',
    },
    wheat: {
      badgeFill: '#FEFCE8',
      badgeStroke: '#EAB308',
      textColor: '#854D0E',
      shortTag: 'LÚA',
    },
    ore: {
      badgeFill: '#F8FAFC',
      badgeStroke: '#94A3B8',
      textColor: '#1E293B',
      shortTag: 'ĐÁ',
    },
  };
  return map[type];
}
