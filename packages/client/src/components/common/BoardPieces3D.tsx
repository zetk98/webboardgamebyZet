import React from 'react';
import { HarborPiece, PlayerColor, RESOURCE_META } from '@zet/shared';
import { CARD_3D_IMAGE } from './ResourceCard3D';

export const PIECE_PALETTE_3D: Record<
  PlayerColor,
  {
    roofLight: string;
    roofDark: string;
    wallFront: string;
    wallSide: string;
    trim: string;
  }
> = {
  red: {
    roofLight: '#F87171',
    roofDark: '#B91C1C',
    wallFront: '#EF4444',
    wallSide: '#991B1B',
    trim: '#FEE2E2',
  },
  blue: {
    roofLight: '#60A5FA',
    roofDark: '#1D4ED8',
    wallFront: '#3B82F6',
    wallSide: '#1E3A8A',
    trim: '#DBEAFE',
  },
  orange: {
    roofLight: '#FB923C',
    roofDark: '#C2410C',
    wallFront: '#F97316',
    wallSide: '#9A3412',
    trim: '#FFEDD5',
  },
  white: {
    roofLight: '#FFFFFF',
    roofDark: '#CBD5E1',
    wallFront: '#F1F5F9',
    wallSide: '#94A3B8',
    trim: '#334155',
  },
};

/**
 * 1. CON ĐƯỜNG GỖ DẠNG KHỐI LĂNG TRỤ 3D (Rơi từ từ xuống bản đồ khi mới đặt)
 */
export const RoadPiece3D: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: PlayerColor;
  animateDrop: boolean;
}> = ({ x1, y1, x2, y2, color, animateDrop }) => {
  const pal = PIECE_PALETTE_3D[color];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  // Rút ngắn 2 đầu 6px để không đè lên đế Nhà/Thành phố ở 2 đỉnh
  const shrink = 6.5;
  const ux = dx / len;
  const uy = dy / len;
  const sx1 = x1 + ux * shrink;
  const sy1 = y1 + uy * shrink;
  const sx2 = x2 - ux * shrink;
  const sy2 = y2 - uy * shrink;

  // Vector pháp tuyến tạo bề rộng 3D của thanh gỗ
  const halfW = 4.2;
  const nx = -uy * halfW;
  const ny = ux * halfW;
  const depthY = 4.5; // Độ dày vách đứng 3D

  const topFace = `${(sx1 + nx).toFixed(1)},${(sy1 + ny).toFixed(1)} ${(sx2 + nx).toFixed(1)},${(
    sy2 + ny
  ).toFixed(1)} ${(sx2 - nx).toFixed(1)},${(sy2 - ny).toFixed(1)} ${(sx1 - nx).toFixed(1)},${(
    sy1 - ny
  ).toFixed(1)}`;

  // Thành đứng 3D phía dưới thanh đường
  const lowA = sy1 + ny > sy1 - ny ? { ax: sx1 + nx, ay: sy1 + ny, bx: sx2 + nx, by: sy2 + ny } : { ax: sx1 - nx, ay: sy1 - ny, bx: sx2 - nx, by: sy2 - ny };
  const sideWall = `${lowA.ax.toFixed(1)},${lowA.ay.toFixed(1)} ${lowA.bx.toFixed(1)},${lowA.by.toFixed(
    1,
  )} ${lowA.bx.toFixed(1)},${(lowA.by + depthY).toFixed(1)} ${lowA.ax.toFixed(1)},${(
    lowA.ay + depthY
  ).toFixed(1)}`;

  const mx = (sx1 + sx2) / 2;
  const my = (sy1 + sy2) / 2;

  return (
    <g filter="url(#boardPieceShadow)">
      {animateDrop && (
        <circle
          cx={mx}
          cy={my}
          r="9"
          fill="none"
          stroke="#FDE047"
          strokeWidth="2.5"
          style={{
            transformOrigin: `${mx}px ${my}px`,
            animation: 'landingRipple 750ms ease-out forwards',
          }}
        />
      )}

      <g
        style={
          animateDrop
            ? {
                transformOrigin: `${mx}px ${my}px`,
                animation: 'pieceDropDown 680ms cubic-bezier(0.22, 1, 0.36, 1) both',
              }
            : undefined
        }
      >
        {/* Bóng đổ mặt đất */}
        <line
          x1={sx1}
          y1={sy1 + depthY + 2}
          x2={sx2}
          y2={sy2 + depthY + 2}
          stroke="#020617"
          strokeOpacity="0.65"
          strokeWidth="10"
          strokeLinecap="round"
        />

        {/* Vách hông 3D */}
        <polygon
          points={sideWall}
          fill={pal.wallSide}
          stroke="#0F172A"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Mặt trên của thanh đường 3D */}
        <polygon
          points={topFace}
          fill={pal.wallFront}
          stroke={color === 'white' ? '#1E293B' : '#FFFFFF'}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Đường gân sáng giữa thanh gỗ */}
        <line
          x1={sx1 + ux * 3}
          y1={sy1 + uy * 3 - 0.8}
          x2={sx2 - ux * 3}
          y2={sy2 - uy * 3 - 0.8}
          stroke={pal.roofLight}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
};

