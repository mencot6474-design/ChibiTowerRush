import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEY_BINDINGS,
  applyRadialDeadzone,
  cloneDefaultKeyBindings,
  formatKeyCodeLabel,
  rebindInputAction,
  swapAndRebindInputAction,
} from '../src/game/InputBindings';

describe('InputBindings (key rebind & radial deadzone)', () => {
  it('blocks reserved keys and same-context conflicts while allowing cross-context sharing', () => {
    const base = cloneDefaultKeyBindings();

    const reserved = rebindInputAction(base, 'basicAttack', 'Escape');
    expect(reserved.ok).toBe(false);
    expect(reserved.reason).toBe('reserved');

    const conflict = rebindInputAction(base, 'skill1', DEFAULT_KEY_BINDINGS.skill0);
    expect(conflict.ok).toBe(false);
    expect(conflict.reason).toBe('conflict');
    expect(conflict.conflictWith).toBe('skill0');

    // Combat switch1 and Path Picker room1 use disjoint contexts so sharing Digit1 is allowed
    const crossContext = rebindInputAction(base, 'room1', DEFAULT_KEY_BINDINGS.switch1);
    expect(crossContext.ok).toBe(true);
    expect(crossContext.bindings.room1).toBe(DEFAULT_KEY_BINDINGS.switch1);
  });

  it('swaps conflicting same-context bindings on swapAndRebindInputAction', () => {
    const base = cloneDefaultKeyBindings();
    const res = swapAndRebindInputAction(base, 'skill1', 'KeyQ');
    expect(res.ok).toBe(true);
    expect(res.swappedWith).toBe('skill0');
    expect(res.bindings.skill1).toBe('KeyQ');
    expect(res.bindings.skill0).toBe('KeyW');
  });

  it('formats KeyCode labels concisely for HUD keycaps', () => {
    expect(formatKeyCodeLabel('KeyQ')).toBe('Q');
    expect(formatKeyCodeLabel('Space')).toBe('SPACE');
    expect(formatKeyCodeLabel('Digit2')).toBe('2');
    expect(formatKeyCodeLabel('ArrowLeft')).toBe('LEFT');
  });

  it('applies radial deadzone cleanly without diagonal overflow', () => {
    expect(applyRadialDeadzone(0.12, -0.15, 0.25)).toEqual({ x: 0, y: 0 });
    const mid = applyRadialDeadzone(0.5, 0, 0.25);
    expect(mid.x).toBeGreaterThan(0.3);
    expect(mid.y).toBe(0);

    const diag = applyRadialDeadzone(1, 1, 0.25);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);
  });
});
