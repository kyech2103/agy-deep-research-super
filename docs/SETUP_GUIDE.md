# 2계정 단계별 구축 가이드 (Setup Guide — Pure-Google v5)

> [!CAUTION]
> 구축 전 반드시 [README 최상단의 위험성 및 면책 안내](../README.md)를 확인하세요. 2계정 자동화 연동에 따른 약관 해석·계정 제한·쿼터 소진 등의 책임은 전적으로 사용자 본인에게 있습니다.

---

## 사전 준비물

- **개인 Google 계정 2개** (둘 다 Google AI Pro 또는 Ultra 구독, 2단계 인증 활성화)
  - **Account A (Master)**: 오케스트레이터(`master.gs`), 최종 Google Docs·Drive 산출물 보관, 로컬 CLI(`ur_solver.py`) 연결 계정
  - **Account B (Worker)**: 병렬 워커(`worker.gs`), Account A와 교차 탐색·교차 저격·독립 3티어 QA 담당
- **Python 3.10 이상** (외부 라이브러리 불필요)
- **Antigravity (AGY)** 및/또는 **Claude Code** (선택 사항 — CLI 단독 실행도 가능)

---

## Step 1. Account A Google 앱 비밀번호 발급

로컬 CLI(`ur_solver.py`)는 **Account A**에만 SMTP/IMAP으로 연결합니다(Account B의 앱 비밀번호는 필요하지 않습니다).

1. Account A로 [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)에 접속합니다.
2. 앱 이름(`ur-solver`)을 입력해 **16자리 앱 비밀번호**를 발급받습니다.
3. Account A Gmail 설정 → **전달 및 POP/IMAP**에서 IMAP 사용이 켜져 있는지 확인합니다.

---

## Step 2. 로컬 CLI 및 스킬 설치

### Windows (PowerShell)
```powershell
.\scripts\install.ps1 -Target all
```

### macOS / Linux (Bash)
```bash
chmod +x ./scripts/install.sh
./scripts/install.sh --target all
```

그다음 `~/.ur_solver/.env`에 Account A 정보를 입력합니다:
```dotenv
GMAIL_USER=your-account-a@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
MAX_WAIT_SECONDS=2400
```

---

## Step 3. Account A Apps Script (`master.gs`) 배포

