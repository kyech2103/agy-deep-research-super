#!/usr/bin/env python3
"""
Comprehensive Offline Unit Tests for agy-deep-research-super v7 (zero network calls)
  python -I tests/test_ur_solver.py
"""

import argparse
import email.message
import pathlib
import re
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import ur_prompts as pr  # noqa: E402
import ur_solver as u  # noqa: E402
import ur_verify as v  # noqa: E402

# 1. Request ID format & structured brief building
req_id = u.generate_client_req_id()
assert req_id.startswith("CLI-") and len(req_id) >= 20

plain_body = u.build_request_body("CLI-20261222-120000-ABCD", "Problem statement only")
assert "CLIENT_REQ_ID: CLI-20261222-120000-ABCD" in plain_body
assert "## PROBLEM" not in plain_body

struct_body = u.build_request_body(
    "CLI-20261222-120000-ABCD",
    "Core problem",
    scout_a="Official spec bounds",
    scout_b="Real-world walls",
)
assert "## PROBLEM" in struct_body and "## SCOUT_A" in struct_body and "## SCOUT_B" in struct_body

# 2. Placeholder credential guard
try:
    u.require_credentials({"GMAIL_USER": "account_a_master@gmail.com", "GMAIL_APP_PASSWORD": "xxxx xxxx xxxx xxxx"})
    raise AssertionError("Placeholder credentials should raise RuntimeError")
except RuntimeError:
    pass

user, pw = u.require_credentials({"GMAIL_USER": "realuser@gmail.com", "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop"})
assert user == "realuser@gmail.com" and pw == "abcdefghijklmnop"

# 3. Approval gate, cooldown, daily limit, send lock & SlotScheduler
with tempfile.TemporaryDirectory() as td:
    tmp_dir = pathlib.Path(td)
    env = {
        "GMAIL_USER": "realuser@gmail.com",
        "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop",
        "DAILY_LIMIT": "2",
        "COOLDOWN_MINUTES": "10",
    }

    unapproved_args = argparse.Namespace(
        title="Test", problem="Body", problem_file="", context_file="",
        scout_a="", scout_b="", domain="auto",
        cloud=False, async_mode=True,
        wait=0, interval=20, full=False, approved=False, approach="auto", follow_up="",
    )
    try:
        u.cmd_send(unapproved_args, tmp_dir, env)
        raise AssertionError("cmd_send without --approved must fail")
    except RuntimeError as exc:
        assert "[BLOCKED]" in str(exc) and "--approved" in str(exc)

    u.check_and_record_rate_limit(tmp_dir, env, dry_run=False, client_req_id="CLI-1", title="First")
    try:
        u.check_and_record_rate_limit(tmp_dir, env, dry_run=True)
        raise AssertionError("Immediate second call should hit cooldown")
    except RuntimeError as exc:
        assert "쿨다운" in str(exc) and "LAST_CLIENT_REQ_ID: CLI-1" in str(exc)

    env_no_cd = {**env, "COOLDOWN_MINUTES": "0"}
    u.check_and_record_rate_limit(tmp_dir, env_no_cd, dry_run=False, client_req_id="CLI-2", title="Second")
    try:
        u.check_and_record_rate_limit(tmp_dir, env_no_cd, dry_run=True)
        raise AssertionError("Third call should hit daily limit")
    except RuntimeError as exc:
        assert "일일 실행 상한(2회)" in str(exc)

    with u.acquire_send_lock(tmp_dir):
        assert (tmp_dir / ".send.lock").exists()
    assert not (tmp_dir / ".send.lock").exists()

    # 3b. Zero-collision SlotScheduler across 12 slots (6 A + 6 B)
    sched = u.SlotScheduler(concurrency_per_acct=2, slot_cooldown_sec=900.0)
    picked = [sched.acquire_slot(acct="A", now_ts=1000.0) for _ in range(2)]
    assert len({p for p in picked if p is not None}) == 2
    for slot in picked:
        sched.release_slot("A", slot, now_ts=1000.0)

# 4. Completion email parsing & compact summary extraction
msg = email.message.EmailMessage()
msg["Subject"] = "[UR 완료] 테스트 주제"
msg.set_content(
    "\n".join(
        [
            "CLIENT_REQ_ID: CLI-20261222-120000-ABCD",
            "JOB_ID: URL6-20261222-120030",
            "QUALITY_GATE: PASS (8/8)",
            "QA_VERDICT: PASS_WITH_PATCHES",
            "EXECUTION_MODE: V7_SUPER_TECH",
            "URL_HEALTH_AUDIT: checked=12, ok=12, restricted=0, dead404=0",
            "GOOGLE_DOCS_URL: https://docs.google.com/open?id=EXAMPLE_DOC",
            "DRIVE_FOLDER_URL: https://drive.google.com/drive/folders/EXAMPLE_DIR",
        ]
    )
)
md_content = (
    "## 0. 자동 검증·필수 패치 요약\n- 핵심 패치 없음\n\n"
    "## 1. 최종 권장 해법 및 실행 단계\n"
    + ("실행 단계 상세 내용. " * 200)
    + "\n\n## 2. 돌파 및 기각 이력\n"
    + ("기각 이력 상세. " * 150)
    + "\n\n## 3. 플랜 B (Zero-Shared-SPOF 독립 차선책 및 전환 기준)\n"
    + "플랜 B 전환 트리거 및 절차.\n"
    + "\n## 4. 검증 근거, 전제 조건 및 출처\n"
    + "- https://docs.python.org/3/\n"
    + "\n## 검증 메타데이터\n"
    + "AUDIT_SUMMARY: verified_claims=10, killed_ideas=3\n"
)
msg.add_attachment(
    md_content.encode("utf-8"),
    maintype="text",
    subtype="markdown",
    filename="URL6-20261222-120030_FINAL_REPORT.md",
)
parsed = u.parse_completion_message(msg.as_bytes())
assert parsed["status"] == "COMPLETED"
assert parsed["job_id"] == "URL6-20261222-120030"
summary = u.extract_compact_summary(parsed["full_markdown"], max_chars=3200)
assert "최종 권장 해법" in summary and "플랜 B" in summary

