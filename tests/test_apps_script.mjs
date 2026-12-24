// Zero-dependency offline VM sandbox tests for apps-script/master.gs & apps-script/worker.gs (v7)
// Run: node tests/test_apps_script.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function makeSandbox(extra = {}) {
  const logs = [];
  const props = new Map([["UR_BRIDGE_SECRET", "test-secret-v7"]]);
  const sandbox = {
    console, Date, Math, JSON, RegExp, Set, Map, Array, Object, String, Number, Boolean, Error,
    decodeURIComponent, encodeURIComponent,
    Logger: { log: (m) => logs.push(String(m)) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => {
          // Same 9 KB per-value limit as the real service.
          assert.ok(Buffer.byteLength(String(v)) <= 9 * 1024, `property too large: ${k}`);
          props.set(k, String(v));
        },
        deleteProperty: (k) => props.delete(k),
      }),
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() { return this; },
        getContent() { return this._txt; },
      }),
    },
    Utilities: { formatDate: () => "20261222" },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => {} }) }) }),
      deleteTrigger: () => {},
    },
    ...extra,
  };
  return { sandbox, logs, props };
}

function loadScript(relPath, extra = {}) {
  const code = fs.readFileSync(path.join(root, relPath), "utf8");
  assert.equal(code.includes("MailApp"), false, `${relPath} MUST NOT contain MailApp!`);
  if (relPath.includes("master.gs")) {
    assert.equal(code.includes("Session."), false, `${relPath} MUST NOT call Session.*`);
  }
  const { sandbox, logs, props } = makeSandbox(extra);
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: relPath });
  return { ctx: sandbox, logs, props };
}

// 1. Test worker.gs (v7.0, URL6- isolation, Gmail quoted-reply stripping, adaptive trigger)
{
  const deletedDrafts = [];
  const archivedThreads = [];
  const drafts = [
    {
      getMessage: () => ({
        getSubject: () => "[UR][RES][URL6-20261222-01][W1_FLESH] test",
        getPlainBody: () =>
          "Valid synthesis evidence ".repeat(20) +
          "\nhttps://www.google.com/url?q=https://docs.python.org/3/&sa=D\n" +
          "\n2026년 12월 22일 (화) 오후 1:00, account_a_master@gmail.com 작성:\n\n" +
          "> JOB_ID: URL6-20261222-01\n> LEAKED_PARENT_CONSTRAINT",
        getBody: () => "",
      }),
      deleteDraft: () => deletedDrafts.push("URL6-draft-ko"),
    },
    {
      getMessage: () => ({
        getSubject: () => "[UR][RES][URL6-20261222-02][W1_BONE] test",
        getPlainBody: () =>
          "Solid English evidence ".repeat(20) +
          "\nhttps://fastapi.tiangolo.com/\n" +
          "\nOn Mon, Dec 21, 2026 at 11:00 PM Alice <account_a_master@gmail.com> wrote:\n\n" +
          "> SHOULD_BE_STRIPPED",
        getBody: () => "",
      }),
      deleteDraft: () => deletedDrafts.push("URL6-draft-en"),
    },
  ];
  const { ctx } = loadScript("apps-script/worker.gs", {
    Session: { getActiveUser: () => ({ getEmail: () => "worker.real@gmail.com" }) },
    GmailApp: {
      getDrafts: () => drafts,
      search: (q) => q.includes("in:spam") ? [] : [{
        markRead: () => {},
        addLabel: () => {},
        moveToArchive: () => archivedThreads.push(q),
      }],
      getUserLabelByName: () => ({}),
      createLabel: () => ({}),
      sendEmail: () => { throw new Error("pollWorkerDrafts must NOT sendEmail for URL6- jobs!"); },
    },
  });
  vm.runInContext("WORKER_CONFIG.MASTER_EMAIL = 'master.real@gmail.com';", ctx);

  assert.equal(ctx.isConfiguredEmail_("account_a_master@gmail.com"), false);
  assert.equal(ctx.isConfiguredEmail_("master.real@gmail.com"), true);

  const health = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ secret: "test-secret-v7", action: "health" }) } }).getContent());
  assert.equal(health.ok, true);
  assert.equal(health.version, "7.0");
  assert.equal(health.account, "B");

  ctx.pollWorkerDrafts();
  assert.equal(deletedDrafts.length, 0);

  const poll1 = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ secret: "test-secret-v7", action: "poll", jobId: "URL6-20261222-01" }) } }).getContent());
  assert.equal(poll1.ok, true);
  assert.equal(poll1.results.length, 1);
  assert.ok(poll1.results[0].body.includes("https://docs.python.org/3/"));
  assert.ok(!poll1.results[0].body.includes("LEAKED_PARENT_CONSTRAINT"));

  const poll2 = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ secret: "test-secret-v7", action: "poll", jobId: "URL6-20261222-02" }) } }).getContent());
  assert.equal(poll2.results.length, 1);
  assert.ok(!poll2.results[0].body.includes("SHOULD_BE_STRIPPED"));
}

