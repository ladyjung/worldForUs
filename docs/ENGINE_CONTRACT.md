# ENGINE_CONTRACT — 엔진 계약서

> 이 문서는 `packages/engine`이 지켜야 하는 **계약**이다.
> Effect 어휘(3절)는 `packages/engine/src/index.ts`와 1:1로 일치해야 하며,
> `packages/engine/test/contract.test.ts`가 3절의 `### 3.N \`type\`` 제목과 `EFFECT_TYPES`를 자동으로 대조한다.
>
> **변경 절차**: Effect 타입 추가·필드 변경·검증 규칙 완화는 이 문서 수정 + ADR 작성이 먼저고, 코드는 그다음이다.

---

## 1. 원칙

1. **LLM은 상태를 소유하지 않는다.** LLM은 Effect를 *제안*할 뿐이다. 상태를 바꾸는 것은 validator를 통과한 Effect를 서버가 적용할 때뿐이다.
2. **서술 텍스트는 파싱하지 않는다.** "HP가 3 줄었다" 같은 문장이 있어도 상태는 바뀌지 않는다. 상태 변경은 JSON의 Effect 배열로만 표현한다.
3. **엔진은 세계관을 모른다.** 엔진 코드에는 `"hp"`, `"hunger"`, `"zombie"`, `"mana"` 같은 문자열이 없다. 모든 key는 월드팩이 정의하고, 엔진은 그 key가 정의에 있는지만 확인한다.
4. **엔진은 결정적이다.** 같은 입력(상태, 월드팩, Effect, 주사위 결과, RNG seed)이면 항상 같은 출력이 나온다. 난수는 서버가 만들어서 넘긴다.
5. **같은 길로만 간다.** LLM 제안, 훅 반환값, 엔진 자체의 시간 경과 효과(일일 증감, 임계값)까지 전부 Effect로 표현해서 똑같이 validator → 적용 → `state_logs` 경로를 탄다.

---

## 2. 범용 개념

엔진이 아는 것은 아래 9개 개념뿐이다. 각 개념의 *이름과 수치*는 월드팩이 정한다.

| 개념 | 설명 | 정의 위치 | 캠페인별 상태 |
|---|---|---|---|
| **stat** | 캐릭터 능력치. 판정에 쓰인다 | `rules.yaml` `stats` | `character_stats` |
| **meter** | 시간에 따라 변하는 수치. 범위·시작값·일일 증감·임계값 효과·0/최대 도달 효과 | `rules.yaml` `meters` | `character_meters` |
| **item** | 소지 가능한 것. 마스터 목록에 있는 id만 존재할 수 있다 | `items.yaml` | `inventory` |
| **location** | 노드 그래프의 장소. 위험도, 연결된 장소 목록 | `locations.yaml` | `locations` (캠페인 사본) |
| **spot** | 장소 안의 조사/상호작용 지점. 루팅 테이블, 난이도, 숨김 여부, 소진 여부 | `locations.yaml` `spots` | `spots` (캠페인 사본) |
| **encounter** | 적대 상황(전투, 추격 등). 라운드제 | `enemies.yaml` | `encounters` |
| **flag** | 스토리 진행 플래그. `boolean \| number \| string` | `world.yaml` `flags`(선택) 또는 런타임 | `campaign_flags` |
| **clock** | 일차(day, 1부터) + 시간대(slot). 시간대 목록은 월드팩이 정한다 | `rules.yaml` `clock` | `campaigns.clock_day`, `clock_slot` |
| **phase** | `free` / `action` / `encounter` | 엔진 고정 | 파생 값 (아래 참고) |

### 2.1 캐릭터 생명주기 상태 (엔진 고정)

```ts
CharacterStatus = 'active' | 'incapacitated' | 'dead'
```

| 상태 | 행동 선언 | Effect 대상 가능 | 비고 |
|---|---|---|---|
| `active` | 가능 | 가능 | 기본값 |
| `incapacitated` | 불가 | 가능 (회복 등) | 기절·중상 등. 의미는 월드팩 서술이 정한다 |
| `dead` | 불가 | `set_status`만 가능하고, 그것도 `world.yaml` `death.mode: revivable`일 때만 | 사망 |

