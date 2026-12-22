/**
 * modify_meter 검증과 적용 (ENGINE_CONTRACT 3.1)
 *
 * 검증 순서 (먼저 걸린 하나만 돌려준다):
 *   1. 대상: UNKNOWN_ID / TARGET_DEAD (checkTarget)
 *   2. meter 가 월드팩 정의와 대상 캐릭터 상태에 있음: UNKNOWN_ID
 *   3. delta 는 0 이 아닌 정수: INVALID_VALUE
 *   4. |delta| ≤ limits.max_meter_delta (llm / hook 만): DELTA_LIMIT
 *
 * 적용: 결과를 meter 의 [min, max] 로 clamp 한다. clamp 는 거부가 아니다.
 * 파생 효과(thresholds / on_zero / on_max)는 여기서 만들지 않는다. 묶음이 끝난 뒤
 * 묶음 처리가 시작 값과 끝 값을 비교해 만든다 (ADR-0004).
 */
import type { EffectOf } from '../index';
import type { CampaignState } from '../state';
import type { WorldPack } from '../world';
import type { AppliedModifyMeter } from './applied';
import type { ValidationContext } from './context';
import type { ValidationIssue } from './errors';
import { checkTarget } from './target';
import { checkDeltaLimit, checkNonZeroInt } from './values';

type ModifyMeter = EffectOf<'modify_meter'>;

export function validateModifyMeter(
  state: CampaignState,
  world: WorldPack,
  effect: ModifyMeter,
  ctx: ValidationContext,
): ValidationIssue | null {
  const targetIssue = checkTarget(state, effect);
  if (targetIssue) return targetIssue;

  const { target, meter, delta } = effect;
  if (!Object.hasOwn(world.rules.meters, meter)) {
    return { code: 'UNKNOWN_ID', message: `modify_meter: 정의되지 않은 meter '${meter}'` };
  }
  if (!Object.hasOwn(state.characters[target]!.meters, meter)) {
    return { code: 'UNKNOWN_ID', message: `modify_meter: 캐릭터 '${target}'에 meter '${meter}' 값이 없다` };
  }

  return (
    checkNonZeroInt('modify_meter', 'delta', delta) ??
    checkDeltaLimit('modify_meter', 'delta', delta, world.rules.limits.max_meter_delta, ctx.source)
  );
}

/** validateModifyMeter 를 통과한 Effect 만 넘긴다. 입력 상태는 바꾸지 않는다 */
export function applyModifyMeter(
  state: CampaignState,
  world: WorldPack,
  effect: ModifyMeter,
): { next: CampaignState; applied: AppliedModifyMeter } {
  const { target, meter, delta } = effect;
  const def = world.rules.meters[meter]!;
  const character = state.characters[target]!;
  const before = character.meters[meter]!;
  const after = Math.min(def.max, Math.max(def.min, before + delta));

  const next: CampaignState = {
    ...state,
    characters: {
      ...state.characters,
      [target]: { ...character, meters: { ...character.meters, [meter]: after } },
    },
  };
  return {
    next,
    applied: {
      type: 'modify_meter',
      target,
      meter,
      before,
      after,
      requested_delta: delta,
      actual_delta: after - before,
    },
  };
}
