#!/usr/bin/env python3
"""
Comprehensive Offline Unit Tests for agy-deep-research-super v7 (zero network calls)
  python -I tests/test_ur_solver.py
"""

import argparse
import email.message
import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import setup_wizard as wiz  # noqa: E402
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
        scout_a="", scout_b="", mode="super", domain="auto",
        max=False, raw_a2a=False, cloud=False, async_mode=True,
        wait=0, interval=20, full=False, approved=False,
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

# 6. ur_prompts v7: domain detection & STORM dynamic personas
assert pr.detect_domain("Chrome MV3", "SQLite WAL and asyncio lock") == "tech"
personas = pr.build_dynamic_personas("Chrome MV3", "service worker cost security", "tech")
assert len(personas) >= 2

# 7. Setup wizard offline generation check
with tempfile.TemporaryDirectory() as td2:
    out_dir = pathlib.Path(td2)
    wiz_res = wiz.generate_config_bundle(
        output_dir=out_dir,
        gmail_user="master.real@gmail.com",
        app_password="abcd efgh ijkl mnop",
        worker_b_email="worker.real@gmail.com",
        default_mode="super",
        repo_root=ROOT,
    )
    env_txt = pathlib.Path(wiz_res["env_path"]).read_text("utf-8")
    assert "GMAIL_USER=master.real@gmail.com" in env_txt
    assert "GMAIL_APP_PASSWORD=abcdefghijklmnop" in env_txt
    assert "UR_BRIDGE_SECRET=" in env_txt and len(wiz_res["bridge_secret"]) >= 16
    deployed_master = (out_dir / "deploy_ready" / "master.gs").read_text("utf-8")
    assert "master.real@gmail.com" in deployed_master
    assert "account_a_master@gmail.com" not in deployed_master

print("ALL UR SOLVER V7 TESTS PASSED!")