1. **Account A**로 [script.google.com](https://script.google.com)에 접속해 새 프로젝트를 만듭니다(예: `UR-Master-A`).
2. `apps-script/master.gs` 전체 코드를 복사해 `Code.gs`에 붙여넣습니다.
3. 상단 `CONFIG`에서 실제 이메일 주소를 입력합니다:
   ```javascript
   MASTER_EMAIL: 'your-account-a@gmail.com',
   WORKER_B_EMAIL: 'your-account-b@gmail.com',
   ```
4. **저장(`Ctrl+S`)** 후 상단 함수 선택 드롭다운에서 **`setupTrigger`**를 선택하고 **실행**합니다.
   - 최초 실행 시 Google OAuth 권한 승인 화면이 표시됩니다. 본인 개인 프로젝트이므로 `고급` → `프로젝트(안전하지 않음)로 이동` → 허용으로 진행합니다.
5. 이어서 **`runSelfCheck`** 함수를 실행해 실행 로그에서 다음 항목이 모두 `[OK]`인지 확인합니다:
   - `Master Email`, `Worker B Email`, `Root Drive Folder`, `Triggers (mode=IDLE, idle=15m)`, `Canary Gate: ENABLED`.

---

## Step 4. Account B Apps Script (`worker.gs`) 배포

1. **Account B**로 [script.google.com](https://script.google.com)에 접속해 새 프로젝트를 만듭니다(예: `UR-Worker-B`).
2. `apps-script/worker.gs` 전체 코드를 복사해 `Code.gs`에 붙여넣습니다.
3. 상단 `WORKER_CONFIG`에서 Account A 주소를 입력합니다:
   ```javascript
   MASTER_EMAIL: 'your-account-a@gmail.com',
   ```
4. **저장** 후 **`setupTrigger`** 실행(OAuth 승인) → **`runSelfCheck`** 실행하여 모든 항목 `[OK]` 확인.

> [!TIP]
> **스팸함 오분류 방지**: 최초 1회 Account A에서 Account B로 간단한 테스트 메일을 보내고, Account B에서 "스팸 아님" / 주소록 추가를 해두면 첫 실행 지연을 줄일 수 있습니다. (`worker.gs`에 자동 스팸 구출 로직도 내장되어 있습니다.)

---

## Step 5. 양 계정 Gemini 예약 작업 등록 (**가장 중요한 함정: `4 Neon` 바인딩**)

> [!IMPORTANT]
> **`gemini.google.com/scheduled`에서 바로 새 작업을 만들면 모델 선택기가 노출되지 않아 하위 모델(`4 Hydrogen` 등)로 생성되는 함정이 있습니다.**
> 반드시 아래 순서대로 **`/app`의 `태스크` 탭에서 `4 Neon`을 선택한 뒤 생성**하세요!

**Account A와 Account B 모두** 아래 절차를 동일하게 수행합니다:

1. `gemini.google.com/app`에 접속해 입력창의 **`태스크`** 탭을 클릭하고 모델이 **`4 Neon`**인지 확인합니다.
2. 채팅 입력으로 Gmail 모니터 기반 예약 작업 생성을 요청합니다(예: *"발신자가 `your-account-a@gmail.com`이고 제목이 `[UR][REQ][`로 시작하는 새 Gmail이 오면 실행하는 예약 작업 `UR 멀티에이전트 솔버 워커`를 만들어 줘"*).
3. 생성이 완료되면 `gemini.google.com/scheduled`로 이동해 `UR 멀티에이전트 솔버 워커`를 클릭합니다.
4. `prompts/gemini_worker_prompt.md` 전문에서 `account_a_master@gmail.com`을 **실제 Account A 이메일 주소**로 바꾼 뒤, 예약 작업의 **계획(프롬프트)** 입력칸에 그대로 붙여넣고 **저장**합니다.
5. 페이지를 새로고침해 프롬프트가 유지되는지 확인하고, **`채팅으로 이동`**을 클릭해 하단 모델 배지가 **`Neon` (`현재 Neon 모드 사용 중`)**인지 최종 확인합니다.
6. 양 계정 모두 Gemini 설정에서 **Gmail 확장(연결된 앱)**이 켜져 있는지 확인합니다.

---

## Step 6. 동작 테스트

1. 오프라인 단위 테스트 실행:
   ```bash
   python -I tests/test_ur_solver.py
   node tests/test_apps_script.mjs
   ```
2. 첫 비동기 작업 발사(`--approved` 필수):
   ```bash
   python ~/.ur_solver/ur_solver.py send \
     --title "첫 파이프라인 자가 테스트" \
     --problem "핵심 목표: ... / 성공 기준: ... / 환경 제약: ..." \
     --async --approved
   ```
3. 약 1~2분 뒤 Account A의 Apps Script 실행 로그(`pollMasterInbox`)에서 `Wave 0 SPEC_ROUTER` 발송을 확인할 수 있으며, 약 38~58분 뒤 Account A 메일함에 `[UR 완료]` 메일이 도착합니다.
4. 결과 회수:
   ```bash
   python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID>
   ```

---

## 자주 묻는 문제 (Troubleshooting)

- **실행이 첫 단계에서 멈춰 있음**: Account A 또는 B의 `/scheduled`에 작업이 활성화되어 있는지, 그리고 `채팅으로 이동` 시 `4 Neon`인지 확인하세요.
- **Apps Script `Exception: Service invoked too many times for one day: gmail`**: 유휴 1분 폴링 시 발생할 수 있습니다. v5는 `IDLE=15m`이므로 반드시 `setupTrigger`로 v5 트리거를 재등록하세요.
- **권한 승인 팝업이 자꾸 뜸**: `master.gs`/`worker.gs`에 새 Google 서비스(`MailApp` 등) 호출을 추가하면 OAuth 스코프가 추가됩니다. v5 코드는 추가 스코프 없이 `PropertiesService`로 일일 발송량을 추적합니다.
- **수동 실행도 가능**: 로컬 CLI 없이도 Account A에서 본인(`Account A`)에게 제목 `[UR-START] 문제 제목`, 본문에 문제 설명을 적어 이메일을 보내면 그대로 파이프라인이 가동됩니다.
