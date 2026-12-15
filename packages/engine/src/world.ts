/**
 * WorldPack — 로드·정규화된 월드팩 정의 (엔진 입력)
 *
 * 필드 이름은 월드팩 YAML 과 같은 snake_case 를 그대로 쓴다 (docs/WORLD_PACK_SPEC.md).
 * YAML 과 다른 점은 로더(M2)가 해 주는 "정규화" 뿐이다.
 *   - id 를 가진 목록은 id → 정의 Record 로 바꾼다
 *   - 생략된 선택 필드는 기본값으로 채운다 (limits 포함)
 *   - connections 는 양방향으로 펼친다 (one_way 는 소비되고 남지 않는다)
 *   - spot 은 locations[].spots 에서 꺼내 spots Record 로 모으고 location 을 기록한다
 *   - dice 문자열 "NdM" 은 { count, sides } 로 바꾼다
 *
 * 엔진은 이 정의에 있는 key 만 받아들인다. key 의 의미는 모른다.
 */
import type {
  CharacterStatus,
  Effect,
  EncounterTemplateId,
  FlagKey,
  FlagValue,
  ItemId,
  LocationId,
  MeterKey,
  SpotId,
  StatKey,
} from './index';

export type SlotId = string;
export type DifficultyKey = string;

// ---------------------------------------------------------------------------
// world.yaml
// ---------------------------------------------------------------------------

export interface FlagDecl {
  type: 'boolean' | 'number' | 'string';
  default?: FlagValue;
  description?: string;
}

export interface WorldMeta {
  id: string;
  name: string;
  version: string;
  engine: string;
  genre: string;
  tone: string[];
  language: string;
  players: { min: number; max: number };
  death: {
    mode: 'permanent' | 'revivable';
    llm_can_kill: boolean;
    on_all_dead: 'end_campaign' | 'continue';
  };
  start: {
    location: LocationId;
    clock: { day: number; slot: SlotId };
    items: { item: ItemId; qty: number }[];
    flags: Record<FlagKey, FlagValue>;
  };
  flags: {
    allow_undeclared: boolean;
    declared: Record<FlagKey, FlagDecl>;
  };
  content_notes: string[];
}

// ---------------------------------------------------------------------------
// rules.yaml
// ---------------------------------------------------------------------------

export interface StatDef {
  id: StatKey;
  label: string;
  min: number;
  max: number;
  default: number;
  description?: string;
}

export type ThresholdDef = {
  label: string;
  check_modifier?: number;
  effects: Effect[];
} & ({ below: number; above?: never } | { above: number; below?: never });

export interface MeterDef {
  id: MeterKey;
  label: string;
  min: number;
  max: number;
  start: number;
  daily: number;
  visible: boolean;
  thresholds: ThresholdDef[];
  on_zero: Effect[];
  on_max: Effect[];
}

export interface DiceSpec {
  count: number;
  sides: number;
}

export interface CriticalDef {
  success_on: number[];
  failure_on: number[];
}

export type CheckDef =
  | {
      mode: 'sum_vs_difficulty';
      dice: DiceSpec;
      stat_modifier: { type: 'direct' } | { type: 'table'; table: Record<string, number> };
      difficulties: Record<DifficultyKey, number>;
      critical?: CriticalDef;
    }
  | {
      mode: 'roll_under';
      dice: DiceSpec;
      difficulties: Record<DifficultyKey, number>;
      critical?: CriticalDef;
    };

export interface ClockDef {
  slots: { id: SlotId; label: string }[];
  max_days?: number;
}

export type CarryDef =
  | { mode: 'none' }
  | {
      mode: 'slots' | 'weight';
      limit: number;
      stat_bonus?: { stat: StatKey; per_point: number };
    };

/** 변화량 상한 (ENGINE_CONTRACT 4.5). source 가 llm / hook 일 때만 적용 */
export interface Limits {
  max_meter_delta: number;
  max_stat_delta: number;
  max_item_qty: number;
  max_clock_steps: number;
  max_effects_per_batch: number;
}

/** rules.yaml 에서 limits 를 생략했을 때 쓰는 엔진 기본값 */
export const DEFAULT_LIMITS: Readonly<Limits> = Object.freeze({
  max_meter_delta: 3,
  max_stat_delta: 1,
  max_item_qty: 5,
  max_clock_steps: 2,
  max_effects_per_batch: 12,
});

export interface RulesDef {
  stats: Record<StatKey, StatDef>;
  stat_points?: { total: number; max_per_stat?: number };
  meters: Record<MeterKey, MeterDef>;
  check: CheckDef;
  clock: ClockDef;
  carry: CarryDef;
  limits: Limits;
}

// ---------------------------------------------------------------------------
// items.yaml / locations.yaml / enemies.yaml / events.yaml
// ---------------------------------------------------------------------------

export interface ItemDef {
  id: ItemId;
  label: string;
  description: string;
  tags: string[];
  slots: number;
  weight: number;
  stack_max?: number;
  check_bonus: { stat: StatKey; value: number }[];
  use_hint?: string;
}

/** 정규화 후의 간선. 양방향 간선은 양쪽 장소에 하나씩 들어 있다 */
export interface ConnectionDef {
  to: LocationId;
  cost: number;
  requires_flag?: FlagKey;
}

export interface LocationDef {
  id: LocationId;
  label: string;
  description: string;
  danger: number;
  tags: string[];
  connections: ConnectionDef[];
  /** 이 장소에 속한 spot id (정의는 WorldPack.spots) */
  spots: SpotId[];
}

export interface LootEntry {
  item: ItemId;
  qty: number | [number, number];
  weight: number;
}

export interface SpotDef {
  id: SpotId;
  label: string;
  description: string;
  location: LocationId;
  hidden: boolean;
  difficulty?: DifficultyKey;
  check_stat?: StatKey;
  loot: LootEntry[];
  loot_rolls: number;
}

export interface OpponentDef {
  id: string;
  label: string;
  count: number;
  stats: Record<StatKey, number>;
}

export interface EncounterTemplateDef {
  id: EncounterTemplateId;
  label: string;
  kind: string;
  description: string;
  locations?: LocationId[];
  danger: number;
  opponents: OpponentDef[];
  rounds?: { max: number };
  escape?: { stat: StatKey; difficulty: DifficultyKey };
  on_victory: Effect[];
  on_defeat: Effect[];
  on_escape: Effect[];
}

export type EventTrigger = 'day_start' | 'move' | 'exhaust_spot' | 'slot_change';

export interface EventEntryDef {
  id: string;
  weight: number;
  label: string;
  narrative_hint: string;
  effects: Effect[];
}

export interface EventTableDef {
  id: string;
  trigger: EventTrigger;
  chance: number;
  when?: {
    min_day?: number;
    max_day?: number;
    danger_min?: number;
    location_tags?: string[];
    flags?: Record<FlagKey, FlagValue>;
  };
  entries: EventEntryDef[];
}

// ---------------------------------------------------------------------------
// 전체
// ---------------------------------------------------------------------------

export interface WorldPack {
  meta: WorldMeta;
  rules: RulesDef;
  items: Record<ItemId, ItemDef>;
  locations: Record<LocationId, LocationDef>;
  spots: Record<SpotId, SpotDef>;
  encounters: Record<EncounterTemplateId, EncounterTemplateDef>;
  events: EventTableDef[];
}

/** set_status 로 바꿀 수 있는 값 (참고용 재노출) */
export type { CharacterStatus };
