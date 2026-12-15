import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, PHASES, phaseOf, type Effect, type WorldPack } from '../src/index';
import { FIXTURE_WORLDS, makeState, worldA, worldB } from './fixtures';

/** Effect 템플릿의 캐릭터 자리표시자 (WORLD_PACK_SPEC 자리표시자 표) */
const PLACEHOLDERS = new Set(['$self', '$each']);

/** 월드팩 안의 모든 Effect 템플릿을 출처 이름과 함께 모은다 */
function effectTemplates(world: WorldPack): [string, Effect][] {
  const out: [string, Effect][] = [];
  for (const m of Object.values(world.rules.meters)) {
    m.thresholds.forEach((t, i) => t.effects.forEach((e) => out.push([`meters.${m.id}.thresholds[${i}]`, e])));
    m.on_zero.forEach((e) => out.push([`meters.${m.id}.on_zero`, e]));
    m.on_max.forEach((e) => out.push([`meters.${m.id}.on_max`, e]));
  }
  for (const enc of Object.values(world.encounters)) {
    for (const k of ['on_victory', 'on_defeat', 'on_escape'] as const) {
      enc[k].forEach((e) => out.push([`encounters.${enc.id}.${k}`, e]));
    }
  }
  for (const table of world.events) {
    for (const entry of table.entries) entry.effects.forEach((e) => out.push([`events.${table.id}.${entry.id}`, e]));
  }
  return out;
}

/** 참조 무결성 위반을 문자열 목록으로 돌려준다. 빈 배열이면 통과 */
function referenceErrors(world: WorldPack): string[] {
  const errs: string[] = [];
  const has = (rec: object, key: string) => Object.hasOwn(rec, key);
  const need = (ok: boolean, msg: string) => ok || errs.push(msg);
  const { meta, rules } = world;
  const slotIds = rules.clock.slots.map((s) => s.id);

  need(has(world.locations, meta.start.location), `start.location: ${meta.start.location}`);
  need(slotIds.includes(meta.start.clock.slot), `start.clock.slot: ${meta.start.clock.slot}`);
  for (const { item } of meta.start.items) need(has(world.items, item), `start.items: ${item}`);
  if (!meta.flags.allow_undeclared) {
    for (const f of Object.keys(meta.start.flags)) need(has(meta.flags.declared, f), `start.flags: ${f}`);
  }

  // Record key 와 정의 안의 id 가 같아야 한다
  for (const [name, rec] of Object.entries({
    stats: rules.stats,
    meters: rules.meters,
    items: world.items,
    locations: world.locations,
    spots: world.spots,
    encounters: world.encounters,
  })) {
    for (const [key, def] of Object.entries(rec as Record<string, { id: string }>)) {
      need(key === def.id, `${name}: key ${key} ≠ id ${def.id}`);
    }
  }

  for (const loc of Object.values(world.locations)) {
    for (const c of loc.connections) {
      need(has(world.locations, c.to), `locations.${loc.id}.connections.to: ${c.to}`);
      if (c.requires_flag) need(has(meta.flags.declared, c.requires_flag), `requires_flag: ${c.requires_flag}`);
    }
    for (const s of loc.spots) {
      need(has(world.spots, s) && world.spots[s]!.location === loc.id, `locations.${loc.id}.spots: ${s}`);
    }
  }

  for (const spot of Object.values(world.spots)) {
    need(has(world.locations, spot.location), `spots.${spot.id}.location: ${spot.location}`);
    need(world.locations[spot.location]?.spots.includes(spot.id) ?? false, `spots.${spot.id} 가 장소 목록에 없음`);
    if (spot.check_stat) need(has(rules.stats, spot.check_stat), `spots.${spot.id}.check_stat: ${spot.check_stat}`);
    if (spot.difficulty) need(has(rules.check.difficulties, spot.difficulty), `spots.${spot.id}.difficulty`);
    for (const l of spot.loot) need(has(world.items, l.item), `spots.${spot.id}.loot: ${l.item}`);
  }

  for (const item of Object.values(world.items)) {
    for (const b of item.check_bonus) need(has(rules.stats, b.stat), `items.${item.id}.check_bonus: ${b.stat}`);
  }
  if (rules.carry.mode !== 'none' && rules.carry.stat_bonus) {
    need(has(rules.stats, rules.carry.stat_bonus.stat), `carry.stat_bonus: ${rules.carry.stat_bonus.stat}`);
  }

  for (const enc of Object.values(world.encounters)) {
    for (const l of enc.locations ?? []) need(has(world.locations, l), `encounters.${enc.id}.locations: ${l}`);
    for (const o of enc.opponents) {
      for (const s of Object.keys(o.stats)) need(has(rules.stats, s), `encounters.${enc.id}.opponents.${o.id}: ${s}`);
    }
    if (enc.escape) {
      need(has(rules.stats, enc.escape.stat), `encounters.${enc.id}.escape.stat`);
      need(has(rules.check.difficulties, enc.escape.difficulty), `encounters.${enc.id}.escape.difficulty`);
    }
  }

  for (const [where, e] of effectTemplates(world)) {
    const target = 'target' in e ? e.target : undefined;
    if (target !== undefined) need(PLACEHOLDERS.has(target), `${where}: target ${target} 는 자리표시자여야 함`);
    switch (e.type) {
      case 'modify_meter':
        need(has(rules.meters, e.meter), `${where}: meter ${e.meter}`);
        break;
      case 'modify_stat':
        need(has(rules.stats, e.stat), `${where}: stat ${e.stat}`);
        break;
      case 'add_item':
      case 'remove_item':
        need(has(world.items, e.item), `${where}: item ${e.item}`);
        break;
      case 'move':
        need(has(world.locations, e.to), `${where}: location ${e.to}`);
        break;
      case 'reveal_spot':
      case 'exhaust_spot':
        need(has(world.spots, e.spot), `${where}: spot ${e.spot}`);
        break;
      case 'start_encounter':
        need(has(world.encounters, e.template), `${where}: encounter ${e.template}`);
        break;
      case 'set_flag':
        if (!meta.flags.allow_undeclared) need(has(meta.flags.declared, e.flag), `${where}: flag ${e.flag}`);
        break;
      case 'advance_clock':
      case 'set_status':
        break;
    }
  }
  return errs;
}

