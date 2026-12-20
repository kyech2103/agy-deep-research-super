// Zero-dependency offline unit tests for apps-script/master.gs & apps-script/worker.gs
// Run: node tests/test_apps_script.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function createGasSandbox(extraGlobals = {}) {
  const logs = [];
  const propsStore = new Map();
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    decodeURIComponent,
    encodeURIComponent,
    Logger: {
      log: (msg) => logs.push(String(msg)),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
        setProperty: (k, v) => propsStore.set(k, String(v)),
        deleteProperty: (k) => propsStore.delete(k),
      }),
    },
    Utilities: {
      formatDate: () => "20261205",
    },
    ...extraGlobals,
  };
  return { sandbox, logs, propsStore };
}

function loadGs(relPath, extraGlobals = {}) {
  const code = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
  const { sandbox, logs, propsStore } = createGasSandbox(extraGlobals);
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: relPath });
  return { ctx: sandbox, logs, propsStore };
}

// ============================================================================
// 1. master.gs Unit Tests
// ============================================================================
{
  const mockUrlResponses = {
    "https://ok.example.com/doc": 200,
    "https://forbidden.example.com/paywall": 403,
    "https://transient.example.com/down": 503,
    "https://missing.example.com/gone": 404,
  };

  const { ctx, logs } = loadGs("apps-script/master.gs", {
    UrlFetchApp: {
      fetch: (url) => ({
        getResponseCode: () => mockUrlResponses[url] ?? 200,
      }),
    },
  });

  // 1a. Email validation & sender allowlist
  assert.equal(ctx.isValidEmail_("account_a_master@gmail.com"), false);
  assert.equal(ctx.isValidEmail_("real.master@gmail.com"), true);

  // Override CONFIG emails for allowlist tests
  vm.runInContext(
    "CONFIG.MASTER_EMAIL = 'master.real@gmail.com'; CONFIG.WORKER_B_EMAIL = 'worker.real@gmail.com';",
    ctx
  );
  assert.equal(ctx.extractEmailAddress_("Master <master.real@gmail.com>"), "master.real@gmail.com");
  assert.equal(ctx.isAllowedSender_(ctx.extractEmailAddress_("Master <master.real@gmail.com>")), true);
  assert.equal(ctx.isAllowedSender_("worker.real@gmail.com"), true);
  assert.equal(ctx.isAllowedSender_("attacker@evil.example"), false);

  // 1b. Flash-Lite Silent Downgrade Canary Gate
  const shortRes = ctx.validateDraftCanaryV5_("BONE_SCOUT", "too short");
  assert.equal(shortRes.ok, false);
  assert.match(shortRes.reason, /LENGTH_BELOW_/);

  const skipRes = ctx.validateDraftCanaryV5_("SPEC_ROUTER", "short router output");
  assert.equal(skipRes.ok, true);

  const goodIntermediate =
    "A".repeat(2000) +
    '\n[E01] | [DOC(2026)] | https://a.example.com/1 | QUOTE:"exact five words from official doc"\n' +
    '[E02] | [ISSUE(2026)] | https://b.example.com/2 | QUOTE:"another verbatim quote with five words"\n' +
    '[E03] | [BENCH(2026)] | https://c.example.com/3 | QUOTE:"third unique quote exceeding five words"\n';
  assert.equal(ctx.validateDraftCanaryV5_("BONE_SCOUT", goodIntermediate).ok, true);

  const lowQuotes =
    "A".repeat(2000) +
    "\nhttps://a.example.com/1 https://b.example.com/2 https://c.example.com/3\n" +
    'QUOTE:"only three words"\n';
  const lowQuotesRes = ctx.validateDraftCanaryV5_("FLESH_SCOUT", lowQuotes);
  assert.equal(lowQuotesRes.ok, false);
  assert.match(lowQuotesRes.reason, /VERBATIM_5WORD_QUOTES_LOW/);

  // 1c. Parsers: Execution Mode, Target Verdict, QA Verdict
  assert.equal(ctx.parseExecutionMode_("EXECUTION_MODE: MODE_S\n## SPEC"), "MODE_S");
  assert.equal(ctx.parseExecutionMode_("EXECUTION_MODE: MODE_P"), "MODE_P");
  assert.equal(ctx.parseExecutionMode_("no header here"), "MODE_P");

  assert.equal(ctx.parseTargetVerdict_("TARGET_VERDICT: SURVIVED"), "SURVIVED");
  assert.equal(ctx.parseTargetVerdict_("TARGET_VERDICT: KILLED"), "KILLED");
  assert.equal(ctx.parseTargetVerdict_("missing"), "NEEDS_PATCH");

  assert.equal(ctx.parseQaVerdict_("QA_VERDICT: CLEAN_PASS"), "CLEAN_PASS");
  assert.equal(ctx.parseQaVerdict_("QA_VERDICT: PASS_WITH_PATCHES"), "PASS_WITH_PATCHES");

  // 1d. Wave 4 -> Wave 4.5 conditional Discard-All routing
  const jobClean = { verdictFrontal: "SURVIVED", verdictLateral: "SURVIVED", timeline: [] };
  ctx.routeAfterWave4_(jobClean, Date.now());
  assert.equal(jobClean.reevolveTriggered, false);
  assert.equal(jobClean.state, "WAVE5_JUDGE_WAIT");

  const jobPatch = { verdictFrontal: "SURVIVED", verdictLateral: "NEEDS_PATCH", timeline: [] };
  ctx.routeAfterWave4_(jobPatch, Date.now());
  assert.equal(jobPatch.reevolveTriggered, true);
  assert.equal(jobPatch.state, "WAVE45_REEVOLVE_ACTIVE");

  // 1e. HTTP Link Audit: 404 is dead, 503/403 are restricted, localhost skipped
  const audit = ctx.verifyUrlsHttp_(
    "https://ok.example.com/doc https://forbidden.example.com/paywall " +
      "https://transient.example.com/down https://missing.example.com/gone http://localhost:3000/dev"
  );
  assert.equal(audit.checked, 4);
  assert.equal(audit.ok, 1);
  assert.equal(audit.restricted, 2); // 403 + 503
  assert.equal(audit.dead.length, 1);
  assert.equal(audit.dead[0].url, "https://missing.example.com/gone");

  // 1f. Quality Gate evaluation (pass vs fail)
  const goodFinal =
    "## 1. 최종 권장 해법 및 실행 단계\nStep 1: 실행 절차 상세\n" +
    "구체적인 설정과 명령어 내용. ".repeat(350) +
    "\n## 2. 돌파 및 기각 이력\n벽 돌파 내용\n" +
    "## 3. 플랜 B (Zero-Shared-SPOF 독립 차선책)\n전환 기준\n" +
    "## 4. 검증 근거, 전제 조건 및 출처\n" +
    "https://u1.example.com https://u2.example.com https://u3.example.com " +
    "https://u4.example.com https://u5.example.com https://u6.example.com\n" +
    "## 검증 메타데이터\nAUDIT_COUNTS: R1=5\nAUDIT_SUMMARY: verified_claims=6\n";
  const qgPass = ctx.evaluateQualityGate_(goodFinal, { dead: [] });
  assert.equal(qgPass.passed, true);
  assert.equal(qgPass.score, 5);

  const qgFail = ctx.evaluateQualityGate_("너무 짧은 본문", { dead: [] });
  assert.equal(qgFail.passed, false);
  assert.ok(qgFail.failedReasons.length >= 3);

  // 1g. Gmail redirect sanitization + malformed percent-encoding catch logging (must NOT throw ReferenceError)
  const sanitized = ctx.sanitizeText_(
    "링크 https://www.google.com/url?q=http://api.example.com&sa=D 및 " +
      "https://www.google.com/url?q=https://bad%E0%A4%A.example.com&sa=D 및 http://127.0.0.0/8"
  );
  assert.ok(sanitized.includes("api.example.com") && !sanitized.includes("http://api.example.com"));
  assert.ok(sanitized.includes("127.0.0.0/8") && !sanitized.includes("http://127.0.0.0/8"));
  assert.ok(logs.some((l) => l.includes("Non-fatal URL decode fallback")));

  // 1h. Quota log catch logging on corrupted JSON
  ctx.PropertiesService.getScriptProperties().setProperty("UR_QUOTA_LOG", "{bad-json");
  ctx.recordQuotaUsage_("A", "UR-1", "SPEC_ROUTER", Date.now());
  assert.ok(logs.some((l) => l.includes("Non-fatal quota log parse reset")));

  // 1i. First-Principles guards across Wave 0~5 payload builders
  const fpJob = { executionMode: "MODE_P", files: {} };
  assert.match(ctx.buildWave0SpecRouterPayload_(fpJob, "P", "A", "B"), /SOLUTION_FREE_GOAL/);
  assert.match(ctx.buildWave0SpecRouterPayload_(fpJob, "P", "A", "B"), /\[INHERITED_LIMIT\]/);
  assert.match(ctx.buildWave1BoneScoutPayload_(fpJob, "P", "A"), /\[INHERITED_LIMIT\]/);
  assert.match(ctx.buildWave1FleshScoutPayload_(fpJob, "P", "B"), /\[INHERITED_LIMIT\]/);
  assert.match(ctx.buildWave2ReframerPayload_(fpJob, "P"), /SOLUTION_FREE_GOAL/);
  assert.match(ctx.buildWave3BreakFrontalPayload_(fpJob, "P", "A"), /MINIMUM-VIABLE-BASELINE CHECK/);
  assert.match(ctx.buildWave3BreakLateralPayload_(fpJob, "P", "B"), /GROUND-UP REBUILD/);
  assert.match(ctx.buildWave4AuditLateralPayload_(fpJob, "P"), /PLAIN-LANGUAGE CAUSAL & BLOAT AUDIT/);
  assert.match(ctx.buildWave4AuditFrontalPayload_(fpJob, "P"), /PLAIN-LANGUAGE CAUSAL & BLOAT AUDIT/);
  assert.match(ctx.buildWave45ReevolvePrimaryPayload_(fpJob, "P"), /ANTI-BLOAT DELTA RULE/);
  assert.match(ctx.buildWave5CleanJudgePayload_(fpJob, null), /MINIMUM-BASELINE DELTA CHECK/);
  assert.match(ctx.buildWave5RawFinalPayload_(fpJob), /SOLUTION_FREE_GOAL/);
}