/**
 * 2. NGÔI NHÀ KHU ĐỊNH CƯ 3D ISOMETRIC (Có bệ đá tròn nổi bật, mái ngói 2 mặt, ống khói & cửa sáng)
 */
export const SettlementPiece3D: React.FC<{
  color: PlayerColor;
  animateDrop: boolean;
  canUpgradeHighlight?: boolean;
  isHovered?: boolean;
}> = ({ color, animateDrop, canUpgradeHighlight, isHovered }) => {
  const pal = PIECE_PALETTE_3D[color];
  const strokeCol = color === 'white' ? '#1E293B' : '#FFFFFF';

  return (
    <g filter="url(#boardPieceShadow)">
      {canUpgradeHighlight && (
        <circle
          r={isHovered ? 20 : 17}
          fill="#C084FC"
          fillOpacity={isHovered ? 0.58 : 0.32}
          stroke="#F3E8FF"
          strokeWidth="2.2"
        />
      )}

      {animateDrop && (
        <ellipse
          cx="0"
          cy="5"
          rx="14"
          ry="8"
          fill="none"
          stroke="#FDE047"
          strokeWidth="2.8"
          style={{ animation: 'landingRipple 780ms ease-out forwards' }}
        />
      )}

      <g
        style={
          animateDrop
            ? { animation: 'pieceDropDown 720ms cubic-bezier(0.22, 1, 0.36, 1) both' }
            : undefined
        }
      >
        {/* Đế bệ đá 3D giúp quân Nhà nổi bật tuyệt đối trên mọi nền đất */}
        <ellipse cx="0" cy="8.5" rx="13.5" ry="6.2" fill="#291D12" />
        <ellipse
          cx="0"
          cy="6.5"
          rx="13"
          ry="5.8"
          fill="#E7CBA0"
          stroke="#78350F"
          strokeWidth="1.4"
        />

        {/* Tường trước bên trái (Bắt nắng) */}
        <polygon
          points="-9.5,6 -9.5,-3.5 0,0 0,8.5"
          fill={pal.wallFront}
          stroke={strokeCol}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />

        {/* Tường hông bên phải (Đổ bóng 3D) */}
        <polygon
          points="0,0 9.5,-3.5 9.5,6 0,8.5"
          fill={pal.wallSide}
          stroke={strokeCol}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />

        {/* Ống khói nhỏ 3D */}
        <rect
          x="3.5"
          y="-12"
          width="3.4"
          height="6"
          rx="0.6"
          fill={pal.wallSide}
          stroke={strokeCol}
          strokeWidth="1"
        />

        {/* Mái nhà vát trái (Sáng) */}
        <polygon
          points="-11,-3 -1,-13.5 0,0"
          fill={pal.roofLight}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Mái nhà vát phải (Đậm 3D) */}
        <polygon
          points="-1,-13.5 11,-3 0,0"
          fill={pal.roofDark}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Cửa vòm & cửa sổ phát sáng ấm áp */}
        <rect x="-6.2" y="1" width="3.2" height="5" rx="1.2" fill="#FEF08A" />
        <rect x="3.2" y="0.5" width="3.2" height="3.2" rx="0.6" fill="#FEF08A" />
      </g>
    </g>
  );
};

