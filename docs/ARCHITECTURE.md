# Dual-Track v7 아키텍처 설계 (Architecture Notes)

`agy-deep-research-super` v7은 외부 유료 API 없이 2개 Google 계정의 `4 Neon` 워커 12슬롯을 **PC 로컬 고속 경로(Local Zero-Wait)**와 **클라우드 서버리스 경로(Cloud v7 PC-OFF)**로 이중화하면서도, 상태 충돌·컨텍스트 오염·환각 URL을 코드 계층에서 차단하도록 설계되었습니다.

---

## 1. Dual-Track 격리 (`URL6-` vs `UR-`)

같은 Account A·B Gmail함과 Apps Script Web App을 공유하지만, Job ID 접두사로 트랙을 엄격히 분리합니다.

- **`URL6-*` (Track 1 · PC Local Zero-Wait)**:
  - `ur_solver.py`가 SMTP로 슬롯에 발송한 뒤, Account A 응답은 IMAP `Drafts`로 직접 회수하고 Account B 응답은 `worker.gs` Web App의 `action: "poll"`로 회수합니다.
  - `master.gs`의 `collectAccountADraftResults_` / `collectAccountBInboxResults_` 및 `worker.gs`의 `pollWorkerDrafts()`는 `URL6-` 접두사를 **명시적으로 건너뛰어** 클라우드 릴레이가 로컬 작업을 가로채거나 불필요한 메일 발송 쿼터를 쓰지 못하게 막습니다.
  - 모든 검증과 최종 합성이 끝나면 `ur_solver.py`가 `master.gs`의 `action: "publish_job"`만 1회 호출해 3초 안에 서식화된 Google Doc + Drive 아카이브를 생성합니다.
- **`UR-*` (Track 2 · Cloud v7 Serverless PC-OFF)**:
  - 모바일/웹 `[UR-PLAN*]` Draft 또는 `[UR-START|QUICK|ULTRA|RAW]` 메일이 들어오면 `master.gs`가 전 과정을 맡아 Wave 1 → Markov Reflection → Wave 2(`quick` 제외) → Wave 3 → (조건부 Wave 3.5 QA)를 끝내고 Google Docs + `[UR 완료]` 메일을 보냅니다.

---

## 2. 12슬롯 15분 쿨다운 및 크로스 계정 Cold-Spill

Gemini 예약 작업은 동일 슬롯 모니터에 짧은 간격으로 요청이 겹치면 쿨다운/무시 현상이 발생할 수 있습니다.

- 각 계정은 `+ur`(S0), `+ur1`(S1) ... `+ur5`(S5)까지 **총 12개 격리 슬롯**을 가집니다.
- `ur_solver.py`의 `SlotScheduler`와 `master.gs`의 `pickColdSlot_`는 각 `(account, slot)`의 마지막 사용 시각을 추적해 **`SLOT_COOLDOWN_MS` (15분)이 지난 차가운 슬롯만 우선 선택**합니다.
- 선호 계정의 6개 슬롯이 모두 warm 상태이고 반대 계정에 cold 슬롯이 남아 있으면 자동으로 **Cold-Spill**을 수행해 대기를 없앱니다.

---

## 3. Markov Barrier Reflection & Straggler Quorum Grace

- **Straggler Quorum Grace** (클라우드 기준, 로컬은 아래 참고): Wave 1에서 정족수(4슬롯 중 3개, 또는 6슬롯 중 4개)가 모이고 유예 시간(기본 3분)이 지나면 지각 워커를 기다리지 않고 즉시 다음 단계로 넘어갑니다. 뒤늦게 도착한 Wave 1 응답은 `quarantinedLate` 및 별도 Drive 파일로 격리되어 후속 Wave 상태를 오염시키지 않습니다.
- **Markov Barrier Compaction**: Wave 1의 방대한 원문을 그대로 넘기지 않고, 코드 계층(`ur_verify.py` / `reflectWave1AndRoute_`)이 아래 5가지만 압축 산출합니다.
  1. `ALREADY_VISITED_URLS`: 중복 크롤링 차단 목록
  2. `uncovered_aspects`: 초기 요구사항 대비 아직 다뤄지지 않은 항목
  3. `active_disputes`: 워커 간 모순·미해결 쟁점·사망 URL 경고
  4. `lockedAxioms` / `killedGraveyard`: 확정 사실과 재등장 금지 기각안
  5. `ThreadPoolExecutor` / `UrlFetchApp.fetchAll` 병렬 HTTP 404 사전 제거
- `ultra`는 Wave 2를 항상 실행하고, `quick`은 생략합니다.

### 로컬 트랙의 지연 단축 규칙

- **유예 시간**: 로컬은 6워커 중 5개가 모이면 20초, 4워커 중 3개가 모이면 65초만 기다립니다.
- **무의미한 재시도 금지**: 정족수가 찬 뒤 Canary에서 탈락한 워커는 재시도하지 않습니다. 답이 와도 이미 다음 Wave라 버려지고, QA가 쓸 슬롯만 소모합니다.
- **QA 전 미리보기**: Wave 3 보고서를 QA 전에 `PREVIEW_QA_PENDING`으로 먼저 공개하고, QA가 끝나면 최종본으로 덮어씁니다.
- **QA 생략은 `quick`만**: `ultra`는 기계 검수가 깨끗해도 QA를 실행합니다. API 오용은 기계 검수로 잡히지 않습니다.
- **동일 요청 재사용**: 프롬프트에 들어가는 모든 값이 같을 때만 `CACHE_TTL_HOURS`(기본 24) 안의 보고서를 돌려줍니다. 비슷한 질문은 재사용하지 않습니다.
- **측정**: `python tests/bench_replay.py ultra`는 실제 실행 로그의 워커 응답 시간을 재생합니다(네트워크·쿼터 미사용).

