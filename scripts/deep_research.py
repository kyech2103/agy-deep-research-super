"""One question, one Gemini call: the best answer now, plus the one look that would change it.

  python deep_research.py --title "..." --problem-file q.txt     first answer (or --problem "...")
  python deep_research.py --case <CASE_ID> --seen-file s.txt     narrow it with what you saw (or --seen "...")
  python deep_research.py --case <CASE_ID>                       send again after a [TIMEOUT] or [BUSY]
  python deep_research.py --status                              is the setup working?
"""
from __future__ import annotations

import argparse
import ipaddress
import json
import random
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict, List, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gemini_mail as u

ROLE = "ASK"
MARK = "=== ANSWER ==="
RESEND_AFTER_SEC = 200.0
GIVE_UP_SEC = 480.0
DAILY_ASKS = 12  # one Gemini call each

CONTRACT = f"""너는 실제 문제를 겪는 사람을 돕는다. 목표는 최선의 답이고, 확정할 수 없으면 최선책과 차선책이다. 그 사람은 여러 번 오가고 싶어 하지 않는다. 그래서 한 번 가서 보고 오면, 네게 다시 묻지 않고도 이 글만으로 끝낼 수 있게 써라. 이 메일에 적힌 것과 웹 자료만 쓴다. 이 대화나 메일함에 남은 예전 질문과 답은 보지도 옮기지도 말고, 같은 문제를 전에 풀었더라도 처음 보는 것처럼 새로 생각한다.

먼저 `## 생각`에 메모를 적는다. 그 사람은 이 부분을 읽지 않는다.
1. 적힌 사실로 가능한 것을 서로 다른 갈래로 12개 이상 적는다. 흔한 것만이 아니라 드문 것도 적는다. 계획이나 결정 문제라면 원인 대신 길을 적는다.
2. 공개된 사례나 자료로 바로 풀릴 수 있으면 웹에서 찾는다. 답을 바꿀 사실도 찾아 확인한다. 찾은 것은 주소와 함께 적는다.
3. 유력한 것마다, 그것이 맞거나 통하려면 무엇이 사실이어야 하는지 적는다. 원인이라면 지금 무엇이 어떻게 보여야 하는지, 길이라면 어떤 조건이 갖춰져야 하고 제때 끝나는지다. 그리고 그 조건이 이 사람의 상황에서 성립하는지 하나씩 따진다. 보통은 통하지만 이 상황에서는 조건이 깨지는 길은 버리거나 뒤로 미룬다.
4. 비교할 짝을 찾는다. 문제에 나오는 것 가운데 여러 개이거나 여러 번 일어나는 것(부품, 사람, 장소, 제품, 날, 시도)을 모두 적고, 각각 "전부 그런가, 일부만 그런가, 일부라면 멀쩡한 것과 무엇이 다른가"를 묻는다. 그 답에 따라 1번의 갈래 중 무엇이 남는지 적는다. 이 비교에서 1번에 없던 갈래가 떠오르면 더한다.
5. 3번과 4번에서 남은 갈래를 가장 많이 가르는 확인을 고른다. 이미 적힌 사실로 답할 수 있는 것은 고르지 않는다.

그다음 줄에 `{MARK}`만 적고, 그 아래에 그 사람이 읽을 답을 쉬운 한국어로 1,500자 안에 적는다. 줄 맨 앞 제목은 아래 것만 쓴다.
## 지금 답
최선책(또는 가장 그럴듯한 원인)과 차선책. 각각 무엇이, 어디서, 왜 그런지 두세 문장과 어림 확률. 3번에서 성립하는지 확인하지 못한 조건에 기대고 있으면 그 조건을 `아직 모름:`으로 적는다. 하나로 확정되면 그렇게 적는다.
## 이것만 확인하세요
답이 실제로 달라질 때만 적고, 아니면 "없음"이라고 적는다. 많아야 2가지. 한 가지에는 보는 것 하나만 담는다. 그 사람이 특별한 도구 없이 할 수 있는 것으로, 어디를 어떻게 볼지 한 문장. 비교할 짝이 있으면 짝을 맞대 보게 한다. 그 아래에 나올 수 있는 모습마다 한 줄씩: `- <보이는 모습> → <그러면 원인이나 선택은 무엇> → <바로 할 일>`. 원인은 "걸림"처럼 뭉뚱그리지 말고 어느 부분이 어떻게 된 것인지까지 적는다.
## 하지 마세요
손해가 커지거나 증거가 사라지는 행동. 없으면 "없음".
## 근거
답을 받치는 웹 자료의 주소와 한 줄 설명. 없으면 "추론만"이라고 적는다. 지어낸 수치나 출처를 쓰지 않는다."""


