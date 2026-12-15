/**
 * @worldforus/engine — Effect 타입 정의
 *
 * 이 파일은 docs/ENGINE_CONTRACT.md 의 "Effect 어휘" 절과 1:1로 일치해야 한다.
 * - Effect 타입을 추가/변경하려면 ENGINE_CONTRACT.md 수정과 ADR 작성이 먼저다.
 * - test/contract.test.ts 가 이 파일과 계약서의 Effect 목록이 같은지 검사한다.
 * - 이 패키지에는 세계관 고유 용어(특정 stat/meter/item 이름)를 쓰지 않는다.
 *   모든 key 문자열은 월드팩이 정의한다.
 */

// ---------------------------------------------------------------------------
// 식별자 (모두 월드팩/DB가 정의하는 문자열. 엔진은 의미를 모른다)
// ---------------------------------------------------------------------------

/** 캠페인 안의 캐릭터 id (DB characters.id) */
export type CharacterId = string;
/** 월드팩 rules.yaml meters[].id */
export type MeterKey = string;
/** 월드팩 rules.yaml stats[].id */
export type StatKey = string;
/** 월드팩 items.yaml items[].id */
export type ItemId = string;
/** 월드팩 locations.yaml locations[].id */
export type LocationId = string;
/** 월드팩 locations.yaml locations[].spots[].id (월드팩 전체에서 유일) */
export type SpotId = string;
/** 월드팩 enemies.yaml encounters[].id */
export type EncounterTemplateId = string;
/** 스토리 진행 플래그 이름 (월드팩 또는 LLM 제안. 형식: [a-z0-9_.]+) */
export type FlagKey = string;
export type FlagValue = boolean | number | string;

// ---------------------------------------------------------------------------
// 캐릭터 생명주기 상태 (엔진 고정. 세계관별 상태이상은 이 어휘에 포함하지 않는다)
// ---------------------------------------------------------------------------

export const CHARACTER_STATUSES = ['active', 'incapacitated', 'dead'] as const;
export type CharacterStatus = (typeof CHARACTER_STATUSES)[number];

// ---------------------------------------------------------------------------
// Effect 어휘 — LLM과 훅이 쓸 수 있는 유일한 상태 변경 수단
// ---------------------------------------------------------------------------

export const EFFECT_TYPES = [
  'modify_meter',
  'modify_stat',
  'add_item',
  'remove_item',
  'move',
  'reveal_spot',
  'exhaust_spot',
  'start_encounter',
  'set_flag',
  'advance_clock',
  'set_status',
] as const;
export type EffectType = (typeof EFFECT_TYPES)[number];

interface EffectBase<T extends EffectType> {
  type: T;
  /**
   * 사람이 읽는 변경 사유. state_logs 에 기록만 하고 절대 파싱하지 않는다.
   * 출처(llm/hook/system)는 Effect가 아니라 서버가 state_logs.source 에 기록한다.
   */
  reason?: string;
}

/** 캐릭터 meter 를 delta 만큼 증감. 결과는 [min, max] 로 clamp */
export interface ModifyMeterEffect extends EffectBase<'modify_meter'> {
  target: CharacterId;
  meter: MeterKey;
  /** 0이 아닌 정수. |delta| ≤ rules.limits.max_meter_delta */
  delta: number;
}

/** 캐릭터 stat 을 delta 만큼 증감. 결과는 stat 범위로 clamp */
export interface ModifyStatEffect extends EffectBase<'modify_stat'> {
  target: CharacterId;
  stat: StatKey;
  /** 0이 아닌 정수. |delta| ≤ rules.limits.max_stat_delta */
  delta: number;
}

/** 아이템 획득 */
export interface AddItemEffect extends EffectBase<'add_item'> {
  target: CharacterId;
  item: ItemId;
  /** 1 이상 정수. qty ≤ rules.limits.max_item_qty */
  qty: number;
}

/** 아이템 소모/분실 */
export interface RemoveItemEffect extends EffectBase<'remove_item'> {
  target: CharacterId;
  item: ItemId;
  /** 1 이상 정수. 보유 수량 이하 */
  qty: number;
}

/** 캐릭터를 현재 위치와 연결된 장소로 이동 */
export interface MoveEffect extends EffectBase<'move'> {
  target: CharacterId;
  to: LocationId;
}

/** 숨겨진 spot 을 발견 상태로 */
export interface RevealSpotEffect extends EffectBase<'reveal_spot'> {
  spot: SpotId;
}

/** spot 조사 완료(더 이상 루팅 불가) */
export interface ExhaustSpotEffect extends EffectBase<'exhaust_spot'> {
  spot: SpotId;
}

/** encounter 템플릿으로 조우 시작. phase 가 'encounter' 로 바뀐다 */
export interface StartEncounterEffect extends EffectBase<'start_encounter'> {
  template: EncounterTemplateId;
  /** 1명 이상. 모두 같은 장소에 있어야 한다 */
  participants: CharacterId[];
}

/** 스토리 플래그 설정 */
export interface SetFlagEffect extends EffectBase<'set_flag'> {
  flag: FlagKey;
  value: FlagValue;
}

/** 시간대를 steps 칸 진행. 마지막 시간대를 넘으면 다음 일차 */
export interface AdvanceClockEffect extends EffectBase<'advance_clock'> {
  /** 1 이상 정수. steps ≤ rules.limits.max_clock_steps */
  steps: number;
}

/** 캐릭터 생명주기 상태 변경 */
export interface SetStatusEffect extends EffectBase<'set_status'> {
  target: CharacterId;
  status: CharacterStatus;
}

export type Effect =
  | ModifyMeterEffect
  | ModifyStatEffect
  | AddItemEffect
  | RemoveItemEffect
  | MoveEffect
  | RevealSpotEffect
  | ExhaustSpotEffect
  | StartEncounterEffect
  | SetFlagEffect
  | AdvanceClockEffect
  | SetStatusEffect;

/** type 으로 Effect 를 좁힌다. 예: EffectOf<'move'> */
export type EffectOf<T extends EffectType> = Extract<Effect, { type: T }>;

// ---------------------------------------------------------------------------
// 상태 스냅샷과 월드팩 정의
// ---------------------------------------------------------------------------

export * from './state';
export * from './world';
export * from './validator/errors';
export * from './validator/target';
export * from './validator/context';
export * from './validator/schema';
export * from './validator/values';
export * from './validator/actors';
export * from './validator/applied';
export * from './validator/modify-meter';
