export { worldA } from './world-a';
export { worldB } from './world-b';
export { makeState, type MakeStateCharacter, type MakeStateOptions } from './make-state';

import { worldA } from './world-a';
import { worldB } from './world-b';

/** 두 픽스처를 같은 테스트에 돌릴 때 쓴다: describe.each(FIXTURE_WORLDS) */
export const FIXTURE_WORLDS = [
  ['A', worldA],
  ['B', worldB],
] as const;