# 5. ur_verify v7 hygiene: Gmail redirect, tracking tail, quoted-reply strip, pkg & aspect extractors
bad_raw = (
    "Base: http://127.0.0.1:11434/v1%60)%2525EB%2525A1%25259C%26source%3Dgmail%26ust%3D179795%26sa%3DE"
    "&source=gmail&ust=1797951450553000&sa=E\n"
    "Redirect: https://www.google.com/url?q=https://fastapi.tiangolo.com/&sa=D\n\n"
    "On Tue, Dec 22, 2026 at 10:00 AM Foo <bar@gmail.com> wrote:\n\n> PARENT LEAK"
)
cleaned = v.sanitize_text(bad_raw)
assert "https://fastapi.tiangolo.com/" in cleaned
assert "source=gmail" not in cleaned
assert "PARENT LEAK" not in cleaned

py_specs, _ = v._extract_pkg_candidates("pip install fastapi >= 0.115.0 kiwipiepy>=0.26.0 -r req.txt")
assert any(name == "fastapi" for name, _, _ in py_specs), py_specs
assert not any(name.startswith("0.") for name, _, _ in py_specs), py_specs

aspects = v.extract_user_aspects("MV3 Worker", "1. Compare MV3 service worker lifecycle and 1,000원 quota budget")
assert aspects and "1,000원" in aspects[0] or any("1,000" in a for a in aspects), aspects

# Gmail links code whose suffix is a real TLD (.post, .info, .run); the text after the link must survive
gmail_tail = "&source=gmail&ust=1797951450553000&sa=E"
for href, code in [
    ("http://app.post", '@{}("/messages")'),
    ("http://logger.info", '{}(\n    "done")'),
    ("http://127.0.0.1:8765/api/chat/stream", 'fetch("{}", {{ method: "POST" }})'),
]:
    shown = href if "127.0.0.1" in href else href[7:]
    for tail in (gmail_tail, gmail_tail + "&usg=AOvVaw0_x-1", gmail_tail.replace("&", "&amp;")):
        assert v.sanitize_text(code.format(f"https://www.google.com/url?q={href}{tail}")) == code.format(shown), (href, tail)

one_line = v.extract_user_aspects("Copilot", "설계: - 첫 응답 2.5초 이내 - SQLITE_BUSY 방지 및 정상 종료 - 1건당 1,000원 이하")
assert one_line[:3] == ["첫 응답 2.5초 이내", "SQLITE_BUSY 방지 및 정상 종료", "1건당 1,000원 이하"], one_line
template = v.extract_user_aspects("DB", "Goal: SSE/WebSocket 선택 / Constraints: Windows 11 / Key comparisons: 비용")
assert template[:3] == ["Goal: SSE/WebSocket 선택", "Constraints: Windows 11", "Key comparisons: 비용"], template

# 6. ur_prompts v7: domain detection & STORM dynamic personas
assert pr.detect_domain("Chrome MV3", "SQLite WAL and asyncio lock") == "tech"
personas = pr.build_dynamic_personas("Chrome MV3", "service worker cost security", "tech")
assert len(personas) >= 2

# 7. Nothing private leaves, and the day's deep-ask count survives a new date
import contextlib as _c  # noqa: E402
import io as _io  # noqa: E402

with tempfile.TemporaryDirectory() as td7:
    base7 = pathlib.Path(td7)
    private_args = argparse.Namespace(**{**vars(unapproved_args), "approved": True, "problem": "연락처는 010-1234-5678이다"})
    try:
        with _c.redirect_stdout(_io.StringIO()):
            u.cmd_send(private_args, base7, {"GMAIL_USER": "a@gmail.com", "GMAIL_APP_PASSWORD": "x", "WORKER_B_EMAIL": "b@gmail.com"})
        raise AssertionError("private text was sent")
    except SystemExit as e:
        assert "[BLOCKED]" in str(e)
    u.save_usage(base7, {"date": "2000-01-01", "count": 3, "asks": 5, "asks_date": "2000-01-01"})
    usage7 = u.get_rate_limit_state(base7, {})[2]
    assert usage7["count"] == 0 and usage7["asks"] == 5, usage7

# 8. Latency features: exact-match cache, pre-QA preview, conditional Wave 2, no pointless canary retry
import contextlib  # noqa: E402
import io  # noqa: E402
import json  # noqa: E402

real_verify_quotes = v.verify_quotes
v._page_raw = lambda _u, *_a: ""
v.verify_quotes = lambda _t, **_kw: {"checked": 5, "confirmed": 5, "unreadable": 0, "not_found": []}
v.verify_urls_http = lambda _t, **_kw: {"total_unique": 0, "checked": 0, "ok": 0, "restricted": 0, "dead": []}
v.verify_packages_live = lambda _t, **_kw: {"checked_count": 0, "verified": [], "anomalies": []}


def scout_reply(role, note="", reads=6):
    rows = "\n".join(
        f'[E{i}] | wal | QUOTE:"the official limit for case {i} is documented here" | https://docs.python.org/3/{role}/{i}'
        for i in range(8)
    )
    return (
        f"## CORE\n{note}\nsqlite wal busy timeout\nCANDIDATE: {role} one | BREAKS: none\nCANDIDATE: {role} two | BREAKS: REQ1\n"
        + (f"ASK: what does {role} need | SPLITS: one or two\nASK_USER: is the disk full | SPLITS: one or two\n" if "THINK" in role else "")
        + ("ANSWER: Q1 | yes | MOVES: one up | [E1]\nANSWER: Q2 | NOT FOUND, tried 3 queries | MOVES: none\nFOLLOW_UP_QUERY: 품절 상품 광고 과금\n" if role == "WL_LOOK_BONE" else "")
        + "Detail line.\n" * 200
        + f"\n## EVIDENCE_LEDGER\n{rows}\nAUDIT_COUNTS: R1_search=5, R1_read={reads}, R2_search=0, R2_read=0, blocked_replaced=0"
    )


