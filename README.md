# agy-deep-research-super

막힌 문제를 적으면 **결정적인 질문을 먼저 하고**, 답을 받으면 자신의 Gemini 웹 계정 2개에 있는 제미나이 여럿이 **동시에 나눠 생각하고, 조사하고, 서로 반박한 뒤** 검수한 보고서를 만듭니다. 일상, 연구, 현장, 코딩, 사업 문제에 모두 씁니다. 외부 유료 API를 쓰지 않습니다.

```mermaid
flowchart TD
    U["문제를 적음"] --> Q{"결정적인 질문"}
    Q -->|"내가 답함 (모름도 답)"| T["생각 4명<br/>검색 없이 후보와 질문을 세움"]
    T --> L["조사 4명<br/>후보를 가르는 사실만 찾음"]
    L --> D["결정 2명<br/>최선책 주장 / 반론과 차선책"]
    D --> W["집필 1명<br/>두 주장을 판정해 보고서 작성"]
    W --> C["검수 1명 + 기계 검사<br/>빠진 단서 · 없는 주소 · 인용 대조"]
    C --> R["보고서<br/>최선책 · 차선책 · 먼저 확인할 것"]
    R -.->|"보고 온 것을 알려 주면 이어서"| T
```

짧게 묻고 싶을 때는 제미나이 하나에 한 번만 묻는 `deep-ask`를 씁니다. 1~2분 걸립니다.

| | `deep-research-super` | `deep-ask` |
|---|---|---|
| 질문을 먼저 하는가 | 예 | 아니요 |
| 제미나이 호출 | 약 12번 | 1번 |
| 걸리는 시간 | PC 10~20분, 웹 20~35분 (PC가 이어받으면 PC와 같음) | 1~2분 |
| 결과 | 검수한 긴 보고서 | 한 화면 답 |

> [!CAUTION]
> 개인 Google 계정 2개를 Gmail, Apps Script, Gemini 예약 작업으로 잇는 **개인 실험용 도구**입니다. 서비스 약관 해석, 계정 제한, 사용량 소진의 책임은 사용자에게 있습니다. **전용 계정 2개**만 쓰고, 민감한 개인정보나 회사 기밀은 넣지 마세요.

## 쓰는 법

Claude Code나 Antigravity에서 `/deep-research-super` 뒤에 상황을 평소 말하듯 적습니다. "딥리서치 슈퍼 써서"처럼 말로 불러도 됩니다. 이름을 부를 때만 작동하고, 에이전트가 스스로 판단해 조사를 보내지는 않습니다. 질문에 답하면 그때 조사가 시작됩니다.

직접 실행할 수도 있습니다.

```bash
S=~/.deep_research_super/ur_solver.py

# 1. 조사 보내기. q.txt에는 한 줄에 사실이나 조건 하나씩 적는다
python $S send --title "<30자 이내>" --problem-file q.txt --approach cause --async --approved

# 2. 어디까지 됐는지 보기, 보고서 받기
python $S watch
python $S fetch --final --wait 600

# 3. 보고 온 것을 더해 이어서 조사하기
python $S send --follow-up <CLIENT_REQ_ID> --problem-file seen.txt --async --approved
```

`--approach`는 원인을 모르면 `cause`, 조건에 막혔으면 `plan`, 사실 확인이나 비교면 `facts`입니다.

짧은 것은 `/deep-ask`로 부르거나 `python ~/.deep_research_super/deep_research.py --title "<30자 이내>" --problem-file q.txt`로 실행합니다. 보고 온 것은 `--case <CASE_ID> --seen-file s.txt`로 이어 묻습니다.

Windows PowerShell에서는 `~/` 대신 `"$env:USERPROFILE\.deep_research_super\ur_solver.py"`를 씁니다.

## 제미나이 웹과 휴대폰에서 쓰기

PC가 꺼져 있어도 됩니다. 웹 스킬이 질문을 한 뒤 시작 초안을 Gmail 임시보관함에 저장하면, 두 계정의 Apps Script가 이어서 조사를 진행합니다.

