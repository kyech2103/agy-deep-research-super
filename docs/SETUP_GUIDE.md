# 설정 순서

준비물: 2단계 인증을 켠 **전용 Google 계정 2개**(Google AI Pro 이상 권장), Python 3.10 이상.
A 계정은 질문을 보내고, 두 계정의 Gemini가 답합니다.

## 1. 설치

```powershell
.\scripts\install.ps1          # Windows
```

```bash
./scripts/install.sh            # macOS, Linux
```

`~/.deep_research_super`에 도구와 `.env`가, Claude Code와 Antigravity에 스킬이 들어갑니다. (기존 `~/.ur_solver/.env`가 있으면 자동으로 복사해 옵니다.)

## 2. A 계정 앱 비밀번호

1. A 계정으로 [앱 비밀번호](https://myaccount.google.com/apppasswords)를 만듭니다.
2. `~/.deep_research_super/.env`에 `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `WORKER_B_EMAIL`을 적습니다.
3. 아래 명령으로 만든 값을 `UR_BRIDGE_SECRET`에 적습니다.

```bash
python -c "import secrets; print(secrets.token_urlsafe(24))"
```

## 3. Apps Script

**B 계정 (필수)**

1. B 계정으로 [script.google.com](https://script.google.com)에서 새 프로젝트(예: `딥리서치 슈퍼 - Worker B`)를 만들고 [worker.gs](../apps-script/worker.gs)를 붙여넣습니다.
2. `MASTER_EMAIL`을 A 계정 주소로 바꿉니다.
3. **프로젝트 설정 → 스크립트 속성**에 `UR_BRIDGE_SECRET`을 추가하고 2단계와 같은 값을 넣습니다.
4. `runSelfCheck`를 실행해 권한을 허용합니다.
5. **배포 → 새 배포 → 웹 앱**을 고릅니다. 실행 계정은 **나**, 액세스는 **모든 사용자**입니다. 요청마다 `UR_BRIDGE_SECRET`을 확인합니다.
6. 나온 주소를 `.env`의 `WORKER_B_WEBAPP_URL`에 적습니다.

**A 계정 (웹과 휴대폰에서 시작하거나, 보고서를 Google Docs에 저장할 때)**

1. A 계정으로 새 프로젝트를 만들고 [master.gs](../apps-script/master.gs)를 붙여넣습니다. `MASTER_EMAIL`과 `WORKER_B_EMAIL`을 실제 주소로 바꿉니다.
2. B 계정의 3~5번과 똑같이 하고, 나온 주소를 `.env`의 `MASTER_A_WEBAPP_URL`에 적습니다.

**자동 실행 켜기 (웹과 휴대폰에서 시작할 때)**: 두 프로젝트에서 함수 `setupTrigger`를 한 번씩 실행합니다. 쉴 때는 15분마다, 조사 중에는 1분마다 확인합니다. 끄려면 `removeTriggers`를 실행합니다.

## 4. Gemini 예약 작업 12개

> [!IMPORTANT]
> `gemini.google.com/scheduled`에서 바로 만들면 모델을 고를 수 없어 낮은 모델로 고정될 수 있습니다. `gemini.google.com/app`의 **태스크** 탭에서 모델을 `Neon`으로 고른 뒤 만드세요. 만든 뒤에는 작업의 **채팅으로 이동**을 눌러 입력창에 `Neon`이 보이는지 확인합니다. 이 대화방을 지우면 예약 작업도 멈출 수 있으니 지우지 마세요.

계정마다 6개씩 만듭니다. `<A>`는 A 계정 주소, `<계정>`은 작업을 만드는 계정의 아이디입니다.

| 작업 | Gmail 조건 |
| :--- | :--- |
| `딥리서치 슈퍼 - Slot 0` | `from:<A> to:<계정>+ur@gmail.com subject:"[UR][REQ]["` |
| `딥리서치 슈퍼 - Slot 1`~`Slot 5` | `from:<A> to:<계정>+urN@gmail.com subject:"[UR-SN][REQ]["` (N = 1~5) |

`to:` 조건을 빼면 A 계정의 작업이 보낸편지함에 있는 B 계정용 질문까지 처리합니다.

각 작업의 지시문에 [gemini_task_prompt.md](../prompts/gemini_task_prompt.md)를 넣고, 주소와 접두사를 그 작업의 것으로 바꿉니다. 두 계정 모두 Gemini 설정에서 Gmail 연결을 켭니다.

## 5. 확인

```bash
python ~/.deep_research_super/ur_solver.py status
```

Windows PowerShell에서는 `python "$env:USERPROFILE\.deep_research_super\ur_solver.py" status`로 실행합니다.

`ACCOUNT_A_IMAP`, `WORKER_B_WEBAPP`, 그리고 A 계정도 설정했다면 `MASTER_A_WEBAPP`이 모두 `OK`이면 됩니다.

- `UNAUTHORIZED`: 스크립트 속성과 `.env`의 `UR_BRIDGE_SECRET`이 다릅니다.
- `[TIMEOUT]`: 예약 작업이 켜져 있는지, 조건의 주소가 맞는지 확인하세요.
- `[BUSY]`: 우편함마다 15분씩 쉽니다. 몇 분 뒤 다시 실행하세요.

## v8에서 넘어오기

`.env`와 예약 작업 12개는 그대로 씁니다. 바꾸기 전에 두 계정의 스크립트와 웹 스킬을 따로 저장해 두세요.

1. 설치 스크립트를 다시 실행합니다. v8에서 `updates.py`로 받았다면 한 번 더 실행해야 `/deep-ask` 스킬까지 들어오는데, 설치 스크립트를 쓰면 한 번에 됩니다.
2. 두 계정의 Apps Script를 3단계대로 새 코드로 바꿉니다. A 계정 프로젝트를 휴지통에 넣었다면 30일 안에 [휴지통](https://script.google.com/home/trash)에서 복원할 수 있습니다.
3. **배포 → 배포 관리 → 수정 → 버전: 새 버전 → 배포**를 누릅니다. 새 배포를 만들지 않으면 주소가 그대로라 `.env`를 고칠 필요가 없습니다.
4. 두 프로젝트에서 `setupTrigger`를 실행합니다.
5. 제미나이 웹 스킬을 README의 순서대로 바꿉니다.