출혈·감염·저주 같은 세계관별 **상태이상은 이 어휘에 없다**. 필요하면 ADR을 거쳐 `add_condition` 같은 Effect를 추가한다(PROGRESS 메모 참고).

### 2.2 phase는 파생 값이다

phase는 Effect로 바꾸지 않는다. 서버가 현재 상태에서 계산한다.

```ts
function phaseOf(c: CampaignState): Phase {
  if (c.activeEncounter) return 'encounter';
  if (c.pendingActions.length > 0) return 'action';
  return 'free';
}
```

- `free`: 자유 역극. 포스트만 쌓이고 **LLM 호출도 상태 변경도 없다.**
- `action`: 누군가 행동을 선언했다. 2인 일괄 처리를 기다리는 중.
- `encounter`: `start_encounter`로 조우가 시작됐고 아직 끝나지 않았다.

### 2.3 상태 스냅샷 (엔진 입력 형태)

**확정본은 `packages/engine/src/state.ts`다.** 이 절은 요약이고, 둘이 다르면 코드가 맞다.

```ts
interface CampaignState {
  campaignId: string;
  worldId: string;
  worldVersion: string;
  clock: { day: number; slot: SlotId };             // slot ∈ rules.clock.slots
  characters: Record<CharacterId, CharacterState>;  // id, name, status, location, stats, meters, inventory
  spots: Record<SpotId, { location: LocationId; revealed: boolean; exhausted: boolean }>;
  flags: Record<FlagKey, FlagValue>;
  activeEncounter: null | { id: string; template: EncounterTemplateId; location: LocationId; round: number; participants: CharacterId[] };
  pendingActions: { id: string; character: CharacterId }[];
}
```

- 엔진은 스냅샷을 바꾸지 않고 새 스냅샷을 돌려준다(불변).
- `inventory`는 item → 수량(1 이상)이다. 수량이 0이 되면 key를 지운다.
- `phase`는 저장하지 않는다. `phaseOf()`로 계산한다(2.2).

### 2.4 월드팩 정의 (`WorldPack`)

**확정본은 `packages/engine/src/world.ts`다.** 엔진은 YAML을 직접 읽지 않고, 로더(M2)가 만든 정규화된 `WorldPack`을 받는다.

필드 이름은 월드팩 YAML과 같은 **snake_case**를 그대로 쓴다(WORLD_PACK_SPEC). YAML과 다른 점은 로더가 해 주는 정규화뿐이다.

- id로 찾아 참조하는 정의 목록(`stats`, `meters`, `items`, `locations`, spot, `encounters`)은 id → 정의 `Record`로 바꾼다. 순서가 의미 있는 목록(`clock.slots`, 이벤트 테이블과 `entries`, `opponents`)은 배열로 둔다.
- 파일별 위치: `world.yaml`의 최상위 필드는 `meta`로(`flags`는 `meta.flags.{allow_undeclared, declared}`), `rules.yaml`은 `rules`로, `events.yaml`의 `tables`는 `events`로 들어간다.
- 생략된 선택 필드는 기본값으로 채운다. `limits`를 생략하면 `DEFAULT_LIMITS`(4.5)를 쓴다.
- `connections`는 양방향으로 펼친다. `one_way`는 소비되고 남지 않는다.
- spot은 `locations[].spots`에서 꺼내 `spots` `Record`로 모으고, 각 spot에 `location`을 기록한다. 장소에는 spot id 목록만 남는다.
- dice 문자열 `"NdM"`은 `{ count, sides }`로 바꾼다.

엔진은 이 정의에 있는 key만 받아들인다. key의 의미는 모른다.

---

## 3. Effect 어휘

LLM과 훅이 쓸 수 있는 **유일한** 상태 변경 수단이다. 아래 11종이 전부다.

모든 Effect가 공통으로 가질 수 있는 필드:

| 필드 | 타입 | 설명 |
|---|---|---|
| `type` | `EffectType` | 필수 |
| `reason` | `string?` | 사람이 읽는 사유. `state_logs.reason`에 기록만 하고 **파싱하지 않는다** |

