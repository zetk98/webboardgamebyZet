import React from 'react';
import { BookOpen, FileEdit, Sparkles } from 'lucide-react';
import { DEV_CARD_META, DevCardType } from '@zet/shared';

const DEV_CARD_ORDER: DevCardType[] = [
  'knight',
  'victory_point',
  'road_building',
  'year_of_plenty',
  'monopoly',
];

const VP_BUILDINGS_LIST = [
  '🏛️ Tòa Thị Chính (Town Hall)',
  '📚 Thư Viện (Library)',
  '🎓 Đại Học Catan (University)',
  '⛪ Nhà Thờ Lớn (Chapel)',
  '🎪 Quảng Trường Chợ (Market)',
];

const RULE_SECTIONS = [
  {
    title: '1. Bản Đồ & Số Lượng Quân Cờ (Bản Basic)',
    items: [
      'Đảo Lục Giác Đều cạnh 3 ô (3-4-5-4-3 = 19 ô tài nguyên, 54 Đỉnh giao điểm, 72 Cạnh đường) — hoặc bản đồ tùy chỉnh từ Kho Map Admin.',
      '19 tấm địa hình chuẩn gồm: 4 Rừng Gỗ, 4 Đồng Cừu, 4 Ruộng Lúa, 3 Đồi Gạch, 3 Núi Đá và 1 Sa Mạc (nơi Quân Cướp đứng đầu trận).',
      '9 Cảng biển ven đảo: 4 Cảng Tổng Hợp (3:1 ?) và 5 Cảng Chuyên Biệt (2:1 Gỗ, Gạch, Cừu, Lúa, Đá).',
      'Mỗi người chơi có kho tối đa: 15 Con Đường, 5 Khu Định Cư (Nhà), 4 Thành Phố (khi nâng cấp Nhà lên Thành Phố thì trả quân Nhà về lại kho).',
    ],
  },
  {
    title: '2. Đặt Nhà Khởi Đầu (Snake Draft 1 → 4 → 4 → 1)',
    items: [
      'Đi xuôi từ người đầu tới người cuối, sau đó đi ngược từ người cuối về người đầu.',
      'Mỗi lượt đặt miễn phí 1 Khu Định Cư + 1 Con Đường nối trực tiếp vào ngôi nhà đó.',
      'Ở Khu Định Cư thứ 2, người chơi nhận ngay 1 lá tài nguyên từ mỗi ô đất bao quanh đỉnh đó.',
    ],
  },
  {
    title: '3. Đổ Xúc Xắc & Hiệu Ứng Ô Nổi 3D',
    items: [
      'Mọi người chơi trên bàn đều nhìn thấy 2 viên xúc xắc 3D của người đang tung.',
      'Nếu tổng khác 7: Các ô đất mang số trùng kết quả (và không bị Quân Cướp chặn) sẽ nổi khối 3D lên trước, chia +1 lá cho mỗi Nhà và +2 lá cho mỗi Thành Phố tiếp giáp.',
    ],
  },
  {
    title: '4. Luật Xây Dựng Đường, Nhà & Thành Phố (Luật Khoảng Cách Riêng)',
    items: [
      'Đường (1 Gỗ + 1 Gạch): Phải nối tiếp vào Nhà/Thành phố hoặc Đường cũ của mình, không được bắc xuyên qua đỉnh đang có nhà đối thủ.',
      'Khu Định Cư / Nhà (1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa): Nối với Đường của mình. LUẬT KHOẢNG CÁCH CHỈ ÁP DỤNG VỚI NHÀ ĐỐI THỦ (cách nhà đối thủ tối thiểu 2 cạnh đường) — NHÀ CỦA CHÍNH MÌNH KHÔNG BỊ ÁP DỤNG LUẬT KHOẢNG CÁCH (được phép xây cách 1 cạnh đường)!',
      'Thành Phố (2 Lúa + 3 Đá): Nâng cấp thay thế trực tiếp 1 Khu Định Cư hiện có của bạn trên bản đồ (+2 VP).',
    ],
  },
  {
    title: '5. Luật Số 7 & Hiệu Ứng Bốc Bài Khi Cướp / Bị Cướp',
    items: [
      'Khi đổ ra Số 7: Bất kỳ ai cầm từ 7 lá bài trở lên (≥ 7 lá) phải tự chọn chia bỏ đi một nửa số bài (làm tròn xuống).',
      'Quân Cướp nhảy tới ô đất mới do người chơi chọn và phong tỏa ô đó.',
      'Khi bạn đi cướp: Xòe bộ bài úp 3D của toàn bộ đối thủ quanh ô đó để bạn tự tay bấm chọn 1 lá. Khi BẠN BỊ CƯỚP: Bộ bài của bạn hiện lên, tâm ngắm kẻ cướp lướt chọn 1 lá và lật 3D báo rõ bạn vừa mất tài nguyên gì!',
    ],
  },
  {
    title: '6. Luật Cảng Biển & Đua Điểm Chiến Thắng',
    items: [
      'Mặc định đổi Ngân hàng 4:1. Chỉ khi có Nhà/Thành phố tại đúng chấm mỏ neo chân cầu tàu mới mở khóa tỷ lệ 3:1 hoặc 2:1.',
      'Thẻ Phát Triển (1 Cừu + 1 Lúa + 1 Đá): Không được dùng thẻ vừa mua trong cùng lượt; tối đa 1 thẻ hành động/lượt (riêng thẻ +1 VP tự cộng điểm ẩn ngay).',
      'Con Đường Dài Nhất (≥ 5 đoạn liên tiếp: +2 VP) & Quân Đội Mạnh Nhất (≥ 3 Hiệp Sĩ: +2 VP). Chạm mốc VP mục tiêu (mặc định 10 VP) trong lượt của mình là Chiến Thắng!',
    ],
  },
];

