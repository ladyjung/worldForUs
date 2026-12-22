/**
 * 행동자 검사 (ENGINE_CONTRACT 4.3)
 *
 * ctx.actors 의 캐릭터는 모두 active 여야 한다. 사망·행동불능이면 ACTOR_NOT_ACTIVE,
 * 없는 캐릭터면 UNKNOWN_ID. 문제가 여럿이면 actors 순서대로 모두 돌려준다.
 *
 * Effect 하나가 아니라 처리 전체에 대한 검사라서 묶음 안의 위치(index)가 없다.
 * 오류를 묶음 결과에 어떻게 싣는지는 묶음 처리가 정한다.
 */
import type { CharacterId } from '../index';
import type { CampaignState } from '../state';
import type { ValidationIssue } from './errors';

export function checkActors(state: CampaignState, actors: readonly CharacterId[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const id of actors) {
    if (!Object.hasOwn(state.characters, id)) {
      issues.push({ code: 'UNKNOWN_ID', message: `존재하지 않는 행동자 '${id}'` });
      continue;
    }
    const { status } = state.characters[id]!;
    if (status !== 'active') {
      issues.push({ code: 'ACTOR_NOT_ACTIVE', message: `행동자 '${id}'는 ${status} 상태라 행동할 수 없다` });
    }
  }
  return issues;
}
