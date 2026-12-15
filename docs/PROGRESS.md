# PROGRESS

> 세션을 시작하면 이 파일을 가장 먼저 읽는다. PR 전에 갱신한다.

## 현재 마일스톤

**M1 — 엔진 코어** (진행 중)

## 최근 완료

- **validator 공통 규칙 + `modify_meter`** (`claude/project-thread-aaoba7`)
  - `src/validator/schema.ts`: `checkSchema(unknown)` → `SCHEMA_INVALID`(객체 아님, 알 수 없는 type, 빠진·잘못된 타입·추가 필드). 11종 필드 정의 `EFFECT_FIELDS`. 값의 범위는 보지 않는다
  - `src/validator/values.ts`: `checkNonZeroInt`, `checkPositiveInt`(`INVALID_VALUE`), `checkDeltaLimit`(`DELTA_LIMIT`, system 면제)
  - `src/validator/actors.ts`: `checkActors` → `ACTOR_NOT_ACTIVE` / `UNKNOWN_ID` (묶음 결과에 싣는 방법은 묶음 처리에서)
  - `src/validator/context.ts`(`ValidationContext`, `EffectSource`), `src/validator/applied.ts`(`AppliedEffect`, DATA_MODEL `state_logs.applied` 모양)
  - `src/validator/modify-meter.ts`: `validateModifyMeter`(대상 → meter → 값 → 상한 순), `applyModifyMeter`(clamp, 불변, 파생 효과 없음)
  - ENGINE_CONTRACT 4.1(`AppliedEffect` 모양)·4.2-1(스키마 검사 범위) 보충
  - 테스트: `test/validator-schema.test.ts`, `test/validator-common.test.ts`, `test/validator-modify-meter.test.ts`
- **묶음 내 사망 처리 순서 + 공통 대상 검사** (`feat/validator-target-dead`)
  - ADR-0004: 파생 효과(`on_zero`/`on_max`/임계값)는 묶음이 끝난 뒤 별도 `system` 묶음으로 처리. 발동은 묶음 시작 값과 끝 값 비교
  - ENGINE_CONTRACT 3.1·3.4·4.2·4.3·5.1 수정 (3.4 `remove_item`에도 "사망 아님" 추가: 4.3 공통 규칙에 맞춤)
  - `src/validator/errors.ts`(`ValidationErrorCode`, `ValidationIssue`), `src/validator/target.ts`(`checkTarget`: `UNKNOWN_ID`, `TARGET_DEAD`, `set_status` 예외)
  - 테스트: `test/validator-target.test.ts`
- **엔진 상태 타입 정의** (`feat/engine-state-types`)
  - `src/state.ts`(`CampaignState`, `phaseOf`), `src/world.ts`(정규화된 `WorldPack`, `DEFAULT_LIMITS`)를 `src/index.ts`에서 재노출
  - 픽스처 월드 2개(`test/fixtures/`): A는 `sum_vs_difficulty` 2d6·carry slots·death permanent·limits 기본값, B는 `roll_under` 1d20·carry none·death revivable·limits 변경. 테스트용 `makeState(world, opts)`
  - 테스트: 픽스처 참조 무결성(검사기 자체의 탐지 테스트 포함), `makeState` 초기값, `phaseOf` 세 경우
  - ENGINE_CONTRACT 2.3을 "확정본은 `state.ts`"로 고치고 2.4(WorldPack 정규화 형태) 추가
- **엔진 금지어 테스트** (`feat/engine-forbidden-terms`): `packages/engine/test/forbidden-terms.test.ts`가 `src/**`에서 세계관 용어(영어는 단어 단위, camel/snake 분해 포함, 한국어는 부분 문자열)를 찾으면 실패한다. 주석도 검사한다
- **M0 설계 문서와 레포 뼈대** (`feat/m0-foundation`)
  - CLAUDE.md, docs 7종, ADR 0000~0003
  - pnpm 모노레포, `packages/engine` Effect 타입 11종 + 계약 테스트(문서 ↔ 코드 대조)
  - `worlds/_template/`, `schemas/world-pack.schema.json`
  - `.claude/` (SessionStart 훅, 커맨드 3종, rules-reviewer), `.github/` (CI 2종, 템플릿)

## 진행 중

- 없음

## 다음 할 일 (M1 첫 이슈 후보)

1. **validator: 묶음 처리** (`validateAndApply`): 스키마 → 행동자 → Effect별 검증을 순차 가상 상태로, 전부 아니면 전무, `max_effects_per_batch`, 묶음 뒤 파생 묶음(ADR-0004, `CHAIN_DEPTH`). 행동자 오류의 `index` 표기도 여기서 정한다
2. 나머지 Effect 10종 검증 (Effect 하나당 PR 하나. `modify_stat`은 `modify_meter`와 같은 틀)

## 메모 (미정 사항)

| 항목 | 위치 | 결정 시점 |
|---|---|---|
| 조우를 끝내는 Effect(`end_encounter`)와 적 상태 변경 수단이 어휘에 없음 | ENGINE_CONTRACT 8절 | M6 전 ADR |
| 세계관별 상태이상 Effect(`add_condition`) 도입 여부 | ENGINE_CONTRACT 2.1 | 필요해질 때 ADR |
| 부분 성공 단계 | ENGINE_CONTRACT 8절 | M1 `resolveCheck` 전 |
| 2인 행동 적용 순서의 공정성 (현재: 제출 순) | ENGINE_CONTRACT 5.3 | M5 |
| 서술-결과 모순 감지 | ENGINE_CONTRACT 6.3 | M3 |
| 훅 실행 시간 제한 강제 방법 | ENGINE_CONTRACT 7절 | M2 |
| spot 루팅을 서버가 굴리는 방식 (제안 상태, 확인 필요) | WORLD_PACK_SPEC 5절 | M2 |
| 아이템 사용 효과를 데이터로 강제할지 (`use_hint`) | WORLD_PACK_SPEC 4절 | M3 |
| 조우 라운드 해결 방식 | WORLD_PACK_SPEC 6절 | M6 |
| 2인 동시 행동 제한 시간 기본값 | ARCHITECTURE 6절, DATA_MODEL | M5 |
| 타임아웃 감지 수단 (pg_cron vs scheduled function) | ARCHITECTURE 6절 | M5 |
| 최근 포스트 N 기본값 (가안 20), 요약 길이 기준 | ARCHITECTURE 4·5절 | M3~M4 |
| 판정 불필요 + Effect 없음일 때 2차 서술 호출 여부 | ARCHITECTURE 3.1 | M3 |
| meter 임계값 1회 발동 추적 저장 방식 | DATA_MODEL | M4 |
| 누적 요약 저장 방식 | DATA_MODEL | M4 |
| `visible: false` meter 필터 방식 (뷰 vs 함수) | DATA_MODEL | M4 |
| 롤백 시 포스트 처리 | DATA_MODEL 5절 | M4 |
| 공용 창고, 캠페인당 복수 캐릭터 | DATA_MODEL | 필요해질 때 |
| 배포 대상 (Vercel vs Netlify) | ARCHITECTURE 8절 | M7 |
