import React from 'react';
import { RESOURCE_META, ResourceType } from '@zet/shared';
import { CARD_3D_IMAGE } from './ResourceCard3D';

export type CardFlightKind =
  | 'board_to_hand'
  | 'hand_to_sky'
  | 'hand_to_opponent'
  | 'opponent_to_hand'
  | 'board_to_opponent';

export interface CardFlightItem {
  id: string;
  resource: ResourceType;
  kind: CardFlightKind;
  delayMs: number;
  spreadX: number;
  badgeText: string;
}

const ANIMATION_NAME_BY_KIND: Record<CardFlightKind, string> = {
  board_to_hand: 'cardFlyBoardToHand',
  hand_to_sky: 'cardFlyHandToSky',
  hand_to_opponent: 'cardFlyHandToOpponent',
  opponent_to_hand: 'cardFlyOpponentToHand',
  board_to_opponent: 'cardFlyBoardToOpponent',
};

export const CardFlightOverlay: React.FC<{ flights: CardFlightItem[] }> = ({ flights }) => {
  if (flights.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {flights.map((item) => {
        const isNegative =
          item.kind === 'hand_to_sky' || item.kind === 'hand_to_opponent';
        const animName = ANIMATION_NAME_BY_KIND[item.kind];

        return (
          <div
            key={item.id}
            style={
              {
                '--spread-x': `${item.spreadX}px`,
                animation: `${animName} 1050ms cubic-bezier(0.22, 1, 0.36, 1) ${item.delayMs}ms both`,
              } as React.CSSProperties
            }
            className="absolute top-1/2 left-1/2 -mt-12 -ml-8.5"
          >
            <div
              className={`relative flex h-24 w-17 flex-col justify-between overflow-hidden rounded-xl border-2 bg-slate-900 p-1 shadow-[0_12px_28px_rgba(0,0,0,0.85)] ${
                isNegative
                  ? 'border-red-400 shadow-[0_0_20px_rgba(239,68,68,0.65)]'
                  : 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.7)]'
              }`}
            >
              <div className="rounded bg-slate-950/85 py-0.5 text-center text-[8px] font-black text-amber-200 uppercase">
                {RESOURCE_META[item.resource].shortLabel}
              </div>
              <div className="my-0.5 flex-1 overflow-hidden rounded-lg border border-white/20">
                <img
                  src={CARD_3D_IMAGE[item.resource]}
                  alt={RESOURCE_META[item.resource].label}
                  className="h-full w-full object-cover"
                />
              </div>
              <div
                className={`rounded py-0.5 text-center text-[8px] font-black ${
                  isNegative
                    ? 'bg-red-500 text-white'
                    : 'bg-emerald-400 text-slate-950'
                }`}
              >
                {item.badgeText}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
