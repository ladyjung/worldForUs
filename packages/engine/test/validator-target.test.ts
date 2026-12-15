import { describe, expect, it } from 'vitest';
import { checkTarget, type Effect } from '../src/index';
import { makeState, worldA, worldB } from './fixtures';

const dead = { overrides: { status: 'dead' as const } };
const down = { overrides: { status: 'incapacitated' as const } };

/** target 을 가진 Effect (set_status 제외) — 대상 검사를 받는다 */
const targeted = (target: string): Effect[] => [
  { type: 'modify_meter', target, meter: 'vigor', delta: -1 },
  { type: 'modify_stat', target, stat: 'might', delta: 1 },
  { type: 'add_item', target, item: 'rope', qty: 1 },
  { type: 'remove_item', target, item: 'rope', qty: 1 },
  { type: 'move', target, to: 'camp' },
];

describe('checkTarget — 공통 대상 규칙 (ENGINE_CONTRACT 4.3)', () => {
  const state = makeState(worldA, { characters: [{ id: 'c1' }, { id: 'c2', ...dead }, { id: 'c3', ...down }] });

  it.each(targeted('c1').map((e) => [e.type, e]))('%s: active 대상은 통과한다', (_t, e) => {
    expect(checkTarget(state, e)).toBeNull();
  });

  it.each(targeted('c3').map((e) => [e.type, e]))('%s: incapacitated 대상도 이 검사는 통과한다', (_t, e) => {
    expect(checkTarget(state, e)).toBeNull();
  });

  it.each(targeted('nobody').map((e) => [e.type, e]))('%s: 없는 대상은 UNKNOWN_ID', (_t, e) => {
    expect(checkTarget(state, e)?.code).toBe('UNKNOWN_ID');
  });

  it.each(targeted('c2').map((e) => [e.type, e]))('%s: 사망 대상은 TARGET_DEAD', (_t, e) => {
    expect(checkTarget(state, e)?.code).toBe('TARGET_DEAD');
  });

  it('set_status 는 사망 대상이어도 이 검사를 통과한다 (전이 규칙은 3.11)', () => {
    expect(checkTarget(state, { type: 'set_status', target: 'c2', status: 'active' })).toBeNull();
  });

  it('set_status 도 없는 대상은 UNKNOWN_ID', () => {
    expect(checkTarget(state, { type: 'set_status', target: 'nobody', status: 'dead' })?.code).toBe('UNKNOWN_ID');
  });

  it('target 이 없는 Effect 는 검사 대상이 아니다', () => {
    expect(checkTarget(state, { type: 'advance_clock', steps: 1 })).toBeNull();
    expect(checkTarget(state, { type: 'set_flag', flag: 'x', value: true })).toBeNull();
  });

  it('Object 프로토타입 이름은 캐릭터로 취급하지 않는다', () => {
    expect(checkTarget(state, { type: 'add_item', target: 'constructor', item: 'rope', qty: 1 })?.code).toBe('UNKNOWN_ID');
  });

  it('오류 메시지에 대상 id 가 들어간다', () => {
    expect(checkTarget(state, targeted('c2')[0]!)?.message).toContain('c2');
  });

  it('death.mode 와 상관없이 같다 (월드 B: revivable)', () => {
    const b = makeState(worldB, { characters: [{ id: 'c1', ...dead }] });
    expect(checkTarget(b, { type: 'move', target: 'c1', to: 'x' })?.code).toBe('TARGET_DEAD');
  });
});
