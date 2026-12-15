/**
 * 스키마 검사 (ENGINE_CONTRACT 4.2-1)
 *
 * LLM·훅이 낸 값(unknown)이 Effect 모양인지 본다. 다음이면 SCHEMA_INVALID:
 *   - 객체가 아님, 알 수 없는 type
 *   - 필수 필드가 빠짐, 필드 타입이 다름 (status 는 CharacterStatus 값이어야 함)
 *   - 알 수 없는 추가 필드
 *
 * 값의 범위(정수인지, 0 인지, 상한 이하인지)는 보지 않는다. 그건 Effect별 검사가
 * INVALID_VALUE / DELTA_LIMIT 로 낸다. 여기서는 "모양"만 본다.
 */
import { CHARACTER_STATUSES, EFFECT_TYPES, type Effect, type EffectType } from '../index';
import type { ValidationIssue } from './errors';

export type FieldKind = 'string' | 'number' | 'string[]' | 'flag_value' | 'status';

/**
 * Effect 타입별 필수 필드. index.ts 의 인터페이스와 같아야 한다.
 * 모든 Effect 는 여기에 더해 type(필수)과 reason(선택, 문자열)을 가진다.
 */
export const EFFECT_FIELDS = {
  modify_meter: { target: 'string', meter: 'string', delta: 'number' },
  modify_stat: { target: 'string', stat: 'string', delta: 'number' },
  add_item: { target: 'string', item: 'string', qty: 'number' },
  remove_item: { target: 'string', item: 'string', qty: 'number' },
  move: { target: 'string', to: 'string' },
  reveal_spot: { spot: 'string' },
  exhaust_spot: { spot: 'string' },
  start_encounter: { template: 'string', participants: 'string[]' },
  set_flag: { flag: 'string', value: 'flag_value' },
  advance_clock: { steps: 'number' },
  set_status: { target: 'string', status: 'status' },
} as const satisfies Record<EffectType, Record<string, FieldKind>>;

const COMMON_FIELDS = new Set(['type', 'reason']);

function matches(kind: FieldKind, v: unknown): boolean {
  switch (kind) {
    case 'string':
      return typeof v === 'string';
    case 'number':
      return typeof v === 'number';
    case 'string[]':
      return Array.isArray(v) && v.every((x) => typeof x === 'string');
    case 'flag_value':
      return typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string';
    case 'status':
      return typeof v === 'string' && (CHARACTER_STATUSES as readonly string[]).includes(v);
  }
}

// index.ts 와 서로 import 하므로 모듈 최상위에서 index 의 값을 읽지 않는다 (호출 시점에 읽는다)
function kindLabel(kind: FieldKind): string {
  switch (kind) {
    case 'string':
      return '문자열';
    case 'number':
      return '숫자';
    case 'string[]':
      return '문자열 배열';
    case 'flag_value':
      return 'boolean | number | string';
    case 'status':
      return CHARACTER_STATUSES.join(' | ');
  }
}

export type SchemaResult = { ok: true; effect: Effect } | { ok: false; issue: ValidationIssue };

const fail = (message: string): SchemaResult => ({ ok: false, issue: { code: 'SCHEMA_INVALID', message } });

export function checkSchema(input: unknown): SchemaResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('Effect 는 객체여야 한다');
  }
  const obj = input as Record<string, unknown>;
  const type = obj.type;
  if (typeof type !== 'string' || !(EFFECT_TYPES as readonly string[]).includes(type)) {
    return fail(`알 수 없는 type '${String(type)}'. 가능한 값: ${EFFECT_TYPES.join(', ')}`);
  }
  const fields: Record<string, FieldKind> = EFFECT_FIELDS[type as EffectType];

  for (const [key, kind] of Object.entries(fields)) {
    if (!Object.hasOwn(obj, key)) return fail(`${type}: 필수 필드 '${key}'가 없다`);
    if (!matches(kind, obj[key])) return fail(`${type}: '${key}'는 ${kindLabel(kind)}여야 한다`);
  }
  if (Object.hasOwn(obj, 'reason') && typeof obj.reason !== 'string') {
    return fail(`${type}: 'reason'은 문자열이어야 한다`);
  }
  for (const key of Object.keys(obj)) {
    if (!COMMON_FIELDS.has(key) && !Object.hasOwn(fields, key)) {
      return fail(`${type}: 알 수 없는 필드 '${key}'`);
    }
  }
  return { ok: true, effect: obj as unknown as Effect };
}