출처(`llm` / `hook` / `system`)는 Effect 안에 넣지 않는다. LLM이 출처를 사칭하지 못하게 서버가 `state_logs.source`에 기록한다.

### 3.1 `modify_meter`

캐릭터 meter를 `delta`만큼 증감한다. 결과값은 meter의 `[min, max]`로 **clamp**한다(clamp는 거부 사유가 아니다).

```ts
{ type: 'modify_meter'; target: CharacterId; meter: MeterKey; delta: number; reason?: string }
```

```json
{ "type": "modify_meter", "target": "char_a", "meter": "stamina", "delta": -2, "reason": "무너진 벽을 기어오름" }
```

검증: `target` 존재·사망 아님, `meter` 정의에 있음, `delta`는 0이 아닌 정수, `|delta| ≤ limits.max_meter_delta`(llm/hook만).
적용 후: 묶음이 끝난 뒤 묶음 시작 값과 끝 값을 비교해, 임계값을 넘거나 0/최대에 닿았으면 해당 meter의 `thresholds` / `on_zero` / `on_max` 효과를 **system Effect** 묶음으로 만들어 이어서 처리한다(5.1절, ADR-0004).

### 3.2 `modify_stat`

캐릭터 stat을 `delta`만큼 증감한다. 결과는 stat의 `[min, max]`로 clamp한다.

```ts
{ type: 'modify_stat'; target: CharacterId; stat: StatKey; delta: number; reason?: string }
```

검증: `target` 존재·사망 아님, `stat` 정의에 있음, `delta`는 0이 아닌 정수, `|delta| ≤ limits.max_stat_delta`(llm/hook만).

### 3.3 `add_item`

```ts
{ type: 'add_item'; target: CharacterId; item: ItemId; qty: number; reason?: string }
```

검증: `target` 존재·사망 아님, `item`이 `items.yaml`에 있음, `qty`는 1 이상 정수이고 `≤ limits.max_item_qty`, 적용 후 `carry` 한도 이내, `stack_max`가 있으면 그 이하.

### 3.4 `remove_item`

```ts
{ type: 'remove_item'; target: CharacterId; item: ItemId; qty: number; reason?: string }
```

검증: `target` 존재·사망 아님, `item` 정의에 있음, `qty`는 1 이상 정수, **보유 수량 이하**(초과하면 거부하고 clamp하지 않는다).

### 3.5 `move`

```ts
{ type: 'move'; target: CharacterId; to: LocationId; reason?: string }
```

검증: `target` 존재·`active`, `to`가 `locations.yaml`에 있음, **현재 위치와 연결됨**(`connections`에 있음), 진행 중인 조우의 참가자가 아님(도주는 조우 규칙으로 처리), 연결에 `requires_flag`가 있으면 그 플래그가 참.

### 3.6 `reveal_spot`

숨겨진 spot(`hidden: true`)을 발견 상태로 바꾼다.

```ts
{ type: 'reveal_spot'; spot: SpotId; reason?: string }
```

검증: `spot` 존재, 아직 `revealed`가 아님, 이번 처리의 행동자 중 한 명 이상이 그 spot의 장소에 있음.

### 3.7 `exhaust_spot`

spot을 조사 완료 상태로 바꾼다. 소진된 spot은 더 이상 루팅할 수 없다.

```ts
{ type: 'exhaust_spot'; spot: SpotId; reason?: string }
```

검증: `spot` 존재, **이미 소진됐으면 거부**, 숨김 spot이면 먼저 `revealed`여야 함, 행동자 중 한 명 이상이 그 장소에 있음.

### 3.8 `start_encounter`

```ts
{ type: 'start_encounter'; template: EncounterTemplateId; participants: CharacterId[]; reason?: string }
```

검증: `template`이 `enemies.yaml`에 있음, 진행 중인 조우가 없음, `participants`는 1명 이상이고 중복 없음, 모두 `active`, **모두 같은 장소**, 템플릿에 `locations` 제한이 있으면 그 장소가 포함됨.

### 3.9 `set_flag`

```ts
{ type: 'set_flag'; flag: FlagKey; value: boolean | number | string; reason?: string }
```

