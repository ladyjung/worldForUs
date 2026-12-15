/**
 * Validator 오류 코드 (ENGINE_CONTRACT 4.3·4.4·5.1).
 * 계약서에 없는 코드를 추가하려면 계약서 수정이 먼저다.
 */
export const VALIDATION_ERROR_CODES = [
  'SCHEMA_INVALID',
  'UNKNOWN_ID',
  'TARGET_DEAD',
  'ACTOR_NOT_ACTIVE',
  'INVALID_VALUE',
  'DELTA_LIMIT',
  'PHASE_FORBIDDEN',
  'CARRY_LIMIT',
  'STACK_LIMIT',
  'INSUFFICIENT_QTY',
  'NOT_CONNECTED',
  'PATH_LOCKED',
  'SPOT_ALREADY_REVEALED',
  'SPOT_NOT_HERE',
  'SPOT_EXHAUSTED',
  'SPOT_HIDDEN',
  'ENCOUNTER_ACTIVE',
  'PARTICIPANTS_SPLIT',
  'INVALID_TRANSITION',
  'FORBIDDEN_BY_WORLD',
  'CHAIN_DEPTH',
] as const;
export type ValidationErrorCode = (typeof VALIDATION_ERROR_CODES)[number];

/** Effect 하나에 대한 검증 실패. 묶음 안의 위치(index)는 묶음 처리가 붙인다 */
export interface ValidationIssue {
  code: ValidationErrorCode;
  message: string;
}
