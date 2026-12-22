# 단계별 구축 가이드 (Setup Guide — v7 Dual-Track)

> [!CAUTION]
> 구축 전 반드시 [README 면책 안내](../README.md)를 확인하세요. 2계정 자동화에 따른 약관 해석, 쿼터 소진, 스팸 분류 등의 책임은 전적으로 사용자 본인에게 있습니다.

---

## 사전 준비물

- **전용 Google 계정 2개** (2단계 인증 활성화, Google AI Pro 또는 Ultra 권장)
  - **Account A (Master)**: 오케스트레이터(`master.gs`), Gmail IMAP 연결, Drive/Docs 최종 보고서 보관
  - **Account B (Worker)**: 교차 병렬 워커(`worker.gs`), Web App Draft 폴링 제공
- **Python 3.10 이상** (외부 `pip` 패키지 불필요 — 순수 표준 라이브러리)
- **Node.js 18+** (선택 — Apps Script 오프라인 테스트 실행 시 필요)

---

## Step 1. Account A Google 앱 비밀번호 발급 & IMAP 활성화

로컬 CLI(`ur_solver.py`)와 `ur_web_bridge.py`는 **Account A**에만 IMAP/SMTP로 연결합니다(Account B 앱 비밀번호 불필요).

1. Account A로 [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) 접속 → 앱 이름(`ur-solver`) 입력 후 **16자리 앱 비밀번호** 발급.
2. Account A Gmail 설정 → **전달 및 POP/IMAP**에서 **IMAP 사용** 확인.

---

## Step 2. 로컬 설치 및 Setup Wizard 실행

1. 설치 스크립트로 `~/.ur_solver` 및 AI 에이전트 스킬 복사:
   - Windows PowerShell:
     ```powershell
     .\scripts\install.ps1 -Target all
     ```
   - macOS / Linux:
     ```bash
     chmod +x ./scripts/install.sh
     ./scripts/install.sh --target all
     ```
2. 설정 위자드 실행:
   ```bash
   python ~/.ur_solver/setup_wizard.py
   ```
   - Account A 이메일, 16자리 앱 비밀번호, Account B 이메일을 입력하면 `~/.ur_solver/.env`와 `~/.ur_solver/deploy_ready/` 파일이 생성됩니다.
   - 출력된 **`UR_BRIDGE_SECRET`** 문자열을 메모해 두세요.

---

## Step 3. Account A Apps Script (`master.gs`) 배포

