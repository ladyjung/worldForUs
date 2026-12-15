/**
 * 공통 대상 규칙 (ENGINE_CONTRACT 4.3)
 *
 * - target 이 캠페인에 없으면 UNKNOWN_ID
 * - target 이 사망 상태면 TARGET_DEAD
 * - set_status 는 TARGET_DEAD 검사를 받지 않는다. 사망에서 되돌리는 전이는 3.11 규칙이 판단한다
 *
 * 묶음 안에서 meter 가 0 이 되어도 파생 효과는 묶음이 끝난 뒤 처리하므로(ADR-0004),
 * 여기서 보는 status 는 묶음 시작 상태에 그 묶음의 명시적 set_status 만 반영된 가상 상태다.
 */
import type { Effect } from '../index';
import type { CampaignState } from '../state';
import type { ValidationIssue } from './errors';

export function checkTarget(state: CampaignState, effect: Effect): ValidationIssue | null {
  if (!('target' in effect)) return null;
  const { target } = effect;

  if (!Object.hasOwn(state.characters, target)) {
    return { code: 'UNKNOWN_ID', message: `${effect.type}: 존재하지 않는 캐릭터 '${target}'` };
  }
  if (effect.type === 'set_status') return null;
  if (state.characters[target]!.status === 'dead') {
    return { code: 'TARGET_DEAD', message: `${effect.type}: 사망한 캐릭터 '${target}'는 대상이 될 수 없다` };
  }
  return null;
}
