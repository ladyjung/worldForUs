import { describe, expect, it } from 'vitest';
import { checkSchema, EFFECT_TYPES, EFFECT_FIELDS } from '../src/index';

/** 타입별로 스키마를 통과하는 최소 예시 */
const VALID: Record<(typeof EFFECT_TYPES)[number], Record<string, unknown>> = {
  modify_meter: { type: 'modify_meter', target: 'c1', meter: 'vigor', delta: -1 },
  modify_stat: { type: 'modify_stat', target: 'c1', stat: 'might', delta: 1 },
  add_item: { type: 'add_item', target: 'c1', item: 'rope', qty: 1 },
  remove_item: { type: 'remove_item', target: 'c1', item: 'rope', qty: 1 },
  move: { type: 'move', target: 'c1', to: 'ridge' },
  reveal_spot: { type: 'reveal_spot', spot: 'ridge_cache' },
  exhaust_spot: { type: 'exhaust_spot', spot: 'camp_crate' },
  start_encounter: { type: 'start_encounter', template: 'ridge_ambush', participants: ['c1', 'c2'] },
  set_flag: { type: 'set_flag', flag: 'gate_open', value: true },
  advance_clock: { type: 'advance_clock', steps: 1 },
  set_status: { type: 'set_status', target: 'c1', status: 'incapacitated' },
};

describe('checkSchema — 스키마 검사 (ENGINE_CONTRACT 4.2-1)', () => {
  it('11종 모두 필드 정의가 있다', () => {
    expect(Object.keys(EFFECT_FIELDS).sort()).toEqual([...EFFECT_TYPES].sort());
  });

  it.each(Object.entries(VALID))('%s: 올바른 Effect 는 통과한다', (_t, e) => {
    expect(checkSchema(e)).toEqual({ ok: true, effect: e });
  });

  it.each(Object.entries(VALID))('%s: reason(문자열)은 붙여도 된다', (_t, e) => {
    expect(checkSchema({ ...e, reason: '사유' }).ok).toBe(true);
  });

  it.each(Object.entries(VALID))('%s: reason 이 문자열이 아니면 SCHEMA_INVALID', (_t, e) => {
    const r = checkSchema({ ...e, reason: 3 });
    expect(r.ok === false && r.issue.code).toBe('SCHEMA_INVALID');
  });

  it.each(Object.entries(VALID))('%s: 알 수 없는 추가 필드는 SCHEMA_INVALID', (_t, e) => {
    const r = checkSchema({ ...e, source: 'system' });
    expect(r.ok === false && r.issue.code).toBe('SCHEMA_INVALID');
    expect(r.ok === false && r.issue.message).toContain('source');
  });

  // 필드를 하나씩 빼 본다
  const missing = Object.values(VALID).flatMap((e) =>
    Object.keys(e)
      .filter((k) => k !== 'type')
      .map((k) => [`${e.type}.${k}`, e, k] as const),
  );
  it.each(missing)('%s 가 빠지면 SCHEMA_INVALID', (_n, e, key) => {
    const { [key]: _drop, ...rest } = e;
    const r = checkSchema(rest);
    expect(r.ok === false && r.issue.code).toBe('SCHEMA_INVALID');
    expect(r.ok === false && r.issue.message).toContain(key);
  });

  it.each([
    ['문자열 자리에 숫자', { ...VALID.modify_meter, target: 1 }],
    ['숫자 자리에 문자열', { ...VALID.modify_meter, delta: '-1' }],
    ['숫자 자리에 null', { ...VALID.add_item, qty: null }],
    ['배열 자리에 문자열', { ...VALID.start_encounter, participants: 'c1' }],
    ['문자열 배열에 숫자', { ...VALID.start_encounter, participants: ['c1', 2] }],
    ['flag 값에 객체', { ...VALID.set_flag, value: { a: 1 } }],
    ['flag 값에 null', { ...VALID.set_flag, value: null }],
    ['status 에 없는 값', { ...VALID.set_status, status: 'asleep' }],
  ])('잘못된 타입: %s → SCHEMA_INVALID', (_n, e) => {
    const r = checkSchema(e);
    expect(r.ok === false && r.issue.code).toBe('SCHEMA_INVALID');
  });

  it.each([['숫자', { ...VALID.set_flag, value: 3 }], ['문자열', { ...VALID.set_flag, value: 'open' }]])(
    'flag 값은 %s 도 된다',
    (_n, e) => {
      expect(checkSchema(e).ok).toBe(true);
    },
  );

  it.each([
    ['알 수 없는 type', { type: 'heal_all', target: 'c1' }],
    ['type 없음', { target: 'c1', meter: 'vigor', delta: 1 }],
    ['type 이 문자열 아님', { type: 1 }],
    ['프로토타입 이름 type', { type: 'constructor' }],
    ['null', null],
    ['배열', [VALID.move]],
    ['문자열', 'modify_meter'],
  ])('%s → SCHEMA_INVALID', (_n, e) => {
    const r = checkSchema(e);
    expect(r.ok === false && r.issue.code).toBe('SCHEMA_INVALID');
  });

  it('값의 범위(정수, 0 등)는 보지 않는다 — INVALID_VALUE 는 Effect별 검사가 낸다', () => {
    expect(checkSchema({ ...VALID.modify_meter, delta: 0.5 }).ok).toBe(true);
    expect(checkSchema({ ...VALID.add_item, qty: -1 }).ok).toBe(true);
  });
});
