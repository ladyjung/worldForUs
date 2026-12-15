import { describe, expect, it } from 'vitest';
import {
  applyModifyMeter,
  validateModifyMeter,
  type CampaignState,
  type EffectOf,
  type ValidationContext,
} from '../src/index';
import { makeState, worldA, worldB } from './fixtures';

const llm: ValidationContext = { source: 'llm', actors: ['c1'] };
const hook: ValidationContext = { source: 'hook', actors: [] };
const system: ValidationContext = { source: 'system', actors: [] };

const mm = (delta: number, over: Partial<EffectOf<'modify_meter'>> = {}): EffectOf<'modify_meter'> => ({
  type: 'modify_meter',
  target: 'c1',
  meter: 'vigor',
  delta,
  ...over,
});

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
}

describe('validateModifyMeter (ENGINE_CONTRACT 3.1)', () => {
  const state = makeState(worldA, {
    characters: [{ id: 'c1' }, { id: 'c2', overrides: { status: 'dead' } }, { id: 'c3', overrides: { status: 'incapacitated' } }],
  });

  it('정상 Effect 는 통과한다', () => {
    expect(validateModifyMeter(state, worldA, mm(-2), llm)).toBeNull();
  });

  it('행동불능 대상도 통과한다 (회복 등)', () => {
    expect(validateModifyMeter(state, worldA, mm(2, { target: 'c3' }), llm)).toBeNull();
  });

  it('없는 대상 → UNKNOWN_ID', () => {
    expect(validateModifyMeter(state, worldA, mm(-1, { target: 'nobody' }), llm)?.code).toBe('UNKNOWN_ID');
  });

  it('사망 대상 → TARGET_DEAD', () => {
    expect(validateModifyMeter(state, worldA, mm(-1, { target: 'c2' }), llm)?.code).toBe('TARGET_DEAD');
  });

  it('정의에 없는 meter → UNKNOWN_ID (다른 월드의 meter 포함)', () => {
    expect(validateModifyMeter(state, worldA, mm(-1, { meter: 'resolve' }), llm)?.code).toBe('UNKNOWN_ID');
    expect(validateModifyMeter(state, worldA, mm(-1, { meter: 'toString' }), llm)?.code).toBe('UNKNOWN_ID');
  });

  it('meter 오류 메시지에 meter 이름이 들어간다', () => {
    expect(validateModifyMeter(state, worldA, mm(-1, { meter: 'resolve' }), llm)?.message).toContain('resolve');
  });

  it('캐릭터 상태에 그 meter 값이 없으면 UNKNOWN_ID (상태가 깨진 경우)', () => {
    const broken = makeState(worldA, { characters: [{ id: 'c1', overrides: { meters: { supplies: 8 } } }] });
    expect(validateModifyMeter(broken, worldA, mm(-1), llm)?.code).toBe('UNKNOWN_ID');
  });

  it.each([0, 1.5, -0.5])('delta %d → INVALID_VALUE', (d) => {
    expect(validateModifyMeter(state, worldA, mm(d), llm)?.code).toBe('INVALID_VALUE');
  });

  it('system 도 delta 0 은 INVALID_VALUE (상한만 면제)', () => {
    expect(validateModifyMeter(state, worldA, mm(0), system)?.code).toBe('INVALID_VALUE');
  });

  it.each([
    ['llm', llm],
    ['hook', hook],
  ] as const)('%s: 기본 상한 3 을 넘으면 DELTA_LIMIT', (_n, ctx) => {
    expect(validateModifyMeter(state, worldA, mm(-3), ctx)).toBeNull();
    expect(validateModifyMeter(state, worldA, mm(-4), ctx)?.code).toBe('DELTA_LIMIT');
    expect(validateModifyMeter(state, worldA, mm(4), ctx)?.code).toBe('DELTA_LIMIT');
  });

  it('system 은 상한에서 빠진다', () => {
    expect(validateModifyMeter(state, worldA, mm(-9), system)).toBeNull();
  });

  it('상한은 월드팩 limits 를 따른다 (월드 B: 10)', () => {
    const b = makeState(worldB);
    const e = mm(-10, { meter: 'renown' });
    expect(validateModifyMeter(b, worldB, e, llm)).toBeNull();
    expect(validateModifyMeter(b, worldB, { ...e, delta: -11 }, llm)?.code).toBe('DELTA_LIMIT');
  });

  it('검사 순서: 대상 → meter → 값 → 상한 (먼저 걸린 하나만 보고)', () => {
    expect(validateModifyMeter(state, worldA, mm(99, { target: 'c2', meter: 'nope' }), llm)?.code).toBe('TARGET_DEAD');
    expect(validateModifyMeter(state, worldA, mm(0.5, { meter: 'nope' }), llm)?.code).toBe('UNKNOWN_ID');
    expect(validateModifyMeter(state, worldA, mm(4.5), llm)?.code).toBe('INVALID_VALUE');
  });
});