1. A 계정 제미나이 웹의 **맞춤설정 → 스킬 → 만들기 → 수동으로 만들기**에서 [gemini_web_skill.md](prompts/gemini_web_skill.md)의 내용을 `deep-research-super`로 넣습니다. 짧은 것도 쓰려면 [gemini_web_deep_ask.md](prompts/gemini_web_deep_ask.md)를 `deep-ask`로 넣습니다.
2. 스킬의 점 세 개 메뉴에서 **지금 사용**을 누르고, 입력창 아래를 **채팅**에서 **태스크**로 바꾼 뒤 모델이 `Neon`인지 봅니다. 문제마다 새 대화를 씁니다.
3. 질문에 답하면 초안이 저장되고 조사가 시작됩니다. 끝나면 Gmail에 `[UR 완료]` 메일(PC가 맡았으면 `[UR-V7][DONE]`)이 오고, 보고서는 Google Docs에도 저장됩니다.

**PC가 켜져 있으면 더 빠르게 할 수 있습니다.** 아래 프로그램을 켜 두면 웹에서 저장한 초안을 15초마다 확인해 PC가 바로 조사를 맡습니다. 꺼져 있거나 PC가 쉬는 시간이면 초안을 그대로 두고, A 계정의 Apps Script가 가져갑니다. 한 번씩 재 본 결과, 초안이 저장된 뒤 보고서까지 PC가 맡으면 11분 30초, Apps Script가 맡으면 약 25분 걸렸습니다. 필요할 때만 직접 켜고, 다 쓰면 `Ctrl+C`로 끕니다. 자동으로 켜지게 설치하지 않습니다.

```powershell
python "$env:USERPROFILE\.deep_research_super\ur_web_bridge.py" run     # Windows
```

```bash
python ~/.deep_research_super/ur_web_bridge.py run     # macOS, Linux
```

## 알아 둘 점

- 두 도구는 같은 예약 작업 12개를 씁니다. 하나를 쓰면 15분 쉬므로, 긴 조사를 연달아 보내면 늦어집니다. 긴 조사는 하루 12번까지이고 `.env`의 `DAILY_LIMIT`으로 바꿉니다.
- 검수를 거쳐도 틀릴 수 있습니다. 법, 돈, 안전이 걸린 내용은 원문을 확인하세요.
- 예약 작업은 같은 대화방에서 계속 답합니다. 같은 문제를 그대로 다시 보내면 예전 답을 베낄 수 있으니, 보고 온 것을 더해 이어 가세요.
- 이메일 주소, 전화번호, 비밀번호나 API 키, 주민번호, 카드번호로 보이는 내용이 있으면 PC에서는 보내지 않습니다. 오탐이면 `--allow-private`로 보낼 수 있습니다. 웹에서 시작한 조사는 그런 값을 `[가림]`으로 바꿔 작업자에게 보냅니다. 다만 제미나이 대화와 Gmail 초안에는 적은 그대로 남으니 처음부터 빼고 적는 편이 안전합니다. 이름이나 주소는 가려 내지 못합니다.
- 기술 문제를 PC에서 보내면 운영체제와 관련 도구의 버전이 함께 갑니다. 빼려면 `--domain general`을 붙입니다.

## 동작 방식

```mermaid
flowchart LR
    P["PC<br/>ur_solver.py"] -->|"메일"| G["Gemini 예약 작업 12개<br/>계정 2개 x 6개"]
    M["제미나이 웹 · 휴대폰<br/>스킬이 시작 초안 저장"] --> A["A 계정 Apps Script<br/>master.gs"]
    A -->|"메일"| G
    G -->|"답 초안"| P
    G -->|"답 초안"| A
    B["B 계정 Apps Script<br/>worker.gs"] -.->|"B 계정의 답을 전달"| A
    B -.-> P
    P --> R["보고서 파일 + Google Docs"]
    A --> R2["Google Docs + 완료 메일"]
```

단계를 이어 주는 쪽이 PC에서는 `ur_solver.py`, 웹에서는 `master.gs`입니다. 자세한 구조는 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있습니다.

