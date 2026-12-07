import React, { useEffect, useMemo, useState } from 'react';
import {
  ALL_RESOURCES,
  CatanPlayer,
  PLAYER_COLOR_HEX,
  RESOURCE_META,
  ResourceType,
} from '@zet/shared';
import { CARD_3D_IMAGE } from './ResourceCard3D';

interface RobberStealOverlayProps {
  mode: 'human_stealing' | 'opponent_stealing';
  thief: CatanPlayer;
  victim: CatanPlayer;
  isVictimViewingSelf: boolean;
  remainingVictimsCount: number;
  shouldAutoDispatchBotSteal?: boolean;
  onCompleteSteal: (stolenResource: ResourceType) => void;
}

/**
 * Sân Khấu Bốc Bài Khi Cướp & Khi Bị Cướp 3D:
 * 1. Khi BẠN đi cướp (`human_stealing`): Xòe bộ bài úp 3D của đối phương -> Bạn tự tay bấm chọn 1 lá -> Lật 3D khoe chiến lợi phẩm!
 * 2. Khi BẠN BỊ CƯỚP (hoặc đối thủ đi cướp - `opponent_stealing`):
 *    - Bộ bài của nạn nhân hiện ra xòe trên bàn
 *    - Tâm ngắm đỏ của Kẻ Cướp lướt dò qua từng lá bài đầy kịch tính -> Chộp nhấc bổng 1 lá bài lên!
 *    - Nếu bạn là nạn nhân: Lá bài xoay lật 3D báo rõ bạn vừa bị cướp mất tài nguyên gì!
 */
