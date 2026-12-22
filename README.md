# agy-deep-research-super (v7 · Dual-Track Hyper-Parallel & Cloud Serverless)

> [!CAUTION]
> **면책 및 계정 보호 안내 (Disclaimer)**:
> 이 저장소의 코드는 두 개의 개인 Google 계정을 Gmail, Google Apps Script, Drive/Docs 및 Gemini 예약 작업(Scheduled Actions)으로 연동하는 **개인 실험용 오케스트레이션 도구**입니다.
> 서비스 약관(ToS) 해석, 계정 일시 제한, 스팸 필터링, 쿼터 소진 등에 대한 책임은 전적으로 사용자 본인에게 있습니다. 반드시 **전용 테스트/자동화 계정 2개**만 사용하고, 본 계정·업무 계정·민감한 개인정보·사내 기밀은 입력하지 마세요.

외부 유료 Search/LLM API 비용 **\$0**로 동작하는 **Dual-Track 12슬롯 `4 Neon` 딥리서치 오케스트레이터**입니다.

- **PC 켜짐 (Track 1 · Local Zero-Wait)**: 로컬 Python 오케스트레이터([ur_solver.py](scripts/ur_solver.py))가 Account A IMAP Draft + Account B Web App 브리지를 직접 폴링합니다. 3-Wave 병렬 리서치, 8-Gate 검수, HTTP/PyPI/npm 실존 확인을 거쳐 Google Docs와 로컬 Markdown을 만듭니다. `--quick`은 실측 약 5–8분입니다([소요 시간](#소요-시간)).
- **PC 꺼짐 (Track 2 · Cloud Serverless)**: 모바일/웹 Gemini에서 Gmail에 `[UR-PLAN*]` 또는 `[UR-START]`를 올리면 Account A/B의 Apps Script([master.gs](apps-script/master.gs), [worker.gs](apps-script/worker.gs))가 **12개 격리 `4 Neon` 슬롯**을 15분 쿨다운·크로스 계정 Cold-Spill로 지휘해 **약 22–35분** 내 Google Docs + `[UR 완료]` 메일을 보냅니다.
- **모바일 ↔ PC 실시간 브리지 ([ur_web_bridge.py](scripts/ur_web_bridge.py))**: PC가 켜져 있을 때 모바일/웹 Gemini에서 `[UR-V7]`으로 요청하면 PC 엔진이 처리한 뒤 회신합니다.

---

## v5 → v7 주요 진화 요약

| 영역 | v5 (구버전 Pure-Google) | **v7 (Dual-Track · 9-Repo Benchmarked)** |
| :--- | :--- | :--- |
| **PC 실행 속도** | 약 38–58분 (Apps Script 1분 폴링 대기) | `--quick` 실측 약 5–8분, `--super` 약 12분 예상 ([소요 시간](#소요-시간)) |
| **PC 오프라인 모바일** | 6~7-Wave 고정 루프 | **Cloud v7 3-Wave** (Pre-Scout + STORM + Markov Reflection + 8-Gate) |
| **모드 선택** | 단일/MAX | **`--quick`** / **`--super`** (기본) / **`--ultra`** / **`--raw-a2a`** / **`--cloud`** |
| **탐색 다양성** | 고정 Bone/Flesh 스카우트 | **STORM 동적 페르소나 + Jina 4-Layer 직교 분해 + Reject-First + Beast Mode** |
| **컨텍스트 오염 차단** | Wave 4.5 조건부 전체 리셋 | **Wave 간 Markov Barrier Reflection** (`ALREADY_VISITED_URLS`, `uncovered_aspects`, `active_disputes`) |
| **지각 워커 방어** | 18~24분 타임아웃 대기 | **정족수 + 짧은 유예**: PC는 5/6명 + 20초 또는 3/4명 + 65초, 클라우드는 3분 |
| **품질 및 축소 방어** | 5항목 게이트 + Wave 6 Triage | **8-Gate 자동 감사** + **404/PyPI/npm 실존 검사** + **`0.95x` Anti-Shrink + `## 0.` Top Errata** |
| **Gmail 위생** | 리다이렉트 해제 + 추적 꼬리 제거 | **이중/연쇄 인코딩 추적 꼬리 + 한국어/영문 자동 인용 답장 꼬리(`작성:`/`wrote:`) 제거**, Gmail이 링크로 바꾼 코드(`app.post`, `asyncio.run` 등) 복원 |
| **결과 확인** | 완료까지 대기 | QA 전 **미리보기** 공개, `fetch --final`로 최종본 대기, 똑같은 요청은 24시간 캐시(`--fresh`로 무시) |
| **초기 세팅 난이도** | 수동 `.env` / 스크립트 수정 | **[setup_wizard.py](scripts/setup_wizard.py) 원스톱 위자드** (`deploy_ready/` 자동 생성) |

---

## Dual-Track 전체 아키텍처

```mermaid
flowchart TD
    U["사용자 (Antigravity / Claude Code / 모바일·웹 Gemini)"] -->|"ur_solver.py send"| CACHE{"24시간 안에 똑같은 요청?"}
    CACHE -->|"예: 저장된 보고서 재사용"| U
    CACHE -->|"아니오 또는 --fresh"| PC["Track 1: PC 엔진 (ur_solver.py)"]
    U -->|"PC 켜짐: [UR-V7] 메일·Draft"| WB["Web Bridge (ur_web_bridge.py)"]
    WB --> PC
    U -->|"PC 꺼짐: [UR-PLAN*] / [UR-START]"| GAS_A["Track 2: Account A Apps Script (master.gs)"]

    PC -->|"URL6-* 요청 메일 (SMTP)"| SLOTS["Gemini 4 Neon 예약 작업 12개 (A: S0~S5 / B: S0~S5)"]
    GAS_A -->|"UR-* 요청 메일"| SLOTS

    SLOTS -->|"A 답변 Draft: IMAP으로 회수"| PC
    SLOTS -->|"B 답변 Draft"| GAS_B["Account B Web App (worker.gs)"]
    SLOTS -->|"A 답변 Draft (UR-*)"| GAS_A
    GAS_B -->|"poll 응답 (URL6-*)"| PC
    GAS_B -->|"답변 전달 (UR-*)"| GAS_A

    PC -->|"publish_job"| DOCS["Google Docs + Drive 보관"]
    PC -->|"로컬 .md + 요약 (미리보기 → 최종본)"| U
    GAS_A --> DOCS
    GAS_A -->|"[UR 완료] 메일"| U
```

## v7 3-Wave 초병렬 리서치 파이프라인

```mermaid
flowchart TD
    W0["Wave 0: 요구사항 추출, 링크·패키지 사전 확인, 페르소나 배정"] --> W1["Wave 1: 병렬 조사 (quick 2명 / super·ultra 4~6명)"]
    W1 -->|"정족수 + 짧은 유예"| MB["Barrier: 근거 압축, 링크·PyPI·npm 실존 확인"]
    MB --> Q2{"Wave 2가 필요한가?"}
    Q2 -->|"ultra, 또는 super에서 빈틈·분쟁·죽은 링크 발견"| W2["Wave 2: 4명 교차 반박 + 플랜 B"]
    Q2 -->|"quick, 또는 super에서 빈틈 없음"| W3["Wave 3: 종합 판정"]
    W2 --> W3
    W3 --> G["8-Gate 기계 검수"]
    G --> Q3{"QA가 필요한가?"}
    Q3 -->|"super·ultra는 항상, quick은 검수에서 문제 발견 시"| PV["미리보기 공개 (PREVIEW_QA_PENDING)"]
    PV --> QA["Wave 3.5: QA 팩트체크 + 수정본 병합"]
    Q3 -->|"quick 통과"| OUT["최종 보고서: Markdown + Google Docs"]
    QA --> OUT
```

위 그림은 PC 트랙입니다. 클라우드 트랙은 Wave 2가 2명이고, QA는 8-Gate를 통과하지 못했을 때만 실행하며, 미리보기와 캐시가 없습니다.

## 소요 시간

| 실행 | 시간 | 근거 |
| :--- | :--- | :--- |
| `--quick` | 약 5–8분 | 같은 질문 실측 3회: 278초, 290초, 484초(슬롯 필터 설정 오류가 있던 실행) |
| `--super` | 약 12분 예상, 첫 보고서는 약 9분 | 이전 실행(1,203초) 로그 재생 결과이며, **현재 버전의 실제 실행으로는 아직 확인하지 않음** |
| `--ultra` | 측정값 없음 | Wave 2와 QA가 항상 실행되어 `--super`보다 오래 걸릴 수 있음 |
| 24시간 안에 똑같은 요청 | 약 1초 | 저장된 보고서 재사용 |

Gemini 응답 속도에 따라 달라집니다. `python tests/bench_replay.py super`로 네트워크와 쿼터를 쓰지 않고 로그 재생을 다시 해볼 수 있습니다.

---

## 9개 검증 OSS·공식 아키텍처 벤치마크

세부 매핑은 [docs/BENCHMARK_REFERENCES.md](docs/BENCHMARK_REFERENCES.md)를 참고하세요.

| 참고 레퍼런스 | Star / 구분 | v7 반영 메커니즘 |
| :--- | :--- | :--- |
| `bytedance/deer-flow` | 86,675★ | Pre-Scout 환경 실존 검사 및 검증 루프 통합 |
| `stanford-oval/storm` | 32,080★ | 주제·도메인 신호 기반 동적 다중 페르소나 스카우트 배정 |
| `assafelovic/gpt-researcher` | 31,274★ | Plan -> Parallel Gather -> Aggregate 기반 3-Wave 팬아웃 |
| `Alibaba-NLP/DeepResearch` | 20,226★ | 단계 간 Markov Barrier State 압축(`ALREADY_VISITED_URLS`, `uncovered_aspects`) |
| `dzhng/deep-research` | 20,001★ | Breadth x Depth 병렬 분할 및 5분 Cheapest Kill-Test 우선 |
| `google-gemini/gemini-fullstack-langgraph-quickstart` | 18,433★ | Reflection 기반 공백(`uncovered_aspects`)·분쟁(`active_disputes`) 추적 |
| `langchain-ai/open_deep_research` | 12,669★ | 오케스트레이터·서브워커 컨텍스트 격리(얇은 실행기 프로토콜) |
| `google/adk-samples` + Anthropic Research | 10,812★ | 리드/비평가/팩트체커 2-계정 교차 검증 및 `0.95x` Anti-Shrink 가드 |
| `jina-ai/node-DeepResearch` | 5,265★ | Search/Read/Reason/Reject 직교 분해 및 Beast Mode hard-constraint 돌파 |

---

## 5단계 빠른 시작 (Quick Start)

### Step 1. 저장소 다운로드 및 로컬 설치

```bash
git clone https://github.com/kyech2103/agy-deep-research-super.git
cd agy-deep-research-super
```

- **Windows (PowerShell)**:
  ```powershell
  .\scripts\install.ps1 -Target all
  ```
- **macOS / Linux**:
  ```bash
  chmod +x ./scripts/install.sh
  ./scripts/install.sh --target all
  ```

### Step 2. 인터랙티브 설정 위자드 실행

```bash
python ~/.ur_solver/setup_wizard.py
```

Account A(Master) Gmail, 16자리 앱 비밀번호, Account B(Worker) Gmail을 입력하면:
1. `~/.ur_solver/.env`와 강력한 랜덤 `UR_BRIDGE_SECRET`이 자동 생성됩니다.
2. 이메일이 미리 치환된 복사·붙여넣기용 `~/.ur_solver/deploy_ready/master.gs`, `worker.gs`, 프롬프트 파일이 생성됩니다.

### Step 3. 양 계정 Google Apps Script 배포 & `UR_BRIDGE_SECRET` 등록

1. **Account A** (`script.google.com`)에 `~/.ur_solver/deploy_ready/master.gs` 붙여넣기 → **프로젝트 설정 → 스크립트 속성**에 `UR_BRIDGE_SECRET` 추가 → `setupTrigger()` & `runSelfCheck()` 실행 → **배포 → 새 배포(웹 앱)** (접근 권한: `모든 사용자` — 보안은 `UR_BRIDGE_SECRET`으로 검증).
2. **Account B** (`script.google.com`)에 `~/.ur_solver/deploy_ready/worker.gs` 붙여넣기 → 동일한 `UR_BRIDGE_SECRET` 추가 → `setupTrigger()` & `runSelfCheck()` 실행 → **배포 → 새 배포(웹 앱)**.
3. 발급된 두 Web App URL(`/exec`)을 `~/.ur_solver/.env`의 `MASTER_A_WEBAPP_URL`, `WORKER_B_WEBAPP_URL`에 채워 넣습니다.

> [!TIP]
> 상세 화면별 절차와 `4 Neon` 예약 작업(`/app` → `태스크` 탭 생성 함정 회피) 가이드는 [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)를 확인하세요.

### Step 4. 양 계정에 `4 Neon` 예약 작업 등록

- Account A·B 모두 **`gemini.google.com/app` → `태스크` 탭 → `4 Neon` 선택 상태**에서 Gmail 트리거 예약 작업을 생성한 뒤, `~/.ur_solver/deploy_ready/gemini_worker_prompt.md`를 지침으로 붙여넣습니다. 엔진이 모든 슬롯에 요청을 나눠 보내므로 **6개 × 2계정 = 12개를 모두** 만드세요.
- 작업마다 아래 Gmail 조건을 넣습니다. `<A>`는 요청을 보내는 Account A 주소, `<계정>`은 그 작업을 만드는 계정의 아이디입니다.

  | 슬롯 | Gmail 조건 |
  | :--- | :--- |
  | S0 | `from:<A> to:<계정>+ur@gmail.com subject:"[UR][REQ]["` |
  | S1~S5 | `from:<A> to:<계정>+urN@gmail.com subject:"[UR-SN][REQ]["` (N = 1~5) |

> [!WARNING]
> `to:` 조건을 빼지 마세요. 빠지면 Account A의 작업이 보낸편지함에 있는 Account B용 요청까지 처리해 응답이 크게 늦어집니다.

### Step 5. 연결 확인 및 첫 실행

```bash
# 연결 상태 및 Apps Script Web App v7.0 확인
python ~/.ur_solver/ur_solver.py status

# 오프라인 단위 테스트
python -I tests/test_ur_solver.py
python -I tests/test_web_bridge.py
node tests/test_apps_script.mjs

# 첫 연구 발사 (사용자 승인 플래그 --approved 필수)
python ~/.ur_solver/ur_solver.py send \
  --title "PostgreSQL vs DuckDB 로컬 분석" \
  --problem "1. 단일 노드 10GB Parquet 집계 p95 지연 비교 / 2. Python 임베디드 운영 함정 및 차선책" \
  --mode super --approved --wait 900

# 미리보기(PREVIEW_QA_PENDING)를 받은 뒤 QA 반영본 기다리기
python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID> --final --wait 600
```

- **PC가 꺼져 있을 때 모바일 실행**: Account A Gemini에 [prompts/web_gemini_gem_prompt.md](prompts/web_gemini_gem_prompt.md) Gem을 등록한 뒤 `[UR-PLAN-SUPER] 주제명` Draft를 저장하면 Cloud v7 파이프라인이 자동 가동됩니다.

---

## 저장소 구조

```text
agy-deep-research-super/
├── README.md
├── .env.example
├── apps-script/
│   ├── master.gs                   # Account A Cloud v7 오케스트레이터 + Web App (publish_job/wake/health)
│   └── worker.gs                   # Account B Web App Draft 브리지 + Cloud 폴백 릴레이
├── scripts/
│   ├── ur_solver.py                # PC Local v7 Zero-Wait 초병렬 CLI 오케스트레이터
│   ├── ur_prompts.py               # STORM 페르소나, Jina 4-Layer 직교·Markov 프롬프트 빌더
│   ├── ur_verify.py                # 8-Gate 감사, HTTP 404 / PyPI / npm 실존 검증, Gmail 위생 정제
│   ├── ur_web_bridge.py            # 모바일/웹 [UR-V7*] <-> PC 엔진 연동 데몬
│   ├── setup_wizard.py             # .env 및 deploy_ready/ 자동 생성 위자드
│   ├── install.ps1 / install.sh    # Windows / macOS·Linux 설치 스크립트
├── prompts/
│   ├── gemini_worker_prompt.md     # 12개 4-Neon 예약 작업용 범용 실행기 프롬프트
│   └── web_gemini_gem_prompt.md    # 웹/모바일 Gemini Gem 지침 템플릿
├── skills/
│   ├── antigravity/deep-research-super/SKILL.md
│   └── claude-code/deep-research-super/SKILL.md
├── docs/
│   ├── SETUP_GUIDE.md
│   ├── ARCHITECTURE.md
│   └── BENCHMARK_REFERENCES.md
└── tests/
    ├── test_ur_solver.py
    ├── test_web_bridge.py
    ├── bench_replay.py             # 실행 로그 재생 벤치마크 (네트워크·쿼터 미사용)
    └── test_apps_script.mjs
```
