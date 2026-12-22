# 9개 검증 OSS·공식 아키텍처 벤치마크 매핑 (Benchmark References)

`agy-deep-research-super` v7은 단순 프롬프트 체인이 아니라, 실제 오픈소스·공식 에이전트 레퍼런스 9종의 검증된 아키텍처 패턴을 Python(`scripts/`)과 Google Apps Script(`apps-script/`) 양쪽 트랙에 코드 수준으로 이식한 결과입니다.

| # | 레퍼런스 저장소 | Stars / 출처 | 채택한 핵심 메커니즘 | v7 구현 위치 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | [`bytedance/deer-flow`](https://github.com/bytedance/deer-flow) | ~86.6k★ | 리서치 전 환경/도구 실존 사전 확인 + 멀티에이전트 폐루프 검증 | `ur_verify.pre_scout_ground_truth()`, `master.gs:runPreScoutZeroCost_()` |
| 2 | [`stanford-oval/storm`](https://github.com/stanford-oval/storm) | ~32.0k★ | 단일 프롬프트 대신 주제 특성에 맞춘 복수 전문가 페르소나(Perspective-Guided Questioning) | `ur_prompts.build_dynamic_personas()`, `master.gs:pickStormPersonas_()` |
| 3 | [`assafelovic/gpt-researcher`](https://github.com/assafelovic/gpt-researcher) | ~31.2k★ | Plan -> 병렬 리서치 워커 팬아웃 -> 통합 보고서 합성 구조 | `ur_solver.run_local_v6_pipeline()`, `master.gs` 3-Wave 상태 머신 |
| 4 | [`Alibaba-NLP/DeepResearch`](https://github.com/Alibaba-NLP/DeepResearch) | ~20.2k★ | 단계 간 누적 원문 대신 압축된 Markov 상태(`visited`, `gaps`, `disputes`)만 이월 | `ur_verify.compute_barrier_reflection()`, `ur_prompts.compile_barrier_context()`, `master.gs:reflectWave1AndRoute_()` |
| 5 | [`dzhng/deep-research`](https://github.com/dzhng/deep-research) | ~20.0k★ | Breadth x Depth 분해, 반복 학습(`learnings`) 누적, 빠른 Kill-Test | `ur_prompts.get_wave1_specs()`, `ur_verify.parse_structured_artifact()` |
| 6 | [`google-gemini/gemini-fullstack-langgraph-quickstart`](https://github.com/google-gemini/gemini-fullstack-langgraph-quickstart) | ~18.4k★ | Reflection 루프: 부족한 측면(`uncovered_aspects`)과 지식 공백만 표적 보강 | `ur_verify.extract_user_aspects()`, `reflectWave1AndRoute_()` 조건부 Wave 2 라우팅 |
| 7 | [`langchain-ai/open_deep_research`](https://github.com/langchain-ai/open_deep_research) | ~12.6k★ | 오케스트레이터와 실행 워커의 컨텍스트 경계 분리(얇은 프로토콜 계약) | `prompts/gemini_worker_prompt.md`, `ur_prompts.format_dispatch_email()` |
| 8 | [`google/adk-samples`](https://github.com/google/adk-samples) + Anthropic Research | ~10.8k★ + 공식 | Planner/Critic/Verifier 교차 역할 분리 및 최종 보고서 축약 방지(`0.95x` Anti-Shrink) | `ur_verify.apply_closed_loop_patches()`, `master.gs:applyAntiShrinkAndErrataMerge_()` |
| 9 | [`jina-ai/node-DeepResearch`](https://github.com/jina-ai/node-DeepResearch) | ~5.2k★ | 4-Layer 직교 축(`Search / Read / Reason / Reject`), Reject-First 검증, Beast Mode 하드 제약 돌파 | `ur_prompts.get_wave1_specs()`, `ur_verify.check_canary_v6()`, `master.gs:buildWave1RolePayload_()` |

지연 단축에 참고한 자료:

- [`zilliztech/GPTCache`](https://github.com/zilliztech/GPTCache), [LiteLLM caching](https://docs.litellm.ai/docs/proxy/caching): 요청 전체를 키로 쓰는 정확 일치 캐시와 TTL -> `ur_solver.request_cache_key()`, `find_cached_job()`
- [The Tail at Scale](https://research.google/pubs/pub40801/) (Dean & Barroso, 2013): 느린 응답에만 예비 요청을 보내는 지연 헤지 -> `SLOT_NUDGE_SEC`

---

## 벤치마크 적용 원칙 (Zero-Bloat Guard)

1. **추상화 프레임워크 무의존**: LangGraph/ADK 등의 로직만 추출해 **Python 표준 라이브러리 + 순수 Apps Script**로 구현했으므로 별도 서버·DB·API 키가 필요 없습니다.
2. **토큰/쿼터 낭비 차단**: Wave 1에서 커버리지·분쟁 기준을 충족하면 Wave 2를 생략하고, 클라우드 트랙과 로컬 `--quick`은 8-Gate를 통과하면 Wave 3.5 QA도 생략합니다. 로컬 `--super`/`--ultra`는 항상 QA를 실행합니다.
3. **실존 검증 우선**: AI 평가 대신 HTTP `200~399`/`404`, PyPI/npm 버전 비교, 경계 정규식 기반 요구사항 대조를 코드로 수행합니다.
