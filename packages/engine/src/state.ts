/**
 * CampaignState — 캠페인 상태 스냅샷 (엔진 입력·출력)
 *
 * docs/ENGINE_CONTRACT.md 2.3절의 확정본이다. 서버가 DB 에서 매번 읽어 만들고,
 * 엔진은 이것을 바꾸지 않고 새 스냅샷을 돌려준다(불변).
 *
 * phase 는 저장하지 않는다. phaseOf() 로 계산한다 (ENGINE_CONTRACT 2.2).
 */
import type {
  CharacterId,
  CharacterStatus,
  EncounterTemplateId,
  FlagKey,
  FlagValue,
  ItemId,
  LocationId,
  MeterKey,
  SpotId,
  StatKey,
} from './index';
import type { SlotId } from './world';

export interface ClockState {
  /** 1부터 */
  day: number;
  /** rules.clock.slots[].id */
  slot: SlotId;
}

export interface CharacterState {
  id: CharacterId;
  name: string;
  status: CharacterStatus;
  location: LocationId;
  stats: Record<StatKey, number>;
  meters: Record<MeterKey, number>;
  /** item → 수량 (1 이상). 0 이 되면 key 를 지운다 */
  inventory: Record<ItemId, number>;
}

export interface SpotState {
  location: LocationId;
  revealed: boolean;
  exhausted: boolean;
}

export interface EncounterState {
  id: string;
  template: EncounterTemplateId;
  location: LocationId;
  round: number;
  participants: CharacterId[];
}

export interface PendingActionRef {
  id: string;
  character: CharacterId;
}

export interface CampaignState {
  campaignId: string;
  worldId: string;
  worldVersion: string;
  clock: ClockState;
  characters: Record<CharacterId, CharacterState>;
  spots: Record<SpotId, SpotState>;
  flags: Record<FlagKey, FlagValue>;
  activeEncounter: EncounterState | null;
  pendingActions: PendingActionRef[];
}

export const PHASES = ['free', 'action', 'encounter'] as const;
export type Phase = (typeof PHASES)[number];

/** ENGINE_CONTRACT 2.2 — phase 는 파생 값이다 */
export function phaseOf(state: Pick<CampaignState, 'activeEncounter' | 'pendingActions'>): Phase {
  if (state.activeEncounter) return 'encounter';
  if (state.pendingActions.length > 0) return 'action';
  return 'free';
}
