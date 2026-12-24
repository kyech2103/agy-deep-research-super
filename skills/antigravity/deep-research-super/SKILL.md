---
name: deep-research-super
description: >
  모호하고 정답이 정해지지 않은 고난도 기술·정책·아키텍처 난제에서 최선책과 독립 차선책(Zero-Shared-SPOF)을
  도출하기 위해 2계정(Account A·B, 각 6슬롯 총 12개 격리 `4 Neon` 워커, 외부 API $0) Dual-Track v7 파이프라인
  (PC 로컬 Hyper-Parallel Zero-Wait 엔진 + PC-OFF 모바일/웹 서버리스 Cloud v7)에 위임하고,
  Google Docs + 로컬 마크다운 실행 플레이북을 회수하며 에이전트에는 압축 요약만 반환한다.
---

# `deep-research-super` (v7 Dual-Track · Hyper-Parallel 3-Wave & Cloud Serverless — Antigravity)

## 언제 이 스킬을 사용하는가?
- 단일 웹 검색이나 1회 딥리서치로 해결되지 않는 **모호하고 정답이 없는 고난도 기술·정책·환경·아키텍처 난제**를 끝까지 돌파해야 할 때
- 9개 검증 OSS·공식 레퍼런스(`deer-flow`, `STORM`, `gpt-researcher`, `Alibaba-NLP/DeepResearch`, `dzhng`, `google-gemini`, `open_deep_research`, `adk-samples`, `node-DeepResearch`) 기법을 결합한 8-Gate 검수 + Zero-Shared-SPOF 플랜 B + HTTP 404/PyPI/npm 실존 검증까지 필요할 때

> **사용하지 말 것**: 단순 로컬 코드 수정이나 몇 분 내 끝나는 단일 문서 조회.
> **보안 금지**: `.env`, API 키, 비밀번호, 개인정보, 사내 기밀·실제 이메일은 절대 브리프에 포함하지 않는다.

## 실행 모드 및 트랙 선택

| 트랙 / 옵션 | 소요 시간 | 호출 규모 | 특징 |
| :--- | :--- | :--- | :--- |
| **PC Local `--mode quick`** | 약 5–8분 | 3–4회 | 2-스카우트 Wave 1 + 조건부 QA |
| **PC Local `--mode ultra` (기본)** | 약 12분 | 10–12회 | STORM 페르소나 + Markov Reflection + Wave 2 결투 + 8-Gate + 상시 QA |
| **Cloud `--cloud` / 모바일 `[UR-PLAN*]`** | ~22–35분 | 5–12회 | PC가 꺼져 있어도 Apps Script가 12슬롯 `4 Neon`으로 완전 서버리스 실행 |

## 실행 절차 (AGY CLI)

1. 상태 점검:
   ```bash
   python ~/.ur_solver/ur_solver.py status
   ```
2. 사용자 승인(`--approved`) 후 비동기 발사 (`--async` + `schedule` 타이머 또는 `--wait`):
   ```bash
   python ~/.ur_solver/ur_solver.py send \
     --title "<30자 이내 핵심 제목>" \
     --problem "핵심 목표: ... / 성공 기준: ... / 제약 조건: ..." \
     --mode ultra --async --approved
   ```
   `--problem`에는 관련 프로그램의 설치 버전과 꼭 지켜야 할 조건(예: 로그인된 브라우저 사용)을 적으세요. OS 에디션과 요청에 언급된 주요 도구 버전은 자동 첨부되며(`ENV_ATTACHED`), 승인받을 때 이 사실도 알리세요.
   - 24시간 안에 똑같은 요청을 보내면 저장된 보고서를 바로 돌려줍니다(`CACHE: HIT`, 한도 미사용). 최신 정보가 중요하면 `--fresh` 추가.
   - PC 오프라인 서버리스 실행이 필요하면 `--cloud` 추가.
   - 코딩 에이전트 직결 초압축 영문/코드 스펙이 필요하면 `--raw-a2a` 추가.
3. 결과 회수:
   ```bash
   python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID>
   ```
   - `STATUS: PREVIEW_QA_PENDING`은 QA 팩트체크 전 미리보기입니다. 사용자에게 그렇게 알리고, QA 반영본은 `fetch <CLIENT_REQ_ID> --final --wait 600`으로 받습니다.
   - 전체 보고서는 `~/.ur_solver/reports/<JOB_ID>.md` 및 Google Docs/Drive `UltimateResearch`에 저장됩니다.