import type { BasicRulesConfig } from '@zet/shared';

export const BasicRulesView: React.FC<{
  rulesConfig?: BasicRulesConfig;
  onBackToGame: () => void;
}> = ({ rulesConfig, onBackToGame }) => {
  return (
    <main className="mx-auto flex h-full w-full max-w-6xl flex-1 flex-col overflow-hidden p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-[#111D32] px-5 py-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black text-white">
              {rulesConfig?.title || 'Trang Luật Chính Thức & Danh Sách 25 Lá Phát Triển — Catan Basic'}
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-slate-300">
              <FileEdit className="h-3.5 w-3.5 text-emerald-400" />
              Đích thắng hiện tại: <strong className="text-amber-300">{rulesConfig?.victoryPointsToWin ?? 10} VP</strong> • Giới hạn Số 7: <strong className="text-red-300">&gt;{rulesConfig?.robberHandLimit ?? 7} lá</strong> • Khoảng cách nhà mình: <strong className="text-emerald-300">{rulesConfig?.allowSameTeamAdjacentSettlement !== false ? 'Không chặn' : 'Cách 2 cạnh'}</strong>
            </p>
          </div>
        </div>

        <button
          onClick={onBackToGame}
          className="cursor-pointer rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow hover:bg-amber-300"
        >
          Quay Lại →
        </button>
      </div>

      <div className="mt-3.5 flex-1 space-y-4 overflow-y-auto pr-1">
        {rulesConfig?.rulesMarkdown && (
          <section className="rounded-2xl border border-emerald-400/35 bg-[#0E1B31] p-4 shadow-lg">
            <div className="mb-1.5 text-xs font-black tracking-wide text-emerald-300 uppercase">
              📜 Bản Luật Đang Áp Dụng Từ Hệ Thống Database
            </div>
            <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-200">
              {rulesConfig.rulesMarkdown}
            </pre>
          </section>
        )}
        {/* PHẦN NỔI BẬT: DANH SÁCH CHI TIẾT 25 LÁ BÀI PHÁT TRIỂN (DEV CARDS) */}
        <section className="rounded-3xl border border-purple-400/45 bg-gradient-to-br from-[#161F38] via-[#111A2E] to-[#1A1230] p-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/25 pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-300" />
              <h2 className="text-sm font-black tracking-wide text-white uppercase">
                Bộ Bài Phát Triển Chuẩn (Tổng cộng 25 Lá • Giá mua: 1 Cừu + 1 Lúa + 1 Đá)
              </h2>
            </div>
            <span className="rounded-full border border-purple-400/40 bg-purple-950/70 px-3 py-0.5 text-[11px] font-extrabold text-purple-200">
              14 Hiệp Sĩ • 5 Điểm Chiến Thắng • 6 Thẻ Tiến Bộ
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {DEV_CARD_ORDER.map((type) => {
              const meta = DEV_CARD_META[type];
              return (
                <div
                  key={type}
                  style={{ borderColor: `${meta.themeHex}66` }}
                  className="flex flex-col justify-between rounded-2xl border bg-slate-950/75 p-3 shadow-lg"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{meta.badge}</span>
                      <span
                        style={{ backgroundColor: `${meta.themeHex}28`, color: meta.themeHex }}
                        className="rounded-lg border border-white/10 px-2 py-0.5 text-[11px] font-black"
                      >
                        ×{meta.basicCount} lá
                      </span>
                    </div>
                    <h3 className="mt-2 text-xs font-black text-white">{meta.title}</h3>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{meta.desc}</p>
                    {type === 'victory_point' && (
                      <div className="mt-2 space-y-0.5 rounded-xl bg-amber-500/10 p-2 text-[10px] font-semibold text-amber-200">
                        {VP_BUILDINGS_LIST.map((b) => (
                          <div key={b}>{b}</div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 border-t border-slate-800 pt-2 text-[10px] font-semibold text-slate-400">
                    ⏱️ {meta.timing}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6 MỤC LUẬT CHÍNH */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {RULE_SECTIONS.map((sec) => (
            <section
              key={sec.title}
              className="rounded-2xl border border-[#2A3F66] bg-[#111D32]/90 p-4 shadow-lg"
            >
              <h2 className="text-xs font-black tracking-wide text-amber-300 uppercase">
                {sec.title}
              </h2>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-200">
                {sec.items.map((it, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-emerald-400">•</span>
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
};
