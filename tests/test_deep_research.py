#!/usr/bin/env python3
"""Offline checks (zero network calls): python -I tests/test_deep_research.py"""
import io
import json
import os
import pathlib
import sys
import tempfile
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import deep_research as k  # noqa: E402


def blocked(fn, *args) -> bool:
    try:
        fn(*args)
    except SystemExit:
        return True
    return False


# Private text never leaves; ordinary problems and status keywords do
for text in ("메일은 someone@example.com", "비밀번호: abc123", "token: ghp_123456789", "900101-1234567",
             "주민번호 9001011234567", "비번은 qwer1234! 로", "연락처 010-1234-5678", "키 sk-ant-api03-Ab3xAb3xAb3x 로 호출",
             "mysql://root:toor@localhost/db", "카드 4111 1111 1111 1111"):
    assert blocked(k.check_private, text), text
for text in (
    "비밀번호를 잊었을 때 어떻게 하나요? 오류 29238, 14:53:19.770",
    "token: expired",
    "api_key=None",
    "password: invalid",
    "token: <redacted>",
    "암호 AES-256 방식, 비밀번호 찾기, 바코드 8801234567890, 대표번호 1588-1234, 2026-12-31 14:20:33",
):
    k.check_private(text)
assert k.mask_private("연락처 010-1234-5678, a@b.co, https://me:pw@host.kr/x") == "연락처 [가림], [가림], https://host.kr/x"

# Only the part under the first standalone marker is shown; a reply without it is shown whole
assert k.split_answer(f"## 생각\n메모\n{k.MARK}\n## 지금 답\n답") == "## 지금 답\n답"
assert k.split_answer(f"## 생각\n메모\n{k.MARK}\n## 지금 답\n구분자 `{k.MARK}` 설명") == f"## 지금 답\n구분자 `{k.MARK}` 설명"
assert k.split_answer(f"## 생각\n메모\n{k.MARK}\n## 지금 답\n앞\n{k.MARK}\n뒤") == f"## 지금 답\n앞\n{k.MARK}\n뒤"
assert k.split_answer("## 지금 답\n답") == "## 지금 답\n답"

# Only sources that do not exist are named, and no address on this computer or the home network is ever opened
opened = []
class Opener:
    def open(self, req, timeout):
        opened.append(req.full_url)
        if "gone" in req.full_url or "wall" in req.full_url:
            raise k.urllib.error.HTTPError(req.full_url, 404 if "gone" in req.full_url else 403, "", {}, None)
        return io.BytesIO()
keep = (k.urllib.request.build_opener, k.socket.getaddrinfo)
try:
    k.urllib.request.build_opener = lambda *a: Opener()
    k.socket.getaddrinfo = lambda host, port: [(0, 0, 0, "", ("192.168.0.1" if host == "nas" else "8.8.8.8", port))]
    text = "- https://a.com/gone: 설명\n- [b](https://a.com/x_(y)).\n- https://a.com/wall, http://nas/gone"
    assert k.dead_links(text) == ["https://a.com/gone"]
    assert sorted(opened) == ["https://a.com/gone", "https://a.com/wall", "https://a.com/x_(y)"]
    assert k.PublicOnly().redirect_request(None, None, 302, "", {}, "http://nas/") is None
finally:
    k.urllib.request.build_opener, k.socket.getaddrinfo = keep

# A follow-up carries the earlier answer and what was seen
q = k.build_question({"title": "제목", "problem": "문제", "rounds": [{"answer": "첫 답", "seen": "본 것"}]})
assert "첫 답" in q and "본 것" in q and "처음부터 다시" in q

# The daily cap stops the next call, keeps other counters, and resets on a new day
with tempfile.TemporaryDirectory() as d:
    base = pathlib.Path(d)
    usage = base / "usage.json"
    usage.write_text(json.dumps({"count": 3, "asks": k.DAILY_ASKS, "asks_date": "2000-01-01"}), encoding="utf-8")
    k.count_ask(base)
    now = json.loads(usage.read_text(encoding="utf-8"))
    assert now["asks"] == 1 and now["count"] == 3
    usage.write_text(json.dumps({**now, "asks": k.DAILY_ASKS}), encoding="utf-8")
    assert blocked(k.check_daily_cap, base)
    assert blocked(k.count_ask, base)
    assert json.loads(usage.read_text(encoding="utf-8"))["asks"] == k.DAILY_ASKS

