import type { CampaignState, CharacterId, CharacterState, FlagKey, FlagValue, WorldPack } from '../../src/index';

export interface MakeStateCharacter {
  id: CharacterId;
  name?: string;
  overrides?: Partial<Omit<CharacterState, 'id'>>;
}

export interface MakeStateOptions {
  /** 기본값: c1, c2 (2인용) */
  characters?: MakeStateCharacter[];
  campaignId?: string;
  overrides?: Partial<Omit<CampaignState, 'characters'>>;
}

/**
 * 테스트용 CampaignState 를 월드팩의 시작 조건으로 만든다.
 *
 * - meter 는 start 값, stat 은 default 값
 * - 위치는 start.location, 소지품은 start.items (모든 캐릭터에게)
 * - spot 은 hidden 이 아니면 revealed
 * - flag 는 declared 의 default 위에 start.flags 를 덮는다
 * - phase 는 free (조우·대기 행동 없음)
 */
export function makeState(world: WorldPack, opts: MakeStateOptions = {}): CampaignState {
  const chars = opts.characters ?? [{ id: 'c1' }, { id: 'c2' }];

  const stats = Object.fromEntries(Object.values(world.rules.stats).map((s) => [s.id, s.default]));
  const meters = Object.fromEntries(Object.values(world.rules.meters).map((m) => [m.id, m.start]));
  const inventory: Record<string, number> = {};
  for (const { item, qty } of world.meta.start.items) inventory[item] = (inventory[item] ?? 0) + qty;

  const characters: Record<CharacterId, CharacterState> = {};
  for (const c of chars) {
    characters[c.id] = {
      id: c.id,
      name: c.name ?? c.id,
      status: 'active',
      location: world.meta.start.location,
      stats: { ...stats },
      meters: { ...meters },
      inventory: { ...inventory },
      ...c.overrides,
    };
  }

  const flags: Record<FlagKey, FlagValue> = {};
  for (const [key, decl] of Object.entries(world.meta.flags.declared)) {
    if (decl.default !== undefined) flags[key] = decl.default;
  }
  Object.assign(flags, world.meta.start.flags);

  return {
    campaignId: opts.campaignId ?? 'test-campaign',
    worldId: world.meta.id,
    worldVersion: world.meta.version,
    clock: { ...world.meta.start.clock },
    characters,
    spots: Object.fromEntries(
      Object.values(world.spots).map((s) => [s.id, { location: s.location, revealed: !s.hidden, exhausted: false }]),
    ),
    flags,
    activeEncounter: null,
    pendingActions: [],
    ...opts.overrides,
  };
}