describe('applyModifyMeter — 적용과 clamp', () => {
  const at = (value: number, world = worldA, meter = 'vigor'): CampaignState => {
    const s = makeState(world);
    s.characters.c1!.meters[meter] = value;
    return deepFreeze(s);
  };

  it('범위 안이면 delta 만큼 바뀐다', () => {
    const { next, applied } = applyModifyMeter(at(7), worldA, mm(-2));
    expect(next.characters.c1!.meters.vigor).toBe(5);
    expect(applied).toEqual({
      type: 'modify_meter',
      target: 'c1',
      meter: 'vigor',
      before: 7,
      after: 5,
      requested_delta: -2,
      actual_delta: -2,
    });
  });

  it('min 아래로는 clamp 된다 (거부가 아니다)', () => {
    const { next, applied } = applyModifyMeter(at(2), worldA, mm(-3));
    expect(next.characters.c1!.meters.vigor).toBe(0);
    expect(applied).toMatchObject({ before: 2, after: 0, requested_delta: -3, actual_delta: -2 });
  });

  it('max 위로는 clamp 된다', () => {
    const { next, applied } = applyModifyMeter(at(9), worldA, mm(3));
    expect(next.characters.c1!.meters.vigor).toBe(10);
    expect(applied).toMatchObject({ before: 9, after: 10, actual_delta: 1 });
  });

  it('이미 끝에 있으면 실제 변화량 0 으로 기록된다', () => {
    const { next, applied } = applyModifyMeter(at(10), worldA, mm(2));
    expect(next.characters.c1!.meters.vigor).toBe(10);
    expect(applied).toMatchObject({ before: 10, after: 10, actual_delta: 0 });
  });

  it('min 이 0 이 아닌 범위도 지킨다 (월드 B renown 0..100)', () => {
    const { next } = applyModifyMeter(at(95, worldB, 'renown'), worldB, mm(10, { meter: 'renown' }));
    expect(next.characters.c1!.meters.renown).toBe(100);
  });

  it('입력 상태를 바꾸지 않는다 (불변)', () => {
    const s = at(7);
    const { next } = applyModifyMeter(s, worldA, mm(-2));
    expect(s.characters.c1!.meters.vigor).toBe(7);
    expect(next).not.toBe(s);
  });

  it('다른 캐릭터·다른 meter 는 그대로고, 바뀌지 않은 부분은 공유한다', () => {
    const s = at(7);
    const { next } = applyModifyMeter(s, worldA, mm(-2));
    expect(next.characters.c1!.meters.supplies).toBe(s.characters.c1!.meters.supplies);
    expect(next.characters.c2).toBe(s.characters.c2);
    expect(next.spots).toBe(s.spots);
  });

  it('0 에 닿아도 파생 효과(on_zero)는 일으키지 않는다 — 묶음 처리의 몫 (ADR-0004)', () => {
    const { next } = applyModifyMeter(at(1), worldA, mm(-3));
    expect(next.characters.c1!.status).toBe('active');
  });
});
