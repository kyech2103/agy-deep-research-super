# agy-deep-research-super

막힌 문제를 자신의 Gemini 웹 계정 2개에 물어보고, 1~2분 안에 **지금 낼 수 있는 가장 좋은 답과 차선책**, 그리고 **답을 가르는 확인 1~2가지**를 받는 도구입니다. 일상, 연구, 현장, 코딩, 사업 문제에 모두 씁니다. 외부 유료 API를 쓰지 않습니다.

> [!CAUTION]
> 개인 Google 계정 2개를 Gmail, Apps Script, Gemini 예약 작업으로 잇는 **개인 실험용 도구**입니다. 서비스 약관 해석, 계정 제한, 사용량 소진의 책임은 사용자에게 있습니다. **전용 계정 2개**만 쓰고, 민감한 개인정보나 회사 기밀은 넣지 마세요.

## 쓰는 법

Claude Code나 Antigravity에서 `/deep-research-super` 뒤에 상황을 평소 말하듯 적습니다. "딥리서치 슈퍼 써서"처럼 말로 불러도 됩니다. 이름을 부를 때만 작동하고, 에이전트가 스스로 판단해 질문을 보내지는 않습니다. 직접 실행할 수도 있습니다.

```bash
# 1. 묻기 (따옴표·줄바꿈이 깨지지 않도록 파일로 전달 권장)
python ~/.deep_research_super/deep_research.py --title "<30자 이내>" --problem-file q.txt

# 2. 보고 온 것을 한 줄 더해 좁히기
python ~/.deep_research_super/deep_research.py --case <CASE_ID> --seen-file s.txt

# 3. [TIMEOUT]이나 [BUSY] 뒤에 저장된 질문을 그대로 다시 보내기
python ~/.deep_research_super/deep_research.py --case <CASE_ID>
```

짧은 글은 `--problem "<상황>"`, `--seen "<본 것 그대로>"`로 바로 넘겨도 됩니다. Windows PowerShell에서는 `~/` 대신 `"$env:USERPROFILE\.deep_research_super\deep_research.py"`를 씁니다.

답은 이런 모양입니다.

- **지금 답**: 최선책과 차선책, 어림 확률, 아직 모르는 것
- **이것만 확인하세요**: 많아야 2가지. `보이는 모습 → 원인 → 바로 할 일`
- **하지 마세요**, **근거**

원인을 모르는 고장은 첫 답이 **볼 곳**을 알려 주고, 2번이 **원인**을 좁힙니다. 첫 답의 1순위를 확정된 원인으로 보지 마세요.

## 제미나이 웹과 휴대폰에서 쓰기

PC 없이 제미나이 대화창에서 바로 같은 방식으로 답하게 할 수 있습니다. 메일과 예약 작업을 거치지 않습니다.

1. 제미나이 웹의 **맞춤설정 → 스킬 → 만들기**에서 [gemini_web_skill.md](prompts/gemini_web_skill.md)의 내용을 요청 사항에 붙여넣습니다.
2. 스킬의 점 세 개 메뉴에서 **지금 사용**을 누릅니다.
3. 입력창 아래를 **채팅**에서 **태스크**로 바꾸고, 모델이 `Neon`인지 봅니다. `지금 사용`을 누르면 **채팅**으로 열립니다.
4. 문제를 적어 보냅니다. 보고 온 것은 같은 대화에 이어 적고, 다른 문제는 처음부터 새로 시작합니다.

**채팅**에서도 답은 나오지만, 같은 질문 3개로 견줘 보니 몇 분에서 8분 넘게 걸렸고 하나는 위 모양을 지키지 않았습니다. **태스크**는 3개 모두 1분 안에 위 모양으로 답했습니다.

답 앞에 짧은 생각 메모가 나옵니다. `지금 답`부터 읽으면 됩니다.

## 알아 둘 점

- 보통 1~2분, 우편함이 모두 쉬는 중이면 6분쯤 걸립니다. 하루 12번까지 묻습니다.
- 출처 주소가 실제로 있는지만 확인해 없는 주소를 `[없는 주소]` 줄로 알려 줍니다. 내용이 맞는지는 검수하지 않습니다. 법, 돈, 안전이 걸린 내용은 원문을 확인하세요.
- Gemini 예약 작업은 같은 대화방에서 계속 답합니다. 같은 문제를 다시 보내면 예전 답을 베낄 수 있으니, 다시 묻지 말고 2번으로 이어 가세요.
- 이메일 주소, 전화번호, 비밀번호나 API 키, 주민번호, 카드번호로 보이는 내용이 있으면 보내지 않습니다. `token: expired` 같은 일반 오류 문구는 통과하며, 오탐이면 `--allow-private`로 보낼 수 있습니다.

