#!/usr/bin/env python3
"""Replay worker latencies from real run logs through the pipeline at 60x speed (no network, no Gemini quota).

  python tests/bench_replay.py think|ultra|quick [path/to/scripts]

Pass another checkout's scripts directory to compare engines. Only worker/mail latency comes from the logs;
the scheduler, barriers and gates are the real code.
"""
import pathlib
import sys
import tempfile
import threading
import time as real_time
from collections import defaultdict

SPEED = 60.0
SCRIPTS = sys.argv[2] if len(sys.argv) > 2 else str(pathlib.Path(__file__).resolve().parent.parent / "scripts")
sys.path.insert(0, SCRIPTS)
import ur_solver as u  # noqa: E402

T0 = real_time.time()


class ScaledClock:
    @staticmethod
    def time():
        return T0 + (real_time.time() - T0) * SPEED

    monotonic = time

    @staticmethod
    def sleep(sec):
        real_time.sleep(sec / SPEED)


u.time = ScaledClock

# Seconds from dispatch to draft; a second value is the reply to a retry, "reject" fails the canary gate.
RUNS = {
    "think": {  # URL6 run of 2026-12-24 17:36 (CLI-20261224-173604-DCD3), logged total 696s
        **{f"W1_THINK_{k}": [(t, "ok")] for k, t in (("CORE", 107), ("BEFORE", 92), ("AROUND", 99), ("FRAME", 92))},
        **{f"WL_LOOK_{k}": [(t, "ok")] for k, t in (("BONE", 107), ("FLESH", 152), ("BENCH", 178), ("EDGE", 121))},
        "W2_FRONTAL_ARCHITECT": [(103, "ok")],
        "W2_LATERAL_PLANB": [(111, "ok")],
        "W3_CLEAN_JUDGE": [(136, "ok")],
        "W35_TRIAGE_QA": [(149, "ok")],
    },
    "ultra": {  # URL6-20261222-020013, logged total 1203s
        "W1_SPEC_BONE": [(181, "reject"), (194, "ok")],
        "W1_FLESH_ISSUES": [(114, "ok")],
        "W1_ADVERSARIAL_KILLER": [(102, "ok")],
        "W1_LATERAL_REFRAMER": [(167, "ok")],
        "W1_BENCH_EVIDENCE": [(126, "ok")],
        "W1_EDGE_OPS_COUNTER": [(95, "ok")],
        "W2_FRONTAL_ARCHITECT": [(137, "ok")],
        "W2_LATERAL_PLANB": [(103, "ok")],
        "W2_HOSTILE_SNIPER": [(101, "ok")],
        "W2_CLAIM_PARAM_AUDITOR": [(123, "ok")],
        "W3_CLEAN_JUDGE": [(187, "ok")],
        "W35_TRIAGE_QA": [(169, "ok")],
    },
    "quick": {  # URL6-20261222-022404, logged total 419s
        "W1_BONE_KILLER": [(125, "ok")],
        "W1_FLESH_LATERAL": [(92, "ok")],
        "W3_CLEAN_JUDGE": [(167, "ok")],
        "W35_TRIAGE_QA": [(94, "ok")],
    },
}


def body_for(role, kind):
    rows = "\n".join(
        f'[E{i}] | claim {i} | QUOTE:"the official limit for case {i} is documented here" | https://docs.python.org/3/{role.lower()}/{i}'
        for i in range(8)
    )
    reads = 0 if kind == "reject" else 6
    return (
        f"## CORE\nCANDIDATE: a\nCANDIDATE: b\nASK: {role}?\nDISAGREEMENT: sources differ on {role}\n" + "Detail line.\n" * 200
        + f"\n## EVIDENCE_LEDGER\n{rows}\nAUDIT_COUNTS: R1_search=5, R1_read={reads}, R2_search=0, R2_read=0, blocked_replaced=0"
    )


def replay(mode):
    lock = threading.Lock()
    drafts = {"A": [], "B": []}
    sent = defaultdict(int)
    plan = RUNS[mode]

    def send(_user, _pw, recipient, subject, _body):
        ScaledClock.sleep(2.0)
        role = subject.split("][")[3].split("]")[0]
        with lock:
            delay, kind = plan[role][min(sent[role], len(plan[role]) - 1)]
            sent[role] += 1
            drafts["B" if recipient.startswith("worker") else "A"].append((ScaledClock.time() + delay, role, kind))

    def take(acct, latency):
        ScaledClock.sleep(latency)
        now = ScaledClock.time()
        with lock:
            ready = [d for d in drafts[acct] if d[0] <= now]
            drafts[acct] = [d for d in drafts[acct] if d[0] > now]
        return [(role, body_for(role, kind)) for _, role, kind in ready]

    def publish(_env, _payload):
        ScaledClock.sleep(3.0)
        return {"ok": True}

    def http_stub(_text, **_kw):
        ScaledClock.sleep(2.0)
        return {"total_unique": 0, "checked": 0, "ok": 0, "restricted": 0, "dead": [], "network_errors": []}

    u.ur_verify.verify_urls_http = http_stub
    u.ur_verify._page_raw = lambda _u, *_a: ""
    u.ur_verify.verify_quotes = lambda _t, **_kw: {"checked": 5, "confirmed": 5, "unreadable": 0, "not_found": []}
    u.ur_verify.verify_packages_live = lambda _t, **_kw: {"checked_count": 0, "verified": [], "anomalies": []}
    with tempfile.TemporaryDirectory() as td:
        base = pathlib.Path(td)
        env = {
            "GMAIL_USER": "master@gmail.com", "GMAIL_APP_PASSWORD": "abcdefghijklmnop",
            "WORKER_B_EMAIL": "worker@gmail.com", "MAX_CONCURRENT_PER_ACCOUNT": "3",
        }
        start = ScaledClock.time()
        u.run_local_v6_pipeline(
            base, env, "CLI-BENCH", "bench", "1. python sqlite wal limits", mode="ultra" if mode == "think" else mode, domain="tech",
            **({"approach": "cause" if mode == "think" else "facts"} if "approach" in u.run_local_v6_pipeline.__code__.co_varnames else {}),
            send_fn=send,
            poll_a_fn=lambda _u, _p, _j: [(r, "", b) for r, b in take("A", 1.8)],
            poll_b_fn=lambda _e, _j: [{"stage": r, "body": b} for r, b in take("B", 2.0)],
            publish_fn=publish,
        )
        total = ScaledClock.time() - start
        state = u.json.loads((base / "runs" / "CLI-BENCH" / "state.json").read_text("utf-8"))
    return {
        "mode": mode, "total_sec": round(total), "first_report_sec": round(state.get("preview_sec", total)),
        "calls": sum(sent.values()), "roles_done": len(state["roles_done"]), "warnings": state["warnings"],
        "timeline": state["timeline"],
    }


if __name__ == "__main__":
    res = replay(sys.argv[1] if len(sys.argv) > 1 else "ultra")
    print("\n".join(res.pop("timeline")) if "-v" in sys.argv else "", end="")
    print(res)