검증: `flag`는 `^[a-z0-9_.]{1,64}$`, `world.yaml` `flags`에 선언된 플래그면 선언된 타입과 일치해야 함, 문자열 값은 200자 이하. `world.yaml` `flags.allow_undeclared: false`면 선언되지 않은 플래그는 거부한다.

### 3.10 `advance_clock`

시간대를 `steps`칸 진행한다. 마지막 시간대를 넘기면 다음 일차의 첫 시간대가 된다.

```ts
{ type: 'advance_clock'; steps: number; reason?: string }
```

검증: `steps`는 1 이상 정수, `≤ limits.max_clock_steps`(llm/hook만), 진행 중인 조우가 있으면 거부.
적용 후: 일차가 바뀌면 **일일 처리**(5.2절)를 실행한다.

### 3.11 `set_status`

```ts
{ type: 'set_status'; target: CharacterId; status: CharacterStatus; reason?: string }
```

검증: `target` 존재, `status ∈ CharacterStatus`, 현재와 같은 값이 아님, `dead → 다른 값`은 `death.mode: revivable`일 때만 허용, LLM 출처의 `dead` 설정은 `world.yaml` `death.llm_can_kill: true`일 때만 허용(기본값 false: 사망은 meter 규칙이나 훅으로만 일어난다).

---

## 4. Validator 규칙

### 4.1 입력과 출력

```ts
interface ValidationContext {
  source: 'llm' | 'hook' | 'system';
  actors: CharacterId[];      // 이번 처리를 일으킨 캐릭터들 (spot/위치 검사에 사용)
}

type ValidationResult =
  | { ok: true; next: CampaignState; applied: AppliedEffect[] }
  | { ok: false; errors: { index: number; code: ValidationErrorCode; message: string }[] };

function validateAndApply(
  state: CampaignState, world: WorldPack, effects: Effect[], ctx: ValidationContext
): ValidationResult;
```

`AppliedEffect`는 `state_logs.applied`(DATA_MODEL)에 그대로 저장되므로 그 jsonb 모양(snake_case)을 따른다. 확정본은 `src/validator/applied.ts`다.

```ts
// modify_meter
{ type: 'modify_meter'; target; meter; before: number; after: number; requested_delta: number; actual_delta: number }
```

### 4.2 처리 방식

1. **스키마 검사**: 알 수 없는 `type`, 빠진 필드, 잘못된 타입, 알 수 없는 추가 필드가 있으면 `SCHEMA_INVALID`. `status`가 `CharacterStatus` 값이 아닌 것도 잘못된 타입이다. 정수인지·0인지·상한 이하인지 같은 **값의 범위는 보지 않는다**(Effect별 검사가 `INVALID_VALUE`/`DELTA_LIMIT`로 낸다). 필드 정의는 `src/validator/schema.ts`의 `EFFECT_FIELDS`.
2. **순서대로 검증**: Effect는 배열 순서대로, *앞 Effect가 적용된 가상 상태*를 기준으로 검증한다. (예: `move` 다음의 `exhaust_spot`은 새 위치 기준으로 검사)
3. **묶음 단위 전부 아니면 전무**: 한 묶음(한 행동의 `on_success` 등) 안에서 하나라도 거부되면 **묶음 전체를 적용하지 않는다.** 일부만 적용되면 "아이템은 받았는데 spot은 소진 안 됨" 같은 악용이 생기기 때문이다.
4. **파생 효과는 묶음이 끝난 뒤에 처리한다** (ADR-0004): 묶음 안에서는 meter 변화가 `on_zero` 등을 바로 일으키지 않는다. 묶음이 통과한 뒤 파생 Effect를 모아 별도의 `system` 묶음으로 처리한다. 파생 묶음이 거부돼도 원래 묶음은 되돌리지 않는다. 묶음 안의 명시적 `set_status`는 그 자리에서 적용되므로 뒤의 같은 대상 Effect는 `TARGET_DEAD`가 될 수 있다.
5. **clamp는 거부가 아니다**: meter/stat 범위를 넘는 결과는 범위 끝으로 맞추고 `applied`에 실제 변화량을 기록한다.
6. **거부 시 서버 동작**: 오류 목록을 붙여 1차 LLM을 **딱 1번** 다시 호출한다. 그래도 실패하면 그 묶음은 버리고 "아무 일도 일어나지 않음"으로 서술한다. 거부 내역도 `state_logs`에 `rejected`로 남긴다.