---

## 4. 8-Gate 품질 감사 + `0.95x` Anti-Shrink + Top Errata

로컬 트랙은 인용문을 해당 URL의 원문과 대조하고(인용문 5개 이상, 그중 3개 이상이 원문과 일치하고, 불일치가 일치보다 많지 않아야 통과), Wave 1·2에서 찾은 버그 수정 상태를 Judge에 직접 전달하며, QA의 `기존`/`수정` 쌍을 본문에 적용합니다. 적용하지 못한 수정은 해당 Step에 경고로 남습니다. 원장 메모의 날짜·금액·버전이 인용한 페이지에 없으면 `NOT_ON_CITED_PAGE`로 표시합니다. 본문의 다른 곳에 남은 같은 날짜·금액은 자동으로 바꾸지 않고 그 자리와 0번 절에 표시합니다. 소프트웨어 전용 규칙(명령어·PC 환경)은 IT 주제에만 적용합니다.

**출처 페이지의 현재 상태**: 이슈 추적기의 `state`와 schema.org의 `availability`·`eventStatus`처럼 페이지가 스스로 밝힌 상태를 읽어 원장에 `PAGE_STATE`로 붙입니다. 본문이 이와 반대로 쓰면(예: 열려 있는 이슈를 '수정 완료', 단종 상품을 '판매 중') QA에 넘기고, 최종본에도 남아 있으면 그 자리에 경고를 답니다. 서로 반대인 상태가 함께 있는 페이지는 판단하지 않습니다.

**클라우드 트랙**(`master.gs`)도 같은 규칙으로 인용문·메모·현재 상태를 대조하고 주제 분야를 구분합니다. 차이는 QA 방식입니다. 클라우드 QA는 `기존`/`수정` 쌍 대신 고친 보고서 전체를 돌려주고, 8-Gate를 모두 통과하면 QA를 생략합니다. PC 환경 정보는 로컬 트랙만 자동으로 모읍니다.

Wave 3 합성 보고서(`SYNTH_JUDGE`)는 최종 발송 전 코드 계층에서 8가지 게이트를 기계 검증받습니다.

1. `min_chars`: 모드별 최소 분량 충족
2. `mandatory_sections`: 권장 해법, 기각 이력, Zero-Shared-SPOF 플랜 B, 검증 근거 섹션 존재
3. `actionable_steps`: `Step 1~N` / 번호 단계 존재
4. `live_urls`: 최소 URL 수 및 HTTP 404/410 사망 URL `0`건 (Python 트랙은 PyPI/npm 버전 실존 검사 포함)
5. `aspect_completeness`: 경계 정규식(`MV3 Service` 오인 방지, `1,000원` 쉼표 숫자 분할 방지)으로 추출한 사용자 요구사항 전수 반영
6. `citation_grounding`: `QUOTE:"..."` 인용문이 실제 원문에 있는지 대조(클라우드는 출처 페이지 상태와의 충돌도 포함)
7. `killed_leak_guard`: `killedGraveyard` 항목이 1번(최종 권장 해법) 섹션에 몰래 부활하지 않았는지 감시(OS/DB 일반 키워드 stopword 필터 적용)
8. `audit_receipt_and_errata`: `AUDIT_COUNTS` / `AUDIT_SUMMARY` 및 상단 `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)` 존재

클라우드 트랙과 로컬 `quick`은 8-Gate를 통과하지 못했을 때만 **Wave 3.5 QA(`QA_PATCH_MERGE`)**를 실행하고, 로컬 `ultra`는 항상 실행합니다. QA 수정본이 Wave 3 원문의 `0.95배` 미만으로 축약되면(`applyAntiShrinkAndErrataMerge_`) 자동으로 Wave 3 원문에 QA의 `## 0.` Top Errata만 결합해 정보 손실을 차단합니다.

---

## 5. Gmail 오염 방어 & OAuth 최소 권한 원칙

- **리다이렉트·추적 꼬리·자동 인용 제거**: `google.com/url?q=...` 해제, 이중/삼중 퍼센트 인코딩된 `&source=gmail&ust=...&sa=...` 꼬리 제거, 그리고 Gmail 답장 시 하단에 붙는 `On ... wrote:\n\n>` / `20..년 ..월 ..일 ... 작성:\n\n>` 부모 프롬프트 인용 블록을 절단합니다.
- **최소 OAuth 스코프 유지**: `apps-script/master.gs`와 `worker.gs`는 `MailApp` 및 `Session.*`을 호출하지 않아 사용자 재동의(`승인 필요`) 팝업을 유발하지 않으며, 일일 발송량(92건 안전 상한)과 슬롯 쿨다운을 `PropertiesService`로 추적합니다.
