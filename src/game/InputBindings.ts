export type CombatInputAction =
  | 'skill0'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'basicAttack'
  | 'endTurn'
  | 'switch1'
  | 'switch2'
  | 'switch3'
  | 'room1'
  | 'room2'
  | 'room3';

export type KeyBindingsMap = Record<CombatInputAction, string>;

export type InputDeviceKind = 'pointer' | 'keyboard' | 'gamepad';

export const KEYBIND_STORAGE_KEY = 'chibi_tower_rush_keybinds_v1';

export const DEFAULT_KEY_BINDINGS: KeyBindingsMap = {
  skill0: 'KeyQ',
  skill1: 'KeyW',
  skill2: 'KeyA',
  skill3: 'KeyS',
  basicAttack: 'Space',
  endTurn: 'KeyE',
  switch1: 'Digit1',
  switch2: 'Digit2',
  switch3: 'Digit3',
  room1: 'Digit1',
  room2: 'Digit2',
  room3: 'Digit3',
};

const COMBAT_ACTIONS: ReadonlySet<CombatInputAction> = new Set([
  'skill0',
  'skill1',
  'skill2',
  'skill3',
  'basicAttack',
  'endTurn',
  'switch1',
  'switch2',
  'switch3',
]);

const PICKER_ACTIONS: ReadonlySet<CombatInputAction> = new Set(['room1', 'room2', 'room3']);

const RESERVED_KEY_CODES: ReadonlySet<string> = new Set([
  'Escape',
  'Tab',
  'CapsLock',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
]);

export const KEYBIND_DISPLAY_ORDER: ReadonlyArray<{
  action: CombatInputAction;
  labelEn: string;
  labelId: string;
}> = [
  { action: 'skill0', labelEn: 'Skill Slot 1', labelId: 'Slot Skill 1' },
  { action: 'skill1', labelEn: 'Skill Slot 2', labelId: 'Slot Skill 2' },
  { action: 'skill2', labelEn: 'Skill Slot 3', labelId: 'Slot Skill 3' },
  { action: 'skill3', labelEn: 'Skill Slot 4', labelId: 'Slot Skill 4' },
  { action: 'basicAttack', labelEn: 'Basic Strike', labelId: 'Serangan Dasar' },
  { action: 'endTurn', labelEn: 'End Turn', labelId: 'Akhiri Giliran' },
  { action: 'switch1', labelEn: 'Tag Unit 1', labelId: 'Tukar Unit 1' },
  { action: 'switch2', labelEn: 'Tag Unit 2', labelId: 'Tukar Unit 2' },
  { action: 'switch3', labelEn: 'Tag Unit 3', labelId: 'Tukar Unit 3' },
  { action: 'room1', labelEn: 'Path Gate 1', labelId: 'Gerbang Jalur 1' },
  { action: 'room2', labelEn: 'Path Gate 2', labelId: 'Gerbang Jalur 2' },
  { action: 'room3', labelEn: 'Path Gate 3', labelId: 'Gerbang Jalur 3' },
];

export function cloneDefaultKeyBindings(): KeyBindingsMap {
  return { ...DEFAULT_KEY_BINDINGS };
}

export function isBindableKeyCode(code: string): boolean {
  return Boolean(code) && !RESERVED_KEY_CODES.has(code);
}

function shareSameContext(a: CombatInputAction, b: CombatInputAction): boolean {
  if (COMBAT_ACTIONS.has(a) && COMBAT_ACTIONS.has(b)) return true;
  if (PICKER_ACTIONS.has(a) && PICKER_ACTIONS.has(b)) return true;
  return false;
}

export function findBindingConflict(
  bindings: KeyBindingsMap,
  action: CombatInputAction,
  code: string,
): CombatInputAction | null {
  for (const key of Object.keys(bindings) as CombatInputAction[]) {
    if (key === action) continue;
    if (!shareSameContext(action, key)) continue;
    if (bindings[key] === code) return key;
  }
  return null;
}

export function rebindInputAction(
  bindings: KeyBindingsMap,
  action: CombatInputAction,
  code: string,
): { ok: boolean; bindings: KeyBindingsMap; conflictWith?: CombatInputAction; reason?: 'reserved' | 'conflict' } {
  if (!isBindableKeyCode(code)) {
    return { ok: false, bindings, reason: 'reserved' };
  }
  const conflict = findBindingConflict(bindings, action, code);
  if (conflict) {
    return { ok: false, bindings, conflictWith: conflict, reason: 'conflict' };
  }
  return {
    ok: true,
    bindings: { ...bindings, [action]: code },
  };
}

export function swapAndRebindInputAction(
  bindings: KeyBindingsMap,
  action: CombatInputAction,
  code: string,
): { ok: boolean; bindings: KeyBindingsMap; swappedWith?: CombatInputAction } {
  if (!isBindableKeyCode(code)) {
    return { ok: false, bindings };
  }
  const conflict = findBindingConflict(bindings, action, code);
  if (!conflict) {
    return { ok: true, bindings: { ...bindings, [action]: code } };
  }
  return {
    ok: true,
    swappedWith: conflict,
    bindings: {
      ...bindings,
      [conflict]: bindings[action],
      [action]: code,
    },
  };
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code === 'Space') return 'SPACE';
  if (code === 'Enter') return 'ENTER';
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM${code.slice(6)}`;
  if (code.startsWith('Arrow')) return code.slice(5).toUpperCase();
  return code.toUpperCase().slice(0, 6);
}

export function sanitizeKeyBindings(raw: unknown): KeyBindingsMap {
  const next = cloneDefaultKeyBindings();
  if (!raw || typeof raw !== 'object') return next;
  const obj = raw as Record<string, unknown>;
  for (const action of Object.keys(DEFAULT_KEY_BINDINGS) as CombatInputAction[]) {
    const val = obj[action];
    if (typeof val === 'string' && isBindableKeyCode(val)) {
      const res = rebindInputAction(next, action, val);
      if (res.ok) {
        next[action] = val;
      }
    }
  }
  return next;
}

export function loadKeyBindings(): KeyBindingsMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneDefaultKeyBindings();
    }
    const raw = window.localStorage.getItem(KEYBIND_STORAGE_KEY);
    if (!raw) return cloneDefaultKeyBindings();
    return sanitizeKeyBindings(JSON.parse(raw));
  } catch {
    return cloneDefaultKeyBindings();
  }
}

export function saveKeyBindings(bindings: KeyBindingsMap): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(KEYBIND_STORAGE_KEY, JSON.stringify(bindings));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Radial stick deadzone (input-systems skill): rescales magnitude from 0 at `dead` to 1 at edge,
 * preventing per-axis square deadzone clipping and stick drift.
 */
export function applyRadialDeadzone(
  x: number,
  y: number,
  dead = 0.25,
  curve = 1.0,
): { x: number; y: number } {
  if (!(dead >= 0 && dead < 1 && curve > 0)) {
    return { x: 0, y: 0 };
  }
  const mag = Math.hypot(x, y);
  if (mag <= dead || mag <= 0) {
    return { x: 0, y: 0 };
  }
  const scaled = Math.min((mag - dead) / (1 - dead), 1);
  const shaped = Math.pow(scaled, curve);
  return {
    x: (x / mag) * shaped,
    y: (y / mag) * shaped,
  };
}
