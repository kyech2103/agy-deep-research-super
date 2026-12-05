# Pure-Google v5 아키텍처 및 실증 설계 근거 (Architecture Notes)

이 문서는 `agy-deep-research-super`가 단순 다회 호출 루프나 무제한 Scale-Out 토론 대신 **Pure-Google v5 (Wave 0 + 6-Wave + 조건부 Wave 4.5 Discard-All)** 구조를 채택한 실증적 이유와 Google 인프라 제약 우회 설계를 기록합니다.

---

## 1. 핵심 설계 원리 (실증 연구 기반)

| 해결하려는 문제 | 설계 대응 (Pure-Google v5) |
| :--- | :--- |
| **모호한 입력에서 탐색 축 발산** | **Wave 0 (`SPEC_ROUTER`)**: `Tree of Clarifications` 방식으로 `SPEC_CONTRACT` + 최대 3개 `ASSUMPTION_BRANCHES` 고정 및 `MODE_S`(순차 결합) / `MODE_P`(분해 병렬) 동적 라우팅 |
| **단일 호출 과부하 (`Classifier Context Rot` & 6분 타임아웃)** | 모든 중간 호출을 **24회 / 4분 `Soft-Deadline Circuit Breaker`**로 제한하고, Wave 5 `CLEAN_JUDGE`는 **8~12회 표적 검증 + `CoT-List`**로 컨텍스트 오염 차단 |
| **반복 요약에 의한 정보·인용 붕괴** | 중간 에이전트 요약 대신 Drive에 **Append-Only 불변 `00_evidence_ledger.json`** 유지, 모든 근거에 **5단어+ `QUOTE:"..."` Verbatim Quote** 강제 |
| **군집 사고·동조(Sycophancy) 및 다양성 붕괴** | Wave 1·3은 **NGT 완전 블라인드 병렬 실행**, Wave 2에서 추출한 **`00_meta_review.json` 규칙을 Wave 3에 역주입**, Wave 4는 **동조 문구 금지 + 전담 교차 저격** |
| **실패 궤적 오염(Context Contamination)** | **조건부 Wave 4.5 (`Discard-All` 신선 컨텍스트 재진화)**: Wave 4에서 `NEEDS_PATCH`/`KILLED` 발생 시 이전 실패 로그를 전부 비우고 `SPEC_CONTRACT` + 불변 원장 + 적발 결함만 신선 주입 |
| **주력안·차선책 동시 몰락 (공유 SPOF)** | Wave 2-A에서 `PRIMARY_SPOF_SET` 명시, Wave 2-B 및 Wave 4.5-B(`REEVOLVE_PLANB_SPOF`)에서 **공유 장애점 교집합=0 증명(`SPOF_DISJOINT_PROOF`)** 강제 |
| **이진 QA의 과삭제 (정상 통찰 삭제)** | **Wave 6 (`TRIAGE_QA`)**: 삭제 권한을 박탈하고 사전 루브릭 3티어(`SUPPORTED` / `FLAGGED_UNVERIFIED` / `CONTRADICTED_WITH_QUOTE`)로만 검수·패치 |
| **무음 모델 강등(Flash-Lite 등) 및 404 환각 URL** | `master.gs` 내 **0-토큰 카나리 게이트**(1회 자동 재요청) + **`UrlFetchApp` HTTP 404 기계 검수** |

---

## 2. Google 소비자 인프라 제약과 코드 수준 방어

1. **Apps Script 비공개 `GmailApp` 쿼터 제한**:
   - 유휴 상태에서 1분 트리거를 돌리면 하루 1,440회 호출로 비공개 쿼터에 걸릴 수 있습니다.
   - 해결: 활성 작업이 없으면 `IDLE=15분`(하루 96회), 활성 작업 중에만 `ACTIVE=1분`으로 자동 전환(`syncAdaptiveTrigger_`, `syncAdaptiveWorkerTrigger_`).
2. **Worker 1분 폴링 고착 버그 방지**:
   - 과거 `[UR][REQ]` 스레드가 받은편지함에 남으면 Worker가 영구 `ACTIVE` 상태에 갇힙니다.
   - 해결: `worker.gs`가 2시간 이상 경과한 오래된 `[UR][REQ]` 스레드를 자동 보관 처리(`STALE_REQ_HOURS: 2`).
3. **카나리 재시도 Draft 삭제 충돌 방지**:
   - 단순 `jobId:stage` 중복 키를 쓰면 카나리 게이트로 재요청된 개선 Draft가 중복으로 오인되어 삭제됩니다.
   - 해결: `worker.gs`에 본문 선두 600자+길이 기반 FNV-1a 해시(`jobId:stage:hash`) 중복 판정 적용.
4. **Google Drive 100-리비전 자동 정리 방어**:
   - 동일 파일을 반복 덮어쓰면 100리비전 초과 시 이력이 정리됩니다.
   - 해결: `master.gs`의 Diff-Gated Drive 쓰기로 내용이 실제로 바뀐 경우에만 저장.
5. **소비자 Gmail 100통/일 & 200KB 본문 한도**:
   - `PropertiesService` 일일 발송 카운터(`MAX_DAILY_SENDS: 92`, 추가 OAuth 스코프 없음) + `145KB` 초과 시 Drive 오프로딩.
6. **Gemini 웹 `/scheduled` 모델 선택기 누락 함정**:
   - `/scheduled`에서 직접 만든 예약 작업은 하위 모델로 고정될 수 있으므로, 반드시 `/app`의 `태스크` 탭에서 `4 Neon`을 선택한 상태로 생성해야 합니다.
