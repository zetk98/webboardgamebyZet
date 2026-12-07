import { createClient } from '@supabase/supabase-js';
import type {
  BasicMatchState,
  BasicRulesConfig,
  CustomMapPreset,
  PlayerColor,
} from '@zet/shared';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://nityaiosgdnzhyeiieme.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_tZ0WWIv_xLAb7gnHFLVBfQ_5MNejiit';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_color: PlayerColor;
  role: 'player' | 'admin';
  matches_played: number;
  wins: number;
  created_at: string;
}

export interface DbMapRecord {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  edge_length_a: number;
  edge_length_b: number;
  victory_points: number;
  preset_data: CustomMapPreset;
  is_official: boolean;
  created_by: string | null;
  updated_at: string;
}

export interface DbRulesetRecord {
  id: string;
  edition: 'basic';
  title: string;
  victory_points_to_win: number;
  robber_hand_limit: number;
  allow_same_team_adjacent_settlement: boolean;
  rob_all_opponents_on_tile: boolean;
  max_roads_per_player: number;
  max_settlements_per_player: number;
  max_cities_per_player: number;
  turn_timer_seconds: number;
  rules_markdown: string;
  updated_at: string;
}

export interface DbRoomRecord {
  id: string;
  room_code: string;
  name: string;
  host_id: string;
  map_id: string | null;
  map_snapshot: CustomMapPreset;
  rules_snapshot: BasicRulesConfig;
  max_players: number;
  is_private: boolean;
  status: 'waiting' | 'playing' | 'finished' | 'closed';
  kicked_user_ids: string[];
  match_state: BasicMatchState | null;
  created_at: string;
  updated_at: string;
}

export interface DbRoomPlayerRecord {
  id: string;
  room_id: string;
  user_id: string | null;
  seat_index: number;
  display_name: string;
  player_color: PlayerColor;
  is_bot: boolean;
  is_ready: boolean;
  joined_at: string;
}

export function dbRulesetToConfig(row: DbRulesetRecord): BasicRulesConfig {
  return {
    edition: 'basic',
    title: row.title,
    victoryPointsToWin: row.victory_points_to_win,
    robberHandLimit: row.robber_hand_limit,
    allowSameTeamAdjacentSettlement: row.allow_same_team_adjacent_settlement,
    robAllOpponentsOnTile: row.rob_all_opponents_on_tile,
    maxRoadsPerPlayer: row.max_roads_per_player,
    maxSettlementsPerPlayer: row.max_settlements_per_player,
    maxCitiesPerPlayer: row.max_cities_per_player,
    turnTimerSeconds: row.turn_timer_seconds,
    rulesMarkdown: row.rules_markdown,
  };
}

export async function registerNewAccount(params: {
  email: string;
  password: string;
  username: string;
  displayName: string;
}): Promise<{ error: string | null }> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/register-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(params),
    });

    const json = await res.json();
    if (!res.ok) {
      return { error: json.error || 'Không thể đăng ký tài khoản.' };
    }

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: params.email.trim().toLowerCase(),
      password: params.password,
    });
    if (signInErr) {
      return { error: signInErr.message };
    }

    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Lỗi kết nối tới máy chủ xác thực.',
    };
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
