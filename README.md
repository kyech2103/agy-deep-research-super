# AGY Deep Research Super (`Pure-Google v5`)

**무엇을 하나요?**
1. Claude Code·Antigravity에서 어려운 질문을 넘기면, 내 Google 계정 2개의 Gemini가 메일을 주고받으며 조사 → 반박 → 상호 검토를 여러 차례 반복합니다.
2. 진행은 Google Apps Script가 맡아서, 별도 서버나 유료 LLM API 없이 기존 Google AI Pro 구독 한도 안에서 돌아갑니다 (1회 약 40~60분).
3. 결과는 출처 링크가 달린 실행안(주력안 + 같은 약점을 공유하지 않는 차선책)으로 Google Docs와 로컬 마크다운에 저장되고, Claude에는 짧은 요약만 돌아옵니다.

> [!CAUTION]
> **⚠️ 사용 전 필수 위험성 및 면책 안내 (반드시 읽고 본인 판단하에 사용하세요)**
>
> 이 저장소는 Google과 무관한 **비공식·실험용 개인 오픈소스 프로젝트**입니다. 아래의 실질적인 위험을 충분히 이해하고 **모든 위험과 결과에 대한 책임을 본인 스스로 감수할 수 있는 경우에만** 사용하세요.
>
> 1. **Google 계정 제한·정지 및 약관 해석 위험**: 이 시스템은 **소비자용 개인 Google 계정 2개**의 Gmail, Google Apps Script, Drive/Docs, Gemini 웹 예약 작업을 교차 연동해 자동화된 다단계 워크플로를 실행합니다. 공식 기능만 조합했으나 **Google이 공식 승인·보증한 사용 패턴이 아니며**, [Google 서비스 약관](https://policies.google.com/terms) 및 [생성형 AI 금지 사용 정책](https://policies.google.com/terms/generative-ai/use-policy)의 자동화 접근·다중 계정 오남용·사용 한도 우회 금지 조항 해석에 따라 **메일 발송 차단, 스팸 판정, 기능 비활성화, 계정 일시 제한 또는 영구 정지**가 발생할 수 있습니다.
> 2. **비공식 웹 UI·비공개 쿼터 변경으로 인한 예고 없는 중단 위험**: Gemini 웹 예약 작업 UI, 모델 바인딩(`4 Neon`), 5시간/주간 연산 한도, 소비자 Gmail 발송 한도(일 100통·본문 200KB), Apps Script의 비공개 `GmailApp` 호출 제한 등은 Google 정책 변경으로 **사전 예고 없이 깨지거나 동작이 멈출 수 있습니다**.
> 3. **보안·권한·프라이버시 위험**: 설정 과정에서 **Google 앱 비밀번호(계정 전체 메일 권한)** 및 **Apps Script OAuth 권한(Gmail/Drive/Docs/외부 URL 요청)**을 부여해야 합니다. 입력한 질문과 중간 산출물은 본인 Google 계정(Gmail·Drive·Gemini)을 거치며 Google 정책에 따라 처리될 수 있으므로 **사내 기밀, 개인정보, 인증키·비밀번호, 저작권/보안 통제 우회 요청은 절대 입력하지 마세요.**
> 4. **개인·비상업·저빈도 실험 용도 한정**: 계정 공유, 타인 대행, 상업적 재판매, 대량 반복 실행에 절대 사용하지 마세요.
> 5. **무보증 및 전적 사용자 책임**: 본 소프트웨어는 Apache License 2.0에 따라 "있는 그대로(AS IS)" 제공되며, 작성자는 계정 제재·데이터 유실·오작동·잘못된 의사결정 등 어떠한 직간접 손해에도 책임을 지지 않습니다. **사용 여부는 전적으로 본인 판단하에 결정하세요.**

---

### 동작 순서

1. 로컬 CLI(`ur_solver.py`)가 질문을 메일로 보냅니다.
2. 계정 A의 Apps Script가 질문을 단계별로 나눠 두 계정의 Gemini 예약 작업에 차례로 보냅니다.
3. 두 계정이 조사 → 반박 → 해결안 작성 → 서로의 안 검토를 나눠 맡습니다. 검토에서 결함이 나오면 한 번 더 고쳐 씁니다 (총 11~13회 호출).
4. 마지막으로 최종안을 정리하고 출처 링크를 자동으로 점검한 뒤, Google Docs로 저장하고 완료 메일을 보냅니다. CLI가 이 메일을 받아 요약합니다.

### 아래 문서에 나오는 용어

| 용어 | 뜻 |
| :--- | :--- |
| Wave | 파이프라인의 단계 (Wave 0~6, 조건부 4.5) |
| Plan B / Zero-Shared-SPOF | 주력안과 같은 약점(단일 장애점)을 공유하지 않는 차선책 |
| Discard-All | 앞 단계의 대화 맥락을 버리고 핵심 근거만으로 새로 다시 쓰기 |
| Verbatim-Quote | 출처 원문을 5단어 이상 그대로 인용하게 해서 지어낸 근거를 막는 규칙 |
| Canary | 결과가 비정상적으로 짧거나 근거가 없으면(약한 모델로 바뀐 경우 등) 자동으로 다시 요청하는 검사 |
| `4 Neon` | Gemini 예약 작업에서 선택하는 모델 이름 |

---

## 왜 만들었나요? (`deep-research-web`과의 역할 분리)

| 구분 | [agy-research-bridge](https://github.com/kyech2103/agy-research-bridge) (`deep-research-web`) | **이 프로젝트 (`deep-research-super`, Pure-Google v5)** |
| :--- | :--- | :--- |
| **주 용도** | 코딩·개발 관련 조사 | 코딩 밖의 문제까지 포함해, 정답이 정해지지 않은 어려운 문제 |
| **계정 / 호출 수** | 계정 1개 · 1~2회 호출 | 계정 2개 · 11~13회 호출 |
| **평균 소요 시간** | 4~6분 (`deep`) / 8~12분 (`ultra`) | 약 38~58분 (보내 놓고 나중에 받아 오는 방식 권장) |
| **하는 일** | 공식 문서와 실제 장애 사례를 조사하고 죽은 링크를 점검 | 질문을 먼저 명확한 조건으로 정리 → 두 계정이 서로 모르게 각자 해결안 작성 → 상대 안의 결함 찾기 → 결함이 있으면 다시 쓰기 → 최종안과 차선책 정리 → 근거별 신뢰도 표시 → Google Docs로 저장 |
| **외부 API 비용** | 없음 | 없음 (기존 Google AI Pro 구독 2개의 한도 안에서 동작) |

---

## 전체 흐름 (Pure-Google v5.2 · 11~13회 호출 + 제1원리 가드)

괄호 안은 코드에서 쓰는 단계 이름입니다. `A`는 계정 A, `B`는 계정 B의 Gemini(`4 Neon`)가 맡습니다.

```mermaid
flowchart TD
    classDef ctrl fill:#e8f0fe,stroke:#1a73e8,color:#174ea6,stroke-width:1.5px
    classDef acctA fill:#f0f4ff,stroke:#3b5bdb,color:#1e293b,stroke-width:1.2px
    classDef acctB fill:#e6fcf5,stroke:#0ca678,color:#1e293b,stroke-width:1.2px
    classDef store fill:#fff9db,stroke:#e67700,color:#495057,stroke-width:1.5px
    classDef gate fill:#fff0f6,stroke:#c2255c,color:#862e9c,stroke-width:1.5px
    classDef done fill:#e7f5ff,stroke:#1971c2,color:#0b7285,stroke-width:1.5px

    subgraph INIT["시작 및 질문 구조화 (Wave 0)"]
        direction LR
        CLI["로컬 CLI<br/>ur_solver.py send --async<br/>(일일 4회 · 10분 간격 · 락)"]:::ctrl
        M["계정 A Apps Script<br/>master.gs (유휴 15분 / 활성 1분)<br/>카나리 재요청 · 145KB 분리"]:::ctrl
        W0["0. SPEC_ROUTER (A)<br/>목표·수단 분리 (SOLUTION_FREE_GOAL)<br/>제약 태깅: REAL / INHERITED / UNVERIFIED<br/>MODE_S 또는 MODE_P 선택"]:::acctA
        CLI -->|"요청 메일"| M --> W0
    end

    subgraph W1["Wave 1 · 병렬 정찰 + 관행 재검증"]
        direction LR
        W1A["1-A. BONE_SCOUT (A)<br/>공식 문서·규정 조사<br/>INHERITED 제약 유효성 검증"]:::acctA
        W1B["1-B. FLESH_SCOUT (B)<br/>실제 장애·현장 우회 조사<br/>구버전 통념 vs 현행 함정"]:::acctB
    end

    LEDGER[("Drive: 근거 원장<br/>00_evidence_ledger.json<br/>원문 5단어+ 인용 · 중복 차단")]:::store

    subgraph W2["Wave 2 · 병렬 반증 & 전제 파괴"]
        direction LR
        W2A["2-A. ADVERSARIAL_KILLER (A)<br/>Absence-First 반증<br/>단일 장애점 · Kill-Test 도출"]:::acctA
        W2B["2-B. CONSTRAINED_REFRAMER (B)<br/>목표·진짜 제약만 고정<br/>공유 약점 0 직교 축 발굴"]:::acctB
    end

    META[("Drive: 검토 규칙<br/>00_meta_review.json")]:::store

    subgraph W3["Wave 3 · 블라인드 독립 설계 + 최소 기준선"]
        direction LR
        W3A["3-A. BREAK_FRONTAL (A)<br/>정공법 해결안 (B 미열람)<br/>최소 작동 기준선 1:1 체크"]:::acctA
        W3B["3-B. BREAK_LATERAL (B)<br/>백지 재조립 우회안 (A 미열람)<br/>Ground-Up + 최소 기준선 체크"]:::acctB
    end

    subgraph W4["Wave 4 · 상호 저격 + 평문 3문장 인과·비대화 감사"]
        direction LR
        W4A["4-A. CROSS_AUDIT_LATERAL (A)<br/>B 우회안 결함 저격<br/>평문 3문장 인과 비약·과잉 설계"]:::acctA
        W4B["4-B. CROSS_AUDIT_FRONTAL (B)<br/>A 정공법 결함 저격<br/>평문 3문장 인과 비약·과잉 설계"]:::acctB
    end

    GATE{"치명적 결함<br/>발견 여부"}:::gate

    subgraph W45["Wave 4.5 · 조건부 Discard-All 재진화 (13회)"]
        direction LR
        W45A["4.5-A. REEVOLVE_PRIMARY (A)<br/>앞 대화 폐기 · 근거+결함만 주입<br/>Anti-Bloat 컷으로 주력안 패치"]:::acctA
        W45B["4.5-B. REEVOLVE_PLANB_SPOF (B)<br/>주력안 약점 동시 붕괴 가정<br/>공유 약점 0 독립 플랜 B"]:::acctB
    end

    subgraph FINAL["최종 판정 · 검증 · 배포 (Wave 5~6)"]
        direction LR
        W5["5. CLEAN_JUDGE (A)<br/>익명 비교 · 목표 기준 R 채점<br/>Minimum-Baseline Delta 컷<br/>한국어 실행안 작성"]:::acctA
        W6["6. TRIAGE_QA (B)<br/>임의 삭제 금지 3티어 점검<br/>근거 있음 / 미확인 / 모순"]:::acctB
        OUT["완료 출력<br/>링크 404 자동 점검<br/>Google Docs · .md 메일<br/>ur_solver.py fetch 회수"]:::done
        W5 --> W6 --> OUT
    end

    W0 --> W1
    W1A --> LEDGER
    W1B --> LEDGER
    LEDGER --> W2
    W2A --> META
    W2B --> META
    META --> W3
    W3A --> W4B
    W3B --> W4A
    W4A --> GATE
    W4B --> GATE
    GATE -->|"있음 (13회)"| W45
    W45 --> W5
    GATE -->|"없음 (11회)"| W5
```

> 범례: 파란 박스 = 계정 A (`master.gs` + Gemini `4 Neon`) · 초록 박스 = 계정 B (`worker.gs` 릴레이 + Gemini `4 Neon`) · 노란 원통 = Drive 불변 메모리(변경 시에만 저장)

### 내장 안전장치 (`master.gs` + `worker.gs`)
- **부실한 중간 결과 재요청**: 중간 결과가 비정상적으로 짧거나 출처 링크·원문 인용이 기준보다 적으면(약한 모델로 바뀐 경우 등) 한 번 자동으로 다시 요청합니다.
- **중복 결과 제거 (`worker.gs`)**: 같은 결과가 두 번 오면 하나만 넘기되, 재요청으로 나아진 결과는 그대로 넘깁니다.
- **확인 간격 자동 조절**: 할 일이 없을 때는 15분, 작업 중에는 1분마다 메일을 확인해 Apps Script의 Gmail 호출 한도를 넘지 않게 합니다. 2시간 넘게 처리되지 않은 요청은 `worker.gs`가 자동으로 보관 처리합니다.
- **바뀐 경우에만 Drive 저장**: 내용이 실제로 바뀐 경우에만 파일을 저장해, Drive가 오래된 수정 이력(100개 초과분)을 지우는 문제를 피합니다.
- **CLI 연속 발송 방지 (`ur_solver.py`)**: `--approved`로 명시적으로 승인해야 보내고, 하루 4회 상한, 10분 간격, 동시 발송 잠금을 코드로 강제합니다. 에이전트가 재시도를 반복해도 연속 발송되지 않습니다.
- **제1원리 가드 (v5.2)**: 목표에서 수단 이름을 빼고(`SOLUTION_FREE_GOAL` vs 교체 가능한 `REQUESTED_MEANS`), 진짜 제약(`[REAL_LIMIT]`)과 관행 제약(`[INHERITED_LIMIT]`)을 구분해 재검증합니다. 설계·재진화·최종 판정 단계에서는 최소 작동 기준선(`Minimum-Baseline Delta`) 대비 근거 없는 복잡도를 잘라내고, 교차 검토에서 전문용어를 뺀 평문 3문장 인과 비약을 적발합니다.
- **Gmail 한도 보호**: 하루 92통 발송 상한, 145KB가 넘는 본문은 Drive 파일로 대신 전달, 결과의 모든 링크를 404 점검합니다.

---

## 폴더 구조

```text
agy-deep-research-super/
├── README.md                                        # 위험성 안내 + 아키텍처 + 빠른 시작
├── LICENSE                                          # Apache License 2.0
├── .gitignore
├── .env.example                                     # Account A Gmail + 앱 비밀번호 템플릿
├── apps-script/
│   ├── master.gs                                    # Pure-Google v5 Master Orchestrator (Account A)
│   └── worker.gs                                    # Pure-Google v5 Worker Relay (Account B)
├── prompts/
│   └── gemini_worker_prompt.md                      # 양 계정 Gemini 예약 작업(4 Neon) 공용 프롬프트
├── scripts/
│   ├── ur_solver.py                                 # 외부 의존성 0 Python CLI 브리지
│   ├── install.ps1                                  # Windows 설치 스크립트
│   └── install.sh                                   # macOS / Linux 설치 스크립트
├── skills/
│   ├── antigravity/deep-research-super/SKILL.md     # Antigravity(AGY)용 스킬
│   └── claude-code/deep-research-super/SKILL.md     # Claude Code용 스킬
├── tests/
│   ├── test_ur_solver.py                            # CLI 오프라인 단위 테스트 (Python)
│   └── test_apps_script.mjs                         # Apps Script 오프라인 단위 테스트 (Node)
└── docs/
    ├── SETUP_GUIDE.md                               # 2계정 Apps Script + Gemini 4 Neon 단계별 구축 가이드
    └── ARCHITECTURE.md                              # Pure-Google v5 설계 근거·실측 한도·시행착오 노트
```

---

## 빠른 시작 (Quick Start)

전체 단계별 설정 및 시행착오 방지 체크리스트는 **[docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)**를 반드시 먼저 읽어주세요.

### 1) 로컬 CLI 및 스킬 설치 (Python 3.10+, 외부 패키지 0개)

**Windows (PowerShell):**
```powershell
.\scripts\install.ps1 -Target all        # all | antigravity | claude
```

**macOS / Linux (Bash):**
```bash
chmod +x ./scripts/install.sh
./scripts/install.sh --target all        # all | antigravity | claude
```

### 2) `~/.ur_solver/.env` 설정 (Account A 기준)
```dotenv
GMAIL_USER=account_a_master@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
MAX_WAIT_SECONDS=2400
```

### 3) Google Apps Script 배포 (Account A + Account B)
1. **Account A** ([script.google.com](https://script.google.com)): 새 프로젝트에 `apps-script/master.gs` 붙여넣기 → `CONFIG.MASTER_EMAIL`, `CONFIG.WORKER_B_EMAIL` 수정 → `setupTrigger` 실행 → `runSelfCheck`로 `[OK]` 확인.
2. **Account B** ([script.google.com](https://script.google.com)): 새 프로젝트에 `apps-script/worker.gs` 붙여넣기 → `WORKER_CONFIG.MASTER_EMAIL` 수정 → `setupTrigger` 실행 → `runSelfCheck`로 `[OK]` 확인.

### 4) 양 계정 Gemini 예약 작업 등록 (`4 Neon` 바인딩 필수!)
1. **Account A**와 **Account B** 각각 `gemini.google.com/app`의 **`태스크`** 탭에서 **`4 Neon`**을 선택한 상태로 Gmail 모니터 예약 작업을 생성합니다.
2. `prompts/gemini_worker_prompt.md`의 `account_a_master@gmail.com`을 본인 Account A 주소로 바꾼 뒤 양 계정의 예약 작업 계획(프롬프트)에 저장합니다.

### 5) 실행 및 회수
```bash
# 오프라인 자가 점검 (Python CLI + Node Apps Script 단위 테스트)
python -I tests/test_ur_solver.py
node tests/test_apps_script.mjs

# 비동기 발사 (약 38~58분 소요, --approved 필수)
python ~/.ur_solver/ur_solver.py send \
  --title "난제 핵심 제목" \
  --problem "핵심 목표 / 성공 기준 / 제약 조건 / 절대 불가 조건" \
  --async --approved

# 완료 후 결과 회수 (전문은 ~/.ur_solver/reports/ 저장, stdout은 압축 요약)
python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID>
```

---

## 지표 성격 구분 및 참고치 (Google AI Pro 2계정 · `4 Neon`)

- **코드로 강제되는 항목**: 상태 머신 11~13호출 구조(Wave 0~6 + 조건부 Wave 4.5), 발신자 허용목록(`isAllowedSender_`), `LockService`, 일일 92통 발송 상한, 카나리 게이트 임계치(`>=1800자`, `>=3 URL`, `>=3 5단어+ QUOTE`), CLI `--approved`·일일 상한·쿨다운·`.send.lock`.
- **프롬프트가 모델에 지시하는 목표치**: 단계별 검색·열람 횟수(10~24회) 및 4분 Soft-Deadline, 최종 분량 목표(10,000~18,000자).
- **외삽 추정치 (실측 보증 아님)**: 6호출 기준 단일 실측(Account A +14% / Account B +9%, 호출당 ~3.0~4.7%)을 11~13호출에 단순 외삽하면 계정당 약 **20~38%** 수준으로 추정되며, 실제 소모량과 소요 시간(약 38~58분)은 Google 시간대별 혼잡도 및 정책에 따라 크게 달라질 수 있습니다.
- **외부 API 비용**: **`$0`** (단, Google의 한도 산정 정책은 사전 예고 없이 변경될 수 있음)

## 라이선스

[Apache License 2.0](LICENSE)
