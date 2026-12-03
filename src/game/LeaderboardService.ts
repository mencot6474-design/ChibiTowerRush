import type { TowerDifficulty } from './GameTypes';

export interface LeaderboardEntry {
  playerId: string;
  difficulty: TowerDifficulty;
  nickname: string;
  bestFloor: number;
  floorsCleared: number;
  squadChibiIds: string[];
  combatPower: number;
  updatedAt: string;
}

export interface LeaderboardSubmitPayload {
  difficulty: TowerDifficulty;
  bestFloor: number;
  floorsCleared?: number;
  squadChibiIds?: readonly string[];
  combatPower?: number;
  nickname?: string;
}

export interface LeaderboardFetchResult {
  entries: LeaderboardEntry[];
  configured: boolean;
  error: string | null;
}

const PLAYER_ID_STORAGE_KEY = 'chibi_tower_rush_lb_player_id_v1';
const NICKNAME_STORAGE_KEY = 'chibi_tower_rush_lb_nickname_v1';
const DEFAULT_REQUEST_TIMEOUT_MS = 4500;

function getSupabaseConfig(): { url: string; key: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const rawUrl = (env?.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const rawKey = (env?.VITE_SUPABASE_PUBLISHABLE_KEY ?? env?.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!rawUrl || !rawKey) return null;
  return { url: rawUrl, key: rawKey };
}

export function isLeaderboardConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'Raider';
}

function generateFallbackUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  return `${hex()}-${hex().slice(0, 4)}-4${hex().slice(0, 3)}-a${hex().slice(0, 3)}-${hex()}${hex().slice(0, 4)}`;
}

export function getOrCreateLeaderboardPlayerId(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'local-test-player-0001';
  }
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_STORAGE_KEY)?.trim();
    if (existing && existing.length >= 8 && existing.length <= 64) {
      return existing;
    }
    const created = generateFallbackUuid();
    window.localStorage.setItem(PLAYER_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateFallbackUuid();
  }
}

export function getStoredLeaderboardNickname(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'Raider';
  try {
    const stored = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
    if (stored) return sanitizeNickname(stored);
  } catch {
    // Ignore storage access failures in strict iframes
  }
  const pid = getOrCreateLeaderboardPlayerId();
  return `Raider-${pid.slice(0, 4).toUpperCase()}`;
}

export function saveStoredLeaderboardNickname(raw: string): string {
  const clean = sanitizeNickname(raw);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(NICKNAME_STORAGE_KEY, clean);
    } catch {
      // Ignore storage access failures
    }
  }
  return clean;
}

/**
 * PostgREST helper using Supabase opaque publishable `apikey` header (never passed as Bearer JWT).
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchLeaderboard(
  difficulty: TowerDifficulty,
  limit = 50,
): Promise<LeaderboardFetchResult> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { entries: [], configured: false, error: 'Supabase leaderboard not configured.' };
  }
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const endpoint =
    `${cfg.url}/rest/v1/leaderboard_scores` +
    `?difficulty=eq.${encodeURIComponent(difficulty)}` +
    `&select=player_id,difficulty,nickname,best_floor,floors_cleared,squad_chibi_ids,combat_power,updated_at` +
    `&order=best_floor.desc,updated_at.asc` +
    `&limit=${safeLimit}`;

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: {
        apikey: cfg.key,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      const msg = res.status === 404 || res.status === 400
        ? 'Leaderboard table not initialized yet (run SQL setup).'
        : `Server returned HTTP ${res.status}`;
      return { entries: [], configured: true, error: msg };
    }
    const rows = (await res.json()) as Array<{
      player_id: string;
      difficulty: TowerDifficulty;
      nickname: string;
      best_floor: number;
      floors_cleared: number;
      squad_chibi_ids?: string[] | null;
      combat_power?: number | null;
      updated_at: string;
    }>;
    return {
      configured: true,
      error: null,
      entries: Array.isArray(rows)
        ? rows.map((r) => ({
            playerId: String(r.player_id),
            difficulty: r.difficulty === 'nightmare' ? 'nightmare' : 'normal',
            nickname: sanitizeNickname(String(r.nickname ?? 'Raider')),
            bestFloor: Math.max(1, Math.floor(Number(r.best_floor) || 1)),
            floorsCleared: Math.max(0, Math.floor(Number(r.floors_cleared) || 0)),
            squadChibiIds: Array.isArray(r.squad_chibi_ids) ? r.squad_chibi_ids.slice(0, 3) : [],
            combatPower: Math.max(0, Math.floor(Number(r.combat_power) || 0)),
            updatedAt: String(r.updated_at ?? ''),
          }))
        : [],
    };
  } catch {
    return { entries: [], configured: true, error: 'Offline or leaderboard request timed out.' };
  }
}

export async function fetchMyLeaderboardRank(
  difficulty: TowerDifficulty,
  myBestFloor: number,
): Promise<number | null> {
  if (myBestFloor < 1) return null;
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const endpoint =
    `${cfg.url}/rest/v1/leaderboard_scores` +
    `?difficulty=eq.${encodeURIComponent(difficulty)}` +
    `&best_floor=gt.${Math.floor(myBestFloor)}` +
    `&select=player_id`;
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: {
        apikey: cfg.key,
        Prefer: 'count=exact',
        Range: '0-0',
      },
    });
    if (!res.ok) return null;
    const range = res.headers.get('content-range');
    if (!range) return null;
    const slashIdx = range.lastIndexOf('/');
    if (slashIdx === -1) return null;
    const higherCount = Number(range.slice(slashIdx + 1));
    return Number.isFinite(higherCount) ? higherCount + 1 : null;
  } catch {
    return null;
  }
}

export async function submitLeaderboardScore(
  payload: LeaderboardSubmitPayload,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, error: 'Supabase not configured' };

  const rawFloor = Math.floor(payload.bestFloor);
  if (!Number.isFinite(rawFloor) || rawFloor < 1) {
    return { ok: false, error: 'Floor must be >= 1' };
  }
  const floor = Math.min(2000, rawFloor);
  const clears = Math.max(0, Math.min(2000, Math.floor(payload.floorsCleared ?? 1)));
  if (floor > 1 && clears < 1) {
    return { ok: false, error: 'At least 1 cleared floor required' };
  }
  const combatPower = Math.max(0, Math.min(50_000_000, Math.floor(payload.combatPower ?? 0)));
  if (floor >= 50 && payload.combatPower !== undefined && combatPower < 100) {
    return { ok: false, error: 'Combat power below minimum threshold for floor' };
  }
  const squadChibiIds = (payload.squadChibiIds ?? [])
    .filter((id) => typeof id === 'string' && /^[a-z0-9-]{2,48}$/.test(id))
    .slice(0, 3);

  const playerId = getOrCreateLeaderboardPlayerId();
  const nickname = payload.nickname
    ? saveStoredLeaderboardNickname(payload.nickname)
    : getStoredLeaderboardNickname();

  try {
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/rpc/submit_floor_score`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        p_player_id: playerId,
        p_difficulty: payload.difficulty,
        p_nickname: nickname,
        p_best_floor: floor,
        p_floors_cleared: clears,
        p_squad_chibi_ids: squadChibiIds,
        p_combat_power: combatPower,
      }),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { message?: string; code?: string };
        if (errJson?.message) detail = `${detail}: ${errJson.message}`;
      } catch {
        // Ignore parse failures
      }
      return { ok: false, error: detail };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}
