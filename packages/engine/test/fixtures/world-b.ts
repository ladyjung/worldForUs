import type { WorldPack } from '../../src/index';

/**
 * 픽스처 월드 B — 정규화된 WorldPack (로더를 거친 뒤의 모습)
 *
 * 성격: roll_under 1d20 (stat 이하면 성공), carry none, death revivable, limits 를 바꾼 값.
 * A 와 겹치지 않는 축을 고른다. 실제 월드팩이 아니다.
 */
export const worldB: WorldPack = {
  meta: {
    id: 'fixture-b',
    name: 'Fixture B',
    version: '0.3.0',
    engine: '^0.1.0',
    genre: 'fixture',
    tone: ['calm'],
    language: 'ko',
    players: { min: 2, max: 2 },
    death: { mode: 'revivable', llm_can_kill: true, on_all_dead: 'continue' },
    start: {
      location: 'hall',
      clock: { day: 1, slot: 'first' },
      items: [{ item: 'token', qty: 3 }],
      flags: {},
    },
    flags: {
      allow_undeclared: false,
      declared: {
        chapter: { type: 'number', default: 1 },
        mentor_met: { type: 'boolean', default: false },
      },
    },
    content_notes: [],
  },
  rules: {
    stats: {
      grit: { id: 'grit', label: '근성', min: 1, max: 20, default: 8 },
      insight: { id: 'insight', label: '통찰', min: 1, max: 20, default: 8 },
    },
    stat_points: { total: 6, max_per_stat: 14 },
    meters: {
      resolve: {
        id: 'resolve',
        label: '결의',
        min: 0,
        max: 5,
        start: 5,
        daily: 5,
        visible: true,
        thresholds: [],
        on_zero: [{ type: 'set_status', target: '$self', status: 'incapacitated' }],
        on_max: [],
      },
      renown: {
        id: 'renown',
        label: '명성',
        min: 0,
        max: 100,
        start: 0,
        daily: 0,
        visible: false,
        thresholds: [
          {
            above: 50,
            label: '이름이 알려짐',
            effects: [{ type: 'set_flag', flag: 'mentor_met', value: true }],
          },
        ],
        on_zero: [],
        on_max: [{ type: 'add_item', target: '$self', item: 'seal', qty: 1 }],
      },
    },
    check: {
      mode: 'roll_under',
      dice: { count: 1, sides: 20 },
      difficulties: { easy: 4, normal: 0, hard: -4 },
      critical: { success_on: [1], failure_on: [20] },
    },
    clock: {
      slots: [
        { id: 'first', label: '1교시' },
        { id: 'second', label: '2교시' },
        { id: 'after', label: '방과 후' },
        { id: 'late', label: '야간' },
      ],
      max_days: 30,
    },
    carry: { mode: 'none' },
    limits: {
      max_meter_delta: 10,
      max_stat_delta: 2,
      max_item_qty: 3,
      max_clock_steps: 4,
      max_effects_per_batch: 6,
    },
  },
  items: {
    token: {
      id: 'token',
      label: '증표',
      description: '',
      tags: ['currency'],
      slots: 0,
      weight: 0,
      check_bonus: [],
    },
    seal: {
      id: 'seal',
      label: '인장',
      description: '',
      tags: ['key'],
      slots: 0,
      weight: 0,
      stack_max: 1,
      check_bonus: [{ stat: 'insight', value: 2 }],
    },
  },
  locations: {
    hall: {
      id: 'hall',
      label: '대강당',
      description: '',
      danger: 0,
      tags: ['indoor'],
      connections: [
        { to: 'library', cost: 1 },
        { to: 'garden', cost: 1 },
      ],
      spots: ['hall_board'],
    },
    library: {
      id: 'library',
      label: '서고',
      description: '',
      danger: 1,
      tags: ['indoor', 'quiet'],
      connections: [{ to: 'hall', cost: 1 }],
      spots: ['library_shelf'],
    },
    garden: {
      id: 'garden',
      label: '정원',
      description: '',
      danger: 1,
      tags: ['outdoor'],
      connections: [{ to: 'hall', cost: 1 }],
      spots: [],
    },
  },
  spots: {
    hall_board: {
      id: 'hall_board',
      label: '게시판',
      description: '',
      location: 'hall',
      hidden: false,
      loot: [],
      loot_rolls: 0,
    },
    library_shelf: {
      id: 'library_shelf',
      label: '금서 서가',
      description: '',
      location: 'library',
      hidden: true,
      difficulty: 'hard',
      check_stat: 'insight',
      loot: [{ item: 'seal', qty: 1, weight: 1 }],
      loot_rolls: 1,
    },
  },
  encounters: {
    garden_duel: {
      id: 'garden_duel',
      label: '정원의 결투',
      kind: 'contest',
      description: '',
      locations: ['garden'],
      danger: 1,
      opponents: [{ id: 'rival', label: '경쟁자', count: 1, stats: { grit: 10, insight: 9 } }],
      escape: { stat: 'grit', difficulty: 'easy' },
      on_victory: [{ type: 'modify_meter', target: '$self', meter: 'renown', delta: 10 }],
      on_defeat: [{ type: 'modify_meter', target: '$self', meter: 'resolve', delta: -2 }],
      on_escape: [],
    },
  },
  events: [],
};