### 4.3 공통 규칙

| 규칙 | 오류 코드 |
|---|---|
| 존재하지 않는 캐릭터 / meter / stat / item / location / spot / 템플릿 id | `UNKNOWN_ID` |
| 사망 캐릭터가 대상 (`set_status`는 이 검사를 받지 않고 3.11 전이 규칙을 따른다) | `TARGET_DEAD` |
| 사망·행동불능 캐릭터가 행동자 (`ctx.actors`) | `ACTOR_NOT_ACTIVE` |
| 정수가 아님, 0, 음수 qty 등 | `INVALID_VALUE` |
| 변화량 상한 초과 (llm/hook만) | `DELTA_LIMIT` |
| 현재 phase에서 허용되지 않음 (예: 조우 중 `advance_clock`) | `PHASE_FORBIDDEN` |

### 4.4 Effect별 규칙과 오류 코드

| Effect | 규칙 | 오류 코드 |
|---|---|---|
| `modify_meter` / `modify_stat` | 정의된 key, 0이 아닌 정수, 상한 이하 | `UNKNOWN_ID`, `INVALID_VALUE`, `DELTA_LIMIT` |
| `add_item` | 마스터 목록에 있음, 운반 한도, 스택 한도 | `UNKNOWN_ID`, `CARRY_LIMIT`, `STACK_LIMIT` |
| `remove_item` | 보유 수량 이하 | `INSUFFICIENT_QTY` |
| `move` | 연결된 장소, 행동 가능, 조우 중 아님, 연결 조건 플래그 | `NOT_CONNECTED`, `ACTOR_NOT_ACTIVE`, `PHASE_FORBIDDEN`, `PATH_LOCKED` |
| `reveal_spot` | 아직 숨김 상태, 행동자가 같은 장소에 있음 | `SPOT_ALREADY_REVEALED`, `SPOT_NOT_HERE` |
| `exhaust_spot` | 미소진, 발견됨, 같은 장소 | `SPOT_EXHAUSTED`, `SPOT_HIDDEN`, `SPOT_NOT_HERE` |
| `start_encounter` | 진행 중인 조우 없음, 참가자 모두 active·같은 장소 | `ENCOUNTER_ACTIVE`, `PARTICIPANTS_SPLIT`, `ACTOR_NOT_ACTIVE` |
| `set_flag` | 이름 형식, 선언 타입 일치 | `INVALID_VALUE`, `UNKNOWN_ID` |
| `advance_clock` | 1 이상, 상한 이하, 조우 중 아님 | `INVALID_VALUE`, `DELTA_LIMIT`, `PHASE_FORBIDDEN` |
| `set_status` | 상태 전이 허용, LLM 사망 권한 | `INVALID_TRANSITION`, `FORBIDDEN_BY_WORLD` |

### 4.5 변화량 상한 (`rules.yaml` `limits`)

```yaml
limits:                 # 생략하면 엔진 기본값
  max_meter_delta: 3    # 엔진 기본값 3
  max_stat_delta: 1     # 엔진 기본값 1
  max_item_qty: 5       # 엔진 기본값 5
  max_clock_steps: 2    # 엔진 기본값 2
  max_effects_per_batch: 12   # 엔진 기본값 12
```

상한은 `source: llm`과 `hook`에 적용한다. `system`(월드팩 데이터에서 그대로 나온 일일 증감·임계값 효과)은 상한에서 빠지지만 id·범위 검사는 받는다.

---

## 5. 파생 효과와 처리 순서

### 5.1 meter 임계값

`rules.yaml`의 meter 정의(자세한 필드는 WORLD_PACK_SPEC 참고):