def run_pipeline(base, conc, note="", weak_role="", on_send=None, approach="facts", bodies=None):
    outbox = []

    def send(_u, _p, rcpt, subject, body):
        assert f"ASSIGNED_INBOX: {rcpt} " in body, "a slot must be able to tell its own request from A's Sent copy of B's"
        role = subject.split("][")[3].split("]")[0]
        if on_send:
            on_send(role)
        if bodies is not None:
            bodies[role] = body
        outbox.append(("B" if rcpt.startswith("worker") else "A", role))

    delivered = set()

    def take(acct):
        # The weak scout answers last, once everybody else is in.
        fresh = [i for i, (a, _r) in enumerate(outbox) if a == acct and i not in delivered]
        others_left = [i for i, (_a, r) in enumerate(outbox) if i not in delivered and r != weak_role]
        fresh = [i for i in fresh if outbox[i][1] != weak_role or not others_left]
        delivered.update(fresh)
        return [(outbox[i][1], scout_reply(outbox[i][1], note, 0 if outbox[i][1] == weak_role else 6)) for i in fresh]

    env_run = {
        "GMAIL_USER": "master@gmail.com", "GMAIL_APP_PASSWORD": "abcdefghijklmnop",
        "WORKER_B_EMAIL": "worker@gmail.com", "MAX_CONCURRENT_PER_ACCOUNT": str(conc),
    }
    u.run_local_v6_pipeline(
        base, env_run, "CLI-T", "sqlite wal", "1. sqlite wal busy timeout", domain="tech", approach=approach,
        send_fn=send,
        poll_a_fn=lambda *_a: [(r, "", b) for r, b in take("A")],
        poll_b_fn=lambda *_a: [{"stage": r, "body": b} for r, b in take("B")],
        publish_fn=lambda *_a: {"ok": True}, poll_interval=0.01, straggler_grace_sec=30.0,
    )
    return [r for _a, r in outbox]


def fetch_output(base, final=False):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = u.cmd_fetch(argparse.Namespace(client_req_id="CLI-T", wait=0, full=False, final=final), base, {})
    return code, out.getvalue()


with tempfile.TemporaryDirectory() as td3:
    base = pathlib.Path(td3)
    (base / "reports").mkdir()
    seen = {}

    def snapshot(role):
        if role == "W35_TRIAGE_QA":
            seen["preview"] = fetch_output(base)
            seen["final"] = fetch_output(base, final=True)

    roles = run_pipeline(base, conc=2, on_send=snapshot)
    assert sum(r.startswith("W2_") for r in roles) == 4, f"Wave 2 always runs: {roles}"
    assert seen["preview"][0] == 0 and "STATUS: PREVIEW_QA_PENDING" in seen["preview"][1]
    assert seen["final"][0] == 1 and "STATUS: RUNNING" in seen["final"][1], "--final must not accept the preview"
    code, text = fetch_output(base)
    assert code == 0 and "STATUS: COMPLETED" in text and "PREVIEW_QA_PENDING" not in text

with tempfile.TemporaryDirectory() as td4:
    base = pathlib.Path(td4)
    roles = run_pipeline(base, conc=3, note="DISAGREEMENT: sources conflict", weak_role="W1_SPEC_BONE")
    assert sum(r.startswith("W2_") for r in roles) == 4, f"disputed Wave 1 must keep Wave 2: {roles}"
    assert roles.count("W1_SPEC_BONE") == 1, "a reject after quorum must not burn a retry slot"

# Think first: nobody searches before the candidates and the questions exist, and what stays open reaches the end.
with tempfile.TemporaryDirectory() as td_t:
    base, bodies = pathlib.Path(td_t), {}
    real_http = v.verify_urls_http
    v.verify_urls_http = lambda t, **_kw: {"total_unique": 9, "checked": 9, "ok": 0, "restricted": 0, "dead": [(x, "404") for x in v.extract_urls(t) if x.endswith("WL_LOOK_EDGE/0")]}
    roles = run_pipeline(base, conc=3, approach="cause", bodies=bodies)
    v.verify_urls_http = real_http
    waves = [r.split("_")[0] for r in roles]
    assert waves == ["W1"] * 4 + ["WL"] * 4 + ["W2"] * 2 + ["W3", "W35"], roles
    think, look, decide, judge = (bodies[k] for k in ("W1_THINK_BEFORE", "WL_LOOK_BONE", "W2_FRONTAL_ARCHITECT", "W3_CLEAN_JUDGE"))
    assert "Do NOT search" in think and "RUTHLESSLY CONCISE" not in think and "MUST open primary URLs" not in think and "MAX_LOOKUPS: 0" in think
    assert "MUST open primary URLs" in look and "W1_THINK_BEFORE one" in look
    assigned = {k: b.split("## YOUR QUESTIONS\n")[1].split("\n\n")[0] for k, b in bodies.items() if k.startswith("WL_")}
    assert all(b.count("- Q") == 1 for b in assigned.values()) and len(set(assigned.values())) == 4, assigned
    for text in (decide, judge):
        assert "[WL_LOOK_BONE] Q1 | yes" in text and "is the disk full" in text
        still_open = text.split("## UNANSWERED")[1].split("\n\n")[0]
        assert "Q2:" in still_open and "Q3:" in still_open and "Q1:" not in still_open
    second = bodies["W2_LATERAL_PLANB"]
    assert "[LOST_CLUES]" in bodies["W35_TRIAGE_QA"] and "## CLUES_FROM_THINKERS\n- K1: " in bodies["W35_TRIAGE_QA"]
    assert all("품절 상품 광고 과금" in b and "MAX_LOOKUPS: 10" in b for b in (decide, second)), "what the search left open reaches those who can still look it up"
    assert "Look up first what is still `UNANSWERED`" in decide and "Look up first the `PRIORITY_FOLLOWUP_GAPS`" in second
    assert "only when the same check and the same remedy would settle both" in decide, "merging must not drop who, where and when"
    assert "MIN_READS: 0" in judge and "DECIDE FROM THE ARGUMENTS" in judge
    b1, b2 = (json.loads((base / "runs" / "CLI-T" / f"barrier{n}.json").read_text("utf-8"))["evidence_ledger"] for n in (1, 2))
    assert b2[: len(b1)] == b1 and not any("WL_LOOK_EDGE/0" in e for e in b2), "a dead link stays out and the numbers already cited do not move"