/**
 * 3. LÂU ĐÀI THÀNH PHỐ 3D ISOMETRIC (Hiệu ứng biến hình nâng cấp từ Nhà lên Thành Phố rực rỡ!)
 */
export const CityPiece3D: React.FC<{
  color: PlayerColor;
  animateUpgrade: boolean;
}> = ({ color, animateUpgrade }) => {
  const pal = PIECE_PALETTE_3D[color];
  const strokeCol = color === 'white' ? '#1E293B' : '#FFFFFF';

  return (
    <g filter="url(#boardPieceShadow)">
      {/* Hào quang vàng khi vừa nâng cấp từ Nhà lên Thành Phố */}
      {animateUpgrade && (
        <>
          <circle
            cx="0"
            cy="2"
            r="16"
            fill="#FDE047"
            fillOpacity="0.35"
            stroke="#FEF08A"
            strokeWidth="3"
            style={{ animation: 'landingRipple 920ms ease-out forwards' }}
          />
          <circle
            cx="0"
            cy="2"
            r="11"
            fill="none"
            stroke="#C084FC"
            strokeWidth="2.5"
            style={{ animation: 'landingRipple 720ms 120ms ease-out forwards' }}
          />
        </>
      )}

      <g
        style={
          animateUpgrade
            ? { animation: 'cityUpgradeRise 860ms cubic-bezier(0.18, 0.89, 0.32, 1.2) both' }
            : undefined
        }
      >
        {/* Đế hoàng gia mạ vàng dày 3D */}
        <ellipse cx="0" cy="10" rx="16.5" ry="7.5" fill="#3B1D06" />
        <ellipse
          cx="0"
          cy="7.8"
          rx="16"
          ry="7"
          fill="#FDE68A"
          stroke="#B45309"
          strokeWidth="1.8"
        />

        {/* Khối Lâu Đài Thấp Bên Phải */}
        <polygon
          points="-1,8.5 -1,-1 12,-3.5 12,6.5"
          fill={pal.wallSide}
          stroke={strokeCol}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <polygon
          points="-2,-1 5.5,-8.5 13,-3.5 -1,-1"
          fill={pal.roofDark}
          stroke={strokeCol}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />

        {/* Tháp Canh Cao Vút Bên Trái (2 mặt tường 3D) */}
        <polygon
          points="-12,7.5 -12,-9.5 -4.5,-6.5 -4.5,9"
          fill={pal.wallFront}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <polygon
          points="-4.5,-6.5 2,-9.5 2,7.5 -4.5,9"
          fill={pal.wallSide}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Chóp Tháp Nhọn 3D & Cờ Hiệu Trên Đỉnh */}
        <polygon
          points="-13,-9.5 -5,-21.5 -4.5,-6.5"
          fill={pal.roofLight}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <polygon
          points="-5,-21.5 3,-9.5 -4.5,-6.5"
          fill={pal.roofDark}
          stroke={strokeCol}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="-5" y1="-21.5" x2="-5" y2="-26.5" stroke="#FDE047" strokeWidth="1.8" />
        <polygon points="-5,-26.5 2,-24 -5,-22" fill="#F59E0B" />

        {/* Các ô cửa sổ kính màu tỏa sáng */}
        <rect x="-9.5" y="-4.5" width="3" height="4.2" rx="1" fill="#FEF08A" />
        <rect x="-9.5" y="1.5" width="3" height="4.2" rx="1" fill="#FEF08A" />
        <rect x="4" y="0.5" width="4.2" height="4.2" rx="0.8" fill="#FEF08A" />
      </g>
    </g>
  );
};

/**
 * 4. CẢNG BIỂN THƯƠNG THUYỀN 3D SẮC NÉT DỄ NHÌN (Có cầu tàu gỗ đóng ván, mỏ neo ở 2 đỉnh & huy hiệu tàu lớn)
 */