describe.each(FIXTURE_WORLDS)('픽스처 월드 %s', (_name, world) => {
  it('참조 무결성: 모든 id 참조가 정의에 있다', () => {
    expect(referenceErrors(world)).toEqual([]);
  });

  it('Effect 템플릿이 하나 이상 있다 (무결성 검사가 빈 검사가 아니다)', () => {
    expect(effectTemplates(world).length).toBeGreaterThan(0);
  });

  it('makeState: meter 는 start, stat 은 default 로 채운다', () => {
    const state = makeState(world);
    const meterStarts = Object.fromEntries(Object.values(world.rules.meters).map((m) => [m.id, m.start]));
    const statDefaults = Object.fromEntries(Object.values(world.rules.stats).map((s) => [s.id, s.default]));
    expect(Object.keys(state.characters)).toEqual(['c1', 'c2']);
    for (const c of Object.values(state.characters)) {
      expect(c.meters).toEqual(meterStarts);
      expect(c.stats).toEqual(statDefaults);
      expect(c.status).toBe('active');
      expect(c.location).toBe(world.meta.start.location);
    }
  });

  it('makeState: 캐릭터끼리 meter/stat/inventory 객체를 공유하지 않는다', () => {
    const state = makeState(world);
    const [a, b] = [state.characters.c1!, state.characters.c2!];
    expect(a.meters).not.toBe(b.meters);
    expect(a.stats).not.toBe(b.stats);
    expect(a.inventory).not.toBe(b.inventory);
  });

  it('makeState: 시작 조건(시계·spot·phase)을 월드팩에서 가져온다', () => {
    const state = makeState(world);
    expect(state.worldId).toBe(world.meta.id);
    expect(state.clock).toEqual(world.meta.start.clock);
    for (const spot of Object.values(world.spots)) {
      expect(state.spots[spot.id]).toEqual({ location: spot.location, revealed: !spot.hidden, exhausted: false });
    }
    expect(phaseOf(state)).toBe('free');
  });
});

