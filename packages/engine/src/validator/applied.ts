/**
 * 적용 결과 기록 (ENGINE_CONTRACT 4.1 AppliedEffect, DATA_MODEL state_logs.applied)
 *
 * state_logs.applied 에 그대로 저장되므로 DATA_MODEL 의 jsonb 모양(snake_case)을 따른다.
 * 롤백은 before 값으로 복원한다. Effect 종류가 늘 때마다 여기에 추가한다.
 */
import type { CharacterId, MeterKey } from '../index';

export interface AppliedModifyMeter {
  type: 'modify_meter';
  target: CharacterId;
  meter: MeterKey;
  before: number;
  after: number;
  /** Effect 가 요청한 delta */
  requested_delta: number;
  /** clamp 후 실제 변화량 (after - before). 0 일 수 있다 */
  actual_delta: number;
}

export type AppliedEffect = AppliedModifyMeter;
