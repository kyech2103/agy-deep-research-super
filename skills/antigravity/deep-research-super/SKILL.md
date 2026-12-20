---
name: deep-research-super
description: >
  모호하고 정답이 정해지지 않은 고난도 기술·정책·현실·아키텍처 난제에서 최선책과 독립 차선책(Zero-Shared-SPOF)을
  도출하기 위해 2계정(Account A·B, Gemini 4 Neon, 외부 API $0) A2A 서버리스 파이프라인(Pure-Google v5:
  Wave 0 SPEC_ROUTER + 6-Wave 풀 병렬 + 조건부 Wave 4.5 Discard-All 신선 컨텍스트 재진화 + Flash-Lite 무음 강등 카나리 게이트
  + 독립 3티어 Triage QA + HTTP 404 기계 검수)에 위임하고, Google Docs + 로컬 마크다운 실행 플레이북을 회수하며
  에이전트에는 압축 요약만 반환해 AGY 토큰을 절약한다.
---

# `deep-research-super` (2계정 슈퍼 딥리서치 v5 · Pure-Google 적응형 돌파 엔진 — Antigravity)

## 언제 이 스킬을 사용하는가?
- 단일 웹 검색, 1회 딥리서치(`deep-research-web`), 일반 Gemini 채팅 Deep Research로 해결되지 않는 **모호하고 명료한 정답이 없는 막힌 기술·정책·현실·환경 벽을 끝까지 우회·돌파**해야 할 때
- 문제 정의부터 모호한 상황에서 `SPEC_CONTRACT` 구조화 + 이중 정찰 + XY 전제 파괴 + 정면·측면 돌파 + 상호 교차 저격 + **조건부 Discard-All 재진화 & Zero-Shared-SPOF 플랜 B** + 독립 3티어 팩트체크 QA까지 필요할 때
- 외부 API 추가 과금 없이(\$0) AGY 컨텍스트 토큰을 아끼면서 완결 실행 플레이북 + Google Docs 보고서를 얻고 싶을 때

> **사용하지 말 것**: 4~12분 내 끝나는 일반 코딩 조사/설계 검토(`deep-research-web` 사용) 또는 단순 로컬 코드 수정.
> **보안 금지**: `.env`, API 키, 비밀번호, 개인정보, 사내 기밀·실제 도메인·이메일 주소는 반드시 일반화해 입력한다.

## 아키텍처 요약 (Pure-Google v5 · 11~13호출 · 외부 API \$0)
- **Wave 0 (순차 1)**: `SPEC_ROUTER` (Account A) — 모호한 요청을 `SPEC_CONTRACT`(`SOLUTION_FREE_GOAL` vs 교체 가능한 `REQUESTED_MEANS`, 제약 `[REAL_LIMIT|INHERITED_LIMIT|UNVERIFIED]` 태깅) + 최대 3개 `ASSUMPTION_BRANCHES`로 고정하고 `MODE_S` / `MODE_P` 동적 라우팅
- **Wave 1 (병렬 2)**: `BONE_SCOUT` (A, 공식 스펙 + `INHERITED_LIMIT` 유효성 재검증) || `FLESH_SCOUT` (B, 실전 장애/사례 + 관행·통념 감사) → 불변 `00_evidence_ledger.json` (5단어+ Verbatim Quote)
- **Wave 2 (병렬 2)**: `ADVERSARIAL_KILLER` (A, Absence-First 반증 + `PRIMARY_SPOF_SET` + `Cheapest Kill-Test`) || `CONSTRAINED_REFRAMER` (B, `SOLUTION_FREE_GOAL` + `REAL_LIMIT` 기준 3중 족쇄 + Zero-Shared-SPOF 축 발굴) → `00_meta_review.json` 자동 추출
- **Wave 3 (병렬 2)**: `BREAK_FRONTAL` (A, Minimum-Viable-Baseline 델타 점검) || `BREAK_LATERAL` (B, 백지 재조립 Ground-Up Rebuild + Minimum-Baseline 점검) — `META_REVIEW_RULES` 역주입 + NGT 완전 블라인드 독립 설계
- **Wave 4 (병렬 2)**: `CROSS_AUDIT_LATERAL` (A → B 측면안 저격) || `CROSS_AUDIT_FRONTAL` (B → A 정면안 저격) — 동조 금지 + 추가 원문 검색 + 전문용어 제거 3문장 인과·과잉복잡도 감사 의무화
- **Wave 4.5 (조건부 병렬 2 — Discard-All 신선 컨텍스트 재진화)**: Wave 4에서 하나라도 `NEEDS_PATCH`/`KILLED` 판정 시 자동 발동 → `REEVOLVE_PRIMARY` (A, 전 결함 1:1 패치 + Anti-Bloat 델타 컷) || `REEVOLVE_PLANB_SPOF` (B, 주력안과 공유 장애점=0인 독립 플랜 B)
- **Wave 5 (순차 1)**: `CLEAN_JUDGE` (A) — 익명화 + Absence-First Veto + `SOLUTION_FREE_GOAL` 기준 동적 RACE Pairwise + Minimum-Baseline 델타 컷 + Temporal Drift Check + `CoT-List` 8~12회 검증 → 완결 한국어 플레이북
- **Wave 6 (순차 1)**: `TRIAGE_QA` (B) — 삭제 권한 없는 사전 루브릭 3티어(`SUPPORTED` / `FLAGGED_UNVERIFIED` / `CONTRADICTED_WITH_QUOTE`) 감수 + HTTP 404 기계 검수 + Google Docs 저장

## 실행 절차 (권장: 비동기 발사 → `schedule` 자동 회수)

파이프라인은 Pure-Google v5 (11~13호출)로 **약 38~58분** 소요되므로, AGY에서는 **`--async` 발사 후 `schedule` 타이머(약 45분 / 2700초) 또는 사용자 요청 시 `fetch` 회수**가 가장 안전합니다.

### 1단계: 고해상도 브리프 작성 후 비동기 발사
```bash
python ~/.ur_solver/ur_solver.py send \
  --title "<30자 이내 핵심 제목>" \
  --problem "핵심 목표: ... / 성공 기준: ... / 환경 제약: ... / 절대 불가 조건: ..." \
  --scout-a "공식 스펙·규정·아키텍처 경계 및 정면 돌파 초점" \
  --scout-b "실전 장애·현장 사례·숨은 벽 및 XY 전제 파괴/측면 우회 초점" \
  --async --approved
```

- `--approved`: 사용자 명시 승인 게이트(미지정 시 발송 차단; 기본 일일 4회 상한 + 10분 쿨다운 + `.send.lock` 동시 발송 락 적용).

- `--max`: Wave 5 품질 게이트 미달 시 계정당 비상 8회차 슬롯(`JUDGE_REWRITE`)까지 허용합니다.
- `--raw-a2a`: Wave 5에서 한국어 플레이북 대신 로컬 에이전트 직결 초압축 영문/코드 번들(`DEEP_BREAK_FINAL`)을 회수합니다.

### 2단계: 결과 회수 (`fetch`)
```bash
python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID>
```

- 완료 시 전체 원문(Wave 6 3티어 QA 리포트 포함)은 `~/.ur_solver/reports/<JOB_ID>.md`에 저장되고, `stdout`에는 **압축 요약 + `QA_VERDICT` + `EXECUTION_MODE` + `GOOGLE_DOCS_URL` + `DRIVE_FOLDER_URL` + `URL_HEALTH_AUDIT` + `SAVED_REPORT`**가 출력됩니다.

### 상태 확인
```bash
python ~/.ur_solver/ur_solver.py status
```