```yaml
meters:
  - id: stamina
    min: 0
    max: 10
    start: 10
    daily: -2
    thresholds:
      - below: 3                       # 값이 3 미만으로 내려가는 순간 1회 발동
        label: "탈진"
        check_modifier: -1             # 이 상태인 동안 모든 판정 -1 (Effect 아님, 판정 계산에 반영)
        effects: []                    # 진입할 때 1회 실행할 Effect 템플릿
    on_zero:
      - { type: set_status, target: $self, status: incapacitated }
```

- `$self`는 그 meter의 주인 캐릭터 id로 치환된다.
- 임계값 효과는 경계를 **넘는 순간에만** 1회 발동한다(계속 아래에 있다고 매번 발동하지 않는다).
- 발동 판단은 **묶음 단위**다(ADR-0004). 묶음 시작 값과 끝 값을 비교하므로, 한 묶음 안에서 0을 찍고 다시 올라가면 `on_zero`는 발동하지 않는다. 파생 Effect는 묶음이 끝난 뒤 별도 묶음으로 처리한다. 여러 meter가 발동하면 `rules.meters` 정의 순서로 모아 한 묶음으로 만든다.
- 파생 Effect는 `source: system`으로 같은 validator를 거친다. 연쇄 깊이는 최대 3으로 제한해서 무한 루프를 막는다(`CHAIN_DEPTH`).

### 5.2 일일 처리 (일차가 바뀔 때)

순서는 고정이다.

```text
1. 모든 active/incapacitated 캐릭터의 meter에 daily 증감 적용 (system Effect)
2. 임계값 / on_zero / on_max 파생 효과
3. hooks.on_day_end(ctx) → Effect[] (hook)
4. events.yaml 의 trigger: day_start 이벤트 판정 (주사위는 서버) → Effect[] (system)
5. 그날 포스트 요약 → campaign_summaries (상태 변경 아님)
6. daily-notice 프롬프트로 공지 포스트 생성
```

### 5.3 한 장면(2인 일괄 처리)의 처리 순서

```text
행동 A 판정 → A의 always + 결과 묶음 검증·적용
행동 B 판정 → B의 always + 결과 묶음 검증·적용   (A가 적용된 상태 기준)
scene.always 검증·적용 (보통 advance_clock)
hooks.on_action_resolved
```

처리 순서는 `pending_actions.submitted_at` 오름차순이다. 공정성 문제가 생기면 다시 논의한다(**미정**).

---

## 6. LLM 응답 JSON 스키마

### 6.1 1차 호출: 판정 제안 (`adjudication`)

LLM은 아래 JSON **만** 반환한다. 서버는 JSON Schema로 검증하고, 실패하면 1회 재시도한다.

```json
{
  "resolutions": [
    {
      "action_id": "pa_123",
      "actor": "char_a",
      "feasible": true,
      "infeasible_reason": null,
      "intent_summary": "무너진 약국 창문으로 기어 들어가 진통제를 찾는다",
      "needs_check": true,
      "check": {
        "stat": "agility",
        "difficulty": "hard",
        "use_items": ["rope"]
      },
      "always": [
        { "type": "modify_meter", "target": "char_a", "meter": "stamina", "delta": -1 }
      ],
      "on_success": [
        { "type": "add_item", "target": "char_a", "item": "painkiller", "qty": 1 },
        { "type": "exhaust_spot", "spot": "pharmacy_shelf" }
      ],
      "on_failure": [
        { "type": "modify_meter", "target": "char_a", "meter": "health", "delta": -2 }
      ],
      "on_critical_success": null,
      "on_critical_failure": null
    }
  ],
  "scene": {
    "always": [ { "type": "advance_clock", "steps": 1 } ]
  }
}
```

| 필드 | 규칙 |
|---|---|
| `feasible: false` | 세계관상 불가능한 행동. Effect는 전부 무시하고 `infeasible_reason`을 2차 서술에 넘긴다 |
| `needs_check: false` | 판정 없이 성공. `always`만 적용하고 `check`, `on_*`는 `null` |
| `check.stat` | `rules.yaml` `stats[].id` 중 하나 |
| `check.difficulty` | `rules.yaml` `check.difficulties`의 **key** 중 하나. LLM은 숫자를 주지 않는다 |
| `check.use_items` | 행동자가 보유한 item id. 보정치는 서버가 `items.yaml` `check_bonus`에서 찾는다. LLM은 보정 숫자를 정하지 않는다 |
| `on_critical_*` | 선택. `null`이면 일반 성공/실패 묶음을 쓴다 |
| `intent_summary` | 로그와 2차 프롬프트용. **상태 파싱 금지** |

