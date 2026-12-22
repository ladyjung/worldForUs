/**
 * 값 검사 공통 규칙 (ENGINE_CONTRACT 4.3)
 *
 * - INVALID_VALUE: 정수가 아님, 0, 음수 qty 등
 * - DELTA_LIMIT: 변화량 상한 초과. source 가 llm / hook 일 때만 (4.5). system 은 면제
 */
import type { EffectType } from '../index';
import type { EffectSource } from './context';
import type { ValidationIssue } from './errors';

/** delta 처럼 0 이 아닌 정수여야 하는 값 */
export function checkNonZeroInt(type: EffectType, field: string, value: number): ValidationIssue | null {
  if (Number.isInteger(value) && value !== 0) return null;
  return { code: 'INVALID_VALUE', message: `${type}: '${field}'는 0이 아닌 정수여야 한다 (받은 값: ${value})` };
}

/** qty, steps 처럼 1 이상 정수여야 하는 값 */
export function checkPositiveInt(type: EffectType, field: string, value: number): ValidationIssue | null {
  if (Number.isInteger(value) && value >= 1) return null;
  return { code: 'INVALID_VALUE', message: `${type}: '${field}'는 1 이상 정수여야 한다 (받은 값: ${value})` };
}

/** |value| ≤ limit. system 출처는 검사하지 않는다 */
export function checkDeltaLimit(
  type: EffectType,
  field: string,
  value: number,
  limit: number,
  source: EffectSource,
): ValidationIssue | null {
  if (source === 'system' || Math.abs(value) <= limit) return null;
  return {
    code: 'DELTA_LIMIT',
    message: `${type}: '${field}' ${value}의 크기가 상한 ${limit}을 넘는다`,
  };
}