// ============================================================================
// 2. worker.gs Unit Tests
// ============================================================================
{
  const { ctx, logs } = loadGs("apps-script/worker.gs");

  // 2a. Placeholder email guard
  assert.equal(ctx.isConfiguredEmail_("account_a_master@gmail.com"), false);
  assert.equal(ctx.isConfiguredEmail_("user@example.com"), false);
  assert.equal(ctx.isConfiguredEmail_("real.master@gmail.com"), true);

  // 2b. Content-aware FNV-1a dedupe hash (blocks exact dupes, differentiates Canary-Retry improved drafts)
  const h1 = ctx.shortHashW_("draft body v1|1500");
  const h1Same = ctx.shortHashW_("draft body v1|1500");
  const h2Retry = ctx.shortHashW_("draft body v2 improved|3200");
  assert.equal(h1, h1Same);
  assert.notEqual(h1, h2Retry);

  // 2c. Synthetic http:// stripping & malformed percent-encoding catch logging
  assert.equal(ctx.stripSyntheticHttp_("http://api.example.com"), "api.example.com");
  assert.equal(ctx.stripSyntheticHttp_("http://localhost:3000/api"), "http://localhost:3000/api");
  assert.equal(ctx.stripSyntheticHttp_("http://proxy.internal:8080/x"), "http://proxy.internal:8080/x");
  assert.equal(ctx.stripSyntheticHttp_("http://10.0.0.0/8"), "10.0.0.0/8");

  ctx.sanitizeGmailText_("https://www.google.com/url?q=https://bad%E0%A4%A.example.com&sa=E");
  assert.ok(logs.some((l) => l.includes("Non-fatal URL decode fallback")));
}