export const HarborPort3D: React.FC<{
  harbor: HarborPiece;
  isOwnedByMe: boolean;
  isVertexHovered: boolean;
}> = ({ harbor, isOwnedByMe, isVertexHovered }) => {
  const isGeneric = harbor.type === 'generic';
  const resType = harbor.type !== 'generic' ? harbor.type : null;
  const resMeta = resType ? RESOURCE_META[resType] : null;
  const labelText = isGeneric ? '3:1 ?' : `2:1 ${resMeta!.shortLabel.toUpperCase()}`;

  // Vẽ các thanh ván gỗ ngang trên cầu tàu
  const renderPierBridge = (vx: number, vy: number) => {
    const dx = harbor.dockCenter.x - vx;
    const dy = harbor.dockCenter.y - vy;
    return (
      <g>
        {/* Bóng cầu tàu dưới mặt nước */}
        <line
          x1={vx}
          y1={vy + 3.5}
          x2={harbor.dockCenter.x}
          y2={harbor.dockCenter.y + 3.5}
          stroke="#04101E"
          strokeOpacity="0.7"
          strokeWidth="8.5"
          strokeLinecap="round"
        />
        {/* Thân cầu gỗ */}
        <line
          x1={vx}
          y1={vy}
          x2={harbor.dockCenter.x}
          y2={harbor.dockCenter.y}
          stroke={isOwnedByMe ? '#10B981' : '#92400E'}
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        {/* Ván lát ngang cầu tàu */}
        <line
          x1={vx + dx * 0.15}
          y1={vy + dy * 0.15}
          x2={vx + dx * 0.65}
          y2={vy + dy * 0.65}
          stroke={isOwnedByMe ? '#A7F3D0' : '#FDE68A'}
          strokeWidth="4.2"
          strokeDasharray="2.2 3.6"
        />
        {/* Cọc neo sáng ngay tại giao điểm bờ biển để biết chính xác xây nhà ở đâu ăn cảng */}
        <circle
          cx={vx}
          cy={vy}
          r="3.8"
          fill={isOwnedByMe ? '#34D399' : '#FBBF24'}
          stroke="#451A03"
          strokeWidth="1.2"
        />
      </g>
    );
  };

  const clipId = `harbor_icon_clip_${harbor.id}`;

  return (
    <g filter="url(#boardPieceShadow)">
      <title>
        {isGeneric
          ? `Cảng Tổng Hợp 3:1 (Đổi 3 lá cùng loại bất kỳ lấy 1 lá)`
          : `Cảng Chuyên Biệt 2:1 ${resMeta?.label} (Đổi 2 ${resMeta?.shortLabel} lấy 1 lá bất kỳ)`}{' '}
        {isOwnedByMe
          ? '— ĐÃ MỞ KHÓA!'
          : '— Hãy xây Nhà/Thành phố tại 1 trong 2 chấm vàng chân cầu tàu để mở khóa!'}
      </title>

      {renderPierBridge(harbor.v1.x, harbor.v1.y)}
      {renderPierBridge(harbor.v2.x, harbor.v2.y)}

      <g
        transform={`translate(${harbor.dockCenter.x}, ${harbor.dockCenter.y}) scale(${
          isVertexHovered ? 1.12 : 1
        })`}
      >
        {/* Vòng hào quang khi bạn đã chiếm được cảng này */}
        {isOwnedByMe && (
          <circle
            r="27.5"
            fill="#10B981"
            fillOpacity="0.2"
            stroke="#34D399"
            strokeWidth="2.4"
            strokeDasharray="4 2.5"
          />
        )}

        {/* Đế thuyền gỗ 3D nổi trên biển */}
        <circle cy="4" r="22.5" fill="#451A03" stroke="#1E0B02" strokeWidth="1.4" />

        {/* Mặt đồng hồ cảng viền đồng thau / ngọc lục bảo */}
        <circle
          r="22.5"
          fill={isGeneric ? '#FFFBEB' : '#0F172A'}
          stroke={isOwnedByMe ? '#34D399' : isGeneric ? '#F59E0B' : '#FCD34D'}
          strokeWidth={isOwnedByMe ? 3.4 : 2.6}
        />

        {/* Nếu là cảng chuyên biệt 2:1: Hiển thị trực tiếp tranh 3D của tài nguyên đó trong lòng huy hiệu! */}
        {resType && (
          <>
            <defs>
              <clipPath id={clipId}>
                <circle cx="0" cy="-3" r="14.5" />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              <image
                href={CARD_3D_IMAGE[resType]}
                x="-15"
                y="-18"
                width="30"
                height="30"
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
            <circle
              cx="0"
              cy="-3"
              r="14.5"
              fill="none"
              stroke="#FDE68A"
              strokeWidth="1.4"
            />
          </>
        )}

        {/* Nếu là cảng tổng hợp 3:1: Vẽ Thương Thuyền Cánh Buồm Đỏ-Vàng 3D sắc nét */}
        {isGeneric && (
          <g transform="translate(0, -4)">
            <path
              d="M-11,4 L11,4 L7.5,9.5 L-7.5,9.5 Z"
              fill="#78350F"
              stroke="#451A03"
              strokeWidth="1"
            />
            <line x1="0" y1="-12" x2="0" y2="4" stroke="#451A03" strokeWidth="1.8" />
            <path d="M0,-12 Q10,-6 8.5,2 L0,2 Z" fill="#F59E0B" />
            <path d="M-1,-10 Q-9,-5 -7.5,2 L-1,2 Z" fill="#EF4444" />
          </g>
        )}

        {/* Băng rôn tỷ lệ đổi bài 2:1 / 3:1 rõ mồn một ở chân cảng */}
        <rect
          x="-21"
          y="9"
          width="42"
          height="14.5"
          rx="7"
          fill={isOwnedByMe ? '#059669' : isGeneric ? '#92400E' : '#1E293B'}
          stroke={isOwnedByMe ? '#6EE7B7' : '#FCD34D'}
          strokeWidth="1.5"
        />
        <text
          x="0"
          y="16.8"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="8.8"
          fontWeight="900"
          fill="#FFFFFF"
        >
          {labelText}
        </text>
      </g>
    </g>
  );
};