assert v.check_thinking("CANDIDATE: a\nCANDIDATE: b", asks=True) == (False, "NO_ASK_LINES")
assert v.check_thinking("CANDIDATE: a\nCANDIDATE: b", asks=False)[0] and not v.check_thinking("CANDIDATE: a", asks=False)[0]
assert v.collect_candidates({"T1": {"core_body": "ALSO: 드문 것 (3%); 다른 것 (2%)\nCANDIDATE: a"}}) == ["[T1] a", "[T1] ALSO: 드문 것 (3%); 다른 것 (2%)"]
# What a thinker found and the report dropped comes back, and only what is really in the report counts as kept.
clue_art = {"T1": {"core_body": "CANDIDATE: 선반 높이 | WHY: 노인과 아이의 손이 닿지 않음 | BREAKS: none"}}
assert v.collect_clues(clue_art) == ["K1: 선반 높이 | WHY: 노인과 아이의 손이 닿지 않음"]
clue_body = "## 1. 최종\n\n- 점검 1: 30명이 위를 쳐다보는지 센다. 없으면 후보 C1.\n- 해법은 아래로 옮기는 것이다.\n"
clue_qa = """## 4. [LOST_CLUES] 단서 대조
`K1: KEPT | "해법은 아래로 옮기는 것이다."`
- K2, K7: DROPPED | REQ3과 어긋남: 가격이 같음
K3: KEPT | "본문에 없는 문장입니다"
### K4: ADDED | 노인과 아이
기존:
```
점검 1: 30명이 위를 쳐다보는지 센다.
```
수정:
```
점검 1: 30명이 위를 쳐다보는지 센다. 이때 노인과 아이를 따로 센다.
```
### K5: ADDED | 원래 말을 지우는 수정
기존:
```
해법은 아래로 옮기는 것이다.
```
수정:
```
할인한다.
```
"""
clue_out, clue_added, clue_open = v.settle_clues(clue_body, clue_qa, [f"K{i}: c{i}" for i in range(1, 8)])
assert "센다. 이때 노인과 아이를 따로 센다. 없으면" in clue_out and "아래로 옮기는 것이다" in clue_out and len(clue_added) == 1
assert clue_open == ["K3: c3", "K5: c5", "K6: c6"], clue_open
clue_final = v.apply_closed_loop_patches(clue_body, "QA_VERDICT: PASS_WITH_PATCHES\n" + clue_qa, {}, None, ["K4: c4", "K6: c6"])
clue_head, clue_log = clue_final.split("## 1. 최종")[0], clue_final.split("## 7. 자동으로 고친 내역")[1]
assert "K6: c6" in clue_head and "K4" not in clue_head and "- K4: 노인과 아이" in clue_log, "only open points come before the answer"
assert v.answers_block(["Q1: x"], [], {"L": {"core_body": "ANSWER: Q1 | " + "사실 " * 300 + "| MOVES: 후보 2 위로 | [E1]"}}).endswith("MOVES: 후보 2 위로 | [E1]"), "what an answer does to the order must reach those who decide"
q, own, usr = v.collect_questions({"T1": {"core_body": "- `ASK: 기준 전압은? | SPLITS: a/b`\nASK_USER: 소리가 나나 | SPLITS: a/b"}, "T2": {"core_body": "**ASK:** 폐업 후 부품은?"}})
assert q == ["Q1: 기준 전압은? | SPLITS: a/b", "Q2: 폐업 후 부품은?"] and own == ["T1", "T2"] and usr == ["소리가 나나 | SPLITS: a/b"]
assert pr.questions_block(q, own, 3, 4).startswith("## YOUR QUESTIONS\n- none")

sent = []
real_smtp, u.send_email_smtp = u.send_email_smtp, lambda _u, _p, _to, subject, _b: sent.append(subject)
u.send_start_email("a", "b", "T", "body")
u.send_email_smtp = real_smtp
assert sent == ["[UR-START] T"]

v = u.ur_verify
tail = "&source=gmail&ust=1797951450553000&sa=E"
assert v.sanitize_text(f"(`https://www.google.com/url?q=https://a.dev/x%60{tail}) ok") == "(`https://a.dev/x`) ok"
assert v.sanitize_text(f"(`https://a.dev/x%60{tail}) ok") == "(`https://a.dev/x`) ok"
assert v.sanitize_text(f"see https://www.google.com/url?q=https://a.dev/x{tail} ok") == "see https://a.dev/x ok"

# A killed role or a killed companion is not a killed API; a killed package still is.
sec1 = "## 1. 최종 권장 해법\n```python\nsubprocess.Popen(x)\nk32.CreateMutexW(None)\nimport filelock\n```\n## 2. 기각\n"
assert v.detect_killed_leaks(sec1, ["Detached `subprocess.Popen` as a supervisor", "`GetLastError()` after `CreateMutexW` (bug)"]) == []
assert len(v.detect_killed_leaks(sec1, ["Third-party `filelock` (CVE)"])) == 1

md = "본문 [E1] [E2] [E9]\n[E2] | https://b.dev | q\n## STATE_DIFF\nLOCK: x\nAUDIT_COUNTS: a\n## 끝\nz\nBLOCKED_DOMAINS: none"
out_md = v.append_cited_sources(v.strip_machine_sections(md), ["[E1] | https://a.dev | q", "[E2] | https://b.dev | q", "[E3] | https://c.dev"])
assert "LOCK:" not in out_md and "BLOCKED_DOMAINS" not in out_md and "AUDIT_COUNTS: a" in out_md and "z" in out_md
assert "- [E1] | https://a.dev" in out_md and out_md.count("https://b.dev") == 1 and "c.dev" not in out_md

req = {"title": "T", "problem": "a  b\n"}
key = u.request_cache_key(req)
assert key == u.request_cache_key({**req, "problem": "a b"})
assert all(key != u.request_cache_key({**req, **d}) for d in ({"problem": "a c"}, {"title": "U"}, {"approach": "plan"}))

with tempfile.TemporaryDirectory() as td5:
    base = pathlib.Path(td5)
    report = base / "r.md"
    report.write_text("# cached report", encoding="utf-8")
    (base / "runs" / "CLI-C").mkdir(parents=True)
    state = {"status": "COMPLETED", "report_path": str(report)}
    (base / "runs" / "CLI-C" / "state.json").write_text(json.dumps(state), encoding="utf-8")
    args = argparse.Namespace(**{**vars(unapproved_args), "approved": True, "fresh": False, "problem": "Body"})
    fields = {"title": "Test", "problem": "Body", "scout_a": "", "scout_b": "",
              "domain": "auto", "context_text": "", "approach": "auto"}
    job = {"client_req_id": "CLI-C", "cache_key": u.request_cache_key(fields), "reusable": True,
           "report_path": str(report), "sent_at": u.datetime.now(u.KST).isoformat()}
    u.save_jobs_db(base, [job])
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        assert u.cmd_send(args, base, env) == 0
    assert "CACHE: HIT" in out.getvalue() and "# cached report" in out.getvalue()
    assert not (base / "usage.json").exists(), "a cache hit must not use the daily limit"
    assert u.find_cached_job(base, job["cache_key"], 0) is None, "TTL 0 disables the cache"
    u.save_jobs_db(base, [{**job, "reusable": False}])
    assert u.find_cached_job(base, job["cache_key"], 24) is None, "fallback reports are not reused"