### 6.2 서버 판정

```text
1. use_items 보유 여부 확인 (없으면 그 아이템은 무시)
2. 주사위를 굴린다 (서버, crypto RNG) → rolls[]
3. total/success를 rules.check 방식으로 계산 (엔진 resolveCheck, 순수 함수)
   보정 = stat 값 기반 보정 + Σ item.check_bonus + Σ 활성 임계값 check_modifier
4. 결과에 따라 always + on_success | on_failure (| on_critical_*) 묶음을 validateAndApply
5. state_logs 기록: rolls, total, difficulty, outcome, applied effects
```

### 6.3 2차 호출: 서술 (`narration`)

입력은 *확정된* 결과(판정 결과, 적용된 Effect, 거부된 내역, 변경 후 상태)다. 출력은 다음과 같다.

```json
{
  "post": {
    "kind": "gm_narration",
    "body": "창틀의 유리 조각이 손바닥을 스쳤지만…",
    "mentions": ["char_a"]
  }
}
```

- 2차 응답에는 Effect가 **없다**. 2차에서 상태를 바꿀 방법은 없다.
- 서술은 적용된 결과와 모순되면 안 된다(**미정**: 모순 감지 방법. 우선은 프롬프트 지시만 한다).
- 플레이어 캐릭터의 대사·감정·행동을 대신 쓰지 않는다.

---

## 7. 훅 규칙 (`worlds/<id>/hooks.ts`)

데이터로 표현할 수 없는 특수 규칙만 훅으로 쓴다.

```ts
import type { Effect } from '@worldforus/engine';
import type { WorldHooks, HookContext } from '@worldforus/engine/hooks'; // M2에서 추가

export const hooks: WorldHooks = {
  on_day_end(ctx: HookContext): Effect[] {
    // 예: 특정 플래그가 켜져 있으면 모든 캐릭터의 어떤 meter를 추가로 1 깎는다
    if (ctx.state.flags['world.event_x'] !== true) return [];
    return Object.values(ctx.state.characters)
      .filter((c) => c.status !== 'dead')
      .map((c) => ({ type: 'modify_meter', target: c.id, meter: 'stamina', delta: -1, reason: 'event_x' }));
  },
};
```

| 규칙 | 내용 |
|---|---|
| 반환값 | **반드시 `Effect[]`만.** 상태를 직접 수정하지 않는다 (`ctx.state`는 `Readonly`로 깊게 동결됨) |
| 순수성 | 네트워크·DB·파일·`Date.now()`·`Math.random()` 금지. 난수는 `ctx.random()`(서버가 seed를 주고 기록함) |
| 이벤트 | `on_action_resolved`, `on_day_end`, `on_meter_threshold` (추가하려면 ADR) |
| 검증 | 반환한 Effect는 `source: hook`으로 validator를 거친다. 상한도 적용된다 |
| 시간 | 훅 하나는 50ms 이내 (**미정**: 강제 방법) |
| 신뢰 | 훅은 레포에 커밋된 코드만 쓴다. 런타임에 업로드된 훅은 실행하지 않는다 |
| 보고 | `/new-world` 중에 Effect로 표현 못 하는 규칙을 발견하면 훅으로 억지로 만들지 말고 목록으로 보고한다 |

---

## 8. 미정 사항

- 조우 진행·종료 수단: 현재 어휘에는 조우를 **끝내는** Effect(`end_encounter`)나 적 상태를 바꾸는 Effect가 없다. M6 전에 ADR로 결정한다.
- 세계관별 상태이상(`add_condition` / `remove_condition`) 도입 여부.
- 부분 성공(partial success) 단계 지원 여부.
- 2인 행동 처리 순서의 공정성 규칙.
- 서술-결과 모순 감지.