## 동작 방식

```mermaid
flowchart LR
    U["질문<br/>--problem-file"] --> PC["deep_research.py<br/>질문 저장 · 타임아웃 재전송"]
    PC -->|"메일 1통 (SMTP)"| G["Gemini 예약 작업<br/>계정 2개 x 6개"]
    G -->|"A 계정 임시보관함 (IMAP)"| PC
    G -->|"B 계정 임시보관함 (worker.gs)"| PC
    PC --> R["답 + 확인할 것<br/>--case 로 이어 좁히기"]
```

가장 오래 쉰 우편함 하나에 질문을 보내고 답을 기다립니다. 200초 동안 답이 없으면 다른 계정에 한 번 더 보냅니다.

## 설치

Python 3.10 이상이면 되고, 추가 패키지는 없습니다. 계정 설정까지의 전체 순서는 [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)에 있습니다.

```powershell
.\scripts\install.ps1          # Windows
```

```bash
./scripts/install.sh            # macOS, Linux
python ~/.deep_research_super/deep_research.py --status
```

(기존 `~/.ur_solver/.env`만 남아 있는 환경도 자동으로 인식합니다.)

## 새 버전 알림

`deep_research.py`를 실행하면 하루 한 번 GitHub에 새 정식 버전이 있는지 묻고, 있으면 `[UPDATE]` 줄로 알려 줍니다. 저절로 바뀌지는 않습니다. 받으려면 함께 나온 명령을 실행합니다.

```bash
python ~/.deep_research_super/updates.py
```

- 직접 고친 코드가 있으면 아무것도 바꾸지 않고 멈춥니다. 직접 고친 문서는 그대로 두고 새 내용을 옆에 `.new` 파일로 넣습니다.
- `~/.deep_research_super/.env`와 지난 질문은 건드리지 않습니다. 휴대폰용 제미나이 스킬, `worker.gs`, 예약 작업 지시문은 직접 다시 붙여넣어야 하며, 바뀌면 Release 설명에 적습니다.
- **v8.0.x(`~/.ur_solver`) 사용자**: `python ~/.ur_solver/updates.py`로 받아도 그대로 `~/.ur_solver`에서 끊김 없이 동작합니다. 저장소를 다시 받아 설치 스크립트를 실행하면 `.env`, `usage.json`, `slot_history.json`, `asks/`를 `~/.deep_research_super`로 자동 복사합니다.
- GitHub에는 버전 번호만 묻고 질문이나 개인 자료는 보내지 않습니다. 끄려면 환경 변수 `NO_UPDATE_NOTIFIER=1`을 설정합니다.
- **v8.0.0 전에 설치했다면** 알림 기능이 없으므로, 저장소를 새로 받아 설치를 한 번 다시 해야 합니다.

새 버전을 낼 때는 `updates.py`의 `VERSION`을 올려 푸시한 뒤, 같은 숫자의 태그(예: `v8.1.0`)로 GitHub Release를 만듭니다. Release를 만들어야 알림이 갑니다.

## 구조

```text
scripts/deep_research.py        질문 지침과 명령
scripts/gemini_mail.py          메일 보내기와 답 가져오기
scripts/updates.py              새 버전 알림과 받기
scripts/install.ps1, install.sh 설치
apps-script/worker.gs           B 계정 임시보관함 연결
prompts/gemini_task_prompt.md   Gemini 예약 작업에 넣는 지시문
prompts/gemini_web_skill.md     제미나이 웹 스킬에 넣는 지시문
skills/deep-research-super/     Claude Code, Antigravity 스킬
tests/                          네트워크 없이 도는 테스트
```

```bash
python -I tests/test_deep_research.py
python -I tests/test_updates.py
node tests/test_worker.mjs
```

## 예전 판

여러 단계로 조사해 긴 보고서를 만들던 v7은 [`v7-final`](https://github.com/kyech2103/agy-deep-research-super/tree/v7-final) 태그에 있습니다. 여러 단계 조사, Google Docs 저장, 자동 검수는 v7에만 있습니다. v7을 쓰고 있었다면 [넘어오는 순서](docs/SETUP_GUIDE.md#예전-판v7에서-넘어오기)를 따라 주세요.