1. **Account A**로 [script.google.com](https://script.google.com) → **새 프로젝트**(`UR-Master-A`).
2. `~/.ur_solver/deploy_ready/master.gs` 전체를 복사해 `Code.gs`에 붙여넣고 저장(`Ctrl+S`).
3. 왼쪽 톱니바퀴 **프로젝트 설정 → 스크립트 속성 → 스크립트 속성 추가**:
   - 속성: `UR_BRIDGE_SECRET`
   - 값: Step 2에서 생성된 비밀 키
4. 편집기 상단에서 **`setupTrigger`** 선택 → **실행** (최초 OAuth 권한 승인: `고급` → `프로젝트(안전하지 않음)로 이동` → 허용).
5. **`runSelfCheck`** 실행 → 로그에 `Bridge Secret Configured: true`, `Triggers: 1 [OK]`, `Canary Gate: ENABLED` 확인.
6. 우측 상단 **배포 → 새 배포 → 유형: 웹 앱**:
   - 다음 사용자 인증 정보로 실행: **나 (Account A)**
   - 액세스 권한이 있는 사용자: **모든 사용자** *(요청마다 `UR_BRIDGE_SECRET`을 검증합니다)*
   - 발급된 웹 앱 URL(`/exec`)을 `~/.ur_solver/.env`의 `MASTER_A_WEBAPP_URL=`에 저장.

> [!NOTE]
> 코드를 추후 업데이트할 때는 **새 배포** 대신 **배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포**를 누르면 `.env`의 Web App URL을 바꾸지 않고 제자리 업데이트됩니다.

---

## Step 4. Account B Apps Script (`worker.gs`) 배포

1. **Account B**로 [script.google.com](https://script.google.com) → **새 프로젝트**(`UR-Worker-B`).
2. `~/.ur_solver/deploy_ready/worker.gs` 붙여넣고 저장.
3. **프로젝트 설정 → 스크립트 속성**에 Account A와 **동일한 `UR_BRIDGE_SECRET`** 등록.
4. **`setupTrigger`** 실행 → **`runSelfCheck`** 실행(`Master Email [OK]`, `Triggers: 1 [OK]` 확인).
5. **배포 → 새 배포 → 웹 앱** → **나 (Account B)** / **모든 사용자** → URL을 `~/.ur_solver/.env`의 `WORKER_B_WEBAPP_URL=`에 저장.

---

## Step 5. 양 계정 `4 Neon` 예약 작업 등록 (**핵심 주의사항**)

> [!IMPORTANT]
> **`gemini.google.com/scheduled`에서 직접 새 작업을 만들면 모델 선택기가 나타나지 않아 하위 모델(`4 Hydrogen` 등)로 고정되는 함정이 있습니다.**
> 반드시 **`gemini.google.com/app`의 `태스크` 탭에서 `4 Neon`을 선택한 뒤 생성**하세요.

1. Account A와 Account B 각각 `gemini.google.com/app` → **`태스크`** 선택 → 모델 **`4 Neon`** 확인.
2. 계정마다 S0~S5 6개씩, 총 12개를 모두 생성합니다. 엔진이 모든 슬롯에 요청을 나눠 보내므로 빠진 슬롯이 있으면 그 요청은 응답을 받지 못합니다. Gmail 조건은 다음과 같습니다(`<A>`는 Account A 주소, `<계정>`은 작업을 만드는 계정의 아이디):
   - S0: `from:<A> to:<계정>+ur@gmail.com subject:"[UR][REQ]["`
   - S1~S5: `from:<A> to:<계정>+urN@gmail.com subject:"[UR-SN][REQ]["` (N = 1~5)
   - **`to:` 조건은 필수입니다.** 빠지면 Account A의 작업이 보낸편지함에 있는 Account B용 요청까지 처리해 응답이 크게 늦어집니다.
3. `gemini.google.com/scheduled`에서 각 작업을 열어 `~/.ur_solver/deploy_ready/gemini_worker_prompt.md`를 붙여넣고 저장한 뒤 **`채팅으로 이동`** 시 하단 모델이 `Neon`인지 확인합니다.
4. 양 계정 Gemini **설정 → 연결된 앱 → Google Workspace(Gmail)** 활성화 확인.

---

## Step 6. (선택) 모바일·웹 Gemini Gem & Web Bridge 설정

- **PC 꺼진 상태 모바일 실행 (Cloud v7)**:
  - `~/.ur_solver/deploy_ready/web_gemini_gem_prompt.md` 지침으로 Gem을 만들고, Account A에서 `[UR-PLAN-SUPER] 주제명` Gmail Draft를 저장하거나 허용된 발신자(Account A/B)로 `[UR-START] 주제명` 메일을 보냅니다.
- **PC 켜진 상태 초고속 실행 (Web Bridge v7)**:
  - 별도 주 계정에서 `[UR-V7] 주제명` 메일을 보내고 싶다면 `.env`에 `ALLOWED_WEB_SENDERS=your-main@gmail.com`을 추가한 뒤, PC에서 `python ~/.ur_solver/ur_web_bridge.py`를 켜 둡니다.

---

## Step 7. 동작 확인 및 문제 해결

```bash
python ~/.ur_solver/ur_solver.py status
```

정상 출력 예시:
- `ACCOUNT_A_IMAP: OK`
- `MASTER_A_WEBAPP: OK {"ok": true, "version": "7.0", "account": "A", ...}`
- `WORKER_B_WEBAPP: OK {"ok": true, "version": "7.0", "account": "B", ...}`

### 자주 묻는 문제
- **`UNAUTHORIZED` 에러**: Account A/B `스크립트 속성`의 `UR_BRIDGE_SECRET`과 `~/.ur_solver/.env` 값이 정확히 일치하는지 확인하세요.
- **Apps Script `승인 필요` 반복**: `apps-script/master.gs`나 `worker.gs`에 `MailApp`이나 `Session.*` 같은 새 OAuth 스코프를 추가하면 재승인이 필요합니다. 저장소 기본 코드(v7)는 기존 스코프(`GmailApp`, `DriveApp`, `DocumentApp`, `UrlFetchApp`, `ScriptApp`, `PropertiesService`)만 사용합니다.
- **로컬 테스트 실패**: 오프라인 검증은 `python -I tests/test_ur_solver.py`, `python -I tests/test_web_bridge.py`, `node tests/test_apps_script.mjs`를 모두 실행해 확인할 수 있습니다.