/**
 * 5. QUÂN CƯỚP 3D (Có hiệu ứng nhảy vọt từ trên cao đập xuống vùng đất bị chọn!)
 */
export const RobberPiece3D: React.FC<{
  animateSlam: boolean;
}> = ({ animateSlam }) => {
  return (
    <g filter="url(#boardPieceShadow)">
      {animateSlam && (
        <>
          <circle
            cx="0"
            cy="8"
            r="16"
            fill="#EF4444"
            fillOpacity="0.32"
            stroke="#F97316"
            strokeWidth="3"
            style={{ animation: 'landingRipple 820ms ease-out forwards' }}
          />
          <circle
            cx="0"
            cy="8"
            r="10"
            fill="none"
            stroke="#FDE047"
            strokeWidth="2"
            style={{ animation: 'landingRipple 620ms 100ms ease-out forwards' }}
          />
        </>
      )}

      <g
        style={
          animateSlam
            ? { animation: 'robberSlamDown 760ms cubic-bezier(0.22, 1, 0.36, 1) both' }
            : undefined
        }
      >
        <title>Quân Cướp 3D đang phong tỏa ô địa hình này</title>
        {/* Đế đá đen viền vàng */}
        <ellipse cx="0" cy="14" rx="13" ry="5.5" fill="#020617" opacity="0.8" />
        <ellipse
          cx="0"
          cy="12"
          rx="11.5"
          ry="4.8"
          fill="#334155"
          stroke="#F59E0B"
          strokeWidth="1.6"
        />

        {/* Áo choàng đen 3D */}
        <path
          d="M-10,11.5 C-10,-1 -6,-8 0,-8 C6,-8 10,-1 10,11.5 Z"
          fill="#0F172A"
          stroke="#FBBF24"
          strokeWidth="1.8"
        />
        <path
          d="M-3,11 C-3,0 -1,-6 2,-7 L6,11 Z"
          fill="#334155"
          opacity="0.65"
        />

        {/* Mũ trùm đầu & Đôi mắt đỏ rực */}
        <circle cx="0" cy="-12.5" r="7" fill="#1E293B" stroke="#FBBF24" strokeWidth="1.8" />
        <circle cx="-2.4" cy="-12.8" r="1.4" fill="#EF4444" />
        <circle cx="2.4" cy="-12.8" r="1.4" fill="#EF4444" />
      </g>
    </g>
  );
};
