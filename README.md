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
| **주 용도** | **코딩·컴퓨터·개발·OS/툴** 특화 심층 조사/설계 | 코딩뿐 아니라 **일상·비즈니스·정책·복합 아키텍처 등 모호하고 정답이 없는 고난도 돌파 난제** |
| **계정 / 호출 수** | 1계정 · 1-Pass 또는 2-Pass(`--depth ultra`) | **2계정 풀 병렬 · 11~13호출** (Wave 0 + 6-Wave + 조건부 Wave 4.5) |
| **평균 소요 시간** | 4~6분(`deep`) / 8~12분(`ultra`) | **약 38~58분** (비동기 발사 후 자동 회수 권장) |
| **핵심 차별점** | 빠른 코딩 스펙+GitHub 장애 검증 & 로컬 404/카나리 | **모호성 계약(`SPEC_CONTRACT`), NGT 블라인드 정면·측면 돌파, 상호 교차 저격, 조건부 `Discard-All` 재진화, Zero-Shared-SPOF 플랜 B, 독립 3티어 Triage QA, Google Docs 자동 발행** |
| **외부 API 비용** | `$0` | **`$0`** (기존 Google AI Pro 2계정 구독 한도 내 가동) |

---

## Pure-Google v5 아키텍처 (11~13호출)

```mermaid
flowchart TD
    CLI["Local Agent / CLI<br/>(ur_solver.py send --async)"] -->|"[UR-START] SMTP"| M["Account A: Apps Script Master<br/>(master.gs · IDLE 15m / ACTIVE 1m)"]
    M --> W0["Wave 0 (A#1): SPEC_ROUTER<br/>모호성 계약 SPEC_CONTRACT + MODE_S / MODE_P"]
    W0 --> W1A["Wave 1-A (A#2): BONE_SCOUT<br/>공식 스펙·규정 정찰"]
    W0 --> W1B["Wave 1-B (B#1): FLESH_SCOUT<br/>실전 장애·현장 사례 정찰"]
    W1A & W1B --> LEDGER[("Drive: 00_evidence_ledger.json<br/>불변 5단어+ Verbatim Quote 원장")]
    LEDGER --> W2A["Wave 2-A (A#3): ADVERSARIAL_KILLER<br/>Absence-First 반증 + SPOF 목록 + Kill-Test"]
    LEDGER --> W2B["Wave 2-B (B#2): CONSTRAINED_REFRAMER<br/>3중 족쇄 XY 전제 파괴 + SPOF-독립 축"]
    W2A & W2B --> META[("Drive: 00_meta_review.json<br/>Meta-Review 규칙 역주입")]
    META --> W3A["Wave 3-A (A#4): BREAK_FRONTAL<br/>NGT 블라인드 정면 돌파"]
    META --> W3B["Wave 3-B (B#3): BREAK_LATERAL<br/>NGT 블라인드 측면 우회"]
    W3A & W3B --> W4A["Wave 4-A (A#5): CROSS_AUDIT_LATERAL<br/>측면안 전담 저격"]
    W3A & W3B --> W4B["Wave 4-B (B#4): CROSS_AUDIT_FRONTAL<br/>정면안 전담 저격"]
    W4A & W4B --> GATE{"둘 중 하나라도<br/>NEEDS_PATCH / KILLED?"}
    GATE -->|"YES (조건부 13호출)"| W45A["Wave 4.5-A (A#6): REEVOLVE_PRIMARY<br/>Discard-All 신선 컨텍스트 결함 패치"]
    GATE -->|"YES (조건부 13호출)"| W45B["Wave 4.5-B (B#5): REEVOLVE_PLANB_SPOF<br/>Zero-Shared-SPOF 독립 플랜 B 완성"]
    GATE -->|"NO (클린 11호출)"| W5
    W45A & W45B --> W5["Wave 5 (A): CLEAN_JUDGE<br/>익명화 + Absence-First Veto + RACE Pairwise<br/>+ CoT-List 8~12회 검증 → 한국어 플레이북"]
    W5 --> W6["Wave 6 (B): TRIAGE_QA<br/>삭제 권한 없는 3티어 QA<br/>(SUPPORTED / FLAGGED / CONTRADICTED)"]
    W6 --> OUT["HTTP 404 기계 검수 + Google Docs 저장<br/>+ [UR 완료] 메일(.md 첨부) → ur_solver.py fetch"]
```

### 내장 안전장치 & 제로-쿼터 코드 지능 (`master.gs` + `worker.gs`)
- **Flash-Lite 무음 강등 카나리 게이트**: 중간 Draft가 비정상 축약되거나 URL/Verbatim Quote가 기준 미만이면 1회 자동 재요청(AI 토큰 추가 0%).
- **Content-Hash 중복 방지 (`worker.gs`)**: `jobId:stage:hash` 키로 완전 중복 Draft는 제거하되, 카나리 재시도로 개선된 Draft는 정상 중계.
- **적응형 트리거 폴링 (`IDLE=15분`, `ACTIVE=1분`)**: 유휴 시 하루 96회만 폴링해 Apps Script 비공개 `GmailApp` 쿼터 초과를 방지하며, `worker.gs`는 2시간 초과 오래된 요청 스레드를 자동 보관 처리해 1분 폴링 고착을 차단.
- **Diff-Gated Drive 쓰기**: 변경이 있을 때만 Drive 파일을 갱신해 Google Drive 100-리비전 자동 삭제 한계 방어.
- **로컬 CLI 오발사 방어 (`ur_solver.py`)**: `--approved` 명시 승인 게이트, 일일 상한(`DAILY_LIMIT=4`), 10분 쿨다운(`COOLDOWN_MINUTES=10`), 동시 발송 파일 락(`.send.lock`)을 코드로 강제해 에이전트 재시도 루프로 인한 연속 발사를 차단.
- **소비자 Gmail 안전 가드**: `PropertiesService` 기반 일일 92통 발송 상한(추가 OAuth 스코프 불필요), `145KB` 초과 본문 자동 Drive 오프로딩, `UrlFetchApp` 기반 HTTP 404 전수 기계 검수.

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
│   └── test_ur_solver.py                            # 오프라인 단위 테스트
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
