# Offline unit tests for ur_solver.py (zero network calls)
#   python -I tests/test_ur_solver.py
import argparse
import email.message
import importlib.util
import pathlib
import tempfile

SCRIPT_PATH = pathlib.Path(__file__).resolve().parent.parent / "scripts" / "ur_solver.py"
spec = importlib.util.spec_from_file_location("ur_solver", SCRIPT_PATH)
u = importlib.util.module_from_spec(spec)
spec.loader.exec_module(u)

# 1. Request ID format
req_id = u.generate_client_req_id()
assert req_id.startswith("CLI-") and len(req_id) >= 20

# 2. Request body formatting (plain & structured)
plain_body = u.build_request_body("CLI-20261205-120000-ABCD", "Problem statement only")
assert "CLIENT_REQ_ID: CLI-20261205-120000-ABCD" in plain_body
assert "## PROBLEM" not in plain_body

struct_body = u.build_request_body(
    "CLI-20261205-120000-ABCD",
    "Core problem",
    scout_a="Official spec bounds",
    scout_b="Real-world walls",
)
assert "## PROBLEM" in struct_body and "## SCOUT_A" in struct_body and "## SCOUT_B" in struct_body

# 3. Placeholder credential guard
try:
    u.require_credentials({"GMAIL_USER": "account_a_master@gmail.com", "GMAIL_APP_PASSWORD": "xxxx xxxx xxxx xxxx"})
    raise AssertionError("Placeholder credentials should raise RuntimeError")
except RuntimeError:
    pass

user, pw = u.require_credentials({"GMAIL_USER": "realuser@gmail.com", "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop"})
assert user == "realuser@gmail.com" and pw == "abcdefghijklmnop"

# 4. Approval gate, cooldown, daily limit, and send lock guardrails
with tempfile.TemporaryDirectory() as td:
    tmp_dir = pathlib.Path(td)
    env = {
        "GMAIL_USER": "realuser@gmail.com",
        "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop",
        "DAILY_LIMIT": "2",
        "COOLDOWN_MINUTES": "10",
    }

    # 4a. Missing --approved must block before touching network
    unapproved_args = argparse.Namespace(
        title="Test",
        problem="Body",
        problem_file="",
        scout_a="",
        scout_b="",
        max=False,
        raw_a2a=False,
        async_mode=True,
        wait=0,
        interval=20,
        full=False,
        approved=False,
    )
    try:
        u.cmd_send(unapproved_args, tmp_dir, env)
        raise AssertionError("cmd_send without --approved must fail")
    except RuntimeError as exc:
        assert "[BLOCKED]" in str(exc) and "--approved" in str(exc)

    # 4b. First rate-limit record succeeds; immediate second call triggers cooldown
    u.check_and_record_rate_limit(tmp_dir, env, dry_run=False, client_req_id="CLI-1", title="First")
    try:
        u.check_and_record_rate_limit(tmp_dir, env, dry_run=True)
        raise AssertionError("Immediate second call should hit cooldown")
    except RuntimeError as exc:
        assert "쿨다운" in str(exc) and "LAST_CLIENT_REQ_ID: CLI-1" in str(exc)

    # 4c. Daily limit blocks when count reaches DAILY_LIMIT (with cooldown disabled)
    env_no_cd = {**env, "COOLDOWN_MINUTES": "0"}
    u.check_and_record_rate_limit(tmp_dir, env_no_cd, dry_run=False, client_req_id="CLI-2", title="Second")
    try:
        u.check_and_record_rate_limit(tmp_dir, env_no_cd, dry_run=True)
        raise AssertionError("Third call should hit daily limit")
    except RuntimeError as exc:
        assert "일일 실행 상한(2회)" in str(exc)

    # 4d. Exclusive send lock cleans up cleanly
    with u.acquire_send_lock(tmp_dir):
        assert (tmp_dir / ".send.lock").exists()
    assert not (tmp_dir / ".send.lock").exists()

# 5. Completion email parsing with .md attachment
msg = email.message.EmailMessage()
msg["Subject"] = "[UR 완료] 테스트 주제"
msg.set_content(
    "\n".join(
        [
            "CLIENT_REQ_ID: CLI-20261205-120000-ABCD",
            "JOB_ID: UR-20261205-120030",
            "QUALITY_GATE: PASS (5/5)",
            "QA_VERDICT: PASS_WITH_PATCHES",
            "EXECUTION_MODE: MODE_P",
            "URL_HEALTH_AUDIT: checked=12, ok=11, restricted=1, dead404=0",
            "GOOGLE_DOCS_URL: https://docs.google.com/open?id=EXAMPLE_DOC",
            "DRIVE_FOLDER_URL: https://drive.google.com/drive/folders/EXAMPLE_DIR",
        ]
    )
)
md_content = (
    "## 1. 최종 권장 해법 및 실행 단계\n"
    + ("실행 단계 상세 내용. " * 200)
    + "\n\n## 2. 돌파 및 기각 이력\n"
    + ("기각 이력 상세. " * 150)
    + "\n\n## 3. 플랜 B (Zero-Shared-SPOF 독립 차선책 및 전환 기준)\n"
    + "플랜 B 전환 트리거 및 절차.\n"
    + "\n## 4. 검증 근거, 전제 조건 및 출처\n"
    + "- https://example.com/spec\n"
    + "\n## 검증 메타데이터\n"
    + "AUDIT_SUMMARY: verified_claims=10, killed_ideas=3\n"
    + "\n## 6. 독립 3티어 팩트체크 & 패치 리포트 (Triage QA)\n"
    + "QA_VERDICT: PASS_WITH_PATCHES\n"
)
msg.add_attachment(
    md_content.encode("utf-8"),
    maintype="text",
    subtype="markdown",
    filename="UR-20261205-120030_FINAL_REPORT.md",
)

parsed = u.parse_completion_message(msg.as_bytes())
assert parsed["status"] == "COMPLETED"
assert parsed["client_req_id"] == "CLI-20261205-120000-ABCD"
assert parsed["job_id"] == "UR-20261205-120030"
assert parsed["qa_verdict"] == "PASS_WITH_PATCHES"
assert parsed["execution_mode"] == "MODE_P"
assert parsed["attachment_name"] == "UR-20261205-120030_FINAL_REPORT.md"
assert "독립 3티어" in parsed["full_markdown"]

# 6. Compact summary extraction saves context while keeping key sections
summary = u.extract_compact_summary(parsed["full_markdown"], max_chars=3200)
assert len(summary) < len(parsed["full_markdown"])
assert "최종 권장 해법" in summary
assert "플랜 B" in summary
assert "독립 3티어" in summary

print("OK")