# 9. Report accuracy: injected schemes, quotes, fix status, QA patches, environment
for bad, good in (
    ("ssh -R 127.0.0.1:18787:http://127.0.0.1:8787 u@h", "ssh -R 127.0.0.1:18787:127.0.0.1:8787 u@h"),
    ("ssh -L 8787:http://localhost:80 u@h", "ssh -L 8787:localhost:80 u@h"),
    ("proxy --listen http://127.0.0.1:8787 --x", "proxy --listen 127.0.0.1:8787 --x"),
    ("proxy --listen\nhttp://127.0.0.1:8787 --x", "proxy --listen\n127.0.0.1:8787 --x"),
    ("curl http://127.0.0.1:8787/a", "curl http://127.0.0.1:8787/a"),
    ("service: http://127.0.0.1:8787", "service: http://127.0.0.1:8787"),
):
    assert v.sanitize_text(bad) == good, bad

pages = {"https://a.dev/x": "The server side fix is already deployed today. " * 9, "https://b.dev/y": ""}
v._page_alnum = lambda url, *_a: v._alnum(pages.get(url, ""))
qa_res = real_verify_quotes(
    '- https://a.dev/x | QUOTE:"server-side fix is already deployed"\n'
    '- https://a.dev/x | QUOTE:"this was never written on the page"\n'
    '- https://b.dev/y | QUOTE:"nobody can read this page here"\n'
)
assert (qa_res["checked"], qa_res["confirmed"], qa_res["unreadable"]) == (3, 1, 1)
assert qa_res["not_found"] == [("https://a.dev/x", "this was never written on the page")]
pages["https://b.dev/y"] = "one two three four five six " * 20
assert real_verify_quotes('https://a.dev/x. QUOTE:"one two three four five" (https://b.dev/y)')["confirmed"] == 1
assert len(real_verify_quotes('https://a.dev/x QUOTE:"one two three four five"\nhttps://b.dev/y')["not_found"]) == 1
stub, v.verify_quotes = v.verify_quotes, real_verify_quotes
fake = "# T\n## 1. 최종 권장 해법\nStep 1 [E01] [E02]\n" + "가" * 6000 + "\n## 2. 돌파\n## 3. 플랜 B\n## 4. 출처\n"
fake += "\n".join(f'https://a.dev/x QUOTE:"invented sentence number {w} for the gate"' for w in "abcdefgh")
v.verify_urls_http = lambda _t, **_kw: {"total_unique": 9, "checked": 9, "ok": 9, "restricted": 0, "dead": []}
gate = v.audit_final_playbook(fake + "\nAUDIT_COUNTS: x\nAUDIT_SUMMARY: y\n", domain="general")
assert not gate["passed"] and sum(a.startswith("QUOTE_NOT_FOUND") for a in gate["anomalies"]) == 8
v.verify_quotes = stub

facts = v.extract_status_facts({"W1_X": {"core_body": "- Bug #21746 (v1.98; server-side fix deployed Oct 31, 2026 via #21114) [E3]\n- fixed bandwidth limits apply\n"}})
assert len(facts) == 1 and "#21114" in facts[0]
barrier_min = {k: [] for k in ("meta_rules", "locked_axioms", "killed_graveyard", "active_walls", "evidence_ledger", "unknown_unknowns")}
assert "#21114" in pr.compile_barrier_context("seed", barrier_min, {}, status_facts=facts)

assert v.qa_verdict_of("QA_VERDICT: CLEAN_PASS\nAUDIT_SCOPE: FULL") == "CLEAN_PASS"
assert v.qa_verdict_of("QA_VERDICT: CLEAN_PASS\nAUDIT_SCOPE: PARTIAL") == "NEEDS_ATTENTION"
assert v.qa_verdict_of("QA_VERDICT: CLEAN_PASS") == "NEEDS_ATTENTION"

judged = (
    "# T\n\n## 1. 최종 권장 해법\n### 실행 단계 (Step 1 ~ Step 3)\n#### Step 1. 시작\n```powershell\nproxy `\n  --listen 127.0.0.1:1 `\n  --bad-flag x\n```\n"
    "#### Step 2. 확인\n```powershell\ncurl https://dead.dev/a\n```\n본문 https://dead.dev/a 참고\n#### Step 3. 끝\nother\n\n## 2. 기각\nStep 2 x\n"
)
qa_doc = (
    "QA_VERDICT: PASS_WITH_PATCHES\nAUDIT_SCOPE: FULL\n## 1. [CONTRADICTED_WITH_QUOTE] 명백한 충돌\n"
    "1. [C1] 없는 옵션 (Section 1 Step 1)\n- 판정: 1.0 버전에 없음\n기존:\n```\nproxy --listen 127.0.0.1:1 --bad-flag x\n```\n수정:\n```\nproxy --listen 127.0.0.1:1 --good-flag x\n```\n"
    "2. [C2] 설명뿐인 지적 (Section 1 Step 2)\n기존: 본문 전반의 이런저런 주소\n수정: 다른 주소로 통일\n## 2. [FLAGGED_UNVERIFIED]\n없음\n"
)
patched = v.apply_closed_loop_patches(judged, qa_doc, {"anomalies": [], "url_audit": {"dead": [("https://dead.dev/a", "404")]}})
main_part = patched.split("## 1. 최종 권장 해법", 1)[1].split("## 6.", 1)[0]
assert "--good-flag x" in main_part and "--bad-flag" not in main_part
assert "본문 미반영" in patched.split("## 1. 최종")[0] and "본문 반영됨" in patched.split("## 7. ")[1] and "본문 반영됨" not in patched.split("## 1. 최종")[0]
warned = v.apply_closed_loop_patches(judged, "", {"anomalies": ["DEAD_URL [404] https://dead.dev/a", "MISSING_ASPECT: 비용"], "url_audit": {}})
assert "비용" in warned.split("## 1. 최종")[0] and "DEAD_URL" in warned.split("## 7. ")[1]