## 설치

Python 3.10 이상이면 되고, 추가 패키지는 없습니다. 계정 설정까지의 전체 순서는 [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)에 있습니다.

```powershell
.\scripts\install.ps1          # Windows
```

```bash
./scripts/install.sh            # macOS, Linux
python ~/.deep_research_super/ur_solver.py status
```

(기존 `~/.ur_solver/.env`만 남아 있는 환경도 자동으로 인식합니다.)

## 새 버전 알림

`ur_solver.py fetch`나 `deep_research.py`를 실행하면 하루 한 번 GitHub에 새 정식 버전이 있는지 묻고, 있으면 `[UPDATE]` 줄로 알려 줍니다. 저절로 바뀌지는 않습니다. 받으려면 함께 나온 명령을 실행합니다.

```bash
python ~/.deep_research_super/updates.py
```

- 직접 고친 코드가 있으면 아무것도 바꾸지 않고 멈춥니다. 직접 고친 문서는 그대로 두고 새 내용을 옆에 `.new` 파일로 넣습니다.
- `~/.deep_research_super/.env`와 지난 질문은 건드리지 않습니다. 제미나이 웹 스킬, `master.gs`, `worker.gs`, 예약 작업 지시문은 직접 다시 붙여넣어야 하며, 바뀌면 Release 설명에 적습니다.
- **v8.0.x(`~/.ur_solver`) 사용자**: `python ~/.ur_solver/updates.py`로 받아도 그대로 `~/.ur_solver`에서 끊김 없이 동작합니다. 저장소를 다시 받아 설치 스크립트를 실행하면 `.env`, `usage.json`, `slot_history.json`, `asks/`를 `~/.deep_research_super`로 자동 복사합니다.
- GitHub에는 버전 번호만 묻고 질문이나 개인 자료는 보내지 않습니다. 끄려면 환경 변수 `NO_UPDATE_NOTIFIER=1`을 설정합니다.
- **v8.0.0 전에 설치했다면** 알림 기능이 없으므로, 저장소를 새로 받아 설치를 한 번 다시 해야 합니다.

새 버전을 낼 때는 `updates.py`의 `VERSION`을 올려 푸시한 뒤, 같은 숫자의 태그(예: `v8.1.0`)로 GitHub Release를 만듭니다. Release를 만들어야 알림이 갑니다.

## 구조

```text
scripts/ur_solver.py            긴 조사의 명령과 단계 진행
scripts/ur_prompts.py           단계별 지시문
scripts/ur_verify.py            인용, 주소, 빠진 단서 검사
scripts/ur_web_bridge.py        웹에서 시작한 조사를 PC가 맡기
scripts/deep_research.py        짧은 질문(deep-ask)
scripts/gemini_mail.py          메일 보내기와 답 가져오기
scripts/updates.py              새 버전 알림과 받기
scripts/install.ps1, install.sh 설치
apps-script/master.gs           A 계정: 웹에서 시작한 조사를 진행
apps-script/worker.gs           B 계정: 답 전달
prompts/gemini_task_prompt.md   Gemini 예약 작업에 넣는 지시문
prompts/gemini_web_skill.md     제미나이 웹 스킬 deep-research-super
prompts/gemini_web_deep_ask.md  제미나이 웹 스킬 deep-ask
skills/                         Claude Code, Antigravity 스킬 두 개
tests/                          네트워크 없이 도는 테스트
```

```bash
python -I tests/test_ur_solver.py
python -I tests/test_web_bridge.py
python -I tests/test_deep_research.py
python -I tests/test_updates.py
node tests/test_apps_script.mjs
node tests/test_worker.mjs
```

## v8에서 넘어오기

v8의 `/deep-research-super`는 한 번 묻고 바로 답하는 도구였습니다. v9부터 그 도구의 이름은 `/deep-ask`이고, `/deep-research-super`는 다시 질문을 먼저 하는 긴 조사입니다. [넘어오는 순서](docs/SETUP_GUIDE.md#v8에서-넘어오기)를 따라 주세요.
