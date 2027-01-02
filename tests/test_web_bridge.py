#!/usr/bin/env python3
"""
Offline unit tests for scripts/ur_web_bridge.py (zero network calls)
  python -I tests/test_web_bridge.py
"""

import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import ur_web_bridge as wb  # noqa: E402

ENV = {
    "GMAIL_USER": "master.real@gmail.com",
    "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop",
    "WORKER_B_EMAIL": "worker.real@gmail.com",
    "ALLOWED_WEB_SENDERS": "owner.real@gmail.com",
    "DAILY_LIMIT": "6",
    "COOLDOWN_MINUTES": "0",
}

# 1. Subject parsing
assert wb.parse_web_v7_subject("[UR-V7] WAL Study") == "WAL Study"
assert wb.parse_web_v7_subject("[UR-V7-SUPER] Old Gem") == "Old Gem"
assert wb.parse_web_v7_subject("[UR-V7-FAST] Old Gem") == "Old Gem"
assert wb.parse_web_v7_subject("[UR-V7-QUICK] Fast Topic") == "Fast Topic"
assert wb.parse_web_v7_subject("[UR-V7-RAW-ULTRA] Agent Spec") == "Agent Spec"
assert wb.parse_web_v7_subject("[UR-V7][DONE] Done notice") is None
assert wb.parse_web_v7_subject("[UR-START] Legacy cloud subject") is None

assert wb.parse_web_v7_subject("[UR-PLAN] From the web skill") == "From the web skill"
assert wb.parse_web_v7_subject("[UR-PLAN-MAX] From the web skill") == "From the web skill"

# 2. Sender allowlist
assert wb.is_allowed_web_sender("Owner <owner.real@gmail.com>", ENV) == (True, "owner.real@gmail.com")
assert wb.is_allowed_web_sender("master.real@gmail.com", ENV) == (True, "master.real@gmail.com")
assert wb.is_allowed_web_sender("worker.real@gmail.com", ENV) == (True, "worker.real@gmail.com")
assert wb.is_allowed_web_sender("stranger@evil.example", ENV) == (False, "stranger@evil.example")

# 3. Draft gate & structured parsing
assert wb.parse_web_v7_request("[UR-V7] Partial Draft", "still typing...", "master.real@gmail.com", ENV, source="DRAFT") is None

full_draft = "\n".join(
    [
        "DOMAIN: tech",
        "## PROBLEM",
        "Test problem description for local v7 hyper-parallel research.",
        "## SCOUT_A",
        "Official docs focus",
        "## SCOUT_B",
        "Field bugs & failure focus",
        "===END_UR_V7===",
    ]
)
req = wb.parse_web_v7_request("[UR-V7] WAL Study", full_draft, "owner.real@gmail.com", ENV, source="DRAFT")
assert req is not None
assert req["domain"] == "tech"
assert req["scout_a"] == "Official docs focus"
assert req["scout_b"] == "Field bugs & failure focus"
assert req["reply_to"] == "owner.real@gmail.com"

plan = wb.parse_web_v7_request("[UR-PLAN] Web", "## PROBLEM\n- 핵심 목표: 원인 찾기\n- 모름: 시작한 날\n\n## SCOUT_A\n공식 자료\n\n## SCOUT_B\n실제 사례\n\n===END_UR_PLAN===", "master.real@gmail.com", ENV, source="DRAFT")
assert plan and plan["problem"].endswith("모름: 시작한 날") and plan["scout_b"] == "실제 사례"

masked = wb.parse_web_v7_request("[UR-PLAN] 환불 010-1234-5678", "## PROBLEM\n환불이 안 되는 원인. 계정 kim@example.com\n## SCOUT_A\n비밀번호: abcd1234\n===END_UR_PLAN===", "master.real@gmail.com", ENV, source="DRAFT")
assert masked and masked["title"] == "환불 [가림]" and "kim@" not in masked["problem"] and "abcd" not in masked["scout_a"], "nobody is there to correct a web request"

# A PC that cannot start yet must leave the draft for Apps Script
with tempfile.TemporaryDirectory() as td:
    real = wb.ur_solver.check_and_record_rate_limit
    wb.ur_solver.check_and_record_rate_limit = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("cooldown"))
    assert wb.pc_can_start(pathlib.Path(td), ENV) is False
    wb.ur_solver.check_and_record_rate_limit = lambda *a, **k: None
    assert wb.pc_can_start(pathlib.Path(td), ENV) is True
    wb.ur_solver.check_and_record_rate_limit = real

# 4. Spoofed REPLY_TO cannot divert reply outside allowlist
spoof_body = "REPLY_TO: attacker@evil.example\n## PROBLEM\nSafe payload ===END_UR_V7==="
req_spoof = wb.parse_web_v7_request("[UR-V7] Security Test", spoof_body, "owner.real@gmail.com", ENV, source="INBOX")
assert req_spoof is not None and req_spoof["reply_to"] == "owner.real@gmail.com"

# 5. End-to-end mocked bridge trigger dispatch
sent_emails = []
with tempfile.TemporaryDirectory() as td:
    tmp_dir = pathlib.Path(td)

    def fake_poll(_base_dir, _env):
        return [
            {
                "title": "Bridge E2E Check",
                "problem": "Verify additive Web Bridge orchestration",
                "scout_a": "",
                "scout_b": "",
                "domain": "tech",
                "reply_to": "owner.real@gmail.com",
                "source": "DRAFT",
            }
        ]

    def fake_pipeline(**kwargs):
        return {
            "job_id": "URL6-TEST-001",
            "title": kwargs["title"],
            "client_req_id": kwargs["client_req_id"],
            "duration_sec": 42.0,
            "execution_mode": "V6_TECH",
            "quality_gate": "PASS (8/8)",
            "qa_verdict": "SKIPPED",
            "url_health_audit": "ok=5, dead404=0",
            "google_docs_url": "https://docs.google.com/open?id=mock",
            "drive_folder_url": "https://drive.google.com/drive/folders/mock",
            "report_path": str(tmp_dir / "report.md"),
            "full_markdown": "## 1. 최종 권장 해법\nStep 1: OK\n## 3. 플랜 B\nAlt\n",
        }

    def fake_send(_user, _pw, to_addr, subj, body):
        sent_emails.append((to_addr, subj, body))

    outcomes = wb.process_triggers_once(tmp_dir, ENV, poll_fn=fake_poll, pipeline_fn=fake_pipeline, send_fn=fake_send)
    assert len(outcomes) == 1 and outcomes[0]["ok"] is True
    assert len(sent_emails) == 1
    assert sent_emails[0][0] == "owner.real@gmail.com"
    assert "[UR-V7][DONE][URL6-TEST-001]" in sent_emails[0][1]
    assert "https://docs.google.com/open?id=mock" in sent_emails[0][2]

print("ALL WEB BRIDGE TESTS PASSED!")