// ============================================================================
// 3. worker.gs adaptive trigger regression: ACTIVE after the answered [UR][REQ] is archived
// ============================================================================
{
  const mail = { inboxReqs: [], recentReqs: [], drafts: [] };
  const triggers = [];
  const created = [];
  const { ctx, logs } = loadGs("apps-script/worker.gs", {
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    GmailApp: {
      search: (q) => {
        if (q.includes("in:spam")) return [];
        if (q.includes("in:inbox")) return mail.inboxReqs;
        if (q.includes("after:")) return mail.recentReqs;
        return [];
      },
      getDrafts: () => mail.drafts,
      getUserLabelByName: () => null,
      createLabel: () => null,
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => ({
        timeBased: () => ({
          everyMinutes: (m) => ({
            create: () => {
              const t = { getHandlerFunction: () => fn, minutes: m };
              triggers.push(t);
              created.push(m);
              return t;
            },
          }),
        }),
      }),
    },
  });
  vm.runInContext("WORKER_CONFIG.MASTER_EMAIL = 'master.real@gmail.com';", ctx);
  const mode = () => ctx.PropertiesService.getScriptProperties().getProperty("UR_WORKER_TRIGGER_MODE");

  // 3a. Nothing pending -> IDLE (15-min)
  ctx.pollWorkerDrafts();
  assert.equal(mode(), "IDLE");
  assert.deepEqual(created, [15]);

  // 3b. Request already archived (inbox empty) but sent within the window -> ACTIVE (1-min)
  mail.recentReqs = [{}];
  ctx.pollWorkerDrafts();
  assert.equal(mode(), "ACTIVE");
  assert.equal(triggers.length, 1);
  assert.equal(triggers[0].minutes, 1);
  assert.ok(logs.some((l) => l.includes("recentReq=true")));

  // 3c. No recent request, but an unsent [UR][RES] draft still waits (too short to send yet) -> stays ACTIVE
  mail.recentReqs = [];
  mail.drafts = [{ getMessage: () => ({ getSubject: () => "[UR][RES][UR-1][BONE_SCOUT] t", getPlainBody: () => "", getBody: () => "" }) }];
  ctx.pollWorkerDrafts();
  assert.equal(mode(), "ACTIVE");

  // 3d. Window expired and no draft -> back to IDLE with exactly one trigger
  mail.drafts = [];
  ctx.pollWorkerDrafts();
  assert.equal(mode(), "IDLE");
  assert.equal(triggers.length, 1);
  assert.equal(triggers[0].minutes, 15);
}

console.log("OK");