export const RobberStealOverlay: React.FC<RobberStealOverlayProps> = ({
  mode,
  thief,
  victim,
  isVictimViewingSelf,
  remainingVictimsCount,
  shouldAutoDispatchBotSteal = true,
  onCompleteSteal,
}) => {
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [scanningIndex, setScanningIndex] = useState<number | null>(null);
  const onCompleteRef = React.useRef(onCompleteSteal);
  onCompleteRef.current = onCompleteSteal;

  const shuffledDeck = useMemo<ResourceType[]>(() => {
    const cards: ResourceType[] = [];
    for (const r of ALL_RESOURCES) {
      for (let i = 0; i < victim.resources[r]; i++) {
        cards.push(r);
      }
    }
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }, [victim.id, victim.resources]);

  useEffect(() => {
    setPickedIndex(null);
    setScanningIndex(null);

    if (mode !== 'opponent_stealing' || shuffledDeck.length === 0) return;

    const finalTargetIdx = Math.floor(Math.random() * shuffledDeck.length);
    const hop1 = 0;
    const hop2 = Math.min(shuffledDeck.length - 1, Math.floor(shuffledDeck.length / 2));

    const t1 = setTimeout(() => setScanningIndex(hop1), 320);
    const t2 = setTimeout(() => setScanningIndex(hop2), 680);
    const t3 = setTimeout(() => {
      setScanningIndex(finalTargetIdx);
      setPickedIndex(finalTargetIdx);
    }, 1080);

    const tDone = setTimeout(() => {
      if (shouldAutoDispatchBotSteal) {
        onCompleteRef.current(shuffledDeck[finalTargetIdx]!);
      }
    }, 2450);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tDone);
    };
  }, [mode, victim.id, shuffledDeck, shouldAutoDispatchBotSteal]);

  const handleManualPick = (idx: number) => {
    if (mode !== 'human_stealing' || pickedIndex !== null) return;
    const chosenRes = shuffledDeck[idx];
    if (!chosenRes) return;
    setPickedIndex(idx);

    setTimeout(() => {
      onCompleteRef.current(chosenRes);
    }, 1250);
  };

  const chosenRes = pickedIndex !== null ? shuffledDeck[pickedIndex] : null;
  const shouldRevealFace =
    pickedIndex !== null && (mode === 'human_stealing' || isVictimViewingSelf);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/84 p-4 backdrop-blur-md">
      <div className="mb-6 max-w-xl text-center">
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-black tracking-wider uppercase ${
            isVictimViewingSelf
              ? 'animate-pulse border-red-400 bg-red-950/90 text-red-200'
              : 'border-amber-400/60 bg-slate-900/90 text-amber-300'
          }`}
        >
          {mode === 'human_stealing'
            ? `🦹 Bạn Đang Cướp Bài Đối Thủ ${
                remainingVictimsCount > 1 ? `(Còn ${remainingVictimsCount} người quanh ô)` : ''
              }`
            : isVictimViewingSelf
              ? `🚨 BÁO ĐỘNG: BỘ BÀI CỦA BẠN ĐANG BỊ BỐC CƯỚP!`
              : `🦹 Diễn Biến Cướp Bài Trên Bàn`}
        </div>

        <h2 className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xl font-black text-white sm:text-2xl">
          <span
            className="rounded-xl border border-white/25 px-2.5 py-0.5 text-base"
            style={{
              backgroundColor: PLAYER_COLOR_HEX[thief.color],
              color: thief.color === 'white' ? '#0F172A' : '#FFFFFF',
            }}
          >
            {thief.username}
          </span>
          <span className="text-slate-300">rút 1 lá từ bộ bài của</span>
          <span
            className="rounded-xl border border-white/25 px-2.5 py-0.5 text-base"
            style={{
              backgroundColor: PLAYER_COLOR_HEX[victim.color],
              color: victim.color === 'white' ? '#0F172A' : '#FFFFFF',
            }}
          >
            {victim.username}
          </span>
        </h2>

        <p className="mt-2 text-xs font-semibold text-slate-300">
          {chosenRes ? (
            mode === 'human_stealing' ? (
              <span className="text-sm font-extrabold text-emerald-300">
                🎉 Bạn đã bốc cướp được 1 lá {RESOURCE_META[chosenRes].label}!
              </span>
            ) : isVictimViewingSelf ? (
              <span className="text-sm font-extrabold text-red-400">
                💔 Ôi không! {thief.username} vừa bốc mất 1 lá {RESOURCE_META[chosenRes].label} của bạn!
              </span>
            ) : (
              <span className="text-amber-300">
                🕵️ {thief.username} đã rút đi 1 lá bài bí mật từ {victim.username}!
              </span>
            )
          ) : mode === 'human_stealing' ? (
            `Bộ bài của ${victim.username} có ${shuffledDeck.length} lá đang xòe úp — hãy bấm chọn 1 lá bất kỳ!`
          ) : (
            `Kẻ cướp đang lướt chọn ngẫu nhiên 1 lá trong ${shuffledDeck.length} lá bài...`
          )}
        </p>
      </div>

      {/* Bộ bài 3D xòe cánh quạt */}
      <div className="flex max-w-4xl flex-wrap items-center justify-center gap-3 px-4 py-6">
        {shuffledDeck.map((res, idx) => {
          const isPicked = pickedIndex === idx;
          const isScanning = scanningIndex === idx && pickedIndex === null;
          const isOtherDimmed = pickedIndex !== null && !isPicked;
          const mid = (shuffledDeck.length - 1) / 2;
          const fanDeg = shuffledDeck.length <= 9 ? (idx - mid) * 4.5 : 0;

          return (
            <div
              key={`${victim.id}_steal_${idx}`}
              onClick={() => handleManualPick(idx)}
              style={{
                perspective: '900px',
                transform: isPicked
                  ? 'translateY(-28px) scale(1.24) rotate(0deg)'
                  : isScanning
                    ? 'translateY(-16px) scale(1.1) rotate(0deg)'
                    : `rotate(${fanDeg}deg)`,
                zIndex: isPicked ? 45 : isScanning ? 35 : 10 + idx,
              }}
              className={`relative transition-all duration-300 ${
                mode === 'human_stealing' ? 'cursor-pointer hover:-translate-y-4 hover:scale-110' : ''
              } ${isOtherDimmed ? 'pointer-events-none scale-90 opacity-30' : ''}`}
            >
              {/* Vòng nhắm đỏ khi Kẻ Cướp đang lướt chọn bài trên tay bạn */}
              {(isScanning || (isPicked && mode === 'opponent_stealing')) && (
                <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black whitespace-nowrap text-white shadow-lg">
                  {isPicked ? '🦹 CHỘP LÁ NÀY!' : '🎯 Đang dò...'}
                </div>
              )}

              <div
                style={{
                  transformStyle: 'preserve-3d',
                  transform:
                    isPicked && shouldRevealFace ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="relative h-36 w-25"
              >
                {/* MẶT LƯNG BÀI 3D (ÚP) */}
                <div
                  style={{ backfaceVisibility: 'hidden' }}
                  className={`absolute inset-0 flex flex-col items-center justify-between rounded-2xl border-2 p-2.5 shadow-[0_12px_25px_rgba(0,0,0,0.8)] ${
                    isScanning || isPicked
                      ? 'border-red-400 bg-gradient-to-br from-red-950 via-[#19102E] to-slate-950 shadow-[0_0_25px_rgba(239,68,68,0.65)]'
                      : 'border-amber-400/80 bg-gradient-to-br from-[#1E3A8A] via-[#0F172A] to-[#311042]'
                  }`}
                >
                  <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-amber-300/35 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.22),transparent_70%)]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400/75 bg-slate-950/80 text-xl shadow-inner">
                      🧭
                    </div>
                    <span className="mt-2 text-[9px] font-black tracking-widest text-amber-300 uppercase">
                      CATAN
                    </span>
                  </div>
                </div>

                {/* MẶT TRƯỚC LÁ BÀI 3D KHI LẬT NGỬA */}
                <div
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                  }}
                  className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border-2 bg-slate-900 p-1.5 ${
                    isVictimViewingSelf && mode === 'opponent_stealing'
                      ? 'border-red-400 shadow-[0_0_32px_rgba(239,68,68,0.75)]'
                      : 'border-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.65)]'
                  }`}
                >
                  <div className="rounded-lg bg-slate-950/80 py-0.5 text-center text-[10px] font-black text-amber-300 uppercase">
                    {RESOURCE_META[res].shortLabel}
                  </div>
                  <div className="my-1 flex-1 overflow-hidden rounded-xl border border-white/25">
                    <img
                      src={CARD_3D_IMAGE[res]}
                      alt={RESOURCE_META[res].label}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div
                    className={`rounded-lg py-0.5 text-center text-[9.5px] font-black ${
                      isVictimViewingSelf && mode === 'opponent_stealing'
                        ? 'bg-red-500 text-white'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {isVictimViewingSelf && mode === 'opponent_stealing'
                      ? '−1 BỊ CƯỚP!'
                      : '+1 CƯỚP ĐƯỢC!'}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