# Failed sends do not burn daily quota; a successful answer increments it by 1, and --allow-private bypasses false positives
with tempfile.TemporaryDirectory() as d:
    base = pathlib.Path(d)
    today = time.strftime("%Y-%m-%d")
    usage = base / "usage.json"
    usage.write_text(json.dumps({"asks": 2, "asks_date": today}), encoding="utf-8")
    (base / ".env").write_text("GMAIL_USER=a@gmail.com\nGMAIL_APP_PASSWORD=abcdefghijklmnop\nWORKER_B_EMAIL=b@gmail.com\n", encoding="utf-8")
    keep = (k.u.get_base_dir, k.ask_once, sys.argv)
    try:
        k.u.get_base_dir = lambda: base
        sys.argv = ["deep_research.py", "--title", "t", "--problem", "p"]
        for err in ("[BUSY]", "[TIMEOUT]"):
            k.ask_once = lambda *a, e=err: (_ for _ in ()).throw(SystemExit(e))
            assert blocked(k.main)
            assert json.loads(usage.read_text(encoding="utf-8"))["asks"] == 2
        sys.argv = ["deep_research.py", "--title", "t", "--problem", "contact a@b.co", "--allow-private"]
        k.ask_once = lambda *a: (f"## 생각\n메모\n{k.MARK}\n## 지금 답\n성공", "A0")
        assert k.main() == 0
        assert json.loads(usage.read_text(encoding="utf-8"))["asks"] == 3
    finally:
        k.u.get_base_dir, k.ask_once, sys.argv = keep

# New job ID prefix DRS- matches the existing mail regex; base dir defaults to .deep_research_super with legacy fallback
jid = k.u.generate_local_job_id()
assert jid.startswith("DRS-") and k.u.RES_SUBJECT_RE.match(f"[UR][RES][{jid}][ASK] 답변"), jid
with tempfile.TemporaryDirectory() as d:
    fake_home = pathlib.Path(d)
    keep_home = (k.u.Path.home, os.environ.pop("DEEP_RESEARCH_SUPER_DIR", None), os.environ.pop("UR_SOLVER_DIR", None))
    try:
        k.u.Path.home = classmethod(lambda cls: fake_home)
        legacy = fake_home / ".ur_solver"
        legacy.mkdir()
        (legacy / ".env").write_text("GMAIL_USER=a@gmail.com\n", encoding="utf-8")
        assert k.u.get_base_dir() == legacy
        new_dir = fake_home / ".deep_research_super"
        new_dir.mkdir()
        assert k.u.get_base_dir() == legacy
        (new_dir / ".env").write_text("GMAIL_USER=b@gmail.com\n", encoding="utf-8")
        assert k.u.get_base_dir() == new_dir
    finally:
        k.u.Path.home = classmethod(lambda cls, orig=keep_home[0]: orig())
        if keep_home[1] is not None:
            os.environ["DEEP_RESEARCH_SUPER_DIR"] = keep_home[1]
        if keep_home[2] is not None:
            os.environ["UR_SOLVER_DIR"] = keep_home[2]

# Each slot rests 15 minutes; the longest-rested one goes first, and the accounts are counted apart
with tempfile.TemporaryDirectory() as d:
    base = pathlib.Path(d)
    now = time.time()
    (base / "slot_history.json").write_text(json.dumps({"A": {"0": now - 1000, "1": now - 2000, **{str(s): now for s in range(2, 6)}}}), encoding="utf-8")
    assert [k.u.take_slot(base, "A") for _ in range(3)] == [1, 0, None]
    assert sorted(k.u.take_slot(base, "B") for _ in range(6)) == list(range(6)) and k.u.take_slot(base, "B") is None

env = {"GMAIL_USER": "a@gmail.com", "WORKER_B_EMAIL": "b@gmail.com"}
assert (k.u.slot_prefix(0), k.u.slot_recipient(env, "A", 0)) == ("[UR][REQ]", "a+ur@gmail.com")
assert (k.u.slot_prefix(3), k.u.slot_recipient(env, "B", 3)) == ("[UR-S3][REQ]", "b+ur3@gmail.com")