_SAFE_SECRET_WORDS = r"(?:none|null|nil|undefined|empty|missing|invalid|expired|revoked|required|failed|error|mismatch|true|false|yes|no|ok|set|unset|not\b|<[^>]+>|\*+)"


# Key prefixes, sign-in headers and number shapes are private whatever words stand around them. A Korean label without a
# colon ("비밀번호 찾기") is ordinary talk, so there the value must hold a digit.
PRIVATE_RE = re.compile(
    rf"[\w.+-]+@[\w-]+\.\w+"
    rf"|(?:password|passwd|비밀번호|비번|암호|api[_ ]?key|token|토큰)\s*[:=]\s*(?!{_SAFE_SECRET_WORDS}(?:[\s,;.)\]}}]|$))\S+"
    r"|(?:비밀번호|비번|암호)(?:는|은|가)?\s+(?!(?:AES|SHA|RSA|MD)-?\d)(?=[!-~]*[A-Za-z])(?=[!-~]*\d)[!-~]{6,}"
    r"|\b(?:gh[pousr]_|github_pat_|sk-|xox[abprs]-|AKIA|AIza)[\w-]{12,}|\bBearer\s+[\w.~+/-]{16,}|\beyJ[\w-]{10,}\.[\w-]{10,}"
    r"|://[^\s/:@]+:[^\s/@]+@"
    r"|\d{6}-[1-8]\d{6}|주민\D{0,12}\d{13}"
    r"|(?<!\d)01[016-9][- ]?\d{3,4}[- ]?\d{4}(?!\d)|(?<!\d)\d{4}([- ])\d{4}\1\d{4}\1\d{4}(?!\d)",
    re.I,
)


def mask_private(text: str) -> str:
    """For requests nobody is there to correct: hide the value and go on. A sign-in inside a URL goes, the URL stays."""
    return PRIVATE_RE.sub(lambda m: "://" if m.group(0).startswith("://") else "[가림]", text)


def check_private(text: str) -> None:
    if PRIVATE_RE.search(text):
        raise SystemExit(
            "[BLOCKED] 이메일 주소, 전화번호, 비밀번호나 키, 주민번호, 카드번호로 보이는 내용이 있습니다. 빼고 다시 실행하거나 오탐이면 --allow-private를 붙이세요."
        )


def check_daily_cap(base: Path) -> None:
    with u.acquire_send_lock(base):
        usage = u.load_usage(base)
        today = time.strftime("%Y-%m-%d")
        n = int(usage.get("asks", 0)) if usage.get("asks_date") == today else 0
        if n >= DAILY_ASKS:
            raise SystemExit(f"[BLOCKED] 오늘 질문 상한({DAILY_ASKS}번)에 도달했습니다.")


def count_ask(base: Path) -> None:
    with u.acquire_send_lock(base):
        usage = u.load_usage(base)
        today = time.strftime("%Y-%m-%d")
        n = int(usage.get("asks", 0)) if usage.get("asks_date") == today else 0
        if n >= DAILY_ASKS:
            raise SystemExit(f"[BLOCKED] 오늘 질문 상한({DAILY_ASKS}번)에 도달했습니다.")
        usage["asks"], usage["asks_date"] = n + 1, today
        u.save_usage(base, usage)


def build_question(case: Dict) -> str:
    parts = ["## 문제", case["title"], "", case["problem"]]
    for i, r in enumerate(case["rounds"], 1):
        parts += ["", f"## {i}번째 답", r["answer"], "", "## 그 뒤 직접 보고 알려 준 것", r.get("seen", "")]
    if case["rounds"]:
        parts += ["", "새로 알려 준 것은 사실로 받아들이고, 앞의 답에 매이지 말고 갈래를 처음부터 다시 세워라."]
    return "\n".join(parts)


def split_answer(raw: str) -> str:
    """What the person reads. A reply without the marker is shown whole rather than lost."""
    parts = re.split(rf"(?m)^\s*{re.escape(MARK)}\s*$", raw, maxsplit=1)
    if len(parts) == 2 and parts[1].strip():
        return parts[1].strip()
    if MARK in raw:
        tail = raw.split(MARK, 1)[1].strip()
        if tail:
            return tail
    return raw.strip()


class PublicOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, newurl) if is_public(newurl) else None


