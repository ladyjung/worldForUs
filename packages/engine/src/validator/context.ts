/**
 * 검증 맥락 (ENGINE_CONTRACT 4.1)
 *
 * 출처는 Effect 안에 넣지 않고 서버가 정해서 넘긴다. LLM 이 출처를 사칭하지 못하게 하기 위해서다.
 */
import type { CharacterId } from '../index';

export const EFFECT_SOURCES = ['llm', 'hook', 'system'] as const;
export type EffectSource = (typeof EFFECT_SOURCES)[number];

export interface ValidationContext {
  source: EffectSource;
  /** 이번 처리를 일으킨 캐릭터들 (spot/위치 검사에 사용). system 처리는 비어 있을 수 있다 */
  actors: CharacterId[];
}
