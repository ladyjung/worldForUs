import { DEFAULT_LIMITS, type WorldPack } from '../../src/index';

/**
 * 픽스처 월드 A — 정규화된 WorldPack (로더를 거친 뒤의 모습)
 *
 * 성격: sum_vs_difficulty 2d6 + stat 직접 가산, carry slots, death permanent, limits 기본값.
 * 이름은 일부러 중립적으로 짓는다. 실제 월드팩이 아니다.
 */
export const worldA: WorldPack = {
  meta: {
    id: 'fixture-a',
    name: 'Fixture A',
    version: '1.0.0',
    engine: '^0.1.0',
    genre: 'fixture',
    tone: ['neutral'],
    language: 'ko',
    players: { min: 1, max: 2 },
    death: { mode: 'permanent', llm_can_kill: false, on_all_dead: 'end_campaign' },
    start: {
      location: 'camp',
      clock: { day: 1, slot: 'morning' },
      items: [
        { item: 'ration', qty: 2 },
        { item: 'rope', qty: 1 },
      ],
      flags: { gate_open: false },
    },
    flags: {
      allow_undeclared: true,
      declared: {
        gate_open: { type: 'boolean', default: false },
        alarm_level: { type: 'number', default: 0 },
      },
    },
    content_notes: [],
  },
  rules: {
    stats: {
      might: { id: 'might', label: '완력', min: 0, max: 4, default: 1 },
      finesse: { id: 'finesse', label: '기교', min: 0, max: 4, default: 1 },
      wits: { id: 'wits', label: '재치', min: 0, max: 4, default: 1 },
    },
    stat_points: { total: 4, max_per_stat: 3 },
    meters: {
      vigor: {
        id: 'vigor',
        label: '기력',
        min: 0,
        max: 10,
        start: 10,
        daily: 0,
        visible: true,
        thresholds: [{ below: 3, label: '지침', check_modifier: -1, effects: [] }],
        on_zero: [{ type: 'set_status', target: '$self', status: 'dead' }],
        on_max: [],
      },
      supplies: {
        id: 'supplies',
        label: '보급',
        min: 0,
        max: 10,
        start: 8,
        daily: -2,
        visible: true,
        thresholds: [
          {
            below: 2,
            label: '바닥남',
            effects: [{ type: 'modify_meter', target: '$self', meter: 'vigor', delta: -1 }],
          },
        ],
        on_zero: [{ type: 'modify_meter', target: '$self', meter: 'vigor', delta: -3 }],
        on_max: [],
      },
    },
    check: {
      mode: 'sum_vs_difficulty',
      dice: { count: 2, sides: 6 },
      stat_modifier: { type: 'direct' },
      difficulties: { easy: 6, normal: 8, hard: 10 },
      critical: { success_on: [12], failure_on: [2] },
    },
    clock: {
      slots: [
        { id: 'morning', label: '아침' },
        { id: 'evening', label: '저녁' },
        { id: 'night', label: '밤' },
      ],
    },
    carry: { mode: 'slots', limit: 6, stat_bonus: { stat: 'might', per_point: 1 } },
    limits: { ...DEFAULT_LIMITS },
  },
  items: {
    ration: {
      id: 'ration',
      label: '휴대식',
      description: '',
      tags: ['consumable'],
      slots: 1,
      weight: 1,
      stack_max: 5,
      check_bonus: [],
    },
    rope: {
      id: 'rope',
      label: '밧줄',
      description: '',
      tags: ['tool'],
      slots: 1,
      weight: 2,
      check_bonus: [{ stat: 'finesse', value: 1 }],
    },
    lantern: {
      id: 'lantern',
      label: '등불',
      description: '',
      tags: ['tool'],
      slots: 1,
      weight: 1,
      check_bonus: [{ stat: 'wits', value: 1 }],
    },
  },
  locations: {
    camp: {
      id: 'camp',
      label: '야영지',
      description: '',
      danger: 0,
      tags: ['safe'],
      connections: [{ to: 'ridge', cost: 1 }],
      spots: ['camp_crate'],
    },
    ridge: {
      id: 'ridge',
      label: '능선',
      description: '',
      danger: 2,
      tags: ['outdoor'],
      connections: [
        { to: 'camp', cost: 1 },
        { to: 'vault', cost: 2, requires_flag: 'gate_open' },
      ],
      spots: ['ridge_cache'],
    },
    vault: {
      id: 'vault',
      label: '저장고',
      description: '',
      danger: 3,
      tags: ['indoor'],
      // ridge → vault 는 one_way 였다. 정규화 후에는 되돌아가는 간선이 없다
      connections: [],
      spots: [],
    },
  },
  spots: {
    camp_crate: {
      id: 'camp_crate',
      label: '보급 상자',
      description: '',
      location: 'camp',
      hidden: false,
      loot: [{ item: 'ration', qty: [1, 2], weight: 1 }],
      loot_rolls: 1,
    },
    ridge_cache: {
      id: 'ridge_cache',
      label: '숨은 은닉처',
      description: '',
      location: 'ridge',
      hidden: true,
      difficulty: 'normal',
      check_stat: 'wits',
      loot: [
        { item: 'lantern', qty: 1, weight: 1 },
        { item: 'rope', qty: 1, weight: 2 },
      ],
      loot_rolls: 1,
    },
  },
  encounters: {
    ridge_ambush: {
      id: 'ridge_ambush',
      label: '능선 매복',
      kind: 'combat',
      description: '',
      locations: ['ridge'],
      danger: 2,
      opponents: [{ id: 'raider', label: '약탈자', count: 2, stats: { might: 2, finesse: 1 } }],
      rounds: { max: 3 },
      escape: { stat: 'finesse', difficulty: 'normal' },
      on_victory: [{ type: 'set_flag', flag: 'alarm_level', value: 0 }],
      on_defeat: [{ type: 'modify_meter', target: '$self', meter: 'vigor', delta: -2 }],
      on_escape: [{ type: 'advance_clock', steps: 1 }],
    },
  },
  events: [
    {
      id: 'morning_events',
      trigger: 'day_start',
      chance: 0.5,
      entries: [
        {
          id: 'found_supplies',
          weight: 1,
          label: '버려진 보급',
          narrative_hint: '',
          effects: [{ type: 'add_item', target: '$each', item: 'ration', qty: 1 }],
        },
      ],
    },
  ],
};