def is_public(url: str) -> bool:
    """The addresses come from a web model's answer: never let one reach this computer or the home network."""
    p = urllib.parse.urlsplit(url)
    return p.scheme in ("http", "https") and all(
        ipaddress.ip_address(a[4][0].split("%")[0]).is_global for a in socket.getaddrinfo(p.hostname, p.port or 443)
    )


def dead_links(answer: str) -> List[str]:
    """Sources that do not exist (404, 410, no such site). Blocked or slow pages say nothing, so they are not listed."""
    def dead(url: str) -> bool:
        try:
            if is_public(url):
                req = urllib.request.Request(urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~"), headers={"User-Agent": "Mozilla/5.0"})
                urllib.request.build_opener(PublicOnly()).open(req, timeout=6).close()
        except urllib.error.HTTPError as e:
            return e.code in (404, 410)
        except socket.gaierror:
            return True
        except Exception:
            pass
        return False

    found = re.findall(r"https?://(?:\([^\s()<>]*\)|[^\s()<>\]\"'`|])+", answer)
    urls = list(dict.fromkeys(x.rstrip(".,;:*") for x in found))[:10]
    with ThreadPoolExecutor(max_workers=10) as pool:
        return [x for x, bad in zip(urls, pool.map(dead, urls)) if bad]


def ask_once(base: Path, env: Dict[str, str], question: str) -> Tuple[str, str]:
    user, pw = u.require_credentials(env)
    sent: List[Tuple[str, str, int]] = []
    start = last = time.time()

    def send() -> bool:
        used = [a for _, a, _ in sent]
        for acct in sorted("AB", key=used.count):  # a resend goes to the other account
            slot = u.take_slot(base, acct)
            if slot is None:
                continue
            job = u.generate_local_job_id() + str(random.randrange(10, 100))  # the id has second resolution
            to = u.slot_recipient(env, acct, slot)
            body = "\n".join([
                f"JOB_ID: {job}", f"ROLE: {ROLE}", f"REPLY_SUBJECT: [UR][RES][{job}][{ROLE}] 답변",
                f"ASSIGNED_INBOX: {to} (if this mail is addressed to another account or sits in your Sent folder, skip it and process the unread INBOX mail with the same prefix)",
                f"TODAY_DATE: {time.strftime('%Y-%m-%d')}", "OUTPUT_MODE: KO", "---", "", CONTRACT, "", question,
            ])
            u.send_email_smtp(user, pw, to, f"{u.slot_prefix(slot)}[{job}][{ROLE}] 질문", body)
            sent.append((job, acct, slot))
            return True
        return False

    while time.time() - start < GIVE_UP_SEC:
        if not sent or (len(sent) < 2 and time.time() - last > RESEND_AFTER_SEC):
            if send():
                last = time.time()
        for job, acct, slot in sent:
            try:
                got = [b for _s, _j, b in u.poll_account_a_drafts(user, pw, job)] if acct == "A" else [x.get("body", "") for x in u.poll_account_b_webapp(env, job)]
            except Exception as e:  # one failed poll must not lose the answer
                print(f"[poll] {type(e).__name__}", file=sys.stderr)
                continue
            if got and got[0].strip():
                return got[0], f"{acct}{slot}"
        time.sleep(5)
    raise SystemExit("[TIMEOUT] 답을 받지 못했습니다. 15분 뒤 다시 실행하세요." if sent else "[BUSY] 모든 자리가 쉬는 중입니다. 몇 분 뒤 다시 실행하세요.")


def show_status(base: Path, env: Dict[str, str]) -> int:
    ok = True
    try:
        user, pw = u.require_credentials(env)
        with u.imaplib.IMAP4_SSL("imap.gmail.com", 993, timeout=20) as imap:
            imap.login(user, pw)
        print("ACCOUNT_A_IMAP: OK")
    except Exception as e:
        ok = False
        print(f"ACCOUNT_A_IMAP: FAIL {type(e).__name__}: {e}")
    try:
        u.worker_email(env)
        print("ACCOUNT_B_EMAIL: OK")
    except RuntimeError as e:
        ok = False
        print(f"ACCOUNT_B_EMAIL: FAIL {e}")
    res = u.call_webapp(env.get("WORKER_B_WEBAPP_URL", ""), env.get("UR_BRIDGE_SECRET", ""), {"action": "health"}, timeout_sec=20)
    ok = ok and bool(res.get("ok"))
    print("ACCOUNT_B_WEBAPP: " + ("OK" if res.get("ok") else f"FAIL {res.get('error')}"))
    return 0 if ok else 1


TEXT_FLAGS = ("--title", "--problem", "--seen")
FLAGS = TEXT_FLAGS + ("--problem-file", "--seen-file", "--case", "--allow-private")  # -h or --status inside a text is just text


def rejoin(argv: List[str]) -> List[str]:
    """Windows PowerShell drops the quotes inside an argument and cuts the text there. Put the pieces back together."""
    out: List[str] = []
    text = False
    for i, x in enumerate(argv):
        name = x.split("=", 1)[0]
        real = name in FLAGS and (name != "--case" or "ASK-" in " ".join(argv[i:i + 2]))
        if real:
            text = name in TEXT_FLAGS
            out.append(x)
        elif text and (out[-1] not in TEXT_FLAGS):
            out[-1] += " " + x
        elif text:
            out[-1] += "=" + x  # --problem=<text>: also safe when the text starts with a dash
        else:
            out.append(x)
    return out


def read_text(path: str) -> str:
    raw = Path(path).read_bytes()
    for enc in ("utf-16",) if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else ("utf-8-sig", "cp949"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    raise SystemExit(f"[BLOCKED] {path}의 글자를 읽지 못했습니다. UTF-8로 저장해 주세요.")


def main() -> int:
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--title", default="")
    ap.add_argument("--problem", default="")
    ap.add_argument("--case", default="")
    ap.add_argument("--seen", default="")
    ap.add_argument("--problem-file", default="", help="문제 글을 담은 파일. 따옴표나 줄바꿈이 있어도 그대로 전달된다")
    ap.add_argument("--seen-file", default="")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--allow-private", action="store_true", help="민감정보 오탐 시 검사 우회")
    a = ap.parse_args(rejoin(sys.argv[1:]))
    try:
        a.problem = read_text(a.problem_file) if a.problem_file else a.problem
        a.seen = read_text(a.seen_file) if a.seen_file else a.seen
    except OSError as e:
        ap.error(f"파일을 읽지 못했습니다: {e}")
    base = u.get_base_dir()
    env = u.load_env(base)
    if a.status:
        return show_status(base, env)
    cases = base / "asks"
    cases.mkdir(parents=True, exist_ok=True)
    if a.case:
        path = cases / f"{Path(a.case).name}.json"
        if not path.exists():
            ap.error("없는 CASE_ID입니다.")
        case = json.loads(path.read_text(encoding="utf-8"))
        if a.seen.strip() and case["rounds"]:
            case["rounds"][-1]["seen"] = a.seen.strip()
        elif a.seen.strip():  # the first answer never came: what was seen since belongs to the problem
            case["problem"] += "\n\n그 뒤 본 것: " + a.seen.strip()
        elif case["rounds"] and not case["rounds"][-1].get("seen"):
            ap.error("이미 답을 받은 CASE입니다. 본 것을 --seen 또는 --seen-file로 적어 주세요.")
    elif a.problem.strip():
        case = {"id": f"ASK-{time.strftime('%m%d-%H%M%S')}-{random.randrange(10, 100)}", "title": a.title.strip(), "problem": a.problem.strip(), "rounds": []}
        path = cases / f"{case['id']}.json"
    else:
        ap.error("--problem 또는 --case가 필요합니다.")
    question = build_question(case)
    if not a.allow_private:
        check_private(question)
    try:  # nothing is sent until both accounts are filled in
        u.require_credentials(env)
        u.worker_email(env)
    except RuntimeError as e:
        raise SystemExit(f"[BLOCKED] {e}")
    check_daily_cap(base)
    t0 = time.time()
    path.write_text(json.dumps(case, ensure_ascii=False, indent=1), encoding="utf-8")  # a timeout must not lose the question
    try:
        raw, slot = ask_once(base, env, question)
    except SystemExit as e:
        raise SystemExit(f"{e}\n질문은 저장했습니다. 글을 다시 쓰지 말고 이렇게 이어서 보내세요: --case {case['id']}")
    count_ask(base)
    case["rounds"].append({"answer": split_answer(raw), "raw": raw, "slot": slot, "sec": int(time.time() - t0)})
    path.write_text(json.dumps(case, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"CASE_ID: {case['id']} (round {len(case['rounds'])}, {case['rounds'][-1]['sec']}s)\n")
    print(case["rounds"][-1]["answer"])
    for url in dead_links(case["rounds"][-1]["answer"]):
        print(f"[없는 주소] {url} - 열리지 않는 출처입니다. 이 근거는 믿지 마세요.")
    print("\n위에 없는 모습이거나 그대로 해도 안 되면, 본 것을 한 줄로 알려 주세요. 이어서 좁힙니다.")
    return 0


if __name__ == "__main__":
    import updates
    try:
        sys.exit(main())
    finally:
        updates.notice()
