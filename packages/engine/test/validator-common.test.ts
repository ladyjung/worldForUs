import { describe, expect, it } from 'vitest';
import { checkActors, checkDeltaLimit, checkNonZeroInt, checkPositiveInt } from '../src/index';
import { makeState, worldA } from './fixtures';

describe('checkNonZeroInt — 0이 아닌 정수 (INVALID_VALUE)', () => {
  it.each([1, -1, 3, -100])('%d 는 통과', (v) => {
    expect(checkNonZeroInt('modify_meter', 'delta', v)).toBeNull();
  });
  it.each([0, -0, 0.5, -1.5, Number.NaN, Number.POSITIVE_INFINITY])('%d 는 INVALID_VALUE', (v) => {
    const issue = checkNonZeroInt('modify_meter', 'delta', v);
    expect(issue?.code).toBe('INVALID_VALUE');
    expect(issue?.message).toContain('delta');
  });
});

describe('checkPositiveInt — 1 이상 정수 (INVALID_VALUE)', () => {
  it.each([1, 2, 99])('%d 는 통과', (v) => {
    expect(checkPositiveInt('add_item', 'qty', v)).toBeNull();
  });
  it.each([0, -1, 1.5, Number.NaN])('%d 는 INVALID_VALUE', (v) => {
    expect(checkPositiveInt('add_item', 'qty', v)?.code).toBe('INVALID_VALUE');
  });
});

describe('checkDeltaLimit — 변화량 상한 (ENGINE_CONTRACT 4.5)', () => {
  it.each(['llm', 'hook'] as const)('%s: |값| ≤ 상한이면 통과', (source) => {
    expect(checkDeltaLimit('modify_meter', 'delta', 3, 3, source)).toBeNull();
    expect(checkDeltaLimit('modify_meter', 'delta', -3, 3, source)).toBeNull();
  });
  it.each(['llm', 'hook'] as const)('%s: 상한을 넘으면 음수든 양수든 DELTA_LIMIT', (source) => {
    expect(checkDeltaLimit('modify_meter', 'delta', 4, 3, source)?.code).toBe('DELTA_LIMIT');
    expect(checkDeltaLimit('modify_meter', 'delta', -4, 3, source)?.code).toBe('DELTA_LIMIT');
  });
  it('system 은 상한에서 빠진다', () => {
    expect(checkDeltaLimit('modify_meter', 'delta', -50, 3, 'system')).toBeNull();
  });
  it('메시지에 값과 상한이 들어간다 (LLM 재시도용)', () => {
    const m = checkDeltaLimit('modify_meter', 'delta', -5, 3, 'llm')?.message ?? '';
    expect(m).toContain('-5');
    expect(m).toContain('3');
  });
});

describe('checkActors — 행동자 검사 (ACTOR_NOT_ACTIVE)', () => {
  const state = makeState(worldA, {
    characters: [
      { id: 'c1' },
      { id: 'c2', overrides: { status: 'incapacitated' } },
      { id: 'c3', overrides: { status: 'dead' } },
    ],
  });

  it('행동자가 모두 active 면 문제 없음', () => {
    expect(checkActors(state, ['c1'])).toEqual([]);
  });
  it('행동자가 없으면(system 일일 처리 등) 문제 없음', () => {
    expect(checkActors(state, [])).toEqual([]);
  });
  it('행동불능·사망 행동자는 각각 ACTOR_NOT_ACTIVE', () => {
    expect(checkActors(state, ['c1', 'c2', 'c3']).map((i) => i.code)).toEqual(['ACTOR_NOT_ACTIVE', 'ACTOR_NOT_ACTIVE']);
  });
  it('없는 행동자는 UNKNOWN_ID', () => {
    expect(checkActors(state, ['nobody', 'constructor']).map((i) => i.code)).toEqual(['UNKNOWN_ID', 'UNKNOWN_ID']);
  });
});