# A number with a source beside it has to be in that source, in the question, or be marked as the report's own.
real_page = v._page_raw
v._page_raw = lambda url, timeout_sec=8.0: "" if "scan" in url else "<p>보증금 상한은 165,000,000원이고 수수료는 5,640원이다.</p>" + "본문 내용 " * 400
num_ledger = ['[E01] | https://a.kr/x | QUOTE:"수수료는 5,640원" | 안내', '[E02] | https://a.kr/scan | 스캔본', "[E03] | https://a.kr/y | 손실률 35% 조사"]
num_md = (
    "상한은 1억 6,500만 원입니다 [E01].\n총비용은 0원이 아니라 5,640원(종이)/46,040원입니다 [E01].\n손실률은 35%입니다 [E01].\n면적은 77%입니다 [E02].\n질문의 20% 할인 [E01].\n"
    "약 9배로 추정합니다 [E01].\n**최선안 (1순위, 46%)** [E01].\n30분 안에 끝냅니다 [E01].\n값은 88%입니다.\n```\nx 99% [E01]\n```\n- [E01] | https://a.kr/x | 44% 안내\n사실입니다 [E01] `[MEDIUM 70-89% | 단일 1차 출처]`.\n"
)
num_out, num_notes = v.mark_unsourced_numbers(num_md, num_ledger, "할인 20%면 되나")
assert num_out.count("※") == 2 and "46,040원입니다 [E01] (※ 46,040원: 이 출처에서 확인되지 않음)." in num_out and "35%입니다 [E01] (※ 35%:" in num_out, num_out
assert len(num_notes) == 2 and "`[E03]`에 있음" in num_notes[1]
assert re.sub(r" \(※[^)]*\)", "", num_out) == num_md, "marks are added, nothing else changes"
num_final = v.apply_closed_loop_patches("# T\n\n## 1. 최종\n" + num_md, "", {}, num_ledger, asked="할인 20%면 되나")
assert "확인되지 않은 수치" in num_final.split("## 7. ")[1] and "## 0." not in num_final
v._page_raw = real_page
assert "Step 2. 확인\n\n> ⚠️" in main_part and main_part.count("⚠️") == 1
assert "curl https://dead.dev/a\n" in main_part and "본문 https://dead.dev/a [404/DEAD:404]" in main_part
_, hit = v._apply_patch("run tool --flag-long-name now", {"title": "", "old": "run tool --flag-long", "new": "x"})
assert not hit, "a patch must not match inside a longer flag"
slow_body = "a \n" * 20000
assert v._apply_patch(slow_body, {"old": "a " * 60 + "b", "new": "c"}) == (slow_body, False), "trailing spaces must not hang"
assert v._apply_patch("x `run --aa \n  --bb c`, y", {"old": "run --aa --bb c", "new": "Z"}) == ("x `Z`, y", True)
qa_items = v.parse_qa_patches(
    "1. [C1] a\n기존: `--old-option-name`\n수정: 이 옵션은 없으므로 지우십시오\n"
    "2. [C2] b\n기존:\n```\n1. first line\n2. second line\n```\n수정:\n```\n1. new line\n- keep\n```\n"
    "3. [C3] 쌍이 없는 지적\n- 사유: 틀림\n"
)
assert [bool(p["manual"]) for p in qa_items] == [True, False, True]
assert qa_items[1]["old"] == "1. first line\n2. second line" and qa_items[1]["new"] == "1. new line\n- keep"
port_patch = {"old": "docker run -p 127.0.0.1:8787:8787 img", "new": "docker run -p 127.0.0.1:8788:8788 img"}
port_text = "값은 `-p 127.0.0.1:8787:8787`이며 프록시는 127.0.0.1:8787, 나쁜 예는 `-p 8787:8787`.\n"
assert v._carry_patch_through(port_text, port_patch) == (port_text.replace("127.0.0.1:8787:8787", "127.0.0.1:8788:8788"), [])
other_cmd = port_text + "```\nother -p 127.0.0.1:8787:8787\n```\n"
assert v._carry_patch_through(other_cmd, port_patch) == (other_cmd, [("127.0.0.1:8787:8787", "127.0.0.1:8788:8788", 2)]), "a value another command still uses must stay"
assert v._carry_patch_through("run fast now", {"old": "tool fast", "new": "tool slow"}) == ("run fast now", []), "plain words are not values"
wrapped = v.parse_qa_patches("1. a\n기존:\n```\ntool --a \n1:2\n```\n수정:\n```powershell\ntool --listen \n1:2 `\n  --b\nnext\n```\n")[0]
assert wrapped["old"] == "tool --a 1:2" and wrapped["new"] == "tool --listen 1:2 `\n  --b\nnext", "mail wraps joined, real lines kept"
named = v.parse_qa_patches("".join(f"### 패치 {n}: 제목 {n}\n- 사유: 1. 틀림\n\n기존:\n```\nold {n}\n```\n\n수정:\n```\nnew {n}\n```\n\n" for n in (1, 2, 3)))
assert [(p["title"], p["old"], p["new"]) for p in named] == [(f"### 패치 {n}: 제목 {n}", f"old {n}", f"new {n}") for n in (1, 2, 3)], "no patch is swallowed by the next one"
long_row = '[E1] | ' + "claim " * 100 + '| QUOTE:"' + "quoted words " * 20 + 'end" | https://a.dev/' + "p" * 90
assert v._clip_entry(long_row).endswith(long_row[long_row.index("QUOTE") :]) and len(v._clip_entry(long_row)) < len(long_row)
assert v.extract_urls("[a](https://a.dev/x) https://a.dev/y(v=ws.11) (https://a.dev/z)") == [
    "https://a.dev/x", "https://a.dev/y(v=ws.11)", "https://a.dev/z"
]
assert "C3" in v.apply_closed_loop_patches(judged, "## 1. [CONTRADICTED_WITH_QUOTE]\n3. [C3] 쌍이 없는 지적\n- 사유: 틀림\n", {}).split("## 1. 최종")[0]

