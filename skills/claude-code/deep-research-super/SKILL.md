---
name: deep-research-super
description: >
  모호하고 정답이 정해지지 않은 고난도 기술·정책·현실·아키텍처 난제에서 최선책과 독립 차선책(Zero-Shared-SPOF)을
  도출하기 위해 2계정(Account A·B, Gemini 4 Neon, 외부 API $0) A2A 서버리스 파이프라인(Pure-Google v5)에 위임하고,
  Google Docs + 로컬 마크다운 실행 플레이북과 압축 요약을 회수해 Claude Code 토큰을 절약한다.
---

# `deep-research-super` (2계정 슈퍼 딥리서치 v5 · Pure-Google 적응형 돌파 엔진 — Claude Code)

## 언제 이 스킬을 사용하는가?
- 단일 웹 검색이나 1회 딥리서치(`deep-research-web`)로 풀리지 않는 **모호하고 명료한 정답이 없는 고난도 기술·정책·현실 돌파 난제**
- `SPEC_CONTRACT` 구조화(`SOLUTION_FREE_GOAL` vs `REQUESTED_MEANS`, `[REAL_LIMIT|INHERITED_LIMIT|UNVERIFIED]` 태깅) + 이중 정찰 + XY 전제 파괴 + 정면·측면 돌파(백지 재조립·최소 작동 기준선 컷) + 교차 저격(평문 3문장 인과·과잉복잡도 감사) + 조건부 `Discard-All` 재진화 + `Zero-Shared-SPOF` 플랜 B + 독립 3티어 Triage QA까지 필요할 때
- **보안 금지**: `.env`, API 키, 비밀번호, 개인정보, 사내 기밀·실제 도메인·이메일 주소는 반드시 제거/일반화한다.

## 실행 절차 (약 38~58분 소요 · 비동기 발사 권장)

### 1단계: 비동기 발사 (`--async`)
```bash
PY=$(command -v python3 || command -v python)
"$PY" "$HOME/.ur_solver/ur_solver.py" send \
  --title "<30자 이내 핵심 제목>" \
  --problem "핵심 목표: ... / 성공 기준: ... / 환경 제약: ... / 절대 불가 조건: ..." \
  --scout-a "공식 스펙·규정·아키텍처 경계 및 정면 돌파 초점" \
  --scout-b "실전 장애·현장 사례·숨은 벽 및 XY 전제 파괴/측면 우회 초점" \
  --async --approved
```

- `--approved`: 사용자 명시 승인 게이트(미지정 시 차단; 기본 일일 4회·10분 쿨다운·`.send.lock` 적용)

- `--max`: 비상 8회차 슬롯(`JUDGE_REWRITE`) 허용
- `--raw-a2a`: Wave 5에서 로컬 코딩 에이전트용 초압축 영문/코드 번들(`DEEP_BREAK_FINAL`) 회수

### 2단계: 결과 회수 (`fetch`)
약 40~55분 후 또는 완료 메일 수신 시 실행:
```bash
PY=$(command -v python3 || command -v python)
"$PY" "$HOME/.ur_solver/ur_solver.py" fetch <CLIENT_REQ_ID>
```

- 전체 원문은 `~/.ur_solver/reports/<JOB_ID>.md`에 저장되고, 표준출력에는 70~85% 압축 요약 + `QA_VERDICT` + `GOOGLE_DOCS_URL` + `DRIVE_FOLDER_URL` + `URL_HEALTH_AUDIT`가 반환된다.

### 상태 확인
```bash
PY=$(command -v python3 || command -v python)
"$PY" "$HOME/.ur_solver/ur_solver.py" status
```
