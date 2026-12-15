# ROADMAP — 마일스톤

각 마일스톤은 여러 PR로 나뉜다(한 PR에 한 가지 일). 완료 조건을 모두 만족해야 다음으로 넘어간다.

## M0 — 설계 문서와 레포 뼈대

- [x] CLAUDE.md, docs/ 전체, ADR 0001~0003
- [x] 모노레포(pnpm workspaces) 뼈대, lockfile
- [x] `packages/engine/src/index.ts` Effect 타입이 ENGINE_CONTRACT와 일치 (계약 테스트)
- [x] `worlds/_template/`, `schemas/world-pack.schema.json` 초안
- [x] `.claude/` 훅·커맨드·리뷰 에이전트, `.github/` CI·템플릿
- [x] `pnpm install`, `pnpm test` 통과

## M1 — 엔진 코어

순수 TS. I/O 없음. 테스트 먼저.

- [ ] `CampaignState`, `WorldPack`(로드된 정의) 타입
- [ ] `validateAndApply`: Effect 11종 전부의 검증 규칙과 오류 코드 (ENGINE_CONTRACT 4절)
- [ ] 묶음 단위 전부 아니면 전무, 순차 가상 상태 검증, clamp
- [ ] meter 임계값 / `on_zero` / `on_max` 파생 효과, 연쇄 깊이 제한
- [ ] `resolveCheck`: `sum_vs_difficulty`, `roll_under`, critical
- [ ] 시계 진행과 일일 처리(훅·이벤트 제외)
- [x] 엔진 코드에 세계관 용어가 없는지 검사하는 테스트(금지어 목록)
- **완료 조건**: 픽스처 월드 2개(성격이 다른 것)로 모든 Effect의 성공·거부 테스트 통과, 커버리지 90% 이상

## M2 — 월드팩 로더

- [ ] YAML 로더 + 스키마 검증 (나머지 파일 스키마 추가)
- [ ] 참조 무결성 검사 (id 존재, 연결 대상, spot 유일성, 자리표시자 사용 위치)
- [ ] 훅 인터페이스 `WorldHooks`, `HookContext`, seed 기반 `ctx.random()`
- [ ] `pnpm validate:worlds`, `pnpm test:worlds` 실제 구현
- [ ] 첫 월드팩(좀비 아포칼립스) 최소 버전: 장소 5개, 아이템 10개
- **완료 조건**: CI의 `validate-worlds.yml`이 실제로 검증하고, 일부러 깨뜨린 월드팩을 거부한다

## M3 — LLM 연결

- [ ] Edge Function `resolve-scene` (상태 저장 없이 메모리 상태로 시작)
- [ ] 프롬프트 조립기 (ARCHITECTURE 4절 순서)
- [ ] 1차 응답 JSON Schema 검증, 실패 시 1회 재시도
- [ ] 서버 주사위 + `resolveCheck` + `validateAndApply`
- [ ] 2차 서술 호출
- **완료 조건**: CLI나 테스트 페이지에서 행동 한 줄을 넣으면 판정 → Effect 적용 → 서술이 나온다. 거부 케이스도 처리된다

## M4 — 저장과 시간

- [ ] Supabase 마이그레이션 (DATA_MODEL 기준), RLS
- [ ] 상태 로드/저장, `state_logs` 트랜잭션
- [ ] `advance-day`: 일일 처리 6단계, 일일 요약, 공지
- [ ] 롤백 함수
- **완료 조건**: 3일차까지 진행한 캠페인을 1일차 특정 시점으로 롤백하면 상태가 정확히 복원된다

## M5 — 멀티플레이

- [ ] Auth, 캠페인 초대, `campaign_members`
- [ ] `pending_actions` 제출, 2인 일괄 처리, 타임아웃
- [ ] 중복 실행 방지 락
- [ ] Realtime 구독
- **완료 조건**: 두 브라우저에서 동시에 제출하면 한 장면으로 처리되고, 한 명만 제출해도 타임아웃 후 처리된다

## M6 — 조우

- [ ] 조우 진행·종료 Effect에 대한 ADR (ENGINE_CONTRACT 8절 미정 사항)
- [ ] 라운드 처리, 이탈 판정, 결말 효과
- **완료 조건**: 조우 시작 → 라운드 진행 → 승리/패배/이탈 세 결말이 모두 테스트된다

## M7 — 타임라인 UI

- [ ] Vue 3 (Options API) + Pinia + SCSS
- [ ] 타임라인(포스트 종류별 카드, 판정 결과 카드), 캐릭터 시트(월드팩 정의로 동적 렌더링), 지도(노드 그래프)
- [ ] 배포 대상(Vercel/Netlify) 결정, PR 미리보기 배포
- **완료 조건**: 미리보기 배포에서 2인이 하루치 플레이를 끝까지 할 수 있다

## M8 — 두 번째 월드팩 (재사용성 검증)

- [ ] 좀비물과 성격이 다른 세계관 (예: 마법학교) 월드팩
- [ ] **엔진 코드 변경 0줄**로 플레이 가능
- **완료 조건**: 두 월드팩 모두 `validate:worlds`·`test:worlds` 통과, 엔진 diff 없음. 엔진 변경이 필요했다면 그 목록과 ADR이 있다