# From the packaging-machine run: a fix that starts with a bullet, and an old value that survives inside inline code.
run_md = "# T\n\n## 1. 최종 권장 해법\n#### Step 1. 기록\n- `A.7A0`/`A.730` → **C3 확정**\n본문의 `A.730` 코드 참고\n표기 `A.730`은 `A.320`과 다르다\n```\ncheck A.730\n```\n"
run_qa = "## 1. [CONTRADICTED_WITH_QUOTE] 충돌\n### 1) 코드 오분류 (Section 1 Step 1)\n- 기존:\n```\n- `A.7A0`/`A.730` → **C3 확정**\n```\n- 수정:\n```\n- `A.7A0`/`A.320` → **C3 유력**\n```\n\n### 2) 다른 지적 (Section 1 Step 1)\n- 사유: 쌍 없음\n"
run_head, run_body = v.apply_closed_loop_patches(run_md, run_qa, {}).split("## 6.")[0].split("## 1. 최종")
assert "- `A.7A0`/`A.320` → **C3 유력**" in run_body and "check A.730\n" in run_body
assert "본문의 `A.730`(⚠ 다른 곳은" in run_body and "표기 `A.730`은 `A.320`과" in run_body
assert "본문 1곳에 ⚠ 표시, 코드 블록 안 1곳은 표시하지 못함" in run_head

env_line = u.collect_env_facts("python 버전과 rm -rf 이야기")
assert "OS: " in env_line and "python: 3." in env_line and "git:" not in env_line
assert pathlib.Path.home().name.lower() not in env_line.lower()

# 10. Topics other than software
assert pr.detect_domain("청년 월세 지원 신청 조건", "지자체별 지원금과 마감일") == "general"
assert pr.detect_domain("MCP 서버", "powershell 연결") == "tech"
for topic in ("BMW iX3와 Tesla Model Y 유지비 비교", "TOEFL IELTS 유학 점수", "제주 로컬 맛집과 캐시백 카드", "Best time to visit Kyoto"):
    assert pr.detect_domain(topic, "") == "general", topic
for topic in ("Docker를 쓸 때 메모리 누수", "엑셀 매크로 오류 해결", "python으로 메일 자동화"):
    assert pr.detect_domain(topic, "") == "tech", topic
assert "CLI flags" not in pr.get_wave3_judge_contract("general") and "CLI flags" in pr.get_wave3_judge_contract("tech")
for line in ("해당 고시는 2025-12-31 폐지되고 개정안이 시행됨", "모집은 2026년 3월 31일 마감", "The subsidy program ended on 2025-12-31"):
    assert v.extract_status_facts({"W1": {"core_body": line}}), line
fee = "접수는 2026-03-31까지, 요금은 월 9,900원입니다. 위약금은 없습니다.\n| B 요금제 | 월 9,900원 |\n"
fixed, ok = v._apply_patch(fee, {"old": "요금은 월 9,900원입니다.", "new": "요금은 월 12,900원입니다."})
assert ok and "요금은 월 12,900원입니다." in fixed
assert v._carry_patch_through(fixed, {"old": "월 9,900원입니다.", "new": "월 12,900원입니다."}) == (fixed, [("9,900", "12,900", 1)]), "another plan may cost the same"
assert v._apply_patch(fee, {"old": "위약금은 없습니다.", "new": "위약금은 10%입니다."})[1]
assert not v._apply_patch("신청 가능, 신청 가능", {"old": "신청 가능", "new": "신청 불가"})[1], "short and repeated text is ambiguous"
page = "<p>접수 기간: 2026. 3. 31.까지, 지원금 월 200,000원, 자부담 10%</p>" + "<p>안내문입니다</p>" * 300
assert v.facts_missing_on_page("2026년 3월 31일 마감, 월 20만원(200,000원), 10%", page) == []
assert v.facts_missing_on_page("Mar 30, 2026 마감, 250,000원", page) == ["2026-03-30", "250,000"]
v._page_raw = lambda url, *_a: page if "a.go.kr" in url else "<script>x</script>"
marked = v.mark_unsupported_notes(['[E01] | https://a.go.kr/x | QUOTE:"접수 기간" | 250,000원', '[E02] | https://b.go.kr/x | QUOTE:"접수 기간" | 250,000원'])
assert marked[0].endswith("NOT_ON_CITED_PAGE: 250,000") and "NOT_ON" not in marked[1]
claims = v.state_claims("본문 폐지 [E02]\n| 제도 | **시행** 중 | [E01] |\n관련 없음 [E01]\n", marked)
assert len(claims) == 2 and claims[0].startswith("STATE_CLAIM [E01] https://a.go.kr/x")
assert "STATE_CLAIM [E01]" in pr.get_wave35_triage_contract("general", [], claims)

# 11. What the cited page declares about itself outranks the note and the report
assert v.page_states('"state":"OPEN","state":"UNAVAILABLE"') == ["OPEN"]
assert v.page_states('"state":"OPEN" "state":"CLOSED"') == [], "a list or a linked item is speaking"
assert v.page_states('"availability":"https:\\/\\/schema.org\\/Discontinued"') == ["Discontinued"]
state_ledger = ['[E01] | [W1] | DOC | https://a.dev/1 | QUOTE:"x" | n | PAGE_STATE: OPEN', '[E02] | [W1] | DOC | https://shop.kr/2 | QUOTE:"x" | n | PAGE_STATE: Discontinued', "[E03] | [W1] | DOC | https://a.dev/3 | n"]
state_md = "# T\n\n## 1. 최종 권장 해법\n| 버그 `[E01]` | **FIXED** | 비고 `[E03]` |\n이 제품은 현재 판매 중 `[E02]`.\n아직 수정됨이 아님 `[E01]`. 다른 건은 수정 완료 `[E03]`.\n```\necho FIXED [E01]\n```\n"
assert [(c["ref"], c["claim"]) for c in v.state_conflicts(state_md, state_ledger)] == [("E01", "FIXED"), ("E02", "판매 중")]
state_out = v.apply_closed_loop_patches(state_md, "", {}, state_ledger)
assert "**FIXED(⚠ 출처 페이지 표시는 OPEN)**" in state_out and "판매 중(⚠ 출처 페이지 표시는 Discontinued)" in state_out
assert "echo FIXED [E01]" in state_out and "출처 페이지의 현재 상태와 다른 서술" in state_out.split("## 1. 최종")[0]

# A date or price that a fix changed in one place is pointed out where it remains, but not inside code.
left_md = "# T\n\n## 1. 최종 권장 해법\n#### Step 1. 신청\n접수는 2026-03-31까지 받습니다.\n마감 2026-03-31부터는 불가.\n```\n--until 2026-03-31\n```\n"
left_qa = "## 1. [CONTRADICTED_WITH_QUOTE] 충돌\n1. [C1] 마감 (Section 1 Step 1)\n기존:\n```\n접수는 2026-03-31까지 받습니다.\n```\n수정:\n```\n접수는 2026-04-30까지 받습니다.\n```\n"
left_out = v.apply_closed_loop_patches(left_md, left_qa, {}).split("## 1. 최종")[1].split("## 6.")[0]
assert "마감 2026-03-31(⚠ 다른 곳은 2026-04-30로 수정됨, 확인 필요)부터는" in left_out and "--until 2026-03-31\n" in left_out