# Without a real address for account B nothing is sent and no daily ask is spent; there is no default address
with tempfile.TemporaryDirectory() as d:
    base = pathlib.Path(d)
    keep = (k.u.get_base_dir, k.u.send_email_smtp, sys.argv)
    mailed = []
    k.u.get_base_dir = lambda: base
    k.u.send_email_smtp = lambda *a: mailed.append(a)
    sys.argv = ["deep_research.py", "--title", "t", "--problem", "p"]
    for line in ("", "WORKER_B_EMAIL=\n", "WORKER_B_EMAIL=account_b_worker@gmail.com\n"):
        (base / ".env").write_text("GMAIL_USER=a@gmail.com\nGMAIL_APP_PASSWORD=abcdefghijklmnop\n" + line, encoding="utf-8")
        os.environ.pop("WORKER_B_EMAIL", None)
        try:
            k.main()
            raise AssertionError("sent without an address")
        except SystemExit as e:
            assert "[BLOCKED]" in str(e) and "WORKER_B_EMAIL" in str(e), e
        try:
            k.u.slot_recipient(k.u.load_env(base), "B", 0)
            raise AssertionError("made up an address")
        except RuntimeError:
            pass
    assert not mailed and not (base / "usage.json").exists()
    k.u.get_base_dir, k.u.send_email_smtp, sys.argv = keep

# Gmail wraps links; the reader gets the real address back
tail = "&source=gmail&ust=1766000000000000&usg=AOvVaw0abc"
assert k.u.sanitize_text(f"see https://www.google.com/url?q=https://a.dev/x{tail} ok") == "see https://a.dev/x ok"
assert k.u.sanitize_text(f"(`https://a.dev/x%60{tail}) ok") == "(`https://a.dev/x`) ok"

# One question end to end: a silent account A is followed by a resend to B, whose answer wins
with tempfile.TemporaryDirectory() as d:
    sent = []
    clock = [1_800_000_000.0]
    k.u.send_email_smtp = lambda user, pw, to, subject, body: sent.append((to, subject, body))
    k.u.poll_account_a_drafts = lambda user, pw, job: []
    k.u.poll_account_b_webapp = lambda env, job: [{"body": "B의 답"}]
    k.time.time = lambda: clock[0]
    k.time.sleep = lambda s: clock.__setitem__(0, clock[0] + s)
    got = k.ask_once(pathlib.Path(d), {**env, "GMAIL_APP_PASSWORD": "abcdefghijklmnop"}, "질문 글")
    assert got == ("B의 답", "B0"), got
    assert [to.split("+")[0] for to, _, _ in sent] == ["a", "b"] and all("질문 글" in b and k.CONTRACT in b for _, _, b in sent)

# PowerShell quote-split recovery and UTF-8 / UTF-16 / cp949 file reading
assert k.rejoin(["--title", "제목", "--problem", "앞부분", "뒷부분", "--allow-private"]) == ["--title=제목", "--problem=앞부분 뒷부분", "--allow-private"]
assert k.rejoin(["--problem=-dash", "more"]) == ["--problem=-dash more"]
with tempfile.TemporaryDirectory() as d:
    for name, raw in (("u8.txt", "따옴표 '안' 질문".encode("utf-8-sig")), ("u16.txt", "유니코드 질문".encode("utf-16")), ("cp.txt", "한글 cp949".encode("cp949"))):
        p = pathlib.Path(d) / name
        p.write_bytes(raw)
        assert k.read_text(str(p)) == raw.decode("utf-16" if name == "u16.txt" else "utf-8-sig" if name == "u8.txt" else "cp949")

# --problem-file saves the case before sending so a timeout can be retried with only --case <CASE_ID>
with tempfile.TemporaryDirectory() as d:
    base = pathlib.Path(d)
    today = time.strftime("%Y-%m-%d")
    (base / ".env").write_text("GMAIL_USER=a@gmail.com\nGMAIL_APP_PASSWORD=abcdefghijklmnop\nWORKER_B_EMAIL=b@gmail.com\n", encoding="utf-8")
    pf = base / "q.txt"
    pf.write_text('문제에 "따옴표"와\n줄바꿈이 있음', encoding="utf-8")
    keep = (k.u.get_base_dir, k.ask_once, sys.argv)
    try:
        k.u.get_base_dir = lambda: base
        sys.argv = ["deep_research.py", "--title", "파일시험", "--problem-file", str(pf)]
        k.ask_once = lambda *a: (_ for _ in ()).throw(SystemExit("[TIMEOUT]"))
        assert blocked(k.main)
        saved = list((base / "asks").glob("ASK-*.json"))
        assert len(saved) == 1
        cid = saved[0].stem
        sys.argv = ["deep_research.py", "--case", cid]
        k.ask_once = lambda *a: (f"## 생각\n메모\n{k.MARK}\n## 지금 답\n재전송 성공", "A0")
        assert k.main() == 0
        assert json.loads(saved[0].read_text(encoding="utf-8"))["rounds"][0]["answer"] == "## 지금 답\n재전송 성공"
    finally:
        k.u.get_base_dir, k.ask_once, sys.argv = keep

print("deep_research tests passed")