describe('참조 무결성 검사기 자체', () => {
  it('깨진 참조를 잡아낸다', () => {
    const broken: WorldPack = structuredClone(worldA);
    broken.meta.start.location = 'nowhere';
    broken.locations.camp!.connections.push({ to: 'void', cost: 1 });
    broken.rules.meters.supplies!.on_zero.push({ type: 'modify_meter', target: '$self', meter: 'missing', delta: -1 });
    broken.rules.meters.vigor!.on_zero.push({ type: 'set_status', target: 'c1', status: 'dead' });
    const errs = referenceErrors(broken);
    expect(errs).toContain('start.location: nowhere');
    expect(errs).toContain('locations.camp.connections.to: void');
    expect(errs).toContain('meters.supplies.on_zero: meter missing');
    expect(errs).toContain('meters.vigor.on_zero: target c1 는 자리표시자여야 함');
  });
});

describe('두 픽스처는 성격이 다르다', () => {
  it('판정 방식, 소지 방식, 사망 방식, limits 가 서로 다르다', () => {
    expect(worldA.rules.check.mode).toBe('sum_vs_difficulty');
    expect(worldA.rules.check.dice).toEqual({ count: 2, sides: 6 });
    expect(worldB.rules.check.mode).toBe('roll_under');
    expect(worldB.rules.check.dice).toEqual({ count: 1, sides: 20 });
    expect(worldA.rules.carry.mode).toBe('slots');
    expect(worldB.rules.carry.mode).toBe('none');
    expect(worldA.meta.death.mode).toBe('permanent');
    expect(worldB.meta.death.mode).toBe('revivable');
    expect(worldA.rules.limits).toEqual(DEFAULT_LIMITS);
    expect(worldB.rules.limits).not.toEqual(DEFAULT_LIMITS);
  });

  it('meter·stat key 가 겹치지 않는다 (엔진이 특정 key 에 기대지 않는지 드러난다)', () => {
    const keys = (w: WorldPack) => [...Object.keys(w.rules.meters), ...Object.keys(w.rules.stats)];
    expect(keys(worldA).filter((k) => keys(worldB).includes(k))).toEqual([]);
  });
});

describe('makeState 옵션', () => {
  it('캐릭터 목록과 덮어쓰기를 받는다', () => {
    const state = makeState(worldA, {
      characters: [{ id: 'x', name: '엑스', overrides: { meters: { vigor: 1, supplies: 0 } } }],
    });
    expect(state.characters.x).toMatchObject({ name: '엑스', meters: { vigor: 1, supplies: 0 } });
  });

  it('flag 는 declared default 위에 start.flags 를 덮는다', () => {
    expect(makeState(worldA).flags).toEqual({ gate_open: false, alarm_level: 0 });
    expect(makeState(worldB).flags).toEqual({ chapter: 1, mentor_met: false });
  });

  it('start.items 를 모든 캐릭터에게 준다', () => {
    const state = makeState(worldA);
    expect(state.characters.c1!.inventory).toEqual({ ration: 2, rope: 1 });
    expect(state.characters.c2!.inventory).toEqual({ ration: 2, rope: 1 });
  });
});

describe('phaseOf (ENGINE_CONTRACT 2.2)', () => {
  const base = makeState(worldA);

  it('조우도 대기 행동도 없으면 free', () => {
    expect(phaseOf(base)).toBe('free');
  });

  it('대기 행동이 있으면 action', () => {
    expect(phaseOf({ ...base, pendingActions: [{ id: 'a1', character: 'c1' }] })).toBe('action');
  });

  it('조우가 있으면 대기 행동이 있어도 encounter', () => {
    const encounter = { id: 'e1', template: 'ridge_ambush', location: 'ridge', round: 1, participants: ['c1'] };
    expect(phaseOf({ ...base, activeEncounter: encounter })).toBe('encounter');
    expect(phaseOf({ ...base, activeEncounter: encounter, pendingActions: [{ id: 'a1', character: 'c2' }] })).toBe(
      'encounter',
    );
  });

  it('PHASES 는 세 값이다', () => {
    expect([...PHASES]).toEqual(['free', 'action', 'encounter']);
  });
});