// 2. Test master.gs (v7 Cloud 3-Wave, allowlist, 8-Gate, late quarantine, doPost wake/publish_job)
{
  let fileSeq = 1;
  const fileContents = new Map();
  const sentEmails = [];
  const drafts = [];
  let docSaved = false;
  const pages = {};
  const prose = "Official reference text. ".repeat(120);

  const makeFileObj = (name, content) => {
    const id = "f-" + (fileSeq++) + "-" + name;
    fileContents.set(id, content);
    return {
      getId: () => id,
      getBlob: () => ({
        getDataAsString: () => fileContents.get(id) || "",
        setName: (n) => ({ name: n, data: fileContents.get(id) || "" }),
      }),
      setContent: (c) => { fileContents.set(id, c); },
    };
  };

  const folderFiles = [];
  const fakeFolder = {
    getId: () => "folder-v7",
    getUrl: () => "https://drive.google.com/drive/folders/folder-v7",
    getFilesByName: (name) => {
      const f = folderFiles.find((x) => x.name === name);
      return { hasNext: () => Boolean(f), next: () => f && f.obj };
    },
    createFile: (name, content) => {
      const obj = makeFileObj(name, content);
      folderFiles.push({ name, obj });
      return obj;
    },
    createFolder: () => fakeFolder,
  };

  const fakeTextObj = {
    _s: "",
    getText() { return this._s; },
    appendText(t) { this._s += t; },
    setLinkUrl() {}, setForegroundColor() {}, setBold() {}, setFontFamily() {}, setBackgroundColor() {},
  };
  const fakeCell = {
    setBackgroundColor() { return this; }, setPaddingTop() { return this; }, setPaddingBottom() { return this; },
    setPaddingLeft() { return this; }, setPaddingRight() { return this; },
    editAsText: () => ({ setFontSize() { return this; }, setForegroundColor() { return this; }, setItalic() { return this; }, setBold() { return this; }, setFontFamily() { return this; } }),
  };
  const fakeElem = {
    setHeading() {}, setSpacingAfter() {}, setGlyphType() {}, setNestingLevel() {},
    editAsText: () => fakeTextObj,
  };

  const { ctx, props } = loadScript("apps-script/master.gs", {
    MimeType: { PLAIN_TEXT: "text/plain" },
    GmailApp: {
      getDrafts: () => drafts,
      search: () => [],
      getUserLabelByName: () => ({}),
      createLabel: () => ({}),
      sendEmail: (to, subj, body) => { sentEmails.push({ to, subj, body }); },
    },
    DriveApp: {
      getFoldersByName: () => ({ hasNext: () => true, next: () => fakeFolder }),
      getFolderById: () => fakeFolder,
      getFileById: (id) => ({
        getBlob: () => ({
          getDataAsString: () => fileContents.get(id) || "",
          setName: (n) => ({ name: n, data: fileContents.get(id) || "" }),
        }),
        moveTo: () => {},
        setContent: (c) => { fileContents.set(id, c); },
      }),
    },
    DocumentApp: {
      ParagraphHeading: { TITLE: "T", HEADING1: "H1", HEADING2: "H2", HEADING3: "H3", HEADING4: "H4" },
      GlyphType: { BULLET: "B", NUMBER: "N" },
      create: () => ({
        getId: () => "doc-v7",
        getUrl: () => "https://docs.google.com/open?id=doc-v7",
        saveAndClose: () => { docSaved = true; },
        getBody: () => ({
          setMarginTop() {}, setMarginBottom() {}, setMarginLeft() {}, setMarginRight() {},
          appendParagraph: () => fakeElem,
          appendListItem: () => fakeElem,
          appendTable: () => ({ getCell: () => fakeCell, getRow: () => ({ getCell: () => fakeCell }) }),
          appendHorizontalRule: () => {},
        }),
      }),
    },
    UrlFetchApp: {
      fetchAll: (reqs) => reqs.map((r) => ({
        getResponseCode: () => (r.url.includes("404") ? 404 : 200),
        getContentText: () => pages[r.url] ?? JSON.stringify({ stargazers_count: 12000, archived: false }),
      })),
      fetch: (url) => ({ getResponseCode: () => (url.includes("404") ? 404 : 200) }),
    },
  });

  // Allowlist & placeholder guards
  assert.equal(ctx.isValidEmail_("account_a_master@gmail.com"), false);
  assert.equal(ctx.isValidEmail_("master.real@gmail.com"), true);
  vm.runInContext("CONFIG.MASTER_EMAIL = 'master.real@gmail.com'; CONFIG.WORKER_B_EMAIL = 'worker.real@gmail.com';", ctx);
  assert.equal(ctx.isAllowedSender_("master.real@gmail.com"), true);
  assert.equal(ctx.isAllowedSender_("worker.real@gmail.com"), true);
  assert.equal(ctx.isAllowedSender_("stranger@evil.example"), false);

  const health = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ secret: "test-secret-v7", action: "health" }) } }).getContent());
  assert.equal(health.ok, true);
  assert.equal(health.version, "7.0");
  assert.equal(health.account, "A");

  const kws = ctx.extractAspectKeywords_("Compare MV3 Service Workers pricing 1,000원 vs 2,500원");
  assert.ok(!kws.includes("000원"));

  // Skip URL6- in drafts
  drafts.push({
    getMessage: () => ({ getSubject: () => "[UR][RES][URL6-IGNORE][W1_BONE] local", getPlainBody: () => "X".repeat(500), getBody: () => "" }),
    deleteDraft: () => { throw new Error("master.gs must skip URL6- drafts!"); },
  });
  ctx.collectAccountADraftResults_(Date.now());
  drafts.length = 0;

  // Super 3-Wave E2E
  const planText = [
    "## PROBLEM",
    "1. Analyze MV3 service worker lifecycle and 1,000원 cost budget",
    "2. Compare primary architecture vs Zero-Shared-SPOF fallback",
    "===END_UR_PLAN===",
  ].join("\n");

  const startMs = Date.now();
  drafts.push({
    getMessage: () => ({ getSubject: () => "[UR-PLAN-ULTRA] MV3 Worker Architecture", getPlainBody: () => planText, getBody: () => "" }),
    deleteDraft: () => {},
  });
  ctx.detectPlanDraftTriggers_(startMs);
  drafts.length = 0;

  // Retired tags from already-installed Gems must land on one of the two modes.
  const modes = ["QUICK", "FAST", "RAW-QUICK", "", "START", "SUPER", "MAX", "RAW", "ULTRA"].map((t) => ctx.resolveRunProfile_(t).mode);
  assert.deepEqual(modes, [...Array(3).fill("quick"), ...Array(6).fill("ultra")]);

  const jobId = ctx.loadJobIndex_()[0];
  const makeW1Body = (role) => [
    `# ${role}`,
    "MV3 service worker lifecycle and 1,000원 budget comparison vs Zero-Shared-SPOF fallback.",
    "DISPUTE: Check Chrome MV3 alarm minimum 30s vs 1m threshold.",
    `LOCK: Service worker idle termination happens after 30s (${role})`,
    "KILL: persistent background page (deprecated in MV3)",
    '[E1] | MV3 SW lifecycle | QUOTE:"Service workers are terminated when idle" | https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle',
    '[E2] | Alarms API | QUOTE:"Alarms do not fire more than once per 30 seconds" | https://developer.chrome.com/docs/extensions/reference/api/alarms',
    '[E3] | Storage API | QUOTE:"Use chrome.storage.session for ephemeral state" | https://developer.chrome.com/docs/extensions/reference/api/storage',
    "Detailed technical analysis ".repeat(90),
  ].join("\n");

  for (const role of ["W1_BONE_SPEC", "W1_FLESH_ISSUES", "W1_PLANB_SPOF", "W1_SECURITY_POLICY", "W1_COST_LATENCY"]) {
    assert.equal(ctx.ingestStageResultV7_(jobId, role, role === "W1_FLESH_ISSUES" ? "B" : "A", makeW1Body(role), startMs + 60000), true);
  }
  ctx.advanceActiveJobs_(startMs + 5 * 60000);
  assert.equal(ctx.loadJob_(jobId).state, "WAVE2_DUEL_AND_VERIFY");

  // Quarantined late arrival
  assert.equal(ctx.ingestStageResultV7_(jobId, "W1_CONTRADICTION", "B", makeW1Body("W1_CONTRADICTION"), startMs + 305000), true);
  assert.ok(ctx.loadJob_(jobId).quarantinedLate.includes("W1_CONTRADICTION"));

  assert.equal(ctx.ingestStageResultV7_(jobId, "W2_PRIMARY_CRITIC", "A", makeW1Body("W2_PRIMARY_CRITIC"), startMs + 7 * 60000), true);
  assert.equal(ctx.ingestStageResultV7_(jobId, "W2_PLANB_VERIFIER", "B", makeW1Body("W2_PLANB_VERIFIER"), startMs + 7 * 60000), true);
  ctx.advanceActiveJobs_(startMs + 7 * 60000 + 1000);
  assert.equal(ctx.loadJob_(jobId).state, "WAVE3_JUDGE");

  const validReport = [
    "## 0. 핵심 정정 및 전제 주의사항 (Top Errata)",
    "- MV3 service worker 유휴 종료는 30초이며 1,000원 예산 제약을 반영함.",
    "## 1. 최종 권장 해법 (Primary Solution)",
    "Step 1: chrome.alarms 최소 주기를 설정하고 chrome.storage.session으로 상태를 보존한다.",
    "MV3 service worker lifecycle 및 1,000원 budget 기반 Zero-Shared-SPOF fallback 비교 완료.",
    "## 2. 돌파 및 기각 이력 (Breakthrough & Killed Graveyard)",
    "- 기각: persistent background page 는 MV3에서 사용 불가하여 기각됨.",
    "## 3. 독립 차선책 플랜 B (Zero-Shared-SPOF Plan B)",
    "- Zero-Shared-SPOF fallback으로 Offscreen Document 또는 Web Push 기반 외부 트리거 구성.",
    "## 4. 검증 근거 및 출처 원장 (Verified Sources & Ledger)",
    '- [E1] | QUOTE:"Service workers are terminated when idle" | https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle',
    '- [E2] | QUOTE:"Alarms do not fire more than once per 30 seconds" | https://developer.chrome.com/docs/extensions/reference/api/alarms',
    '- [E3] | QUOTE:"Use chrome.storage.session for ephemeral state" | https://developer.chrome.com/docs/extensions/reference/api/storage',
    '- [E4] | QUOTE:"Service workers essentially act as proxy servers" | https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API',
    '- [E5] | QUOTE:"A service worker runs independently of the page" | https://web.dev/learn/pwa/service-workers',
    "- https://nodejs.org/api/vm.html",
    "상세 설계 본문 및 코드 검증 내역. ".repeat(320),
    "AUDIT_COUNTS: claims=6, verified_urls=6, killed_respected=1",
    "AUDIT_SUMMARY: All required aspects verified across 6 live primary URLs.",
  ].join("\n\n");

  for (const [, quote, url] of validReport.matchAll(/QUOTE:"([^"]+)" \| (https:\S+)/g)) pages[url] = `<p>${prose}${quote}</p>`;
  vm.runInContext("for (const k in PAGE_CACHE_) delete PAGE_CACHE_[k]", ctx); // each real trigger run starts empty
  assert.equal(ctx.ingestStageResultV7_(jobId, "SYNTH_JUDGE", "A", validReport, startMs + 9 * 60000), true);
  const completedJob = ctx.loadJob_(jobId);
  assert.equal(completedJob.state, "COMPLETED");
  assert.equal(completedJob.qualityReport.score, 8);
  assert.equal(docSaved, true);
  assert.ok(sentEmails.some((m) => m.subj.startsWith("[UR 완료][OK] MV3 Worker Architecture")));

  // quick goes straight from Wave 1 to the judge, even with open disputes.
  drafts.push({
    getMessage: () => ({ getSubject: () => "[UR-PLAN-QUICK] Quick MV3", getPlainBody: () => planText, getBody: () => "" }),
    deleteDraft: () => {},
  });
  ctx.detectPlanDraftTriggers_(startMs);
  drafts.length = 0;
  const quickId = ctx.loadJobIndex_().find((id) => ctx.loadJob_(id).mode === "quick");
  for (const role of ["W1_BONE_SPEC", "W1_FLESH_ISSUES", "W1_PLANB_SPOF", "W1_CONTRADICTION"]) {
    ctx.ingestStageResultV7_(quickId, role, "A", makeW1Body(role), startMs + 60000);
  }
  ctx.advanceActiveJobs_(startMs + 5 * 60000);
  assert.equal(ctx.loadJob_(quickId).state, "WAVE3_JUDGE");

  // A topic outside software: neutral roles, page state beats the report, and QA is called for the conflict.
  const shop = "https://shop.example-mall.kr/plan";
  const notice = "https://www.gov.kr/notice/1";
  pages[shop] = `<p>${prose}월 요금 9,900원 상품</p><script>{"availability":"https:\\/\\/schema.org\\/Discontinued"}</script>`;
  pages[notice] = `<p>${prose}Applications close on March 31, 2026 for all regions</p>`;
  const rentPlan = ["## PROBLEM", "1. 청년 월세 지원 신청 조건과 마감일 비교", "2. BMW 요금제 가입 가능 여부 비교", "===END_UR_PLAN==="].join("\n");
  drafts.push({ getMessage: () => ({ getSubject: () => "[UR-PLAN-QUICK] 청년 월세", getPlainBody: () => rentPlan, getBody: () => "" }), deleteDraft: () => {} });
  sentEmails.length = 0;
  ctx.detectPlanDraftTriggers_(startMs);
  drafts.length = 0;
  const rent = ctx.loadJobIndex_().map((id) => ctx.loadJob_(id)).find((j) => j.title === "청년 월세");
  assert.equal(rent.domain, "general");
  assert.ok(sentEmails.length && sentEmails.every((m) => !/API\/SDK|GitHub issues|OAuth scopes/.test(m.body)));
  const rentW1 = [
    `[E1] | 요금 월 12,900원 | QUOTE:"월 요금 9,900원 상품 안내 문구" | ${shop}`,
    `[E2] | 마감 2026-04-30 | QUOTE:"Applications close on March 31, 2026" | ${notice}`,
    `[E3] | 마감 2026-03-31 | QUOTE:"Applications close on March 31, 2026" | ${notice}`,
    "해당 고시는 2025-12-31 폐지되고 새 고시가 시행됨", "조사 내용 ".repeat(400),
  ].join("\n");
  sentEmails.length = 0;
  for (const role of rent.w1Roles) ctx.ingestStageResultV7_(rent.jobId, role, "A", rentW1, startMs + 60000);
  ctx.advanceActiveJobs_(startMs + 5 * 60000);
  const judgeMail = sentEmails.find((m) => m.body.includes("SYNTH_JUDGE") && m.body.includes("청년 월세")).body;
  assert.match(judgeMail, /요금 월 12,900원.*PAGE_STATE: Discontinued \| NOT_ON_CITED_PAGE: 12,900/);
  assert.match(judgeMail, /마감 2026-04-30.*NOT_ON_CITED_PAGE: 2026-04-30/);
  assert.ok(!/마감 2026-03-31.*NOT_ON_CITED_PAGE/.test(judgeMail));
  assert.match(judgeMail, /STATUS_AND_VERSION_FACTS[\s\S]*2025-12-31 폐지/);
  assert.ok(!judgeMail.includes("engineering playbook"));
  const rentReport = validReport.replace("## 2. 돌파", "청년 월세 지원 신청 조건과 마감일 비교, BMW 요금제 가입 가능 여부 비교. 이 요금제는 현재 판매 중 `[E9]`.\n\n## 2. 돌파").replace("- https://nodejs.org", `- [E9] | ${shop}\n\n- https://nodejs.org`);
  sentEmails.length = 0;
  ctx.ingestStageResultV7_(rent.jobId, "SYNTH_JUDGE", "A", rentReport, startMs + 9 * 60000);
  assert.equal(ctx.loadJob_(rent.jobId).state, "WAVE35_CLOSED_LOOP_QA");
  assert.match(sentEmails.at(-1).body, /본문 "판매 중" ↔ 출처 페이지 Discontinued/);
  assert.match(ctx.markStateConflicts_(rentReport, rent), /판매 중\(⚠ 출처 페이지 표시는 Discontinued\)/);
  assert.equal(ctx.markStateConflicts_(validReport, rent), validReport);
  ctx.saveJob_({ ...ctx.loadJob_(rent.jobId), state: "COMPLETED", completedAt: startMs });

  // Two requests in one tick get their own IDs, and long Korean briefs survive the property size limit.
  const longPlan = ["## PROBLEM", ...Array.from({ length: 12 }, (_, i) => `${i + 1}. 항목${i} ${"한국어 요구사항 ".repeat(20)}`), "===END_UR_PLAN==="].join("\n");
  for (const t of ["Twin A", "Twin B"]) {
    drafts.push({ getMessage: () => ({ getSubject: () => `[UR-PLAN-ULTRA] ${t}`, getPlainBody: () => longPlan, getBody: () => "" }), deleteDraft: () => {} });
  }
  const twinMs = startMs + 3600000;
  ctx.detectPlanDraftTriggers_(twinMs);
  drafts.length = 0;
  const twins = ctx.loadJobIndex_().map((id) => ctx.loadJob_(id)).filter((j) => j.title.startsWith("Twin"));
  assert.equal(new Set(twins.map((j) => j.jobId)).size, 2);
  assert.equal(twins[0].requiredAspects.length, 12);

  // A partial Wave 1 below quorum must move on at the hard timeout instead of waiting forever.
  const [twin] = twins;
  ctx.ingestStageResultV7_(twin.jobId, "W1_BONE_SPEC", "A", makeW1Body("W1_BONE_SPEC"), twinMs + 60000);
  ctx.advanceActiveJobs_(twinMs + 11 * 60000);
  assert.equal(ctx.loadJob_(twin.jobId).state, "WAVE1_DISCOVERY");
  ctx.advanceActiveJobs_(twinMs + 25 * 60000);
  assert.equal(ctx.loadJob_(twin.jobId).state, "WAVE2_DUEL_AND_VERIFY");

  // Pruning removes every part of a finished job.
  const doneJob = ctx.loadJob_(twin.jobId);
  ctx.saveJob_({ ...doneJob, state: "COMPLETED", completedAt: 1 });
  ctx.pruneOldJobs_(twinMs);
  assert.ok(![...props.keys()].some((k) => k.includes(twin.jobId)));

  // doPost wake + publish_job
  const woke = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ secret: "test-secret-v7", action: "wake" }) } }).getContent());
  assert.equal(woke.ok, true);
  assert.equal(woke.woke, true);

  const pub = JSON.parse(ctx.doPost({
    postData: {
      contents: JSON.stringify({
        secret: "test-secret-v7",
        action: "publish_job",
        jobId: "URL6-20261222-99",
        title: "PC Publish Check",
        finalMarkdown: "## 1. 최종 권장 해법\n내용\n",
        extraFiles: [{ name: "00_evidence_ledger.json", content: "{}" }],
      }),
    },
  }).getContent());
  assert.equal(pub.ok, true);
  assert.equal(pub.google_docs_url, "https://docs.google.com/open?id=doc-v7");
}

