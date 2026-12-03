import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchLeaderboard,
  fetchMyLeaderboardRank,
  sanitizeNickname,
  submitLeaderboardScore,
} from '../src/game/LeaderboardService';

describe('LeaderboardService (Normal & Nightmare)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sanitizes nicknames cleanly (2-16 chars, trimmed, default Raider)', () => {
    expect(sanitizeNickname('   ')).toBe('Raider');
    expect(sanitizeNickname('a')).toBe('Raider');
    expect(sanitizeNickname('  Hero   One  ')).toBe('Hero One');
    expect(sanitizeNickname('VeryLongNicknameBeyondLimit')).toBe('VeryLongNickname');
  });

  it('fetches Normal & Nightmare leaderboards using apikey header (no Bearer JWT) and handles offline safely', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          player_id: 'player-abc-1234',
          difficulty: 'nightmare',
          nickname: 'ApexOne',
          best_floor: 185,
          floors_cleared: 185,
          squad_chibi_ids: ['aether-monarch', 'chrono-maiden', 'void-asura'],
          combat_power: 42000,
          updated_at: '2026-12-02T00:00:00Z',
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchLeaderboard('nightmare', 25);
    expect(res.configured).toBe(true);
    expect(res.error).toBeNull();
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0]).toMatchObject({
      playerId: 'player-abc-1234',
      difficulty: 'nightmare',
      nickname: 'ApexOne',
      bestFloor: 185,
      combatPower: 42000,
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('difficulty=eq.nightmare');
    expect(String(url)).toContain('order=best_floor.desc,updated_at.asc');
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBeTruthy();
    expect(headers.Authorization).toBeUndefined();

    // Network failure degrades cleanly without throwing
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const offline = await fetchLeaderboard('normal', 10);
    expect(offline.entries).toEqual([]);
    expect(offline.error).toBeTruthy();
  });

  it('validates cleared floors before RPC submit and computes rank from content-range header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: (k: string) => (k.toLowerCase() === 'content-range' ? '0-0/14' : null) },
    });
    vi.stubGlobal('fetch', fetchMock);

    // Rejects B50F with 0 cleared floors locally (no RPC fired)
    const blocked = await submitLeaderboardScore({
      difficulty: 'normal',
      bestFloor: 50,
      floorsCleared: 0,
    });
    expect(blocked.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    // Rejects forged B120F with near-zero combat power locally
    const spoofBlocked = await submitLeaderboardScore({
      difficulty: 'normal',
      bestFloor: 120,
      floorsCleared: 120,
      combatPower: 10,
    });
    expect(spoofBlocked.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    const okSubmit = await submitLeaderboardScore({
      difficulty: 'normal',
      bestFloor: 50,
      floorsCleared: 50,
      squadChibiIds: ['solar-striker', 'frost-vanguard', 'azure-esper'],
      combatPower: 12000,
      nickname: 'Tester',
    });
    expect(okSubmit.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/rest/v1/rpc/submit_floor_score');

    const rank = await fetchMyLeaderboardRank('normal', 50);
    expect(rank).toBe(15);
  });
});