# 12. One reasoning frame for every field; only the scouts' angles depend on how the answer is reached
fault = "포장기가 하루 2~3번 멈춘다. 재기동하면 정상이다. 지난달 벨트를 교체했다. 제조사는 폐업했다."
assert v.extract_user_aspects("포장기", fault) == ["포장기가 하루 2~3번 멈춘다", "재기동하면 정상이다", "지난달 벨트를 교체했다", "제조사는 폐업했다"]
assert v.extract_user_aspects("이전", "조건: 예산 1,300만 원, 2주 안, 혼자. 업체 3곳은 거절했다.") == ["조건: 예산 1,300만 원", "2주 안", "혼자", "업체 3곳은 거절했다"]
assert v.extract_user_aspects("x", "보증금을 빨리 회수하고, 그 전에 이사해도 권리를 지킨다.") == ["보증금을 빨리 회수하고, 그 전에 이사해도 권리를 지킨다"]
assert v.extract_user_aspects("x", "마케팅, 상품, 재고 담당이 각자 다른 대시보드를 본다. 경보는 없다.") == ["마케팅, 상품, 재고 담당이 각자 다른 대시보드를 본다", "경보는 없다"]
assert v.aspects_missing(["a", "b", "c", "d"], "REQ1 맞음, REQ3~4 모름") == ["b"]
assert v.aspects_missing(["벨트를 교체했다"], "R1_search=3 벨트를 교체했다") == [], "audit counters are not row ids"

for topic, want in (("빵이 자꾸 꺼지는 원인", "cause"), ("세포가 3일째 죽는다. 왜 그런지 모른다.", "cause"), ("why does the build intermittently fail", "cause"),
                    ("혼자 2주 안에 창고 옮기기", "plan"), ("야근 없이 월말 마감 끝내기", "plan")):
    assert pr.detect_approach(topic, "") == want, topic
for approach in ("cause", "plan"):
    w1 = pr.get_wave1_specs(3, "general", approach=approach) + pr.get_look_specs(approach)
    w2 = pr.get_wave2_specs(3, "general", approach=approach)
    judge = pr.get_wave3_judge_contract("general", required_aspects=["a", "b"], approach=approach)
    assert len(w1) == 8 and sum(s["acct"] == "A" for s in w1) == 4
    assert all("CANDIDATE:" in s["contract"] for s in w1) and "REQ row" in w2[0]["contract"]
    assert "no hedging" not in judge and "runner-up" in judge and "REQ1..REQ2" in judge
assert "임시 조치" in pr.get_wave3_judge_contract("general", approach="cause") and "풀면 길이 열리는" in judge
seed = pr.build_spec_seed("J", "t", fault, "", "", "general", "", "2026-12-24", required_aspects=v.extract_user_aspects("t", fault))
assert "- [ ] REQ2: 재기동하면 정상이다" in seed and "HOW TO REASON" in seed

master_src = (ROOT / "apps-script" / "master.gs").read_text("utf-8")
for roles_ in pr._APPROACH_ROLES.values():
    for text_ in roles_.values():
        assert json.dumps(text_[2:], ensure_ascii=False) in master_src, "cloud and local roles differ: " + text_[:60]

arts = {"W1_A": {"core_body": "## X\n- `CANDIDATE: 전원 전압 강하 | WHY: ... | BREAKS: none`\n"}, "W2_B": {"core_body": "**CANDIDATE:** 벨트 장력 | BREAKS: REQ2"}}
assert [c[:6] for c in v.collect_candidates(arts)] == ["[W2_B]", "[W1_A]"] and "전원 전압 강하" in pr.compile_barrier_context("s", {}, arts)

# News gives the day without the year; another day is still flagged.
assert v.facts_missing_on_page("2026-11-13 시행", "제도가 오는 11월 13일부터 시행된다") == []
assert v.facts_missing_on_page("2026-11-14 시행", "2025년 11월 14일 공포, 오는 11월 13일부터 시행") == ["2026-11-14"]

with tempfile.TemporaryDirectory() as td6:
    base = pathlib.Path(td6)
    run = base / "runs" / "CLI-P"
    run.mkdir(parents=True)
    (run / "request.json").write_text(json.dumps({"title": "포장기", "problem": fault}), encoding="utf-8")
    (run / "00_FINAL_REPORT.md").write_text("# T\n## 0. x\n버림\n## 1. 해법\n후보 갑\n## 2. 기각\n후보 을\n## 3. 플랜 B\n버림\n", encoding="utf-8")
    title, problem, prior = u.load_prior_round(base, "CLI-P")
    assert title == "포장기" and "후보 갑" in prior and "후보 을" in prior and "버림" not in prior
    for bad in ("CLI-NONE", "../CLI-P"):
        try:
            u.load_prior_round(base, bad)
            raise AssertionError(bad)
        except RuntimeError:
            pass
    # The new finding leads, and the detached worker gets the earlier result.
    sent = {}
    real_popen = u.subprocess.Popen
    u.subprocess.Popen = lambda *a, **k: sent.setdefault("argv", a)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            u.cmd_send(argparse.Namespace(**{**vars(unapproved_args), "approved": True, "fresh": True, "title": "", "approach": "cause",
                                             "problem": "전압은 정상이었다.", "follow_up": "CLI-P"}), base, env)
    finally:
        u.subprocess.Popen = real_popen
    saved = json.loads((base / "runs" / sent["argv"][0][-1] / "request.json").read_text(encoding="utf-8"))
    assert "mode" not in saved and saved["title"] == "포장기" and saved["approach"] == "cause"
    assert v.extract_user_aspects(saved["title"], saved["problem"])[:2] == ["전압은 정상이었다", "포장기가 하루 2~3번 멈춘다"]
    seed = pr.build_spec_seed("J", "t", saved["problem"], "", "", "general", saved["context_text"], "2026-12-24")
    assert "## PRIOR_ROUND" in seed and "후보 을" in seed and "LOCAL_GROUND_TRUTH_CONTEXT\n## PRIOR" not in seed

print("ALL UR SOLVER V7 TESTS PASSED!")