// Gmail links code such as app.post("/x") (.post is a real TLD); the text after the link must survive
{
  const raw = '@https://www.google.com/url?q=http://app.post&source=gmail&ust=1797951450553000&sa=E("/messages")';
  assert.equal(loadScript("apps-script/worker.gs").ctx.sanitizeGmailText_(raw), '@app.post("/messages")');
  assert.equal(loadScript("apps-script/master.gs").ctx.sanitizeText_(raw), '@app.post("/messages")');
}

assert.equal(loadScript("apps-script/master.gs").ctx.sanitizeText_("ssh -L 8787:http://localhost:8787 x --listen http://a.dev:80"), "ssh -L 8787:localhost:8787 x --listen a.dev:80");

// The closing backtick of `https://...` must survive the link cleanup, and none may be invented.
for (const [raw, want] of [
  ["(`https://www.google.com/url?q=https://a.dev/x%60&source=gmail&ust=1797951450553000&sa=E) ok", "(`https://a.dev/x`) ok"],
  ["(`https://a.dev/x%60&source=gmail&ust=1797951450553000&sa=E) ok", "(`https://a.dev/x`) ok"],
  ["see https://www.google.com/url?q=https://a.dev/x&source=gmail&ust=1797951450553000&sa=E ok", "see https://a.dev/x ok"],
]) {
  assert.equal(loadScript("apps-script/worker.gs").ctx.sanitizeGmailText_(raw), want);
  assert.equal(loadScript("apps-script/master.gs").ctx.sanitizeText_(raw), want);
}

console.log("ALL APPS SCRIPT V7 TESTS PASSED!");
