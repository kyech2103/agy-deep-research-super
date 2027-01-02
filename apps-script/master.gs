/**
 * Ultimate Gemini Solver v7 — Cloud Master Orchestrator (Account A · Pure-Google v7)
 * -----------------------------------------------------------------------------------
 * Serverless 2-Account Hyper-Parallel 3-Wave Breakthrough Engine ($0 External API)
 * designed for PC-OFF Mobile / Web Gemini execution AND Web App bridge interop:
 *   Gmail + Gemini Web Scheduled Actions (12x `4 Neon` slots) + Google Apps Script + Drive/Docs + UrlFetchApp.
 *
 * Cloud v7 Architecture (Zero-Cost Pre-Scout -> 3 Waves -> Conditional Wave 3.5 QA):
 *   Wave 0 (0s / $0 Code Engine):
 *     • Pre-Scout (`UrlFetchApp` GitHub API / PyPI / npm / docs health)
 *     • STORM Dynamic Persona Selection + Fixed Boundary Aspect Extraction
 *   THINK -> LOOK (`cause`/`plan`; replaces the scouts below):
 *     • 4 thinkers without web -> 4 workers look up what separates the candidates -> Wave 2 argues for and against the leader
 *   Wave 1 for `facts` (6 Parallel Workers across 12 Cooldown-Aware `4 Neon` Slots):
 *     • BONE_SPEC || FLESH_ISSUES || PLANB_SPOF || CONTRADICTION || SECURITY_POLICY || COST_LATENCY
 *     • 4-Layer Jina Orthogonality + Reject-First Evidence + Beast Mode on hard constraints
 *     • Straggler Quorum Grace (proceeds 3m after quorum; late stragglers quarantined cleanly)
 *   Markov Barrier Reflection (0s / $0 Code Compaction):
 *     • `ALREADY_VISITED_URLS`, `uncovered_aspects`, `active_disputes`, `source_confidence_summary`,
 *       parallel `UrlFetchApp.fetchAll` dead-404 quarantine, `LOCK/KILL/WALL` State Graph
 *   Wave 2 (2 Parallel Workers):
 *     • W2_PRIMARY_CRITIC || W2_PLANB_VERIFIER (Zero-Shared-SPOF proof + blind-spot closure)
 *   Wave 3 (Clean Synthesis Judge + `0.95x` Anti-Shrink Base + `## 0.` Top Errata):
 *     • `SYNTH_JUDGE`
 *   Wave 3.5 (Conditional Closed-Loop QA — when 8-Gate < 8/8 or FAIL, or when thinkers left clues to hold the report against):
 *     • `QA_PATCH_MERGE` -> Final 8-Gate + live `UrlFetchApp` link/pkg audit -> Rich Google Doc + Gmail
 *
 * Security & Isolation Guarantees:
 *   - Strictly skips `URL6-` local PC jobs during Gmail polling (`publish_job` Web App only)
 *   - Strictly allows only `CONFIG.MASTER_EMAIL` & `CONFIG.WORKER_B_EMAIL` senders
 *   - GmailApp-only (zero extra OAuth scope changes)
 */

const CONFIG = {
  MASTER_EMAIL: 'account_a_master@gmail.com',
  WORKER_B_EMAIL: 'account_b_worker@gmail.com',
  NOTIFY_EMAIL: '',
  MASTER_ALIAS_TAG: 'ur',
  SLOT_COUNT: 6,
  DRIVE_ROOT_FOLDER: 'UltimateResearch',

  // Adaptive Trigger Cadence (minutes)
  IDLE_INTERVAL_MIN: 15,
  ACTIVE_INTERVAL_MIN: 1,

  // 12-Slot 15-min Scheduled-Action Cooldown + Emergency Cap
  SLOT_COOLDOWN_MS: 15 * 60 * 1000,
  STRAGGLER_GRACE_MS: 3 * 60 * 1000,
  EST_QUOTA_PCT_PER_CALL_A: 4.5,
  EST_QUOTA_PCT_PER_CALL_B: 3.5,

  // Stage Timeouts & Self-Healing Auto-Nudge (minutes)
  AUTO_NUDGE_MIN: 10,
  STAGE_HARD_TIMEOUT_MIN: 24,

  // Quality Gate & Flash-Lite Canary Thresholds
  MIN_FINAL_CHARS: 5500,
  MIN_FINAL_URLS: 6,
  MIN_STAGE_BODY_CHARS: 200,
  ENABLE_CANARY_GATE: true,
  CANARY_MIN_CHARS: 1400,
  CANARY_MIN_QUOTES: 2,
  CANARY_MIN_URLS: 2,

  HANDOFF_MAX_CHARS: 7800,
  MAX_EMAIL_BODY_CHARS: 145000,
  MAX_DAILY_SENDS: 92,

  ENABLE_URL_HEALTH_CHECK: true,
  MAX_URLS_TO_CHECK: 40,

  LABEL_PROCESSED: 'UR/Processed',
  RETENTION_DAYS: 30,
  DEBUG_LOG: true,
};

const MASTER_KEYS = {
  JOBS_INDEX: 'UR_MASTER_JOBS_INDEX',
  JOB_PREFIX: 'UR_JOB_',
  QUOTA_LOG: 'UR_QUOTA_LOG',
  TRIGGER_MODE: 'UR_MASTER_TRIGGER_MODE',
  BRIDGE_SECRET: 'UR_BRIDGE_SECRET',
  SLOT_TIMESTAMPS: 'UR_V7_SLOT_TIMESTAMPS',
};

const RES_RE = /^\[UR(?:-(?:S\d+|L6-S\d+))?\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$/i;
// Older skills may still add a mode after PLAN. There is only one way to run now, so whatever follows is ignored.
const PLAN_RE = /^\[UR-PLAN(?:-[A-Z-]+)?\]\s*(.*)$/i;
const START_RE = /^\[UR-START\]\s*(.*)$/i;

const PINNED_CONSTRAINTS_BLOCK = [
  '## PINNED_CONSTRAINTS (IMMUTABLE — DO NOT COMPRESS OR VIOLATE)',
  '- NO_SHELL_OR_PYTHON_EXEC: Never run bash/python/terminal commands.',
  '- GMAIL_DRAFT_ONLY_NEVER_SEND: Save output ONLY to Gmail Drafts with exact REPLY_SUBJECT.',
  '- SOFT_DEADLINE_CIRCUIT_BREAKER: Stop searching at 4 min elapsed OR 24 lookups and save Draft immediately.',
  '- VERBATIM_EVIDENCE: Include exact URLs and verbatim 5+ word QUOTE:"..." entries from primary sources.',
  '- ZERO_FABRICATION: Never invent metrics, URLs, API flags, prices, or CLI flags. Tag unverified claims [UNKNOWN].',
].join('\n');

const KILLED_STOPWORDS = new Set([
  'sqlite3', 'sqlite', 'python', 'nodejs', 'docker', 'linux', 'windows', 'macos',
  'https', 'http', 'localhost', 'gmail', 'google', 'gemini', 'github', 'script',
  'async', 'await', 'config', 'server', 'client', 'worker', 'master', 'lifespan',
  'thinking_level', 'sqlite_busy_snapshot', 'sigterm', 'sigkill', 'timeout', 'status',
  'system', 'method', 'service', 'default', 'option', 'enable', 'disable', 'Manual',
  'manual', 'bridge', 'python3', 'apps', 'drive', 'docs', 'json', 'yaml', 'markdown',
]);

// ============================================================================
// Main Adaptive Trigger Loop
// ============================================================================

function orchestratorTick() {
  if (!isValidEmail_(CONFIG.MASTER_EMAIL) || !isValidEmail_(CONFIG.WORKER_B_EMAIL)) {
    logM_('ERROR: Configure CONFIG.MASTER_EMAIL and CONFIG.WORKER_B_EMAIL first.');
    return;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    logM_('Skip tick: another master instance holds the lock.');
    return;
  }

  try {
    const now = Date.now();
    rescueSpamFromWorker_();
    detectPlanDraftTriggers_(now);
    detectEmailStartTriggers_(now);
    collectAccountADraftResults_(now);
    collectAccountBInboxResults_(now);
    const activeCount = advanceActiveJobs_(now);
    pruneOldJobs_(now);
    syncAdaptiveMasterTrigger_(activeCount > 0);
  } finally {
    lock.releaseLock();
  }
}

function rescueSpamFromWorker_() {
  try {
    const spamThreads = GmailApp.search('in:spam from:' + CONFIG.WORKER_B_EMAIL, 0, 5);
    if (!spamThreads || spamThreads.length === 0) return;
    for (let i = 0; i < spamThreads.length; i++) {
      spamThreads[i].moveToInbox();
      spamThreads[i].markUnread();
    }
    logM_('Rescued ' + spamThreads.length + ' Worker-B thread(s) from Spam to Inbox.');
  } catch (e) {
    logM_('Non-fatal spam rescue check error: ' + e);
  }
}

function syncAdaptiveMasterTrigger_(hasActiveJobs) {
  const desiredMode = hasActiveJobs ? 'ACTIVE' : 'IDLE';
  const props = PropertiesService.getScriptProperties();
  const currentMode = props.getProperty(MASTER_KEYS.TRIGGER_MODE) || '';
  if (currentMode === desiredMode) return;

  try {
    const mins = hasActiveJobs ? CONFIG.ACTIVE_INTERVAL_MIN : CONFIG.IDLE_INTERVAL_MIN;
    removeTriggers();
    ScriptApp.newTrigger('orchestratorTick').timeBased().everyMinutes(mins).create();
    props.setProperty(MASTER_KEYS.TRIGGER_MODE, desiredMode);
    logM_('Adaptive trigger switched to ' + desiredMode + ' (' + mins + '-min interval).');
  } catch (e) {
    logM_('Non-fatal adaptive trigger switch error: ' + e);
  }
}

// ============================================================================
// Step 1 Trigger Detection
// ============================================================================

function detectPlanDraftTriggers_(now) {
  const drafts = GmailApp.getDrafts() || [];
  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    const msg = draft.getMessage();
    const subject = (msg.getSubject() || '').trim();
    const match = subject.match(PLAN_RE);
    if (!match) continue;

    const rawBody = sanitizeText_(getMsgPlain_(msg));
    const hasEndMarker = rawBody.indexOf('===END_UR_PLAN===') !== -1;
    const hasProblemAndDirection =
      /##\s*(?:PROBLEM|문제)/i.test(rawBody) &&
      (/##\s*(?:SCOUT|DIRECTIONS|SCOUT_A)/i.test(rawBody) || rawBody.length >= 220);

    if (!hasEndMarker && !hasProblemAndDirection) {
      logM_('Skipping incomplete [UR-PLAN] draft "' + subject + '"');
      continue;
    }

    const title = (match[1] || 'Untitled Research').trim();
    const cleaned = rawBody.replace(/===END_UR_PLAN===/g, '').trim();
    const parsed = parsePlanDocument_(cleaned, title);

    const job = createAndLaunchJobV7_(
      title,
      parsed.problemBrief,
      parsed.scoutFocus,
      parsed.trackAFocus,
      parsed.trackBFocus,
      'CHAT_PLAN_DRAFT',
      '',
      now
    );

    draft.deleteDraft();
    logM_('Launched Cloud v7 job ' + job.jobId + ' from draft.');
  }
}

function detectEmailStartTriggers_(now) {
  const query = 'in:inbox is:unread subject:"[UR-START]"';
  const threads = GmailApp.search(query, 0, 10);
  if (!threads || threads.length === 0) return;

  const processedLabel = getOrCreateLabel_(CONFIG.LABEL_PROCESSED);

  for (let i = 0; i < threads.length; i++) {
    const thread = threads[i];
    const messages = thread.getMessages();
    const msg = messages[messages.length - 1];
    const sender = extractEmailAddress_(msg.getFrom());

    if (!isAllowedSender_(sender)) {
      logM_('SECURITY: Ignored unauthorized start email from ' + sender);
      continue;
    }

    const subject = (msg.getSubject() || '').trim();
    const match = subject.match(START_RE);
    if (!match) continue;

    const title = (match[1] || 'Untitled Problem').trim();
    const rawBody = sanitizeText_(getMsgPlain_(msg));

    const clientReqMatch = rawBody.match(/^CLIENT_REQ_ID\s*:\s*([A-Z0-9_-]+)/im);
    const clientReqId = clientReqMatch ? clientReqMatch[1].trim() : '';
    const userBody = rawBody.replace(/^CLIENT_REQ_ID\s*:[^\n]*\n?/im, '').trim();

    const parsed = parsePlanDocument_(userBody, title);
    const sourceTag = clientReqId ? 'AGENT_CLI_START' : 'EMAIL_START';

    const job = createAndLaunchJobV7_(
      title,
      parsed.problemBrief,
      parsed.scoutFocus,
      parsed.trackAFocus,
      parsed.trackBFocus,
      sourceTag,
      clientReqId,
      now
    );

    thread.markRead();
    if (processedLabel) thread.addLabel(processedLabel);
    thread.moveToArchive();
    logM_('Launched Cloud v7 job ' + job.jobId + ' from ' + sourceTag + ' (' + sender + ').');
  }
}

// ============================================================================
// Wave 0 Zero-Cost Intelligence: Pre-Scout, Aspect Extractor, STORM Personas
// ============================================================================

// Every statement of the request as one row (same rules as extract_user_aspects in ur_verify.py).
function extractRequiredAspects_(problemText, title) {
  const rows = [];
  const seen = new Set();
  function add(item) {
    const row = String(item || '').replace(/\s+/g, ' ').replace(/^[\s\-*•·:;.,]+|[\s\-*•·:;.,]+$/g, '');
    if (row.length < 2 || seen.has(row.toLowerCase())) return;
    seen.add(row.toLowerCase());
    rows.push(row.length <= 200 ? row : row.slice(0, 199) + '…');
  }
  let brief = String(problemText || '').replace(/^APPROACH:.*$/m, '').replace(/\s+\/\s+(?=[A-Za-z가-힣][A-Za-z0-9가-힣 _-]{1,27}\s*[:：])/g, '\n');
  if ((brief.match(/\s-\s+(?=\S)/g) || []).length >= 2) brief = brief.replace(/[ \t]-\s+(?=\S)/g, '\n- ');
  brief.split('\n').forEach(function (raw) {
    const line = raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
    if (!line || /^(?:#{1,6}\s|---)|^[^:：]{1,30}[:：]$/.test(line)) return;
    line.split(/(?<=[.?!。])\s+/).forEach(function (sentence) {
      const parts = sentence.split(/\s*(?<!\d),\s*|\s*,\s+/);
      if (parts.length >= 3 && parts.every(function (x) { return x.length <= 45; }) && !/다[.!。]?$/.test(sentence.trim())) parts.forEach(add);
      else add(sentence);
    });
  });
  if (rows.length < 2) String(title || '').split(/[·+/|\n]+|(?<!\d),(?!\d)/).forEach(add);
  return rows.slice(0, 16);
}

function extractAspectKeywords_(aspectText) {
  const words = String(aspectText || '').match(/[A-Za-z][A-Za-z0-9._-]{2,}|[가-힣]{2,}|(?<![A-Za-z0-9가-힣])\d{1,3}(?:,\d{3})*(?:\.\d+)?(?![A-Za-z0-9가-힣])/g) || [];
  const res = [];
  const seen = new Set();
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase();
    if (w.length < 2 || seen.has(w)) continue;
    seen.add(w);
    res.push(w);
  }
  return res.slice(0, 6);
}

const REASONING_FRAME = [
  "## HOW TO REASON (EVERY FIELD, EVERY ROLE)",
  "- The REQ rows are what was observed, what is wanted and what cannot be done. A CANDIDATE is anything that could be the answer: a cause when something is unexplained, a course of action when something must be achieved.",
  "- Hold every candidate against every row: FITS, BREAKS (a cause that cannot explain an observation and an action that exceeds a limit are both BREAKS) or UNKNOWN.",
  "- Missing information is normal here and never a reason to stop: state the assumption you make, which candidate it favours, and the cheapest check that would tell the leading candidates apart with the means the user has.",
  "- Keep apart what a source states for this case [DOCUMENTED], what follows from it by a step you show [INFERRED], and a guess [GUESS].",
  "- `KILL:` only what a documented fact rules out. A candidate that is merely unlikely stays, ranked low.",
  "- Report each candidate on ONE line, exactly: `CANDIDATE: <name> | WHY: <mechanism: who or what exactly, at which step, under which condition> | BREAKS: <REQ ids or none> | UNKNOWN: <REQ ids or none> | CHECK: <cheapest separating check -> what each result means> | BASIS: DOCUMENTED/INFERRED/GUESS`",
].join('\n');

// Same role texts as _APPROACH_ROLES in ur_prompts.py (test_ur_solver.py compares them); `facts` keeps the source-hunting mandates.
const APPROACH_ROLES = {
  cause: {
    CORE: "Your region: the thing itself and the steps where the trouble shows. Write down the chain from start to result: every step, what it needs, and what is seen when it fails (timing, frequency, what clears it, what stays normal). The answers most people would give first belong to you: judge them fairly, without favouring or avoiding them.",
    BEFORE: "Your region: what arrives before the trouble shows, while the thing itself is fine: material, supply, data, orders, the people who come and what they want, earlier steps, an earlier decision or repair. What comes in that is different from before, or differs between the good cases and the bad ones?",
    AROUND: "Your region: surroundings, time and people's behaviour, while the thing itself and what goes in are fine. What follows the clock, the season or what has built up since the start? What else shares the same supply, space or attention? What did people start doing to cope with something? What changed outside that nobody here decided?",
    FRAME: "Your region: explanations that change the question. The reading, the count, the alarm or the comparison is what changed; it works as designed and somebody's sensible decision produces this; cause and effect are the other way round; two or three things, each harmless alone, only do this together. Then strip the case down to its structure (what flows, what limits, what feeds back, what is shared), take 3 cases with that same structure from fields far apart, and carry back what the cause was there.",
    BONE: "Establish how the thing is supposed to work, step by step, from the source that defines it. For each step: what makes it fail, and would that produce exactly the REQ observations (timing, frequency, what clears it)?",
    FLESH: "Find cases with the same symptoms, also under other names, makes or fields. Record what the cause turned out to be, how it was proved, and the obvious cause that turned out wrong. How often is each cause the real one?",
    BENCH: "Design the checks. For each pair of likely causes: the cheapest check possible with the means and access in the REQ rows, the result each cause predicts, the time it takes. Order them by how much they narrow per effort. Include what to record at the next occurrence.",
    EDGE: "Assume the cause stays unknown for a while. What keeps things going safely now, what must not be done because it destroys evidence or makes it worse, and which sign means stop at once?",
  },
  plan: {
    CORE: "Your region: the routes people normally take to this goal, including the one most would propose first. Work backward from the goal to something the user can do today, build at least 3 complete routes and do the arithmetic of money, time and effort. For each, the exact REQ row that breaks it and the change that would repair that.",
    BEFORE: "Your region: the limits. For each limit in the REQ rows: who or what set it, and what is it for? What would satisfy that purpose another way, buy it off, move it in time, or put the case under an exception or a different rule? What opens up when it gives way, and what would that take?",
    AROUND: "Your region: means nobody has counted. What the user already has elsewhere, could borrow, rent, share, swap or ask for; who else gains if this succeeds or has to do part of it anyway; another order, a temporary stage, different answers for different parts.",
    FRAME: "Your region: the goal itself. What is it for, and what else would give that: smaller, later, the other way round, or not needed because the reason for it is removed? Then strip the case down to its structure (what flows, what limits, what feeds back, what is shared), take 3 cases with that same structure from fields far apart, and carry back what solved it there.",
    BONE: "For each limit in the REQ rows find out from the source that sets it whether it is truly fixed, has exceptions, or is only assumed. Record the exact wording, number and date.",
    FLESH: "Find people who reached this goal under similar limits. Record what they actually did, what it cost, what failed first, and which of the REQ rows they did not have.",
    BENCH: "Do the arithmetic: money, time, effort, capacity and margins of each candidate against the limits, with sourced numbers. Name the candidate that comes closest and by how much it misses.",
    EDGE: "Find what depends on order and deadlines, what cannot be undone, where a plan fails late and expensively, and the earliest sign that it is failing.",
  },
};
const THINK_ROLES = ['W1_THINK_CORE', 'W1_THINK_BEFORE', 'W1_THINK_AROUND', 'W1_THINK_FRAME'];
const LOOK_ROLES = ['W1_LOOK_BONE', 'W1_LOOK_FLESH', 'W1_LOOK_BENCH', 'W1_LOOK_EDGE'];
const CAUSE_RE = /원인|왜\s|이유|급감|급증|갑자기|고장|증상|재발|간헐|멈춘|멈춤|멈추|안\s?(?:된다|돼|됨|켜)|이상\s?(?:현상|증상|소음)|재현|root cause|\bwhy\b|intermittent|diagnos|(?:keeps?|stops?|started) (?:fail|crash|work|happen)/i;

// How the answer is reached, not which field it is in.
function detectApproach_(problemText, title) {
  const said = String(problemText || '').match(/^APPROACH:\s*(cause|plan|facts)\b/m);
  return said ? said[1] : (CAUSE_RE.test(String(title || '') + '\n' + String(problemText || '')) ? 'cause' : 'plan');
}

function markedLines_(text, marker) {
  return Array.from(String(text || '').matchAll(new RegExp('^[\\s>*|-]*`?\\**' + marker + '\\**\\s*:\\s*\\**\\s*(\\S.*)$', 'gim')))
    .map(function (m) { return m[1].replace(/^[ `*]+|[ `*]+$/g, '').slice(0, 1500); });
}

// Every role's CANDIDATE lines, untouched, so no idea is lost when the reports are cut.
function collectCandidates_(texts) {
  const found = [];
  texts.forEach(function (t) { markedLines_(t, 'CANDIDATE').forEach(function (c) { found.push('- ' + c); }); });
  const also = [];
  texts.forEach(function (t) { markedLines_(t, 'ALSO').forEach(function (c) { also.push('- ALSO: ' + c); }); });
  return found.slice(0, 40).concat(also);
}

// What each thinker worked out, numbered, so that the finished report can be held against it.
function collectClues_(job) {
  const clues = [];
  (job.w1Roles || []).filter(function (r) { return THINK_ROLES.indexOf(r) !== -1; }).forEach(function (role) {
    const st = job.w1Status[role];
    markedLines_(st && st.fileId ? readDriveFile_(st.fileId) : '', 'CANDIDATE').forEach(function (c) {
      if (clues.length < 20) clues.push('K' + (clues.length + 1) + ': ' + c.split(/\s*\|\s*BREAKS\s*:/)[0].slice(0, 700));
    });
  });
  return clues;
}

// QA accounts for every clue; one it calls kept or added counts only when that sentence is really in the report.
function settleClues_(job, report) {
  const clues = collectClues_(job);
  if (!clues.length) return report;
  const part = String(report).match(/^##[^\n]*단서 대조[^\n]*\n[\s\S]*?(?=^## |(?![\s\S]))/m);
  const table = part ? part[0] : '';
  const body = String(report).replace(table, '').trim();
  const squash = function (s) { return String(s).toLowerCase().replace(/[^0-9a-z가-힣]+/g, ''); };
  const plain = squash(body);
  const settled = {};
  for (const m of table.matchAll(/^[\s>*|`-]*((?:K\d+[\s,·/&`*]*)+)[:|]?[\s*`]*(KEPT|ADDED|DROPPED)\b[\s*`]*[|:]?(.*)$/gm)) {
    const said = [m[3]].concat(m[3].split(/["“”]|\.{3}|…/)).map(squash).filter(function (q) { return q.length >= 8; });
    if (m[2] === 'DROPPED' ? said.length : said.some(function (q) { return plain.indexOf(q) !== -1; })) {
      m[1].match(/K\d+/g).forEach(function (k) { settled[k] = true; });
    }
  }
  const open = clues.filter(function (c) { return !settled[c.split(':')[0]]; });
  return body + (open.length ? '\n\n## 본문에 반영됐는지 확인되지 않은 단서\n' + open.map(function (c) { return '- ' + c.slice(0, 260); }).join('\n') : '') + '\n';
}

// What the thinkers want looked up (numbered, with who asked), and what only the user can answer.
function collectQuestions_(job) {
  const res = { list: [], owner: [], user: [] };
  if (job.approach === 'facts') return res;
  job.w1Roles.forEach(function (role) {
    const st = job.w1Status[role];
    const text = st && st.fileId ? readDriveFile_(st.fileId) : '';
    markedLines_(text, 'ASK_USER').forEach(function (q) { addUniqueBounded_(res.user, q, 16); });
    markedLines_(text, 'ASK').slice(0, 6).forEach(function (q) {
      res.list.push('Q' + (res.list.length + 1) + ': ' + q);
      res.owner.push(role);
    });
  });
  return res;
}

function questionsBlock_(job, role) {
  const q = collectQuestions_(job);
  const stages = q.owner.filter(function (o, i) { return q.owner.indexOf(o) === i; });
  const mine = [];
  const rest = [];
  q.list.forEach(function (line, i) {
    (stages.indexOf(q.owner[i]) % LOOK_ROLES.length === LOOK_ROLES.indexOf(role) ? mine : rest).push('- ' + line);
  });
  return '## YOUR QUESTIONS\n' + (mine.join('\n') || '- none; do your standing job') +
    (rest.length ? '\n\n## OTHER QUESTIONS (someone else has them; answer one only if you come across it)\n' + rest.join('\n') : '') + '\n\n';
}

// What was found for each question, and what is still open. Silence and NOT FOUND both leave a question open.
function answersBlock_(job) {
  const q = collectQuestions_(job);
  const answers = [];
  readStageTexts_(job).forEach(function (t) { markedLines_(t, 'ANSWER').forEach(function (a) { answers.push('- ' + a); }); });
  const settled = {};
  answers.forEach(function (a) {
    if (!/NOT[ _]FOUND/i.test(a)) (a.split('|')[0].match(/\bQ\d+\b/g) || []).forEach(function (id) { settled[id] = true; });
  });
  const open = q.list.filter(function (line) { return !settled[line.split(':')[0]]; }).map(function (line) { return '- ' + line; });
  return (answers.length ? '## ANSWERS (facts looked up for the questions that separate the candidates)\n' + answers.join('\n') + '\n\n' : '') +
    (open.length ? '## UNANSWERED (still open; do not assume an answer)\n' + open.join('\n') + '\n\n' : '') +
    (q.user.length ? '## ONLY_THE_USER_CAN_ANSWER\n- ' + q.user.join('\n- ') + '\n\n' : '');
}

function workerReports_(job, maxW1, maxW2) {
  const out = { full: [], cut: [] };
  [[job.w1Status, maxW1], [job.w2Status, maxW2]].forEach(function (p) {
    Object.keys(p[0] || {}).forEach(function (role) {
      if (!p[0][role].fileId) return;
      const text = readDriveFile_(p[0][role].fileId);
      out.full.push(text);
      out.cut.push('### ' + role + '\n' + boundText_(text, p[1]));
    });
  });
  return out;
}

function readStageTexts_(job) {
  return [job.w2Status, job.w1Status].map(function (st) {
    return Object.keys(st || {}).filter(function (r) { return st[r].fileId; }).map(function (r) { return readDriveFile_(st[r].fileId); });
  }).reduce(function (a, b) { return a.concat(b); }, []);
}

function candidatesBlock_(job) {
  const list = collectCandidates_(readStageTexts_(job));
  return list.length ? '## CANDIDATES_SO_FAR (found independently; judge all of them)\n' + list.join('\n') + '\n\n' : '';
}

function pickStormPersonas_(problemText, title) {
  const txt = (String(title || '') + ' ' + String(problemText || '')).toLowerCase();
  if (detectDomain_(problemText, title) === 'general') {
    return [
      { id: 'PRIMARY_RULES', name: 'Official Policy, Terms & Primary Registry Auditor', lens: 'Authoritative rules, eligibility, prices, dates and limits from the body that sets them.' },
      { id: 'FIELD_CASES', name: 'Field User & Real-Case Investigator', lens: 'Refusals, hidden friction, complaints and outcomes that official pages leave out.' },
      { id: 'ALT_STRATEGIST', name: 'Independent Alternative Strategist', lens: 'A different route to the same goal that shares no failure point with the first.' },
      { id: 'RISK_COST', name: 'Cost, Deadline & Second-Order Risk Analyst', lens: 'Total cost, deadlines, cancellation, penalties and what changes after the decision.' },
    ];
  }
  const personas = [
    {
      id: 'SYSTEMS_ARCH',
      name: 'Systems & Protocol Architect',
      lens: 'Official specs, hard platform limits, execution lifecycles, and minimum viable architecture.',
    },
    {
      id: 'FAILURE_ARCHAEOLOGIST',
      name: 'Production Failure Archaeologist',
      lens: 'GitHub issues, race conditions, silent downgrades, edge-case bugs, and production failure postmortems.',
    },
  ];

  if (/(security|auth|oauth|secret|token|policy|compliance|보안|약관|권한|개인정보|규제)/.test(txt)) {
    personas.push({
      id: 'SECURITY_POLICY',
      name: 'Security & Platform Compliance Auditor',
      lens: 'Privilege boundaries, ToS/policy cliff risks, token leaks, and safe blast-radius containment.',
    });
  } else if (/(cost|price|pricing|quota|billing|latency|throughput|speed|비용|단가|쿼터|속도|토큰)/.test(txt)) {
    personas.push({
      id: 'FINOPS_PERF',
      name: 'FinOps & Latency Engineer',
      lens: 'Exact unit pricing, free-tier quotas, p95 latency bottlenecks, and zero-cost kill tests.',
    });
  } else {
    personas.push({
      id: 'ALT_STRATEGIST',
      name: 'Zero-Shared-SPOF Strategist',
      lens: 'XY-problem deconstruction, orthogonal fallback designs sharing zero failure modes with primary.',
    });
  }

  personas.push({
    id: 'DEVEX_VERIFIER',
    name: 'Reproducibility & Operations Reviewer',
    lens: 'Exact CLI/config/code snippets, rollback paths, and falsifiable 5-minute verification checks.',
  });

  return personas;
}

function runPreScoutZeroCost_(text) {
  const src = String(text || '');
  const notes = [];
  const urls = [];
  const seen = new Set();

  // Extract explicit URLs from brief
  const urlMatches = src.match(/https?:\/\/[^\s)>\]"',;`]+/gi) || [];
  for (let i = 0; i < urlMatches.length; i++) {
    const u = urlMatches[i].replace(/[.,;:]+$/, '');
    if (!seen.has(u) && !isPlaceholderUrl_(u)) {
      seen.add(u);
      urls.push(u);
    }
  }

  // Extract owner/repo patterns
  const repoMatches = src.match(/\b([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\b/g) || [];
  const ghRepos = [];
  for (let i = 0; i < Math.min(4, repoMatches.length); i++) {
    const r = repoMatches[i];
    if (r.indexOf('v7/') === -1 && r.indexOf('apps-script/') === -1 && !/^\d+\/\d+$/.test(r)) {
      ghRepos.push(r);
    }
  }

  const reqs = [];
  const labels = [];

  for (let i = 0; i < Math.min(4, urls.length); i++) {
    reqs.push({
      url: urls[i],
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true,
      headers: { 'User-Agent': 'URSolver-PreScout/7.0' },
    });
    labels.push({ type: 'url', target: urls[i] });
  }

  for (let i = 0; i < Math.min(2, ghRepos.length); i++) {
    const apiUrl = 'https://api.github.com/repos/' + ghRepos[i];
    reqs.push({
      url: apiUrl,
      method: 'get',
      muteHttpExceptions: true,
      headers: { 'User-Agent': 'URSolver-PreScout/7.0', Accept: 'application/vnd.github+json' },
    });
    labels.push({ type: 'github', target: ghRepos[i] });
  }

  if (reqs.length === 0 || typeof UrlFetchApp === 'undefined') {
    return { checked: 0, lines: [], urls: [] };
  }

  try {
    const resps = UrlFetchApp.fetchAll(reqs);
    for (let i = 0; i < resps.length; i++) {
      const code = resps[i].getResponseCode();
      const meta = labels[i];
      if (meta.type === 'url') {
        notes.push('- [URL ' + code + '] ' + meta.target);
      } else if (meta.type === 'github' && code === 200) {
        try {
          const data = JSON.parse(resps[i].getContentText());
          notes.push('- [GitHub ' + meta.target + '] stars=' + (data.stargazers_count || 0) + ', archived=' + Boolean(data.archived));
        } catch (parseErr) {
          notes.push('- [GitHub ' + meta.target + '] HTTP ' + code);
        }
      }
    }
  } catch (e) {
    notes.push('- Pre-scout partial error: ' + String(e).slice(0, 80));
  }

  return { checked: reqs.length, lines: notes, urls: urls };
}

// ============================================================================
// Wave 1..3.5 Job Creation & 12-Slot Cooldown Dispatch
// ============================================================================

function getWave1RoleList_(approach) {
  if (approach !== 'facts') return THINK_ROLES.slice();
  return [
    'W1_BONE_SPEC',
    'W1_FLESH_ISSUES',
    'W1_PLANB_SPOF',
    'W1_CONTRADICTION',
    'W1_SECURITY_POLICY',
    'W1_COST_LATENCY',
  ];
}

// Same shapes as PRIVATE_RE in scripts/deep_research.py. Nobody is there to correct a request from the web, so hide the value and go on.
const PRIVATE_RE = new RegExp([
  '[\\w.+-]+@[\\w-]+\\.\\w+',
  '(?:password|passwd|비밀번호|비번|암호|api[_ ]?key|token|토큰)\\s*[:=]\\s*(?!(?:none|null|nil|undefined|empty|missing|invalid|expired|revoked|required|failed|error|mismatch|true|false|yes|no|ok|set|unset|not\\b|<[^>]+>|\\*+)(?:[\\s,;.)\\]}]|$))\\S+',
  '(?:비밀번호|비번|암호)(?:는|은|가)?\\s+(?!(?:AES|SHA|RSA|MD)-?\\d)(?=[!-~]*[A-Za-z])(?=[!-~]*\\d)[!-~]{6,}',
  '\\b(?:gh[pousr]_|github_pat_|sk-|xox[abprs]-|AKIA|AIza)[\\w-]{12,}|\\bBearer\\s+[\\w.~+/-]{16,}|\\beyJ[\\w-]{10,}\\.[\\w-]{10,}',
  '://[^\\s/:@]+:[^\\s/@]+@',
  '\\d{6}-[1-8]\\d{6}|주민\\D{0,12}\\d{13}',
  '(?<!\\d)01[016-9][- ]?\\d{3,4}[- ]?\\d{4}(?!\\d)|(?<!\\d)\\d{4}([- ])\\d{4}\\1\\d{4}\\1\\d{4}(?!\\d)',
].join('|'), 'gi');

function maskPrivate_(text) {
  return String(text || '').replace(PRIVATE_RE, function (hit) { return hit.slice(0, 3) === '://' ? '://' : '[가림]'; });
}

function createAndLaunchJobV7_(
  title,
  problemBrief,
  scoutFocus,
  trackAFocus,
  trackBFocus,
  source,
  clientReqId,
  now
) {
  // The PC program has already asked its user about such values.
  if (source !== 'AGENT_CLI_START') {
    title = maskPrivate_(title);
    problemBrief = maskPrivate_(problemBrief);
    scoutFocus = maskPrivate_(scoutFocus);
    trackAFocus = maskPrivate_(trackAFocus);
    trackBFocus = maskPrivate_(trackBFocus);
  }
  const jobId = generateJobId_(now);
  const rootFolder = getOrCreateRootFolder_();
  const safeFolderName = jobId + '_' + sanitizeFilename_(title).slice(0, 48);
  const jobFolder = rootFolder.createFolder(safeFolderName);

  const requiredAspects = extractRequiredAspects_(problemBrief, title);
  const personas = pickStormPersonas_(problemBrief, title);
  const preScout = runPreScoutZeroCost_(problemBrief);

  const briefContent =
    '# Cloud v7 Input Brief: ' + title +
    '\n\n- Job ID: `' + jobId + '`' +
    '\n- Client Request ID: `' + (clientReqId || 'N/A') + '`' +
    '\n- Trigger Source: `' + source + '`' +
    '\n- Architecture: `Cloud v7 (Pre-Scout + Wave 1 Hyper-Parallel -> Markov Barrier -> Wave 2 Duel -> Wave 3 Synth -> Conditional Wave 3.5 QA)`' +
    '\n- Created: `' + formatKst_(now) + '`' +
    '\n\n## Required Aspects (8-Gate Tracked)\n' +
    requiredAspects.map(function (a, idx) { return 'REQ' + (idx + 1) + '. ' + a; }).join('\n') +
    '\n\n' + REASONING_FRAME +
    '\n\n## STORM Personas\n' +
    personas.map(function (p) { return '- `' + p.id + '` (' + p.name + '): ' + p.lens; }).join('\n') +
    (preScout.lines.length ? '\n\n## Wave 0 Zero-Cost Pre-Scout\n' + preScout.lines.join('\n') : '') +
    '\n\n## Problem & Criteria\n\n' + problemBrief +
    '\n\n## Scout & Focus\n\n' + scoutFocus + '\n\n- Track A: ' + trackAFocus + '\n- Track B: ' + trackBFocus + '\n';

  const briefFile = jobFolder.createFile('00_input_brief.md', briefContent, MimeType.PLAIN_TEXT);
  const urlMemFile = jobFolder.createFile('00_a2a_url_memory.json', JSON.stringify({ visited: preScout.urls || [], blocked: [] }, null, 2), MimeType.PLAIN_TEXT);
  const stateGraphFile = jobFolder.createFile('00_state_graph.json', JSON.stringify({ lockedAxioms: [], killedGraveyard: [], activeWalls: [] }, null, 2), MimeType.PLAIN_TEXT);
  const ledgerFile = jobFolder.createFile('00_evidence_ledger.json', JSON.stringify({ entries: [], unknownUnknowns: [] }, null, 2), MimeType.PLAIN_TEXT);
  const reflectionFile = jobFolder.createFile('00_markov_reflection.json', JSON.stringify({ uncovered_aspects: [], active_disputes: [], source_confidence_summary: '' }, null, 2), MimeType.PLAIN_TEXT);

  const w1Roles = getWave1RoleList_(detectApproach_(problemBrief, title));
  const w1Status = {};
  for (let i = 0; i < w1Roles.length; i++) {
    w1Status[w1Roles[i]] = { dispatched: false, received: false, fileId: '', acct: '', slot: -1 };
  }

  const job = {
    version: 'v7-cloud-3wave',
    jobId: jobId,
    clientReqId: clientReqId || '',
    title: title,
    domain: detectDomain_(problemBrief, title),
    approach: detectApproach_(problemBrief, title),
    source: source,
    state: 'WAVE1_DISCOVERY',
    branch: 'CLOUD_V7',
    requiredAspects: requiredAspects,
    personas: personas,
    preScoutLines: preScout.lines,
    w1Roles: w1Roles,
    w1Status: w1Status,
    w1QuorumTarget: w1Roles.length >= 6 ? 4 : 3,
    w1QuorumReachedAt: 0,
    w2Roles: ['W2_PRIMARY_CRITIC', 'W2_PLANB_VERIFIER'],
    w2Status: {
      W2_PRIMARY_CRITIC: { dispatched: false, received: false, fileId: '' },
      W2_PLANB_VERIFIER: { dispatched: false, received: false, fileId: '' },
    },
    w3Dispatched: false,
    w3Received: false,
    w35Dispatched: false,
    w35Received: false,
    canaryRetried: {},
    canaryAlertsCount: 0,
    quarantinedLate: [],
    folderId: jobFolder.getId(),
    folderUrl: jobFolder.getUrl(),
    files: {
      brief: briefFile.getId(),
      urlMemory: urlMemFile.getId(),
      stateGraph: stateGraphFile.getId(),
      evidenceLedger: ledgerFile.getId(),
      reflection: reflectionFile.getId(),
      w3Judge: '',
      w35Qa: '',
    },
    slotIdxA: 0,
    slotIdxB: 0,
    callsA: 0,
    callsB: 0,
    createdAt: now,
    stageStartedAt: now,
    lastFinishedA: 0,
    lastFinishedB: 0,
    nudgeSentStage: '',
    qualityReport: null,
    urlAudit: null,
    warnings: [],
    timeline: ['[' + formatKst_(now) + '] Cloud v7 Job started'],
    completedAt: 0,
  };

  // Wave 1: Dispatch all Wave 1 roles concurrently across cold slots (A/B alternating)
  for (let i = 0; i < w1Roles.length; i++) {
    const role = w1Roles[i];
    const preferredAcct = i % 2 === 0 ? 'A' : 'B';
    const payload = buildWave1RolePayload_(job, role, i);
    const sentInfo = dispatchStageEmailV7_(job, preferredAcct, role, payload, now, { isNudge: false });
    job.w1Status[role].dispatched = true;
    job.w1Status[role].acct = sentInfo.acct;
    job.w1Status[role].slot = sentInfo.slot;
  }

  saveJob_(job);
  registerJobId_(jobId);
  return job;
}

// ============================================================================
// Step 2: Collect Incoming Results (Account A Drafts + Account B Inbox)
// ============================================================================

function collectAccountADraftResults_(now) {
  const drafts = GmailApp.getDrafts() || [];
  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    const msg = draft.getMessage();
    const subject = (msg.getSubject() || '').trim();
    const match = subject.match(RES_RE);
    if (!match) continue;

    const jobId = match[1].toUpperCase();
    if (jobId.indexOf('URL6-') === 0) continue; // Local PC v7 engine handles URL6- directly

    const stage = match[2].toUpperCase();
    const body = sanitizeText_(getMsgPlain_(msg));

    if (body.length < CONFIG.MIN_STAGE_BODY_CHARS) {
      logM_('Account A draft too short (' + body.length + ' chars) for ' + jobId + ':' + stage);
      continue;
    }

    if (ingestStageResultV7_(jobId, stage, 'A', body, now)) {
      draft.deleteDraft();
      archiveMasterRequestThread_(jobId, stage);
    }
  }
}

function collectAccountBInboxResults_(now) {
  const query = 'in:inbox is:unread (subject:"[UR][RES]" OR subject:"[UR-S")';
  const threads = GmailApp.search(query, 0, 25);
  if (!threads || threads.length === 0) return;

  const processedLabel = getOrCreateLabel_(CONFIG.LABEL_PROCESSED);

  for (let i = 0; i < threads.length; i++) {
    const thread = threads[i];
    const messages = thread.getMessages();
    const msg = messages[messages.length - 1];
    const sender = extractEmailAddress_(msg.getFrom());

    if (!isAllowedSender_(sender)) {
      logM_('SECURITY: Ignored unauthorized [UR][RES] email from ' + sender);
      continue;
    }

    const subject = (msg.getSubject() || '').trim();
    const match = subject.match(RES_RE);
    if (!match) continue;

    const jobId = match[1].toUpperCase();
    if (jobId.indexOf('URL6-') === 0) continue; // Local PC v7 engine handles URL6- directly

    const stage = match[2].toUpperCase();
    const body = sanitizeText_(getForwardedAnswer_(msg));

    if (body.length < CONFIG.MIN_STAGE_BODY_CHARS) {
      logM_('Account B reply too short (' + body.length + ' chars) for ' + jobId + ':' + stage);
      continue;
    }

    if (ingestStageResultV7_(jobId, stage, 'B', body, now)) {
      thread.markRead();
      if (processedLabel) thread.addLabel(processedLabel);
      thread.moveToArchive();
    }
  }
}

function pushTimeline_(job, entry) {
  job.timeline = job.timeline || [];
  job.timeline.push(entry);
  if (job.timeline.length > 60) job.timeline = job.timeline.slice(-60);
}

function pushWarning_(job, entry) {
  job.warnings = job.warnings || [];
  job.warnings.push(entry);
  if (job.warnings.length > 25) job.warnings = job.warnings.slice(-25);
}

// ============================================================================
// Flash-Lite Canary Gate + Ingest + Late-Arrival Quarantine
// ============================================================================

// A stage that reasons over what others found, or before anybody has searched.
function isThinkingStage_(job, stage) {
  return stage.indexOf('W1_THINK_') === 0 || (stage.indexOf('W2_') === 0 && job.approach !== 'facts');
}

function validateDraftCanaryV7_(stage, text, job) {
  if (!CONFIG.ENABLE_CANARY_GATE) return { ok: true };
  const skip = { SYNTH_JUDGE: 1, QA_PATCH_MERGE: 1 };
  if (skip[stage]) return { ok: true };

  const body = String(text || '');
  if (job && isThinkingStage_(job, stage)) {
    if (markedLines_(body, 'CANDIDATE').length < 2) return { ok: false, reason: 'CANDIDATE_LINES_LOW' };
    if (stage.indexOf('W1_THINK_') === 0 && !markedLines_(body, 'ASK').length) return { ok: false, reason: 'NO_ASK_LINES' };
    return { ok: true };
  }
  if (body.length < CONFIG.CANARY_MIN_CHARS) {
    return { ok: false, reason: 'LENGTH_BELOW_' + CONFIG.CANARY_MIN_CHARS + ' (' + body.length + ')' };
  }

  const quoteMatches = body.match(/QUOTE\s*:\s*"([^"]+)"/gi) || [];
  const validQuotes = new Set();
  for (let i = 0; i < quoteMatches.length; i++) {
    const inner = quoteMatches[i].replace(/^QUOTE\s*:\s*"/i, '').replace(/"$/, '').trim();
    if (inner.split(/\s+/).length >= 5) validQuotes.add(inner.toLowerCase());
  }
  if (validQuotes.size < CONFIG.CANARY_MIN_QUOTES) {
    return { ok: false, reason: 'VERBATIM_5WORD_QUOTES_LOW (' + validQuotes.size + '<' + CONFIG.CANARY_MIN_QUOTES + ')' };
  }

  const urls = new Set(
    (body.match(/https:\/\/[^\s|)>\]"',;`]+/gi) || []).map(function (u) { return u.replace(/[.,;:]+$/, ''); })
  );
  if (urls.size < CONFIG.CANARY_MIN_URLS) {
    return { ok: false, reason: 'UNIQUE_URLS_LOW (' + urls.size + '<' + CONFIG.CANARY_MIN_URLS + ')' };
  }
  return { ok: true };
}

function ingestStageResultV7_(jobId, stage, account, body, now) {
  const job = loadJob_(jobId);
  if (!job) {
    logM_('Received result for unknown job ' + jobId + ':' + stage);
    return false;
  }
  if (job.state === 'COMPLETED' || job.state === 'FAILED') {
    return true;
  }

  if (account === 'A') job.lastFinishedA = now;
  if (account === 'B') job.lastFinishedB = now;

  // Canary gate on Wave 1 / Wave 2 intermediate drafts (1x retry max)
  const canary = validateDraftCanaryV7_(stage, body, job);
  if (!canary.ok) {
    job.canaryAlertsCount = (job.canaryAlertsCount || 0) + 1;
    job.canaryRetried = job.canaryRetried || {};
    if (!job.canaryRetried[stage]) {
      job.canaryRetried[stage] = true;
      pushWarning_(job, '[CANARY_RETRY] ' + stage + ' 품질 미달(' + canary.reason + ') -> 1회 자동 재요청');
      pushTimeline_(job, '[' + formatKst_(now) + '] CANARY REJECT ' + stage + ' -> retrying');
      reDispatchCanaryStageV7_(job, account, stage, canary.reason, now);
      saveJob_(job);
      return true;
    }
    pushWarning_(job, '[CANARY_PASS_2ND] ' + stage + ' 재시도 후 미달(' + canary.reason + ') -> 교착 방지로 통과');
  }

  const folder = DriveApp.getFolderById(job.folderId);

  // Late-arrival quarantine if Wave 1 already moved on!
  if (stage.indexOf('W1_') === 0 && job.state !== 'WAVE1_DISCOVERY') {
    job.quarantinedLate = job.quarantinedLate || [];
    job.quarantinedLate.push(stage);
    saveTextFile_(folder, 'late_quarantine_' + stage.toLowerCase() + '.md', body);
    pushTimeline_(job, '[' + formatKst_(now) + '] Quarantined late Wave 1 straggler ' + stage + ' (state=' + job.state + ')');
    saveJob_(job);
    return true;
  }

  // Update code-managed memory for Wave 1 & Wave 2 results
  if (stage.indexOf('W1_') === 0 || stage.indexOf('W2_') === 0) {
    updateA2AUrlMemory_(job, body);
    updateStateGraph_(job, body);
    updateEvidenceLedger_(job, body, stage);
  }

  // Wave 1 ingestion
  if (job.state === 'WAVE1_DISCOVERY' && job.w1Status && job.w1Status[stage]) {
    const fid = saveTextFile_(folder, 'w1_' + stage.toLowerCase() + '.md', body);
    job.w1Status[stage].received = true;
    job.w1Status[stage].fileId = fid;
    const gotCount = countReceived_(job.w1Status);
    if (!job.w1QuorumReachedAt && gotCount >= (job.w1QuorumTarget || 3)) {
      job.w1QuorumReachedAt = now;
    }
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 1 ' + stage + ' arrived (' + gotCount + '/' + job.w1Roles.length + ', ' + body.length + ' chars)');
    saveJob_(job);
    return true;
  }

  // Wave 2 ingestion
  if (job.state === 'WAVE2_DUEL_AND_VERIFY' && job.w2Status && job.w2Status[stage]) {
    const fid = saveTextFile_(folder, 'w2_' + stage.toLowerCase() + '.md', body);
    job.w2Status[stage].received = true;
    job.w2Status[stage].fileId = fid;
    const gotCount = countReceived_(job.w2Status);
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 2 ' + stage + ' arrived (' + gotCount + '/2, ' + body.length + ' chars)');
    saveJob_(job);
    return true;
  }

  // Wave 3 synthesis ingestion
  if (job.state === 'WAVE3_JUDGE' && stage === 'SYNTH_JUDGE') {
    job.w3Received = true;
    job.files.w3Judge = saveTextFile_(folder, 'w3_synth_judge.md', body);
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 3 ' + stage + ' arrived (' + body.length + ' chars)');

    const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(body) : null;
    job.urlAudit = urlAudit;
    const gate = evaluateEightGateAudit_(job, body, urlAudit, { isWave35: false });
    job.qualityReport = gate;

    const gateClean = gate.passed && gate.score >= 8;
    // A clean report can still have lost what the thinkers found, so with thinkers QA always runs.
    if (gateClean && !collectClues_(job).length) {
      finalizeHumanJobV7_(job, body, '', now);
    } else {
      job.state = 'WAVE35_CLOSED_LOOP_QA';
      job.stageStartedAt = now;
      job.nudgeSentStage = '';
      if (!gateClean) pushWarning_(job, '[WAVE3.5_TRIGGER] 8-Gate 점수 ' + gate.score + '/8 (' + gate.failedReasons.join('; ') + ') -> Closed-Loop QA 패치 실행');
      const qaPayload = buildWave35QaPayload_(job, body, gate, urlAudit);
      dispatchStageEmailV7_(job, 'B', 'QA_PATCH_MERGE', qaPayload, now, { isNudge: false });
      job.w35Dispatched = true;
    }
    saveJob_(job);
    return true;
  }

  // Wave 3.5 closed-loop QA ingestion
  if (job.state === 'WAVE35_CLOSED_LOOP_QA' && stage === 'QA_PATCH_MERGE') {
    job.w35Received = true;
    job.files.w35Qa = saveTextFile_(folder, 'w35_qa_patch.md', body);
    const w3Body = readDriveFile_(job.files.w3Judge);
    const mergedBody = settleClues_(job, applyAntiShrinkAndErrataMerge_(w3Body, body));
    const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(mergedBody) : null;
    job.urlAudit = urlAudit;
    job.qualityReport = evaluateEightGateAudit_(job, mergedBody, urlAudit, { isWave35: true });
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 3.5 QA_PATCH_MERGE arrived -> 8-Gate=' + job.qualityReport.score + '/8');
    finalizeHumanJobV7_(job, mergedBody, '', now);
    saveJob_(job);
    return true;
  }

  logM_('Ignored unexpected/out-of-state stage ' + stage + ' for job ' + jobId + ' (state=' + job.state + ')');
  return true;
}

// ============================================================================
// Step 3: State Machine Progression & Markov Barrier Reflection
// ============================================================================

function countReceived_(statusMap) {
  let c = 0;
  const keys = Object.keys(statusMap || {});
  for (let i = 0; i < keys.length; i++) {
    if (statusMap[keys[i]].received) c++;
  }
  return c;
}

function advanceActiveJobs_(now) {
  const idx = loadJobIndex_();
  let activeCount = 0;

  for (let i = 0; i < idx.length; i++) {
    const job = loadJob_(idx[i]);
    if (!job || job.state === 'COMPLETED' || job.state === 'FAILED') continue;
    activeCount++;
    advanceSingleJobV7_(job, now);
  }
  return activeCount;
}

function advanceSingleJobV7_(job, now) {
  let changed = false;
  const elapsedMin = (now - (job.stageStartedAt || job.createdAt)) / 60000;

  if (job.state === 'WAVE1_DISCOVERY') {
    const total = job.w1Roles.length;
    const got = countReceived_(job.w1Status);
    const quorumGraceReady =
      job.w1QuorumReachedAt > 0 && (now - job.w1QuorumReachedAt) >= CONFIG.STRAGGLER_GRACE_MS;

    const partialTimeout = got > 0 && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN;

    if (got >= total || quorumGraceReady || partialTimeout) {
      if (got < total) {
        pushWarning_(job, (quorumGraceReady ? 'Wave 1 Quorum Grace(' : 'Wave 1 부분 타임아웃(') + got + '/' + total + ') 도달 -> 지각 슬롯 격리 후 다음 단계 진행');
      }
      if (job.w1Roles.every(function (role) { return THINK_ROLES.indexOf(role) !== -1; })) startLookWave_(job, now);
      else reflectWave1AndRoute_(job, now);
      changed = true;
    } else if (elapsedMin >= CONFIG.AUTO_NUDGE_MIN && job.nudgeSentStage !== 'WAVE1_DISCOVERY') {
      job.nudgeSentStage = 'WAVE1_DISCOVERY';
      for (let i = 0; i < job.w1Roles.length; i++) {
        const r = job.w1Roles[i];
        if (!job.w1Status[r].received) {
          dispatchStageEmailV7_(job, job.w1Status[r].acct || 'A', r, buildWave1RolePayload_(job, r, i), now, { isNudge: true });
        }
      }
      pushTimeline_(job, '[' + formatKst_(now) + '] Auto-nudge sent for missing Wave 1 roles');
      changed = true;
    } else if (got === 0 && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN) {
      failJob_(job, 'Wave 1 응답 타임아웃(' + CONFIG.STAGE_HARD_TIMEOUT_MIN + 'm)으로 중단되었습니다.', now);
      changed = true;
    }
  } else if (job.state === 'WAVE2_DUEL_AND_VERIFY') {
    const got = countReceived_(job.w2Status);
    if (got >= 2 || (got >= 1 && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN)) {
      if (got < 2) pushWarning_(job, 'Wave 2 부분 타임아웃(' + got + '/2) -> Wave 3 진행');
      transitionToWave3_(job, now);
      changed = true;
    } else if (elapsedMin >= CONFIG.AUTO_NUDGE_MIN && job.nudgeSentStage !== 'WAVE2_DUEL_AND_VERIFY') {
      job.nudgeSentStage = 'WAVE2_DUEL_AND_VERIFY';
      if (!job.w2Status.W2_PRIMARY_CRITIC.received) {
        dispatchStageEmailV7_(job, 'A', 'W2_PRIMARY_CRITIC', buildWave2Payload_(job, 'W2_PRIMARY_CRITIC'), now, { isNudge: true });
      }
      if (!job.w2Status.W2_PLANB_VERIFIER.received) {
        dispatchStageEmailV7_(job, 'B', 'W2_PLANB_VERIFIER', buildWave2Payload_(job, 'W2_PLANB_VERIFIER'), now, { isNudge: true });
      }
      pushTimeline_(job, '[' + formatKst_(now) + '] Auto-nudge sent for Wave 2 duel');
      changed = true;
    } else if (got === 0 && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN) {
      pushWarning_(job, 'Wave 2 전체 타임아웃 -> Wave 1 원장으로 Wave 3 직행');
      transitionToWave3_(job, now);
      changed = true;
    }
  } else if (job.state === 'WAVE3_JUDGE') {
    if (elapsedMin >= CONFIG.AUTO_NUDGE_MIN && job.nudgeSentStage !== 'WAVE3_JUDGE') {
      job.nudgeSentStage = 'WAVE3_JUDGE';
      dispatchStageEmailV7_(job, 'A', 'SYNTH_JUDGE', buildWave3JudgePayload_(job), now, { isNudge: true });
      pushTimeline_(job, '[' + formatKst_(now) + '] Auto-nudge sent for Wave 3 SYNTH_JUDGE');
      changed = true;
    } else if (elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN) {
      failJob_(job, 'Wave 3 Synthesis Judge 응답 타임아웃으로 중단되었습니다.', now);
      changed = true;
    }
  } else if (job.state === 'WAVE35_CLOSED_LOOP_QA') {
    if (elapsedMin >= CONFIG.AUTO_NUDGE_MIN && job.nudgeSentStage !== 'WAVE35_CLOSED_LOOP_QA' && job.files.w3Judge) {
      job.nudgeSentStage = 'WAVE35_CLOSED_LOOP_QA';
      const w3Body = readDriveFile_(job.files.w3Judge);
      dispatchStageEmailV7_(job, 'B', 'QA_PATCH_MERGE', buildWave35QaPayload_(job, w3Body, job.qualityReport, job.urlAudit), now, { isNudge: true });
      changed = true;
    } else if (elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN && job.files.w3Judge) {
      pushWarning_(job, 'Wave 3.5 QA 타임아웃 -> Wave 3 보고서로 최종 마감');
      finalizeHumanJobV7_(job, readDriveFile_(job.files.w3Judge), '', now);
      changed = true;
    }
  }

  if (changed) saveJob_(job);
}

// The thinkers are done: the same wave goes on with workers who look up what the thinkers asked.
function startLookWave_(job, now) {
  const status = {};
  job.w1Roles.forEach(function (role) { if (job.w1Status[role].received) status[role] = job.w1Status[role]; });
  const thinkers = Object.keys(status).length;
  LOOK_ROLES.forEach(function (role) { status[role] = { dispatched: true, received: false, fileId: '', acct: '', slot: -1 }; });
  job.w1Status = status;
  job.w1Roles = Object.keys(status);
  job.w1QuorumTarget = thinkers + 3;
  job.w1QuorumReachedAt = 0;
  job.stageStartedAt = now;
  job.nudgeSentStage = '';
  LOOK_ROLES.forEach(function (role, i) {
    const sent = dispatchStageEmailV7_(job, i % 2 === 0 ? 'A' : 'B', role, buildWave1RolePayload_(job, role, i), now, { isNudge: false });
    status[role].acct = sent.acct;
    status[role].slot = sent.slot;
  });
  pushTimeline_(job, '[' + formatKst_(now) + '] Thinkers done (' + thinkers + '/' + THINK_ROLES.length + ') -> looking up ' + collectQuestions_(job).list.length + ' questions');
}

function reflectWave1AndRoute_(job, now) {
  annotateLedger_(job);
  const combinedTexts = [];
  for (let i = 0; i < job.w1Roles.length; i++) {
    const r = job.w1Roles[i];
    if (job.w1Status[r] && job.w1Status[r].fileId) {
      combinedTexts.push(readDriveFile_(job.w1Status[r].fileId));
    }
  }
  const mergedW1 = combinedTexts.join('\n\n');

  // Parallel URL audit on Wave 1 outputs before Markov transition so 404s are flagged early
  const w1UrlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(mergedW1) : null;

  // Aspect coverage check
  const uncovered = findUncoveredAspects_(job.requiredAspects || [], mergedW1);

  // Extract active disputes / unresolved walls
  const disputes = [];
  const disputeLines = mergedW1.match(/^(?:DISPUTE|CONFLICT|WALL|UNKNOWN_UNKNOWN)\s*:\s*(.+)$/gim) || [];
  for (let i = 0; i < Math.min(8, disputeLines.length); i++) {
    disputes.push(disputeLines[i].trim());
  }
  if (w1UrlAudit && w1UrlAudit.dead && w1UrlAudit.dead.length > 0) {
    disputes.push('DEAD_404_IN_W1: ' + w1UrlAudit.dead.map(function (d) { return d.url; }).join(', '));
  }

  const totalAspects = (job.requiredAspects || []).length;
  const coveredCount = Math.max(0, totalAspects - uncovered.length);
  const coverageRatio = totalAspects > 0 ? coveredCount / totalAspects : 1.0;

  const reflectionObj = {
    coverage_ratio: Math.round(coverageRatio * 100) + '%',
    uncovered_aspects: uncovered,
    active_disputes: disputes,
    priority_followup_gaps: markedLines_(mergedW1, 'FOLLOW_UP_QUERY').slice(0, 14),
    source_confidence_summary: w1UrlAudit
      ? 'W1 live=' + w1UrlAudit.ok + ', restricted=' + w1UrlAudit.restricted + ', dead404=' + w1UrlAudit.dead.length
      : 'URL check disabled',
  };
  writeDriveContentIfChanged_(job.files.reflection, JSON.stringify(reflectionObj, null, 2));

  job.state = 'WAVE2_DUEL_AND_VERIFY';
  job.stageStartedAt = now;
  job.nudgeSentStage = '';
  dispatchStageEmailV7_(job, 'A', 'W2_PRIMARY_CRITIC', buildWave2Payload_(job, 'W2_PRIMARY_CRITIC'), now, { isNudge: false });
  job.w2Status.W2_PRIMARY_CRITIC.dispatched = true;
  dispatchStageEmailV7_(job, 'B', 'W2_PLANB_VERIFIER', buildWave2Payload_(job, 'W2_PLANB_VERIFIER'), now, { isNudge: false });
  job.w2Status.W2_PLANB_VERIFIER.dispatched = true;
  pushTimeline_(job, '[' + formatKst_(now) + '] Markov Reflection -> Wave 2 Adversarial Duel & SPOF Verification');
}

function transitionToWave3_(job, now) {
  annotateLedger_(job);
  job.state = 'WAVE3_JUDGE';
  job.stageStartedAt = now;
  job.nudgeSentStage = '';
  dispatchStageEmailV7_(job, 'A', 'SYNTH_JUDGE', buildWave3JudgePayload_(job), now, { isNudge: false });
  job.w3Dispatched = true;
  pushTimeline_(job, '[' + formatKst_(now) + '] Dispatched Wave 3 SYNTH_JUDGE');
}

// ============================================================================
// Prompt Builders (9 Verified Benchmark Techniques)
// ============================================================================

function buildWave1RolePayload_(job, role, idx) {
  const brief = readDriveFile_(job.files.brief);
  const personas = job.personas || [];
  const p = personas.length ? personas[idx % personas.length] : { id: 'GENERAL', name: 'Lead Researcher', lens: 'Primary evidence' };

  const angles = APPROACH_ROLES[job.approach];
  if (angles) {
    const key = role.split('_').pop();
    let mandate;
    if (role.indexOf('W1_THINK_') === 0) {
      mandate =
        '- Think it through in one region of the possible answers (' + key + '). Three others have the other regions: CORE the thing itself and the usual answers, BEFORE what comes in and who set the limits, AROUND surroundings, time and uncounted means, FRAME the question itself. What lies in their region is wasted here.\n' +
        '- ' + angles[key] + '\n' +
        '- Do NOT search or open any page. Never invent a source, quote or number; mark knowledge without a source [FROM MEMORY].\n' +
        '- Write a first answer, try to refute it against every REQ row, then correct it.\n' +
        '- First `## LIST`: at least 15 different possibilities from your region, one short line each, with the chance you give it. When the easy ones run out, go on: at least half of them below 10%. Two that the same check or the same remedy would settle count as one.\n' +
        '- Then hold each against the REQ rows; for a cause also ask what else should have been noticed and is not mentioned. Strike out what a row contradicts, never what is merely unusual, and work out the 4 that explain or achieve most.\n' +
        '- Output, best first, >=4 `CANDIDATE:` lines, each with the reasoning behind it above or below the line, then what is left of your list on one line: `ALSO: <possibility>; <possibility>; ...`.\n' +
        '- Then the 3-6 facts that would separate your top candidates and that a search can answer, one per line, exactly: `ASK: <one precise question> | SPLITS: <if so -> which candidate, if not -> which candidate>`.\n' +
        '- Then what only the user can see, measure or decide, one per line: `ASK_USER: <question or check they can do with the means in the REQ rows> | SPLITS: <each result -> which candidate>`.\n\n';
    } else {
      mandate =
        '- Look up the facts that decide between the candidates.\n' +
        '- `## YOUR QUESTIONS` come first. Answer each on ONE line, exactly: `ANSWER: Q<n> | <the answer, or NOT FOUND after trying other sites and other words> | MOVES: <which candidate goes up, down or out, and why> | <[E#] ids>`.\n' +
        '- Report what speaks against the leading candidate as readily as what supports it. A source about a different case, model, place or year says so in the answer.\n' +
        '- Search first in the language and market the problem comes from, for the services people use there; what holds elsewhere only fills what is left.\n' +
        '- A `FOLLOW_UP_QUERY:` that could still change the order is one you run yourself before you finish, not one you leave behind.\n' +
        '- Then your standing job: ' + angles[key] + '\n' +
        '- A candidate that nobody has listed yet gets its own `CANDIDATE:` line.\n' +
        '- Ledger rows for what you read: `[E#] | Claim | QUOTE:"5+ words" | https://...` (>= 3).\n\n' +
        questionsBlock_(job, role) + candidatesBlock_(job);
    }
    return '## CLOUD V7: ' + role + '\n' + mandate + boundText_(brief, 14000);
  }

  const instructionsMap = (job.domain === 'general' ? {
    W1_BONE_SPEC:
      'Focus ONLY on the bodies that set the rule: laws, official notices, terms, registries and price lists, with the date each took effect. Reject stale blog posts.',
    W1_FLESH_ISSUES:
      'Focus ONLY on real cases: refusals, complaints, hidden conditions, discontinued or changed terms, and outcomes that contradict the official description.',
    W1_PLANB_SPOF:
      'Question the assumed means (Inherited vs Real Limits) and find an independent alternative that shares ZERO failure points with the primary choice.',
    W1_CONTRADICTION:
      'Hunt contradictions, uncovered aspects, and the cheapest check a person can do in 5 minutes to prove a claim wrong. Apply Reject-First verification to every claim.',
    W1_SECURITY_POLICY:
      'Audit eligibility, legal duties, privacy, contract and cancellation terms, penalties, and what cannot be undone.',
    W1_COST_LATENCY:
      'Quantify total cost, fees, deadlines and processing time, and compare alternatives using primary price pages and official statistics.',
  } : {
    W1_BONE_SPEC:
      'Focus ONLY on official primary specs, API/SDK contracts, hard quotas, platform boundaries, and exact version requirements. Reject stale blog posts; prefer primary vendor docs.',
    W1_FLESH_ISSUES:
      'Focus ONLY on real-world failures, GitHub issues, breaking deprecations, silent quota/model downgrades, and production traps that contradict happy-path docs.',
    W1_PLANB_SPOF:
      'Deconstruct XY assumptions (Inherited vs Real Limits) and design an independent Zero-Shared-SPOF Plan B sharing ZERO failure points with the primary stack.',
    W1_CONTRADICTION:
      'Hunt contradictions, uncovered edge aspects, 5-minute cheapest kill-tests, and falsifiable evidence. Apply Reject-First verification to every claim.',
    W1_SECURITY_POLICY:
      'Audit OAuth scopes, credential boundaries, platform ToS cliffs, spam/abuse guardrails, and blast-radius isolation.',
    W1_COST_LATENCY:
      'Quantify exact latency (TTFT, e2e), token/dollar cost formulas, and benchmark alternatives using primary pricing pages.',
  });

  return (
    '## CLOUD V7 WAVE 1: ' + role + ' (BLIND HYPER-PARALLEL WORKER)\n' +
    '- Assigned STORM Persona: `' + p.name + '` (`' + p.id + '`)\n' +
    '- Orthogonality Lens: ' + p.lens + '\n' +
    '- Role Mandate: ' + (instructionsMap[role] || instructionsMap.W1_BONE_SPEC) + '\n' +
    '- Beast Mode & Reject-First Rule: Do NOT trust memory or surface summaries; verify exact quotes (`QUOTE:"..."` >= 5 words) + live `https://` URLs.\n' +
    '- Minimum Output: >= 2,000 chars, >= 3 `CANDIDATE:` lines found independently, `LOCK:`, `KILL:`, `WALL:`, `DISPUTE:`, and ledger rows `[E#] | Claim | QUOTE:"..." | https://...`.\n\n' +
    boundText_(brief, 9000)
  );
}

function buildWave2Payload_(job, role) {
  const reflectionRaw = readDriveFile_(job.files.reflection);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 60);
  const stateBlock = buildStateGraphBlock_(job);
  const urlBlock = buildDoNotRevisitBlock_(job);

  const reasoning = job.approach !== 'facts';
  const mandate =
    reasoning && role === 'W2_PLANB_VERIFIER'
      ? 'Second opinion. Pick the candidate that the collected facts favour most and assume it is WRONG or fails. Look up first the `priority_followup_gaps` that could change the order. Then make the strongest case against it: the REQ row or `ANSWERS` line it handles worst, the step where its reasoning leaps, and the step that relies on a means whose own conditions this case may not meet. ' +
        (job.approach === 'cause'
          ? 'Then build the best explanation that does not use it, including two causes together. Which observation would then look different, and has anyone checked that?'
          : 'Then build the best complete route that shares no failure point with it, and the sign and moment at which to switch.')
      : reasoning
      ? 'Your job is to decide. Look up first what is still `UNANSWERED` and could change the order. Join two of `CANDIDATES_SO_FAR` only when the same check and the same remedy would settle both, and keep the most specific version of who or what, where and when: that detail decides the check and the remedy. Add what the `ANSWERS` point to but nobody worked out, also from the `ALSO` lines and also two together. Hold each against EVERY REQ row and every line of `ANSWERS`, and re-issue them as `CANDIDATE:` lines, best first. A row that all of them fit says nothing about the order; the rows and answers on which they differ decide it. Where a row stays 모름 or does not fit, say what would have to be true for it to fit, also together with another candidate, and which check shows it; one row that nothing explains can outweigh ten that fit. ' +
        'What nobody can answer stays open: say what the ranking becomes under each possible answer, and never settle it by assumption. ' +
        (job.approach === 'cause'
          ? 'Work out the chain from the leading cause to every observation, mark its weakest link, and order the checks: for each result, what is left and what to do next. If a REQ row blocks the usual remedy, name at least 3 other ways to the same effect, also with what the user already has elsewhere.'
          : 'If nothing satisfies every row, take the one that breaks least, repair it, and say which single limit, relaxed by how much, would open a better one.')
      : role === 'W2_PRIMARY_CRITIC'
      ? 'Attack the strongest primary approach synthesized from Wave 1, close EVERY `uncovered_aspects` gap, resolve `active_disputes` with new primary URLs, and explicitly forbid reviving anything in `KILLED_GRAVEYARD`.'
      : 'Verify an independent Zero-Shared-SPOF Plan B (`SPOF_DISJOINT_PROOF`), design the 5-minute Cheapest Kill-Test, and independently cross-check questionable Wave 1 citations.';

  return (
    '## CLOUD V7 WAVE 2: ' + role + ' (MARKOV BARRIER DUEL & GAP CLOSURE)\n' +
    '- Mandate: ' + mandate + '\n' +
    (reasoning
      ? '- Judged on the reasoning: no reading quota. Look up only a fact that could change the order of the candidates, at most 10.\n\n'
      : '- NEVER re-crawl `ALREADY_VISITED_URLS` unless resolving an active contradiction.\n\n') +
    '## MARKOV REFLECTION STATE (COMPACTED W1 HANDOFF)\n```json\n' + reflectionRaw + '\n```\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    candidatesBlock_(job) + answersBlock_(job) +
    '## PROBLEM BRIEF\n' + boundText_(readDriveFile_(job.files.brief), 14000) + '\n\n' +
    (reasoning
      ? '## WORKER REPORTS\n' + workerReports_(job, 3800, 3800).cut.join('\n\n') + '\n\n## REQUIRED OUTPUT\n1. `CANDIDATE:` lines, best first\n2. The reasoning, step by step, with its weakest link\n3. Ledger rows only for pages you opened yourself\n'
      : '## REQUIRED OUTPUT\n1. Gap & Dispute Resolution (`LOCK:`, `KILL:`, `DISPUTE:`)\n2. Verbatim Evidence (`[E#] | Claim | QUOTE:"..." | https://...`)\n3. Actionable Architecture Delta\n')
  );
}

function buildWave3JudgePayload_(job) {
  const brief = readDriveFile_(job.files.brief);
  const reflectionRaw = readDriveFile_(job.files.reflection);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 75);

  const reports = workerReports_(job, 3200, 3500);
  // The reasoners' reports come first, so that a length cut falls on the scouts.
  const artifactSnippets = reports.cut.slice().reverse();
  const facts = statusFacts_(reports.full, 5000);
  const factsBlock = candidatesBlock_(job) + answersBlock_(job) + (facts.length ? '## STATUS_AND_VERSION_FACTS\n' + facts.join('\n') + '\n\n' : '');

  return (
    '## CLOUD V7 WAVE 3: SYNTH_JUDGE (CLEAN PLAYBOOK SYNTHESIS)\n' +
    '- Write a complete Korean ' + (job.domain === 'general' ? 'decision and action report' : 'executive engineering playbook') + ' (>= ' + CONFIG.MIN_FINAL_CHARS + ' chars) covering ALL Required Aspects.\n' +
    '- Mandatory Top Section `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)` summarizing key traps & unverified risks.\n' +
    '- Required Sections:\n' +
    '  - `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)`\n' +
    '  - `## 1. 최종 권장 해법 (Primary Solution)` with numbered `Step 1..N` actionable ' + (job.domain === 'general' ? 'steps' : 'commands/steps') + '\n' +
    '  - `## 2. 돌파 및 기각 이력 (Breakthrough & Killed Graveyard)`\n' +
    '  - `## 3. 독립 차선책 플랜 B (Zero-Shared-SPOF Plan B)`\n' +
    '  - `## 4. 검증 근거 및 출처 원장 (Verified Sources & Ledger)` with `>= ' + CONFIG.MIN_FINAL_URLS + '` live `https://` URLs, one line per source: `[E#] | QUOTE:"..." | https://...` (>= 5 quotes copied verbatim; each is checked against its page)\n' +
    '- CURRENT STATE RULE: For every law, programme, deadline, price, product or bug you rely on, state whether it is current today and since or until when. `PAGE_STATE` in the ledger is what the page itself declares and overrides the note beside it. Values after `NOT_ON_CITED_PAGE` are unconfirmed: verify them or tag them `[추정/미확인]`.\n' +
    '- DECISION RULE: ALWAYS commit to one best answer and one runner-up, even when nothing satisfies every REQ row: take the one that breaks least, say which rows it breaks and what that costs, and which limit relaxed by how much would open a better one. A conclusion is only as certain as its weakest necessary step; put the unknown that could overturn it in the opening summary.\n' +
    (job.approach === 'facts' ? '' : '- DECIDE FROM THE ARGUMENTS: Where two reasoners argue for and against the leader, take the stronger argument point by point instead of averaging them, and say where the case against it changed the result. Every `UNANSWERED` question and `ONLY_THE_USER_CAN_ANSWER` line that could overturn the conclusion goes into the opening summary and the check list.\n') +
    '- Section 1 starts with a decision table (rows = every REQ id, columns = the top 2-4 candidates, cells = 맞음/어긋남/모름 + reason), then ' +
    (job.approach === 'cause' ? 'the ranking as rough shares that add up to 100%, the check order that separates the causes with the means the user has (each result -> `남는 후보`, `빠지는 후보`, next action; `확정` only once the fix made the symptom go away; a threshold without `[E#]` or calculation is marked `(어림)`), and interim measures until then' : 'the cheapest checks that could change the conclusion (each result -> next action)') + ', then the steps. A step that can do irreversible harm to people, equipment, money or rights starts with the risk, who may do it and when to stop.\n' +
    '- STRICT RULE: NEVER revive items in `KILLED_GRAVEYARD` as primary recommendations.\n' +
    '- End with `AUDIT_COUNTS: claims=N, verified_urls=N, killed_respected=N` and `AUDIT_SUMMARY: ...`.\n\n' +
    '## MARKOV REFLECTION\n' + reflectionRaw + '\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    factsBlock +
    '## PROBLEM BRIEF\n' + boundText_(brief, 14000) +
    '\n\n## COLLECTED WORKER REPORTS\n' + boundText_(artifactSnippets.join('\n\n'), 30000)
  );
}

function buildWave35QaPayload_(job, wave3Body, gate, urlAudit) {
  const deadList = urlAudit && urlAudit.dead && urlAudit.dead.length
    ? urlAudit.dead.map(function (d) { return '- [' + d.code + '] ' + d.url; }).join('\n')
    : '- None';
  const claims = stateClaims_(wave3Body, job, 8);
  const clues = collectClues_(job);
  return (
    '## CLOUD V7 WAVE 3.5: QA_PATCH_MERGE (CONDITIONAL CLOSED-LOOP FIX)\n' +
    '- Wave 3 scored ' + (gate ? gate.score : 0) + '/8 on the automated 8-Gate Audit.\n' +
    '- Failed Gates: ' + (gate && gate.failedReasons ? gate.failedReasons.join(' | ') : 'UNKNOWN') + '\n' +
    '- Dead 404 URLs to remove/replace:\n' + deadList + '\n' +
    '- Current-state claims: reopen these sources first and correct any state the page does not support (`PAGE_STATE` was read from the page by the program):\n' + (claims.join('\n') || '- None') + '\n' +
    '- Check the logic of every check, even where the citation is right: no `확정` from a check alone, and every candidate that can give a result is listed as `남는 후보` there; how a healthy part looks in that very state (e.g. power off) must agree with the mechanism the report cites; numbers without source, calculation or `(어림)`; steps with irreversible harm that lack the risk and the stop condition or are called safe.\n' +
    '- ANTI-SHRINK RULE: Output the COMPLETE corrected Korean playbook (>= 95% length of Wave 3, keeping all valid sections and code blocks), update `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)`, fill missing Required Aspects, fix any dead 404 URLs, and remove any leaked killed items.\n\n' +
    (clues.length
      ? '- LOST CLUES: hold the draft against every K-number in `CLUES_FROM_THINKERS`. Look not for the name of the candidate but for its own who, what, when and under which condition; where that was wiped out by merging it into a similar candidate, it is lost. If it would change a check, a remedy or the order, add it to that check, cause or step: what to count or ask, and how the remedy changes with the result. After the last section write `## 단서 대조` with one line for EVERY number: `K<n>: KEPT | "<the sentence of the report that says it, copied>"`, `K<n>: ADDED | "<the sentence you added, copied>"` or `K<n>: DROPPED | <the REQ row or fact against it, or why it would change nothing>`.\n\n' +
        '## CLUES_FROM_THINKERS\n- ' + clues.join('\n- ') + '\n\n'
      : '') +
    '## WAVE 3 DRAFT TO PATCH\n' + boundText_(wave3Body, 60000)
  );
}

// ============================================================================
// 8-Gate Audit, Fixed Aspect/Package/Killed Linters & 0.95x Anti-Shrink
// ============================================================================

function findUncoveredAspects_(aspects, text) {
  const ids = new Set();
  for (const m of String(text || '').matchAll(/REQ\s?(\d+)(?:\s*(?:~|–|-)\s*(?:REQ\s?)?(\d+))?/g)) {
    for (let n = Number(m[1]); n <= Math.min(99, Number(m[2] || m[1])); n++) ids.add(n);
  }
  // The report names rows by id; one without ids is matched by words.
  if (ids.size) return aspects.filter(function (_a, k) { return !ids.has(k + 1); });
  const body = String(text || '').toLowerCase();
  const uncovered = [];
  for (let i = 0; i < aspects.length; i++) {
    const kws = extractAspectKeywords_(aspects[i]);
    if (kws.length === 0) continue;
    let hits = 0;
    for (let j = 0; j < kws.length; j++) {
      if (body.indexOf(kws[j]) !== -1) hits++;
    }
    const threshold = kws.length <= 2 ? 1 : Math.ceil(kws.length * 0.4);
    if (hits < threshold) uncovered.push(aspects[i]);
  }
  return uncovered;
}

function splitKillEntry_(entry) {
  const s = String(entry || '').trim();
  const sep = s.match(/^(.*?)(?:\s*\(|\s+—\s+|\s+--\s+|:\s+)/);
  return (sep ? sep[1] : s).trim();
}

function detectKilledLeaks_(job, text) {
  if (!job.files || !job.files.stateGraph) return [];
  let g = null;
  try {
    g = JSON.parse(readDriveFile_(job.files.stateGraph) || '{}');
  } catch (e) {
    return [];
  }
  if (!Array.isArray(g.killedGraveyard) || g.killedGraveyard.length === 0) return [];

  // Only inspect primary recommendation section to allow mentioning killed items inside section 2 (Killed Graveyard)!
  const primarySection = extractMarkdownSection_(text, /^##\s*.*(?:최종\s*권장\s*해법|Primary Solution)/im) || '';
  if (!primarySection) return [];

  const leaks = [];
  for (let i = 0; i < g.killedGraveyard.length; i++) {
    const term = splitKillEntry_(g.killedGraveyard[i]);
    if (!term || term.length < 4) continue;
    const lower = term.toLowerCase();
    if (KILLED_STOPWORDS.has(lower)) continue;
    if (primarySection.toLowerCase().indexOf(lower) !== -1) {
      leaks.push(term);
    }
  }
  return leaks.slice(0, 6);
}

function evaluateEightGateAudit_(job, text, urlAudit, opts) {
  const clean = String(text || '').trim();
  const minChars = CONFIG.MIN_FINAL_CHARS;
  const minUrls = CONFIG.MIN_FINAL_URLS;

  const checks = [];
  const failedReasons = [];

  // Gate 1: Min Length
  const okLen = clean.length >= minChars;
  checks.push({ name: 'min_chars', ok: okLen });
  if (!okLen) failedReasons.push('분량 부족(' + clean.length + ' < ' + minChars + ')');

  // Gate 2: Mandatory Sections
  const hasSol = /##\s*.*(?:최종\s*권장\s*해법|결론|실행\s*해법|Primary|FINAL_WINNER_SPEC)/i.test(clean);
  const hasTrace = /##\s*.*(?:돌파|기각|KILLED|Breakthrough)/i.test(clean);
  const hasPlanB = /##\s*.*(?:플랜\s*B|차선책|대안|PLAN_B)/i.test(clean);
  const hasEv = /##\s*.*(?:검증\s*근거|출처|Sources|VERIFIED_URLS)/i.test(clean);
  const okSec = hasSol && hasTrace && hasPlanB && hasEv;
  checks.push({ name: 'mandatory_sections', ok: okSec });
  if (!okSec) failedReasons.push('필수 섹션 누락');

  // Gate 3: Actionable Steps
  const okSteps = /(?:Step\s*1|1단계|\n1\.\s)/i.test(clean);
  checks.push({ name: 'actionable_steps', ok: okSteps });
  if (!okSteps) failedReasons.push('실행 단계(Step 1~N) 부재');

  // Gate 4: Live URLs + Zero Dead 404
  const uniqueUrls = extractUrls_(clean).length;
  const deadCount = urlAudit && urlAudit.dead ? urlAudit.dead.length : 0;
  const liveUrls = Math.max(0, uniqueUrls - deadCount);
  const okUrls = liveUrls >= minUrls && deadCount === 0;
  checks.push({ name: 'live_urls', ok: okUrls });
  if (!okUrls) failedReasons.push('유효 URL 부족/404 감지(live=' + liveUrls + ', dead=' + deadCount + ')');

  // Gate 5: Required Aspect Completeness
  const uncovered = findUncoveredAspects_(job.requiredAspects || [], clean);
  const okAspects = uncovered.length === 0;
  checks.push({ name: 'aspect_completeness', ok: okAspects });
  if (!okAspects) failedReasons.push('누락 요구사항 ' + uncovered.length + '건');

  // Gate 6: Citation Grounding (quotes found on their pages, no state the source page contradicts)
  const quotes = verifyQuotes_(clean);
  const conflicts = stateConflicts_(clean, job);
  const okGrounding = quotes.ok && conflicts.length === 0;
  checks.push({ name: 'citation_grounding', ok: okGrounding });
  if (!okGrounding) {
    failedReasons.push('인용 원문 대조(확인 ' + quotes.confirmed + ', 불일치 ' + quotes.notFound + ', 열람 불가 ' + quotes.unreadable + ')' +
      conflicts.slice(0, 5).map(function (c) { return ' / [' + c.ref + '] 본문 "' + c.claim + '" ↔ 출처 페이지 ' + c.state; }).join(''));
  }

  // Gate 7: Killed Graveyard Leak Guard
  const leaks = detectKilledLeaks_(job, clean);
  const okNoLeak = leaks.length === 0;
  checks.push({ name: 'killed_leak_guard', ok: okNoLeak });
  if (!okNoLeak) failedReasons.push('기각 항목 재등장(' + leaks.join(', ') + ')');

  // Gate 8: Audit Metadata & Top Errata
  const hasTopErrata = /##\s*0\.\s*/.test(clean);
  const hasAudit = /AUDIT_COUNTS\s*:/i.test(clean) && /AUDIT_SUMMARY\s*:/i.test(clean);
  const okMeta = hasAudit && hasTopErrata;
  checks.push({ name: 'audit_receipt_and_errata', ok: okMeta });
  if (!okMeta) failedReasons.push('Top Errata(## 0) 또는 AUDIT 영수증 누락');

  const score = checks.filter(function (c) { return c.ok; }).length;
  const passed = okLen && okSec && okSteps && liveUrls >= minUrls && okAspects && okNoLeak;

  return {
    passed: passed,
    score: score,
    maxScore: 8,
    failedReasons: failedReasons,
    uncoveredAspects: uncovered,
    urlCount: uniqueUrls,
    deadUrlCount: deadCount,
    charCount: clean.length,
    isWave35: Boolean(opts && opts.isWave35),
  };
}

function applyAntiShrinkAndErrataMerge_(w3Body, w35Body) {
  const base = String(w3Body || '').trim();
  const patched = String(w35Body || '').trim();
  if (!base) return patched;
  if (patched.length >= Math.round(base.length * 0.95)) return patched;

  // Anti-shrink fallback: preserve Wave 3 fullness and prepend Wave 3.5's ## 0. Top Errata!
  const errataW35 = extractMarkdownSection_(patched, /^##\s*0\.\s*[^\n]*$/im);
  if (!errataW35) return base;
  return '## 0. 핵심 정정 및 전제 주의사항 (Top Errata · QA Patched)\n\n' + errataW35 + '\n\n---\n\n' + base;
}

// ============================================================================
// Evidence checks against the cited pages (same rules as scripts/ur_verify.py)
// ============================================================================

const TECH_RE = /(?<![A-Za-z0-9])(?:api|sdk|cli|python|node|nodejs|node\.js|next\.js|react|typescript|javascript|java|kotlin|rust|golang|luau|roblox|apps\s*script|gmailapp|imap|smtp|sql|sqlite|postgres|postgresql|mysql|redis|supabase|firebase|docker|kubernetes|git|github|linux|ubuntu|macos|windows\s*1[01]|wsl2?|powershell|bash|chrome|mv3|browser\s+extension|asyncio|fastmcp|mcp|fastapi|uvicorn|django|flask|llm|onnx|cuda|regex|oauth|http|webhook|localhost|tailscale|cloudflare|nginx|vpn|aws|bug|debug|error|exception|stack\s*trace)(?![A-Za-z0-9])|소스\s*코드|코드베이스|코딩|(?<![가-힣])코드|아키텍처|프로토콜|버그|디버깅|로컬\s*(?:서버|폴더|파일|환경)|캐시(?!백)|동시성|파서|스크립트|빌드|서버|쿼터|파이썬|자바스크립트|윈도우|리눅스|매크로|프로그래밍|소프트웨어|데이터베이스|깃허브|도커|확장\s*프로그램/gi;
const GENERAL_RE = /시장|고객|유저|커뮤니티|사이트|레퍼런스|쇼핑|예약|정책|노무|세무|채용|이직|자소서|면접|마케팅|수익화|트래픽|리텐션|가격정책|사업|일상|병원|부동산|여행|맛집|비교표|업체|브랜드|제약|바이오/gi;
const STATUS_RE = /\b(?:fixed(?= (?:in|by|on)\b)|fix (?:deployed|released|merged)|patched|resolved|closed|no longer|deprecated|superseded|unpatched|unfixed|no fix|not fixed|ended|expired|repealed|abolished|discontinued|suspended|withdrawn|amended|replaced by|in force|takes effect|took effect|effective (?:from|as of|on))\b|\bFIXED\b|\bOPEN\b|수정됨|수정 완료|해결됨|패치됨|미패치|미해결|폐지|개정|시행|단종|마감|만료|철회|유예|(?:신규 가입|판매|접수|모집|지원|서비스) ?(?:중단|종료)|종료(?:됨|되)|인상|인하/g;
const PAGE_STATE_RE = /(?:"(?:state|stateReason|availability|eventStatus)"\s*:\s*"|itemprop="(?:availability|eventStatus)"\s+(?:href|content)=")(?:https?:\\?\/\\?\/schema\.org\\?\/)?(OPEN|CLOSED|MERGED|NOT_PLANNED|InStock|OutOfStock|SoldOut|Discontinued|EventScheduled|EventCancelled|EventPostponed|EventRescheduled)"/g;
const OPPOSED_STATES = [
  [['OPEN'], ['CLOSED', 'MERGED', 'NOT_PLANNED']],
  [['InStock'], ['OutOfStock', 'SoldOut', 'Discontinued']],
  [['EventScheduled'], ['EventCancelled', 'EventPostponed']],
];
const STATE_CONFLICTS = [
  [['OPEN'], /\bFIXED\b|(?<!not )(?<!un)\b(?:fixed (?:in|by|on)|patched|resolved)\b|수정 완료|수정됨|해결됨|해결 완료|패치됨|패치 완료/g],
  [['OutOfStock', 'SoldOut', 'Discontinued'], /\bin stock\b|판매 ?중|구매 가능|재고 있/g],
  [['InStock'], /\bdiscontinued\b|\bsold out\b|단종|품절|판매 ?(?:중단|종료)/g],
  [['EventCancelled', 'EventPostponed'], /개최 예정|예정대로|정상 개최/g],
];
const UNRESOLVED_RE = /미해결|미수정|미패치|아직|않|아님|아니|\bOPEN\b|\b(?:not|un)[ -]?(?:fixed|patched|resolved)\b/i;
const PAGE_CACHE_ = {};

function detectDomain_(problemText, title) {
  const txt = (String(title || '') + '\n' + String(problemText || '')).replace(/https?:\/\/\S+/g, ' ');
  const tech = (txt.match(TECH_RE) || []).length;
  return tech && tech >= (txt.match(GENERAL_RE) || []).length ? 'tech' : 'general';
}

// Microsoft Learn and Wikipedia URLs contain balanced parentheses.
function extractUrls_(text) {
  const raw = String(text || '').match(/https?:\/\/(?:[^\s()>\]"',;`]|\([^\s()<>\]"',;`]*\))+/gi) || [];
  return Array.from(new Set(raw.map(stripGmailUrlSuffixM_))).filter(function (u) { return !isPlaceholderUrl_(u); });
}

function alnum_(text) {
  return String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function unescapeHtml_(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return text
    .replace(/&#(x[0-9a-f]+|\d+);/gi, function (all, n) {
      const code = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, function (all, n) { return named[n]; });
}

function fetchPages_(urls) {
  const todo = Array.from(new Set(urls)).filter(function (u) { return !(u in PAGE_CACHE_) && !isPlaceholderUrl_(u); }).slice(0, 90); // the ledger holds at most 90 entries
  for (let at = 0; at < todo.length; at += 12) {
    const slice = todo.slice(at, at + 12);
    const reqs = slice.map(function (url) {
      return { url: url, method: 'get', muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; URSolverLinkAudit/7.0)', 'Accept-Language': 'en' } };
    });
    let resps = null;
    try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { resps = null; }
    slice.forEach(function (url, i) {
      PAGE_CACHE_[url] = '';
      try {
        const resp = resps ? resps[i] : UrlFetchApp.fetch(url, reqs[i]);
        if (resp.getResponseCode() !== 200) return;
        const raw = String(resp.getContentText() || '').slice(0, 1500000);
        if (raw.slice(0, 5) === '%PDF-') return;
        // Pages such as GitHub keep the text in embedded JSON, so decode its escapes too.
        PAGE_CACHE_[url] = unescapeHtml_(raw
          .replace(/\\u([0-9a-fA-F]{4})/g, function (all, h) { return String.fromCharCode(parseInt(h, 16)); })
          .replace(/\\[nrt]/g, ' '));
      } catch (e) {
        logM_('Page not readable: ' + String(e).slice(0, 80));
      }
    });
  }
}

function pageText_(url) {
  return (PAGE_CACHE_[url] || '').replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ');
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE_RES = [
  [/\b(20\d\d)\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)/g, [1, 2, 3]],
  [/\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)/g, [3, 1, 2]],
  [/\b(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\.?,?\s+(20\d\d)/g, [3, 2, 1]],
];

function datesIn_(text) {
  const found = new Set();
  DATE_RES.forEach(function (rule) {
    for (const m of text.matchAll(rule[0])) {
      const mon = m[rule[1][1]];
      const month = /^\d/.test(mon) ? Number(mon) : MONTHS.indexOf(mon.toLowerCase()) + 1;
      if (month >= 1 && month <= 12) found.add(m[rule[1][0]] + '-' + String(month).padStart(2, '0') + '-' + m[rule[1][2]].padStart(2, '0'));
    }
  });
  return found;
}

function factsMissingOnPage_(note, page) {
  const onPage = datesIn_(page);
  // News says "11월 13일" and leaves the year to the reader.
  const undated = DATE_RES.reduce(function (t, rule) { return t.replace(rule[0], ' '); }, page);
  const yearless = new Set();
  for (const m of undated.matchAll(/(?<!\d)(\d{1,2})월\s*(\d{1,2})일/g)) yearless.add(m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0'));
  for (const m of undated.matchAll(/\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\b/g)) {
    const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    if (month) yearless.add(String(month).padStart(2, '0') + '-' + m[2].padStart(2, '0'));
  }
  const missing = Array.from(datesIn_(note)).filter(function (d) { return !onPage.has(d) && !yearless.has(d.slice(5)); }).sort();
  DATE_RES.forEach(function (rule) { note = note.replace(rule[0], ' '); });
  const digits = page.replace(/,/g, '');
  const amountRe = /(?<![\w.#/-])v?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)+|\d+(?=\s?(?:%|원|만|억|달러|USD))|(?<=\$)\d+)(?![\w-]*\d)/g;
  for (const m of note.matchAll(amountRe)) {
    const plain = m[1].replace(/,/g, '');
    const unit = { '만': 10000, '억': 100000000 }[note.slice(m.index + m[0].length).trimStart().charAt(0)];
    const forms = [plain].concat(unit && plain.split('.').length < 3 ? [String(Math.round(Number(plain) * unit))] : []);
    const seen = forms.some(function (f) { return new RegExp('(?<![\\d.])' + f.replace(/\./g, '\\.') + '(?!\\d|\\.\\d)').test(digits); });
    if (!seen && missing.indexOf(m[1]) === -1) missing.push(m[1]);
  }
  return missing;
}

function hasAny_(states, group) {
  return group.some(function (s) { return states.indexOf(s) !== -1; });
}

function pageStates_(url) {
  const states = Array.from(new Set(Array.from((PAGE_CACHE_[url] || '').matchAll(PAGE_STATE_RE), function (m) { return m[1]; })));
  // Opposite states mean a list or a linked item is speaking, not the page.
  return OPPOSED_STATES.some(function (p) { return hasAny_(states, p[0]) && hasAny_(states, p[1]); }) ? [] : states.slice(0, 3);
}

// The note beside a quote is the scout's own words; add what the cited page lacks or declares.
function annotateLedger_(job) {
  try {
    const ledger = JSON.parse(readDriveFile_(job.files.evidenceLedger) || '{}');
    const entries = ledger.entries || [];
    const urlOf = function (e) { return extractUrls_(e).pop(); };
    const todo = entries.filter(function (e) { return e.indexOf('PAGE_STATE:') === -1 && e.indexOf('NOT_ON_CITED_PAGE') === -1 && urlOf(e); });
    fetchPages_(todo.map(urlOf));
    ledger.entries = entries.map(function (e) {
      if (todo.indexOf(e) === -1) return e;
      const url = urlOf(e);
      const states = pageStates_(url);
      const text = pageText_(url);
      const note = e.replace(/^\[[^\]]*\]\s*/, '').replace(/QUOTE\s*:\s*"(?:\\.|[^"\\])+"/gi, ' ').replace(/https?:\/\/\S+/g, ' ');
      // A page with little text of its own is a script shell or a bot check, and proves nothing.
      const missing = alnum_(text).length >= 1500 ? factsMissingOnPage_(note, PAGE_CACHE_[url] + ' ' + text) : [];
      return e + (states.length ? ' | PAGE_STATE: ' + states.join(', ') : '') + (missing.length ? ' | NOT_ON_CITED_PAGE: ' + missing.slice(0, 6).join(', ') : '');
    });
    writeDriveContentIfChanged_(job.files.evidenceLedger, JSON.stringify(ledger, null, 2));
  } catch (e) {
    logM_('Non-fatal ledger annotation error: ' + e);
  }
}

// States that summaries tend to drop and a verdict must not miss.
function statusFacts_(texts, maxChars) {
  const facts = [];
  const seen = new Set();
  let used = 0;
  texts.forEach(function (text) {
    String(text || '').split('\n').forEach(function (line) {
      let pos = 0;
      for (const m of line.matchAll(STATUS_RE)) {
        if (m.index < pos) continue;
        const end = Math.min(line.length, m.index + m[0].length + 130);
        const snippet = line.slice(Math.max(pos, m.index - 170), end).replace(/\s+/g, ' ').trim();
        pos = end;
        const key = alnum_(snippet).slice(0, 80);
        if (!/\d/.test(snippet) || seen.has(key) || used + snippet.length > maxChars) continue;
        seen.add(key);
        used += snippet.length;
        facts.push('- ' + snippet);
      }
    });
  });
  return facts;
}

function verifyQuotes_(markdown) {
  const text = String(markdown || '');
  const pairs = [];
  for (const m of text.matchAll(/QUOTE\s*:\s*"((?:\\.|[^"\\])+)"/gi)) {
    const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 300).split(/\n|QUOTE\s*:/)[0];
    const urls = extractUrls_(text.slice(Math.max(0, m.index - 500), m.index)).slice(-1).concat(extractUrls_(rest).slice(0, 1));
    if (urls.length && alnum_(m[1]).length >= 15 && pairs.length < 40) pairs.push({ urls: urls, quote: m[1].replace(/\\"/g, '"') });
  }
  fetchPages_([].concat.apply([], pairs.map(function (p) { return p.urls; })));
  const res = { confirmed: 0, notFound: 0, unreadable: 0 };
  pairs.forEach(function (p) {
    const pages = p.urls.map(function (u) { return alnum_((PAGE_CACHE_[u] || '').replace(/<\/?[a-zA-Z][^>]*>/g, '')); }).filter(function (t) { return t.length >= 200; });
    const parts = unescapeHtml_(p.quote).replace(/<\/?[a-zA-Z][^>]*>/g, '').split(/\.{3}|…/).map(alnum_);
    if (pages.some(function (t) { return parts.every(function (q) { return t.indexOf(q) !== -1; }); })) res.confirmed++;
    else if (pages.length === p.urls.length) res.notFound++;
    else res.unreadable++;
  });
  res.ok = res.confirmed >= 3 && res.confirmed + res.unreadable >= 5 && res.notFound <= res.confirmed;
  return res;
}

// Workers number their evidence independently, so an [E#] means what the report's own source list says it means;
// the job ledger answers only for a number that points to a single page there.
function reportSources_(markdown, job) {
  const map = {};
  const seen = {};
  try {
    const entries = JSON.parse(readDriveFile_(job.files.evidenceLedger)).entries || [];
    entries.forEach(function (e) {
      const m = e.match(/^(?:\[[A-Z]\w*_\w+\]\s*)?\[?(E\d+)\]?\s*\|/);
      const url = m && extractUrls_(e.split(' | PAGE_STATE:')[0]).pop();
      if (url) (seen[m[1]] = seen[m[1]] || new Set()).add(url);
    });
  } catch (e) {
    logM_('Non-fatal ledger read error: ' + e);
  }
  String(markdown || '').split('\n').forEach(function (line) {
    const m = line.match(/^\s*(?:[-*]\s*|\d+[.)]\s*|\|\s*)?`?\[(E\d+)\]/);
    const urls = m ? extractUrls_(line) : [];
    if (urls.length && !map[m[1]]) map[m[1]] = urls[0];
  });
  Object.keys(seen).forEach(function (r) { if (!map[r] && seen[r].size === 1) map[r] = Array.from(seen[r])[0]; });
  return map;
}

// Measured values only: minutes, days and steps are mostly what the report itself tells the reader to do.
const MEASURE_RE = /(?<![\w.,#`:-])(\d+억\s*\d[\d,]*만|\d[\d,]*(?:\.\d+)?)(?:\s*[~∼–-]\s*(\d[\d,]*(?:\.\d+)?))?\s*(%|℃|°C|원|만|억|배|cm|mm|kg|dB|ms|건|명)/g;
const OWN_NUMBER_RE = /추론|어림|추정|예상|가정|미확인|목표|기준선|이상이면|이하이면|넘으면|미만이면|계산|INFER|CONFIDENCE|신뢰도|가능성|순위|확인 필요|REQ\d+[^|]{0,12}일치/i;

// text comes without commas; the value may stand there in any of the usual ways to write it.
function holdsNumber_(value, unit, text) {
  const plain = value.replace(/,/g, '');
  const both = plain.match(/^(\d+)억\s*(\d+)만/);
  let forms = [plain];
  if (both) {
    const man = Number(both[1]) * 10000 + Number(both[2]);
    forms = [both[1] + '억 ' + both[2], both[1] + '억' + both[2], String(man), String(man * 10000), String(man / 10000)];
  } else if (unit === '만' || unit === '억') {
    forms.push(String(Math.round(Number(plain) * (unit === '만' ? 10000 : 100000000))));
  } else if (unit === '원' && /^\d+$/.test(plain) && Number(plain) >= 10000) {
    forms.push(Number(plain) / 10000 + '만');
  }
  return forms.some(function (f) { return new RegExp('(?<![\\d.])' + f.replace(/\./g, '\\.') + '(?!\\d|\\.\\d)').test(text); });
}

// Say so beside the citation when a measured value is in none of the cited sources, nor in the user's question.
// Only a mark: a calculated value is caught as well, and a longer task for QA made it miss risks it used to find.
function markUnsourcedNumbers_(markdown, job) {
  const sources = reportSources_(markdown, job);
  const rows = {};
  let asked = '';
  try {
    asked = readDriveFile_(job.files.brief).replace(/,/g, '');
    (JSON.parse(readDriveFile_(job.files.evidenceLedger)).entries || []).forEach(function (e) {
      extractUrls_(e).forEach(function (u) { rows[u] = (rows[u] || '') + ' ' + e.replace(/,/g, ''); });
    });
  } catch (e) {
    logM_('Non-fatal number check error: ' + e);
    return markdown;
  }
  const blocks = String(markdown || '').split(/(^[ \t]*```[\s\S]*?^[ \t]*```[ \t]*$)/m);
  const suspects = [];
  const lines = blocks.map(function (b) { return b.split('\n'); });
  lines.forEach(function (ls, k) {
    if (k % 2 === 0) ls.forEach(function (l) {
      const m = l.match(/^\s*(?:[-*]\s*|\d+[.)]\s*|\|\s*)?`?\[(E\d+)\]/);
      if (m && sources[m[1]] && l.indexOf('https://') !== -1) rows[sources[m[1]]] = (rows[sources[m[1]]] || '') + ' ' + l.replace(/,/g, '');
    });
  });
  lines.forEach(function (ls, k) {
    if (k % 2 === 0) ls.forEach(function (line, n) {
      if (line.indexOf('[E') === -1 || /QUOTE|https:\/\//.test(line)) return;
      const parts = line.split(/((?<=[다요음함]\.)\s+|\s\|\s)/);
      parts.forEach(function (sentence, at) {
        if (at % 2) return;
        const refs = Array.from(new Set(Array.from(sentence.matchAll(/\[(E\d+)\]/g), function (m) { return m[1]; })));
        const prose = sentence.replace(/\[E\d+\]|`[^`]*`|\[?(?:HIGH|MEDIUM|LOW)\b[^\]|]*\]?/g, ' ');
        if (!refs.length || OWN_NUMBER_RE.test(prose) || !refs.every(function (r) { return sources[r]; })) return;
        const left = [];
        for (const m of prose.matchAll(MEASURE_RE)) {
          [m[1], m[2]].forEach(function (v) {
            if (v && v !== '0' && v !== '100' && !holdsNumber_(v, m[3], asked) && !refs.some(function (r) { return holdsNumber_(v, m[3], rows[sources[r]] || ''); })) left.push([v, m[3]]);
          });
        }
        if (left.length) suspects.push({ ls: ls, n: n, parts: parts, at: at, refs: refs, left: left });
      });
    });
  });
  fetchPages_([].concat.apply([], suspects.map(function (s) { return s.refs.map(function (r) { return sources[r]; }); })));
  suspects.forEach(function (s) {
    const pages = s.refs.map(function (r) { return pageText_(sources[r]); });
    // A page that cannot be read proves nothing.
    if (pages.some(function (p) { return alnum_(p).length < 1500; })) return;
    const page = pages.join(' ').replace(/,/g, '');
    const left = Array.from(new Set(s.left.filter(function (v) { return !holdsNumber_(v[0], v[1], page); }).map(function (v) { return v[0] + v[1]; })));
    if (!left.length) return;
    const named = left.slice(0, 4).join('·') + (left.length > 4 ? ' 등' : '');
    s.parts[s.at] = s.parts[s.at].replace(/^([\s\S]*\[E\d+\]`?\)?)/, function (head) { return head + ' (※ ' + named + ': 이 출처에서 확인되지 않음)'; });
    s.ls[s.n] = s.parts.join('');
  });
  return lines.map(function (ls) { return ls.join('\n'); }).join('');
}

function stateClaims_(markdown, job, limit) {
  const sources = reportSources_(markdown, job);
  const claims = {};
  String(markdown || '').split('\n')
    .filter(function (l) { return l.search(STATUS_RE) !== -1 && !/QUOTE\s*:/i.test(l); })
    // Table rows first: that is where a report commits itself to one state.
    .sort(function (a, b) { return Number(!/^\s*\|/.test(a)) - Number(!/^\s*\|/.test(b)); })
    .forEach(function (line) {
      const hit = Array.from(line.matchAll(/\[(E\d+)\]/g), function (m) { return m[1]; }).find(function (r) { return sources[r] && !claims[r]; });
      if (hit && Object.keys(claims).length < limit) claims[hit] = line.replace(/\s+/g, ' ').trim().slice(0, 260);
    });
  const refs = Object.keys(claims);
  fetchPages_(refs.map(function (r) { return sources[r]; }));
  return refs.map(function (r) {
    const states = pageStates_(sources[r]);
    return '- [' + r + '] ' + sources[r] + ' :: ' + claims[r] + (states.length ? '\n  PAGE_STATE: ' + states.join(', ') : '');
  });
}

function stateConflicts_(markdown, job) {
  const src = String(markdown || '');
  const sources = reportSources_(src, job);
  const cited = new Set(Array.from(src.matchAll(/\[(E\d+)\]/g), function (m) { return m[1]; }));
  fetchPages_(Object.keys(sources).filter(function (r) { return cited.has(r); }).map(function (r) { return sources[r]; }));
  const found = [];
  let at = 0;
  let fenced = false;
  src.split('\n').forEach(function (line) {
    const begin = at;
    at += line.length + 1;
    if (/^\s*```/.test(line)) fenced = !fenced;
    const refs = Array.from(line.matchAll(/\[(E\d+)\]/g));
    if (fenced || !refs.length || /QUOTE\s*:/i.test(line)) return;
    STATE_CONFLICTS.forEach(function (rule) {
      for (const m of line.matchAll(rule[1])) {
        const end = m.index + m[0].length;
        const gap = function (r) { return Math.max(m.index - r.index - r[0].length, r.index - end); };
        // One line can cite several pages; the closest one backs the claim.
        const ref = refs.reduce(function (a, b) { return gap(b) < gap(a) ? b : a; })[1];
        const states = sources[ref] ? pageStates_(sources[ref]).filter(function (s) { return rule[0].indexOf(s) !== -1; }) : [];
        const clause = line.slice(Math.max(0, m.index - 25), m.index) + line.slice(end, end + 25);
        if (states.length && !UNRESOLVED_RE.test(clause)) {
          found.push({ ref: ref, claim: m[0], state: states.join(', '), end: begin + end });
          break;
        }
      }
    });
  });
  return found.sort(function (a, b) { return a.end - b.end; });
}

function markStateConflicts_(markdown, job) {
  return stateConflicts_(markdown, job).reverse().reduce(function (md, c) {
    return md.slice(0, c.end) + '(⚠ 출처 페이지 표시는 ' + c.state + ')' + md.slice(c.end);
  }, String(markdown || ''));
}

// ============================================================================
// HTTP URL Health Verification (Batched parallel fetchAll)
// ============================================================================

function isPlaceholderUrl_(url) {
  const u = String(url || '');
  if (!u || u.indexOf('<') !== -1 || u.indexOf('>') !== -1 || u.indexOf('{') !== -1 || u.indexOf('}') !== -1 || u.indexOf('...') !== -1) {
    return true;
  }
  const m = u.match(/^https?:\/\/([^/:?#]+)/i);
  if (!m) return true;
  const host = m[1].toLowerCase();
  if (!host || host.indexOf('.') === -1) return true;
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|example\.com|example\.org|example\.net|domain\.com|your[-_.]?domain)$/i.test(host)
    || /^(?:127\.|10\.|192\.168\.|0\.)|\.(?:local|internal|localhost|example)$|(?:^|[.-])(?:my|your)-(?:[a-z]+-)?domain\./.test(host)) {
    return true;
  }
  return false;
}

function verifyUrlsHttp_(markdown) {
  const unique = extractUrls_(markdown);

  const targets = unique.slice(0, CONFIG.MAX_URLS_TO_CHECK);
  let ok = 0;
  let restricted = 0;
  const dead = [];
  const batchSize = 12;

  for (let start = 0; start < targets.length; start += batchSize) {
    const slice = targets.slice(start, start + batchSize);
    const reqs = slice.map(function (url) {
      return {
        url: url,
        method: 'get',
        muteHttpExceptions: true,
        followRedirects: true,
        validateHttpsCertificates: true,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; URSolverLinkAudit/7.0)' },
      };
    });
    let resps = null;
    try {
      resps = UrlFetchApp.fetchAll(reqs);
    } catch (batchErr) {
      resps = null;
    }
    for (let i = 0; i < slice.length; i++) {
      const url = slice[i];
      try {
        const resp = resps ? resps[i] : UrlFetchApp.fetch(url, reqs[i]);
        const code = resp.getResponseCode();
        if (code >= 200 && code < 400) ok++;
        else if (code === 401 || code === 403 || code === 405 || code === 429 || code >= 500) restricted++;
        else if (code === 404 || code === 410) dead.push({ url: url, code: code });
        else restricted++;
      } catch (e) {
        const msg = String(e || '');
        if (/SSL|certificate|time[d ]*out/i.test(msg)) restricted++;
        else dead.push({ url: url, code: 'ERR:' + msg.slice(0, 60) });
      }
    }
  }

  return { checked: targets.length, totalUnique: unique.length, ok: ok, restricted: restricted, dead: dead };
}

// ============================================================================
// Finalization (Google Docs + Drive Archive + Gmail Notification)
// ============================================================================

function finalizeHumanJobV7_(job, finalMarkdown, extraNotes, now) {
  const folder = DriveApp.getFolderById(job.folderId);
  let enrichedMd = markUnsourcedNumbers_(markStateConflicts_(finalMarkdown, job), job);
  if (extraNotes && extraNotes.trim()) enrichedMd += '\n\n' + extraNotes.trim();

  if (job.urlAudit && job.urlAudit.dead && job.urlAudit.dead.length > 0) {
    enrichedMd +=
      '\n\n## [자동 HTTP 링크 검증 경고 (토큰 0% 기계 검사)]\n' +
      job.urlAudit.dead.map(function (d) { return '- `[' + d.code + ']` ' + d.url; }).join('\n') + '\n';
  }

  const finalMdFileId = saveTextFile_(folder, '00_FINAL_REPORT.md', enrichedMd);
  const docTitle = '[최종][v7] ' + job.title + ' (' + job.jobId + ')';
  const docInfo = createFormattedGoogleDoc_(folder, docTitle, enrichedMd, job, now);

  job.finalDocId = docInfo.id;
  job.finalDocUrl = docInfo.url;
  job.state = 'COMPLETED';
  job.completedAt = now;
  pushTimeline_(job, '[' + formatKst_(now) + '] Completed -> Google Doc: ' + docInfo.url);
  writeAuditLogFile_(folder, job, now);

  const gate = job.qualityReport;
  const qBadge = gate
    ? (gate.passed ? 'PASS (' + gate.score + '/8)' : 'WARN (' + gate.score + '/8: ' + gate.failedReasons.join(', ') + ')')
    : 'N/A';
  const linkBadge = job.urlAudit
    ? 'checked=' + job.urlAudit.checked + ', ok=' + job.urlAudit.ok + ', restricted=' + job.urlAudit.restricted + ', dead404=' + job.urlAudit.dead.length
    : 'disabled';

  const mailSubject = '[UR 완료][' + (gate && gate.passed ? 'OK' : '품질확인') + '] ' + job.title;
  const mailBody =
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
    'JOB_ID: ' + job.jobId + '\n' +
    'GOOGLE_DOCS_URL: ' + docInfo.url + '\n' +
    'DRIVE_FOLDER_URL: ' + job.folderUrl + '\n' +
    'QUALITY_GATE: ' + qBadge + '\n' +
    'URL_HEALTH_AUDIT: ' + linkBadge + '\n---\n' +
    'Ultimate Gemini Solver v7 (Cloud Serverless) 작업이 완료되었습니다.\n\n' +
    '■ Google Docs 최종 보고서:\n' + docInfo.url + '\n\n' +
    '■ Google Drive 아카이브:\n' + job.folderUrl + '\n\n' +
    '■ 실행 요약:\n' +
    '- W35_QA: ' + Boolean(job.w35Dispatched) + '\n' +
    '- 소요 시간: ' + formatDuration_(now - job.createdAt) + '\n' +
    '- 호출: Account A ' + job.callsA + '회 / Account B ' + job.callsB + '회\n' +
    '- 8-Gate 품질: ' + qBadge + '\n' +
    '- HTTP 링크 검수: ' + linkBadge + '\n\n' +
    boundText_(enrichedMd, 1400);

  const mdBlob = DriveApp.getFileById(finalMdFileId).getBlob().setName(job.jobId + '_FINAL_REPORT.md');
  GmailApp.sendEmail(CONFIG.MASTER_EMAIL, mailSubject, mailBody, { attachments: [mdBlob] });
  if (CONFIG.NOTIFY_EMAIL && isValidEmail_(CONFIG.NOTIFY_EMAIL) && CONFIG.NOTIFY_EMAIL.toLowerCase() !== CONFIG.MASTER_EMAIL.toLowerCase()) {
    try {
      GmailApp.sendEmail(CONFIG.NOTIFY_EMAIL, mailSubject, mailBody, { attachments: [mdBlob] });
    } catch (e) {
      logM_('Non-fatal NOTIFY_EMAIL send error: ' + e);
    }
  }
}

function writeAuditLogFile_(folder, job, now) {
  saveTextFile_(
    folder,
    '99_run_audit_log.md',
    '# Run Audit Log (' + job.jobId + ')\n\n' +
      '- Title: ' + job.title + '\n' +
      '- Architecture: `Cloud v7 (3-Wave + Markov Reflection + 8-Gate)`\n' +
      '- W35_QA: `' + Boolean(job.w35Dispatched) + '`\n' +
      '- State: `' + job.state + '`\n' +
      '- Calls: A=' + job.callsA + ', B=' + job.callsB + '\n' +
      '- Duration: ' + formatDuration_(now - job.createdAt) + '\n' +
      (job.finalDocUrl ? '- Google Docs: ' + job.finalDocUrl + '\n' : '') +
      '\n## Timeline\n' + (job.timeline || []).map(function (t) { return '- ' + t; }).join('\n') +
      '\n\n## Warnings\n' + ((job.warnings || []).length ? job.warnings.map(function (w) { return '- ' + w; }).join('\n') : '- None') + '\n'
  );
}

function failJob_(job, reason, now) {
  job.state = 'FAILED';
  job.completedAt = now;
  pushWarning_(job, reason);
  pushTimeline_(job, '[' + formatKst_(now) + '] FAILED: ' + reason);
  GmailApp.sendEmail(
    CONFIG.MASTER_EMAIL,
    '[UR 중단] ' + job.title + ' (' + job.jobId + ')',
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
      'JOB_ID: ' + job.jobId + '\n---\n작업이 중단되었습니다.\n- 사유: ' + reason +
      '\n- Drive: ' + job.folderUrl + '\nTimeline:\n' + (job.timeline || []).join('\n')
  );
}

// ============================================================================
// 12-Slot 15-Min Cooldown & Cold-Spill Dispatcher
// ============================================================================

function loadSlotTimestamps_() {
  const raw = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.SLOT_TIMESTAMPS);
  if (!raw) return {};
  try {
    const p = JSON.parse(raw);
    return p && typeof p === 'object' ? p : {};
  } catch (e) {
    return {};
  }
}

function saveSlotTimestamps_(map) {
  PropertiesService.getScriptProperties().setProperty(MASTER_KEYS.SLOT_TIMESTAMPS, JSON.stringify(map));
}

function pickColdSlot_(job, preferredAcct, now) {
  const count = Math.max(1, CONFIG.SLOT_COUNT || 6);
  const tsMap = loadSlotTimestamps_();
  const order = preferredAcct === 'A' ? ['A', 'B'] : ['B', 'A'];

  function bestForAcct(acct) {
    let bestCold = null;
    let oldestWarm = null;
    const startIdx = acct === 'A' ? Number(job.slotIdxA || 0) : Number(job.slotIdxB || 0);
    for (let k = 0; k < count; k++) {
      const s = (startIdx + k) % count;
      const key = acct + ':' + s;
      const last = Number(tsMap[key] || 0);
      const age = now - last;
      if (!last || age >= CONFIG.SLOT_COOLDOWN_MS) {
        if (!bestCold) bestCold = { acct: acct, slot: s, age: age, key: key, warm: false };
      }
      if (!oldestWarm || last < oldestWarm.last) {
        oldestWarm = { acct: acct, slot: s, last: last, age: age, key: key, warm: true };
      }
    }
    return bestCold || oldestWarm;
  }

  const first = bestForAcct(order[0]);
  let chosen = first;
  if (first && first.warm) {
    const alt = bestForAcct(order[1]);
    if (alt && !alt.warm) chosen = alt;
  }

  tsMap[chosen.key] = now;
  saveSlotTimestamps_(tsMap);
  if (chosen.acct === 'A') job.slotIdxA = (chosen.slot + 1) % count;
  else job.slotIdxB = (chosen.slot + 1) % count;
  return chosen;
}

function nextSlotForAccount_(job, acct) {
  const count = Math.max(1, CONFIG.SLOT_COUNT || 6);
  if (acct === 'A') {
    const s = Number(job.slotIdxA || 0) % count;
    job.slotIdxA = (s + 1) % count;
    return s;
  }
  const s = Number(job.slotIdxB || 0) % count;
  job.slotIdxB = (s + 1) % count;
  return s;
}

function toPlusAlias_(email, tag) {
  if (!email || !tag) return email;
  const at = email.indexOf('@');
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.indexOf('+') !== -1) return email;
  return local + '+' + tag + domain;
}

function reDispatchCanaryStageV7_(job, acct, stage, reason, now) {
  const payload =
    stage.indexOf('W1_') === 0
      ? buildWave1RolePayload_(job, stage, 0)
      : (stage.indexOf('W2_') === 0 ? buildWave2Payload_(job, stage) : '');
  if (!payload) return;
  const warning =
    '## [CANARY RETRY — PREVIOUS DRAFT REJECTED: ' + reason + ']\n' +
    (isThinkingStage_(job, stage)
      ? '- Write the lines of the requested output exactly in the given one-line formats (`CANDIDATE:`, and `ASK:` where asked).\n\n'
      : '- Must contain >=1,400 chars, >=2 live https:// URLs, and >=2 verbatim 5+ word QUOTE:"..." entries.\n\n');
  dispatchStageEmailV7_(job, acct, stage, warning + payload, now, { isNudge: true });
}

function dispatchStageEmailV7_(job, preferredAcct, stage, body, now, opts) {
  const isNudge = Boolean(opts && opts.isNudge);
  const chosen = pickColdSlot_(job, preferredAcct || 'A', now);
  const acct = chosen.acct;
  const slot = chosen.slot;

  const sentToday = getDailySendCountM_();
  if (sentToday >= CONFIG.MAX_DAILY_SENDS) {
    pushWarning_(job, '일일 이메일 안전 한도 도달(' + sentToday + '/' + CONFIG.MAX_DAILY_SENDS + ')으로 ' + stage + ' 발송 보류');
    return { acct: acct, slot: slot };
  }

  const aliasTag = slot === 0 ? CONFIG.MASTER_ALIAS_TAG : CONFIG.MASTER_ALIAS_TAG + slot;
  const baseAddr = acct === 'A' ? CONFIG.MASTER_EMAIL : CONFIG.WORKER_B_EMAIL;
  const recipient = toPlusAlias_(baseAddr, aliasTag);
  const reqPrefix = slot === 0 ? '[UR][REQ]' : '[UR-S' + slot + '][REQ]';
  const reqSubject = reqPrefix + '[' + job.jobId + '][' + stage + '] ' + job.title + (isNudge ? ' [RETRY]' : '');
  const resSubject = '[UR][RES][' + job.jobId + '][' + stage + '] ' + job.title;

  let fullBody =
    'JOB_ID: ' + job.jobId +
    '\nROLE: ' + stage +
    '\nREPLY_SUBJECT: ' + resSubject +
    '\nTODAY_DATE: ' + formatDateOnly_(now) +
    '\nTOPOLOGY: CLOUD_V7_3WAVE' +
    '\nSLOT: ' + acct + '-S' + slot + (acct !== preferredAcct ? ' (COLD_SPILL_FROM_' + preferredAcct + ')' : '') +
    '\n---\n\n' +
    (stage.indexOf('W1_THINK_') === 0 ? PINNED_CONSTRAINTS_BLOCK.replace(/^- VERBATIM_EVIDENCE.*$/m, '- NO_SEARCH: This role reasons without opening any page.') : PINNED_CONSTRAINTS_BLOCK) + '\n\n' +
    body;

  if (fullBody.length > CONFIG.MAX_EMAIL_BODY_CHARS) {
    try {
      const folder = DriveApp.getFolderById(job.folderId);
      const offId = saveTextFile_(folder, 'payload_overflow_' + stage.toLowerCase() + '.md', fullBody);
      fullBody =
        fullBody.slice(0, CONFIG.MAX_EMAIL_BODY_CHARS - 600) +
        '\n\n[PAYLOAD_TRIMMED_200KB_GUARD: full_drive_file_id=' + offId + ', original_chars=' + fullBody.length + ']';
    } catch (e) {
      fullBody = fullBody.slice(0, CONFIG.MAX_EMAIL_BODY_CHARS);
    }
  }

  GmailApp.sendEmail(recipient, reqSubject, fullBody);
  incrementDailySendCountM_();

  if (!isNudge) {
    if (acct === 'A') job.callsA += 1;
    else job.callsB += 1;
    recordQuotaUsage_(acct, job.jobId, stage, now);
    pushTimeline_(job, '[' + formatKst_(now) + '] Dispatched ' + stage + ' -> ' + acct + '-S' + slot);
  }
  return { acct: acct, slot: slot };
}

// ============================================================================
// Memory Helpers (Evidence Ledger, State Graph, URL Memory)
// ============================================================================

function writeDriveContentIfChanged_(fileId, newStr) {
  try {
    const file = DriveApp.getFileById(fileId);
    const oldStr = file.getBlob().getDataAsString();
    if (oldStr === newStr) return false;
    file.setContent(newStr);
    return true;
  } catch (e) {
    logM_('Non-fatal diff-gated Drive write error: ' + e);
    return false;
  }
}

function updateEvidenceLedger_(job, body, stage) {
  if (!job.files || !job.files.evidenceLedger || !body) return;
  let ledger = { entries: [], unknownUnknowns: [] };
  try {
    const raw = readDriveFile_(job.files.evidenceLedger);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p.entries)) ledger.entries = p.entries;
      if (Array.isArray(p.unknownUnknowns)) ledger.unknownUnknowns = p.unknownUnknowns;
    }
  } catch (e) {
    logM_('Non-fatal evidence ledger read error: ' + e);
  }

  const lines = String(body).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*]\s*/, '');
    let m;
    if ((m = line.match(/^UNKNOWN_UNKNOWN\s*:\s*(.+)$/i))) {
      addUniqueBounded_(ledger.unknownUnknowns, '[' + stage + '] ' + m[1].trim(), 24);
      continue;
    }
    if (/^(?:\[?E\d+\]?|ID\s*:)/i.test(line) && /https?:\/\//i.test(line) && line.indexOf('|') !== -1) {
      addUniqueBounded_(ledger.entries, '[' + stage + '] ' + clipEntry_(line, 380), 90, 1600);
    }
  }
  writeDriveContentIfChanged_(job.files.evidenceLedger, JSON.stringify(ledger, null, 2));
}

function buildEvidenceLedgerBlock_(job, maxEntries) {
  if (!job.files || !job.files.evidenceLedger) return '';
  try {
    const raw = readDriveFile_(job.files.evidenceLedger);
    if (!raw) return '';
    const ledger = JSON.parse(raw);
    const parts = [];
    if (ledger.entries && ledger.entries.length) {
      const slice = ledger.entries.slice(-(maxEntries || 55));
      parts.push('IMMUTABLE RAW EVIDENCE LEDGER (' + slice.length + '/' + ledger.entries.length + '):\n- ' + slice.join('\n- '));
    }
    if (ledger.unknownUnknowns && ledger.unknownUnknowns.length) {
      parts.push('UNKNOWN_UNKNOWNS:\n- ' + ledger.unknownUnknowns.slice(-12).join('\n- '));
    }
    return parts.length ? '## RAW_EVIDENCE_LEDGER\n' + parts.join('\n\n') : '';
  } catch (e) {
    return '';
  }
}

function updateStateGraph_(job, body) {
  if (!job.files || !job.files.stateGraph || !body) return;
  let graph = { lockedAxioms: [], killedGraveyard: [], activeWalls: [] };
  try {
    const raw = readDriveFile_(job.files.stateGraph);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p.lockedAxioms)) graph.lockedAxioms = p.lockedAxioms;
      if (Array.isArray(p.killedGraveyard)) graph.killedGraveyard = p.killedGraveyard;
      if (Array.isArray(p.activeWalls)) graph.activeWalls = p.activeWalls;
    }
  } catch (e) {
    logM_('Non-fatal state graph read error: ' + e);
  }

  const lines = String(body).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*]\s*/, '');
    let m;
    if ((m = line.match(/^LOCK\s*:\s*(.+)$/i))) addUniqueBounded_(graph.lockedAxioms, m[1].trim(), 40);
    else if ((m = line.match(/^KILL\s*:\s*(.+)$/i))) addUniqueBounded_(graph.killedGraveyard, m[1].trim(), 35);
    else if ((m = line.match(/^WALL\s*:\s*(.+)$/i))) addUniqueBounded_(graph.activeWalls, m[1].trim(), 25);
    else if ((m = line.match(/^SOLVE_WALL\s*:\s*(.+)$/i))) {
      const needle = m[1].trim().toLowerCase().slice(0, 24);
      graph.activeWalls = graph.activeWalls.filter(function (w) { return w.toLowerCase().indexOf(needle) === -1; });
    }
  }
  writeDriveContentIfChanged_(job.files.stateGraph, JSON.stringify(graph, null, 2));
}

function buildStateGraphBlock_(job) {
  if (!job.files || !job.files.stateGraph) return '';
  try {
    const g = JSON.parse(readDriveFile_(job.files.stateGraph) || '{}');
    const parts = [];
    if (g.lockedAxioms && g.lockedAxioms.length) parts.push('LOCKED_AXIOMS:\n- ' + g.lockedAxioms.join('\n- '));
    if (g.killedGraveyard && g.killedGraveyard.length) parts.push('KILLED_GRAVEYARD (STRICTLY FORBIDDEN TO REVIVE):\n- ' + g.killedGraveyard.join('\n- '));
    if (g.activeWalls && g.activeWalls.length) parts.push('ACTIVE_WALLS:\n- ' + g.activeWalls.join('\n- '));
    return parts.length ? '## LIVE STATE GRAPH\n' + parts.join('\n\n') : '';
  } catch (e) {
    return '';
  }
}

function updateA2AUrlMemory_(job, body) {
  if (!job.files || !job.files.urlMemory || !body) return;
  let mem = { visited: [], blocked: [] };
  try {
    const p = JSON.parse(readDriveFile_(job.files.urlMemory) || '{}');
    if (Array.isArray(p.visited)) mem.visited = p.visited;
    if (Array.isArray(p.blocked)) mem.blocked = p.blocked;
  } catch (e) {
    logM_('Non-fatal URL memory read error: ' + e);
  }
  const visitedSet = new Set(mem.visited);
  const blockedSet = new Set(mem.blocked);
  const allUrls = body.match(/https?:\/\/[^\s)>\]"',;]+/gi) || [];
  for (let i = 0; i < allUrls.length; i++) {
    const u = allUrls[i].replace(/[.,;:]+$/, '');
    if (!blockedSet.has(u) && !isPlaceholderUrl_(u)) visitedSet.add(u);
  }
  writeDriveContentIfChanged_(
    job.files.urlMemory,
    JSON.stringify({ visited: Array.from(visitedSet).slice(-160), blocked: Array.from(blockedSet).slice(-60) }, null, 2)
  );
}

function buildDoNotRevisitBlock_(job) {
  if (!job.files || !job.files.urlMemory) return '';
  try {
    const mem = JSON.parse(readDriveFile_(job.files.urlMemory) || '{}');
    if (!mem.visited || !mem.visited.length) return '';
    return '## ALREADY_VISITED_URLS (Markov Deduplication — do not re-crawl)\n' + mem.visited.slice(-55).join('\n');
  } catch (e) {
    return '';
  }
}

// Shorten a ledger row by its prose only: a quote or URL cut in half fails every later check.
function clipEntry_(line, cap) {
  if (line.length <= cap) return line;
  const fields = line.split('|').map(function (f) { return f.trim(); });
  const kept = fields.map(function (f) { return /https?:\/\/|QUOTE\s*:/i.test(f); });
  const spare = cap - fields.reduce(function (n, f, i) { return n + (kept[i] ? f.length + 3 : 0); }, 0);
  const share = Math.max(60, Math.floor(spare / Math.max(1, kept.filter(function (k) { return !k; }).length)));
  return fields.map(function (f, i) { return kept[i] ? f : f.slice(0, share); }).join(' | ').slice(0, 1500);
}

function addUniqueBounded_(arr, item, maxLen, maxChars) {
  if (!item) return;
  const norm = item.toLowerCase().slice(0, 70);
  for (let i = 0; i < arr.length; i++) {
    if (arr[i].toLowerCase().slice(0, 70) === norm) return;
  }
  arr.push(item.slice(0, maxChars || 360));
  while (arr.length > maxLen) arr.shift();
}

// ============================================================================
// Markdown -> Rich Google Docs Converter
// ============================================================================

function parseMarkdownBlocks_(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { i++; continue; }

    if (/^```/.test(trimmed)) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang: lang, text: codeLines.join('\n') });
      continue;
    }

    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2].trim() });
      i++;
      continue;
    }

    if (trimmed.indexOf('|') !== -1 && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const rows = [splitTableRow_(trimmed)];
      i += 2;
      while (i < lines.length && lines[i].trim().indexOf('|') !== -1) {
        rows.push(splitTableRow_(lines[i].trim()));
        i++;
      }
      blocks.push({ type: 'table', rows: rows });
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const qLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', text: qLines.join('\n') });
      continue;
    }

    const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
    if (ulMatch) {
      blocks.push({ type: 'ul', nest: Math.min(3, Math.floor(ulMatch[1].length / 2)), text: ulMatch[2].trim() });
      i++;
      continue;
    }

    const olMatch = line.match(/^(\s*)\d+\.\s+(.+)$/);
    if (olMatch) {
      blocks.push({ type: 'ol', nest: Math.min(3, Math.floor(olMatch[1].length / 2)), text: olMatch[2].trim() });
      i++;
      continue;
    }

    const pLines = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(?:#{1,4}\s|```|>\s?|\s*[-*+]\s|\s*\d+\.\s|---+|\*\*\*+)/.test(lines[i]) &&
      !(lines[i].indexOf('|') !== -1 && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join(' ') });
  }
  return blocks;
}

function splitTableRow_(rowStr) {
  let s = rowStr.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map(function (cell) { return cell.trim(); });
}

function createFormattedGoogleDoc_(folder, docTitle, markdown, job, now) {
  const doc = DocumentApp.create(docTitle);
  const body = doc.getBody();
  body.setMarginTop(54);
  body.setMarginBottom(54);
  body.setMarginLeft(58);
  body.setMarginRight(58);

  const titlePara = body.appendParagraph(job.title || docTitle);
  titlePara.setHeading(DocumentApp.ParagraphHeading.TITLE);
  titlePara.editAsText().setForegroundColor('#0F172A');

  const metaLine =
    'Job ID: ' + job.jobId +
    '  |  생성: ' + formatKst_(now) +
    '  |  경로: ' + (job.branch || 'V7') +
    '  |  호출: A ' + (job.callsA || 0) + '회 · B ' + (job.callsB || 0) + '회' +
    '  |  소요: ' + formatDuration_(now - (job.createdAt || now)) +
    '  |  품질: ' + (job.qualityReport ? (job.qualityReport.passed ? 'PASS ' : 'WARN ') + job.qualityReport.score + '/8' : 'N/A');

  const metaTable = body.appendTable([[metaLine]]);
  const metaCell = metaTable.getCell(0, 0);
  metaCell.setBackgroundColor('#F1F5F9');
  metaCell.setPaddingTop(8).setPaddingBottom(8).setPaddingLeft(12).setPaddingRight(12);
  metaCell.editAsText().setFontSize(9).setForegroundColor('#334155');
  body.appendParagraph('');

  const blocks = parseMarkdownBlocks_(markdown);
  const headingMap = {
    1: DocumentApp.ParagraphHeading.HEADING1,
    2: DocumentApp.ParagraphHeading.HEADING2,
    3: DocumentApp.ParagraphHeading.HEADING3,
    4: DocumentApp.ParagraphHeading.HEADING4,
  };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'heading') {
      const p = body.appendParagraph('');
      p.setHeading(headingMap[b.level] || DocumentApp.ParagraphHeading.HEADING3);
      applyInlineMarkdown_(p, b.text);
      if (b.level <= 2) p.editAsText().setForegroundColor('#0F172A');
    } else if (b.type === 'paragraph') {
      const p = body.appendParagraph('');
      p.setSpacingAfter(6);
      applyInlineMarkdown_(p, b.text);
    } else if (b.type === 'ul') {
      const li = body.appendListItem('');
      li.setGlyphType(DocumentApp.GlyphType.BULLET);
      li.setNestingLevel(b.nest);
      applyInlineMarkdown_(li, b.text);
    } else if (b.type === 'ol') {
      const li = body.appendListItem('');
      li.setGlyphType(DocumentApp.GlyphType.NUMBER);
      li.setNestingLevel(b.nest);
      applyInlineMarkdown_(li, b.text);
    } else if (b.type === 'quote') {
      const qTable = body.appendTable([[b.text]]);
      const qCell = qTable.getCell(0, 0);
      qCell.setBackgroundColor('#EFF6FF');
      qCell.setPaddingTop(8).setPaddingBottom(8).setPaddingLeft(14).setPaddingRight(12);
      qCell.editAsText().setForegroundColor('#1E3A8A').setItalic(true);
    } else if (b.type === 'code') {
      const cTable = body.appendTable([[b.text || ' ']]);
      const cCell = cTable.getCell(0, 0);
      cCell.setBackgroundColor('#F8FAFC');
      cCell.setPaddingTop(8).setPaddingBottom(8).setPaddingLeft(12).setPaddingRight(12);
      cCell.editAsText().setFontFamily('Courier New').setFontSize(9).setForegroundColor('#0F172A');
    } else if (b.type === 'table' && b.rows.length > 0) {
      const colCount = Math.max.apply(null, b.rows.map(function (r) { return r.length; }));
      const normalized = b.rows.map(function (r) {
        const copy = r.slice();
        while (copy.length < colCount) copy.push('');
        return copy;
      });
      const tbl = body.appendTable(normalized);
      for (let r = 0; r < normalized.length; r++) {
        const row = tbl.getRow(r);
        for (let c = 0; c < colCount; c++) {
          const cell = row.getCell(c);
          cell.setPaddingTop(5).setPaddingBottom(5).setPaddingLeft(8).setPaddingRight(8);
          if (r === 0) {
            cell.setBackgroundColor('#1E293B');
            cell.editAsText().setBold(true).setForegroundColor('#FFFFFF').setFontSize(9.5);
          } else {
            if (r % 2 === 0) cell.setBackgroundColor('#F8FAFC');
            cell.editAsText().setFontSize(9.5).setForegroundColor('#1E293B');
          }
        }
      }
    } else if (b.type === 'hr') {
      body.appendHorizontalRule();
    }
  }

  doc.saveAndClose();
  DriveApp.getFileById(doc.getId()).moveTo(folder);
  return { id: doc.getId(), url: doc.getUrl() };
}

function applyInlineMarkdown_(element, rawText) {
  const tokenRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|(https?:\/\/[^\s)>\]"']+)/g;
  let lastIdx = 0;
  let match;
  const textObj = element.editAsText();

  while ((match = tokenRe.exec(rawText)) !== null) {
    if (match.index > lastIdx) textObj.appendText(rawText.slice(lastIdx, match.index));
    const start = textObj.getText().length;
    if (match[1] && match[2]) {
      textObj.appendText(match[1]);
      const end = textObj.getText().length - 1;
      if (end >= start) { textObj.setLinkUrl(start, end, match[2]); textObj.setForegroundColor(start, end, '#2563EB'); }
    } else if (match[3]) {
      textObj.appendText(match[3]);
      const end = textObj.getText().length - 1;
      if (end >= start) textObj.setBold(start, end, true);
    } else if (match[4]) {
      textObj.appendText(match[4]);
      const end = textObj.getText().length - 1;
      if (end >= start) { textObj.setFontFamily(start, end, 'Courier New'); textObj.setBackgroundColor(start, end, '#F1F5F9'); }
    } else if (match[5]) {
      textObj.appendText(match[5]);
      const end = textObj.getText().length - 1;
      if (end >= start) { textObj.setLinkUrl(start, end, match[5]); textObj.setForegroundColor(start, end, '#2563EB'); }
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < rawText.length) textObj.appendText(rawText.slice(lastIdx));
}

// ============================================================================
// Parsers, Sanitization & Persistence Helpers
// ============================================================================

function parsePlanDocument_(text, fallbackTitle) {
  const clean = String(text || '').trim();
  const problem =
    extractMarkdownSection_(clean, /^##\s*(?:PROBLEM|문제\s*정의|목표)/im) ||
    (clean.length >= 10
      ? '핵심 주제/문제: ' + fallbackTitle + '\n\n' + clean
      : '핵심 주제/문제: ' + fallbackTitle + '\n\n(위 주제를 달성할 검증된 실행 해법을 끝까지 도출하라.)');

  const scoutA = extractMarkdownSection_(clean, /^##\s*SCOUT_A\b/im);
  const scoutB = extractMarkdownSection_(clean, /^##\s*SCOUT_B\b/im);
  const explicitScout = extractMarkdownSection_(clean, /^##\s*SCOUT\b/im);
  const scoutFocus =
    explicitScout ||
    (scoutA || scoutB
      ? '정공법 초점: ' + (scoutA || '공식 스펙/최선책') + '\n실전/우회 초점: ' + (scoutB || '제약/이슈')
      : '주제("' + fallbackTitle + '")의 공식 스펙(Bone)과 실전 장애·우회(Flesh)를 정찰하라.');

  return {
    problemBrief: problem.trim(),
    scoutFocus: scoutFocus.trim(),
    trackAFocus: (scoutA || '공식 스펙·아키텍처 경계 매핑').trim(),
    trackBFocus: (scoutB || '현장 장애·이슈 및 Zero-Shared-SPOF 우회').trim(),
  };
}

function extractMarkdownSection_(text, headingRegex) {
  if (!text) return '';
  const m = text.match(headingRegex);
  if (!m) return '';
  const startIdx = m.index + m[0].length;
  const rest = text.slice(startIdx);
  const nextHeading = rest.match(/\n##\s+/);
  return (nextHeading ? rest.slice(0, nextHeading.index) : rest).trim();
}

function boundText_(text, maxChars) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars - 40) + '\n\n...(중략: 전체 원문은 Drive 아카이브 참조)';
}

function sanitizeText_(text) {
  if (!text) return '';
  let out = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  out = out.replace(/[\u200B-\u200D\uFEFF]/g, '');

  // Strip Gmail auto-quoted reply tail so parent constraints never pollute downstream extraction
  out = out.replace(
    /\n+(?:On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),[\s\S]{5,240}?wrote:|20\d\d년\s*\d{1,2}월\s*\d{1,2}일[\s\S]{5,240}?작성:)\s*\n+(?=>)[\s\S]*$/i,
    ''
  );

  out = out.replace(
    // Stop at the tracking tail: Gmail links code such as app.post("/x"), and the text after the link must survive
    /https?:\/\/(?:www\.)?google\.com\/url\?(?:[^\s<>]+?(?:&amp;|&)source=gmail(?:&amp;|&)ust=\d+(?:(?:&amp;|&)(?:sa=[A-Z]|usg=[A-Za-z0-9_-]+))*|[^\s<>]+)/gi,
    function (fullUrl, at, src) {
      const qMatch = fullUrl.match(/[?&](?:q|url)=([^&]+)/i);
      if (!qMatch) return fullUrl;
      let decoded = qMatch[1];
      for (let k = 0; k < 2; k++) {
        try {
          const next = decodeURIComponent(decoded);
          if (next === decoded) break;
          decoded = next;
        } catch (e) {
          break;
        }
      }
      return stripGmailUrlSuffixM_(stripSyntheticHttp_(decoded)) + closingBacktickM_(src, at, fullUrl, decoded);
    }
  );
  const gmailTailRe = /(https?:\/\/[^\s<>"'`\])]+?)((?:%60|%29|\)|%25[0-9A-F]{2})[^\s]*?)?(?:%(?:25)*26|&amp;|&)source(?:%(?:25)*3D|=)gmail(?:%(?:25)*26|&amp;|&)ust(?:%(?:25)*3D|=)\d+(?:(?:%(?:25)*26|&amp;|&)(?:sa|usg)(?:%(?:25)*3D|=)[A-Za-z0-9_-]+)*/gi;
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out.replace(gmailTailRe, function (hit, baseUrl, junk, at, src) {
      return stripGmailUrlSuffixM_(baseUrl) + (junk && junk.charAt(0) === ')' ? ')' : closingBacktickM_(src, at, hit, junk));
    });
    if (out === prev) break;
  }
  // Gmail also links bare host:port. A scheme is never valid after `port:` (ssh -R/-L) or in a bind flag.
  out = out.replace(/([:\s]\d{2,5}:)http:\/\/(?=(?:localhost|[\w-]+(?:\.[\w-]+)+)?:\d+)/gi, '$1');
  out = out.replace(/(--(?:listen|bind|addr|address)(?:=|\s+)["']?)http:\/\/(?=(?:localhost|[\w-]+(?:\.[\w-]+)+)?:\d+)/gi, '$1');
  out = out.replace(/\bhttp:\/\/(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2})/gi, '$1');
  out = out.replace(/\n{4,}/g, '\n\n\n');
  return out.trim();
}

// Gmail pulls the closing backtick of `https://...` into the link; put it back when the opening one is there.
function closingBacktickM_(src, at, matched, tail) {
  const end = at + matched.length;
  return src.charAt(at - 1) === '`' && /`|%60/i.test(tail || '') && src.charAt(end) !== '`' ? '`' : '';
}

function stripGmailUrlSuffixM_(url) {
  return String(url || '').replace(/(?:%60|%29)+$/i, '').replace(/[`'".,;:]+$/, '');
}

function stripSyntheticHttp_(url) {
  if (!/^http:\/\//i.test(url)) return url;
  const rest = url.slice(7);
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/]|$)/i.test(rest)) return url;
  if (/^[^/\s]+:\d+(?:\/|$)/.test(rest)) return url;
  if (/^\*\./.test(rest) || /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/.test(rest) || /^[a-z0-9._-]+\.[a-z]{2,}\/?$/i.test(rest)) {
    return rest.replace(/\/$/, '');
  }
  return url;
}

// The worker also attaches its answer, because Gmail breaks the lines of a mail body.
function getForwardedAnswer_(msg) {
  try {
    const file = msg.getAttachments().find(function (a) { return a.getName() === 'answer.txt'; });
    if (file) return file.getDataAsString('UTF-8');
  } catch (e) {
    logM_('Attached answer not readable, using the mail body: ' + e);
  }
  return getMsgPlain_(msg);
}

function getMsgPlain_(msg) {
  try { return msg.getPlainBody() || ''; } catch (e) { return msg.getBody() || ''; }
}

function extractEmailAddress_(fromHeader) {
  if (!fromHeader) return '';
  const m = String(fromHeader).match(/<([^>]+)>/);
  return (m ? m[1] : String(fromHeader)).trim().toLowerCase();
}

function isAllowedSender_(email) {
  const e = (email || '').toLowerCase();
  return e === CONFIG.MASTER_EMAIL.toLowerCase() || e === CONFIG.WORKER_B_EMAIL.toLowerCase();
}

function isValidEmail_(email) {
  return (
    typeof email === 'string' &&
    email.indexOf('@') > 0 &&
    email.indexOf('account_a_master') === -1 &&
    email.indexOf('account_b_worker') === -1 &&
    email.indexOf('example.com') === -1
  );
}

function getOrCreateRootFolder_() {
  const it = DriveApp.getFoldersByName(CONFIG.DRIVE_ROOT_FOLDER);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(CONFIG.DRIVE_ROOT_FOLDER);
}

function saveTextFile_(folder, name, content) {
  const existing = folder.getFilesByName(name);
  if (existing.hasNext()) {
    const f = existing.next();
    f.setContent(content);
    return f.getId();
  }
  return folder.createFile(name, content, MimeType.PLAIN_TEXT).getId();
}

function readDriveFile_(fileId) {
  if (!fileId) return '';
  try { return DriveApp.getFileById(fileId).getBlob().getDataAsString('UTF-8'); } catch (e) { return ''; }
}

function archiveMasterRequestThread_(jobId, stage) {
  try {
    const threads = GmailApp.search('in:inbox "[' + jobId + '][' + stage + ']"', 0, 5);
    const label = getOrCreateLabel_(CONFIG.LABEL_PROCESSED);
    for (let i = 0; i < threads.length; i++) {
      threads[i].markRead();
      if (label) threads[i].addLabel(label);
      threads[i].moveToArchive();
    }
  } catch (e) {
    logM_('Non-fatal archive error: ' + e);
  }
}

function getOrCreateLabel_(name) {
  if (!name) return null;
  let label = GmailApp.getUserLabelByName(name);
  if (!label) label = GmailApp.createLabel(name);
  return label;
}

function loadJobIndex_() {
  const raw = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.JOBS_INDEX);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function registerJobId_(jobId) {
  const idx = loadJobIndex_();
  if (idx.indexOf(jobId) === -1) {
    idx.push(jobId);
    PropertiesService.getScriptProperties().setProperty(MASTER_KEYS.JOBS_INDEX, JSON.stringify(idx));
  }
}

function loadJob_(jobId) {
  const props = PropertiesService.getScriptProperties();
  let raw = '';
  for (let i = 0, part; (part = props.getProperty(jobPartKey_(jobId, i))); i++) raw += part;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

// A script property holds 9 KB at most, and a Korean job outgrows that; 2800 chars is under 9 KB in UTF-8.
function jobPartKey_(jobId, i) {
  return MASTER_KEYS.JOB_PREFIX + jobId + (i ? '#' + i : '');
}

function saveJob_(job) {
  const props = PropertiesService.getScriptProperties();
  const raw = JSON.stringify(job);
  let i = 0;
  for (; i * 2800 < raw.length; i++) {
    props.setProperty(jobPartKey_(job.jobId, i), raw.slice(i * 2800, (i + 1) * 2800));
  }
  deleteJobPartsFrom_(props, job.jobId, i);
}

function deleteJobPartsFrom_(props, jobId, i) {
  for (; props.getProperty(jobPartKey_(jobId, i)); i++) props.deleteProperty(jobPartKey_(jobId, i));
}

function pruneOldJobs_(now) {
  const cutoff = now - CONFIG.RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const idx = loadJobIndex_();
  const kept = [];
  const props = PropertiesService.getScriptProperties();
  for (let i = 0; i < idx.length; i++) {
    const job = loadJob_(idx[i]);
    if (!job) continue;
    if ((job.state === 'COMPLETED' || job.state === 'FAILED') && job.completedAt && job.completedAt < cutoff) {
      deleteJobPartsFrom_(props, job.jobId, 0);
      continue;
    }
    kept.push(idx[i]);
  }
  if (kept.length !== idx.length) props.setProperty(MASTER_KEYS.JOBS_INDEX, JSON.stringify(kept));
}

function getDailySendCountM_() {
  const key = 'UR_M_SENDS_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  return Number(PropertiesService.getScriptProperties().getProperty(key) || '0');
}

function incrementDailySendCountM_() {
  const props = PropertiesService.getScriptProperties();
  const key = 'UR_M_SENDS_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  const next = Number(props.getProperty(key) || '0') + 1;
  props.setProperty(key, String(next));
  return next;
}

function recordQuotaUsage_(acct, jobId, stage, now) {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(MASTER_KEYS.QUOTA_LOG);
  let entries = [];
  if (raw) { try { entries = JSON.parse(raw); } catch (e) {} }
  const fiveHoursAgo = now - 5 * 60 * 60 * 1000;
  entries = entries.filter(function (e) { return e.ts >= fiveHoursAgo; });
  entries.push({ acct: acct, jobId: jobId, stage: stage, ts: now });
  props.setProperty(MASTER_KEYS.QUOTA_LOG, JSON.stringify(entries));
}

function generateJobId_(now) {
  // Two requests picked up in one tick share `now`; the second would overwrite the first.
  while (loadJob_(formatJobId_(now))) now += 1000;
  return formatJobId_(now);
}

function formatJobId_(now) {
  const d = new Date(now + 9 * 60 * 60 * 1000);
  const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  return (
    'UR-' +
    d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) +
    '-' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds())
  );
}

function formatKst_(ms) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
    ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + ' KST';
}

function formatDateOnly_(ms) { return formatKst_(ms).slice(0, 10); }

function formatDuration_(ms) {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m + 'm ' + (s < 10 ? '0' : '') + s + 's';
}

function sanitizeFilename_(name) {
  return String(name || 'untitled').replace(/[\\/:*?"<>|\n\r]+/g, '_').replace(/\s+/g, '_').replace(/^_+|_+$/g, '') || 'untitled';
}

function logM_(msg) {
  if (CONFIG.DEBUG_LOG) Logger.log('[UR-Master-v7] ' + msg);
}

// ============================================================================
// Setup, Self-Check & HTTPS Web App Endpoint (`doPost`)
// ============================================================================

function setupTrigger() {
  if (!isValidEmail_(CONFIG.MASTER_EMAIL) || !isValidEmail_(CONFIG.WORKER_B_EMAIL)) {
    throw new Error('먼저 CONFIG.MASTER_EMAIL과 CONFIG.WORKER_B_EMAIL을 실제 주소로 수정하세요.');
  }
  removeTriggers();
  ScriptApp.newTrigger('orchestratorTick').timeBased().everyMinutes(CONFIG.IDLE_INTERVAL_MIN).create();
  PropertiesService.getScriptProperties().setProperty(MASTER_KEYS.TRIGGER_MODE, 'IDLE');
  Logger.log('[UR-Master-v7] Adaptive trigger installed (IDLE=' + CONFIG.IDLE_INTERVAL_MIN + 'm, ACTIVE=' + CONFIG.ACTIVE_INTERVAL_MIN + 'm).');
}

function removeTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'orchestratorTick') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function runSelfCheck() {
  const validA = isValidEmail_(CONFIG.MASTER_EMAIL);
  const validB = isValidEmail_(CONFIG.WORKER_B_EMAIL);
  const rootFolder = getOrCreateRootFolder_();
  const drafts = GmailApp.getDrafts().length;
  const hasSecret = Boolean(PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.BRIDGE_SECRET));
  const triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'orchestratorTick';
  }).length;
  const mode = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.TRIGGER_MODE) || 'NONE';

  Logger.log('=== Ultimate Gemini Solver v7 — Master Self-Check ===');
  Logger.log('Master Email: ' + CONFIG.MASTER_EMAIL + (validA ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Worker B Email: ' + CONFIG.WORKER_B_EMAIL + (validB ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Bridge Secret Configured: ' + hasSecret);
  Logger.log('Root Drive Folder: ' + rootFolder.getName() + ' (' + rootFolder.getUrl() + ') [OK]');
  Logger.log('Current Drafts readable: ' + drafts + ' [OK]');
  Logger.log('Triggers: ' + triggers + ' (mode=' + mode + ', idle=' + CONFIG.IDLE_INTERVAL_MIN + 'm)' + (triggers === 1 ? ' [OK]' : ' [Run setupTrigger()]'));
  Logger.log('Canary Gate: ' + (CONFIG.ENABLE_CANARY_GATE ? 'ENABLED' : 'DISABLED') + ' | HTTP Link Audit: ' + (CONFIG.ENABLE_URL_HEALTH_CHECK ? 'ENABLED' : 'DISABLED'));
  if (!validA || !validB) throw new Error('CONFIG.MASTER_EMAIL 및 CONFIG.WORKER_B_EMAIL을 실제 주소로 수정하세요.');
}

function jsonOutM_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let payload;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(raw);
  } catch (err) {
    return jsonOutM_({ ok: false, error: 'INVALID_JSON' });
  }

  const expectedSecret = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.BRIDGE_SECRET) || '';
  if (!expectedSecret || String(payload.secret || '') !== expectedSecret) {
    return jsonOutM_({ ok: false, error: 'UNAUTHORIZED' });
  }

  const action = String(payload.action || 'health');
  if (action === 'health') {
    const idx = loadJobIndex_();
    let active = 0;
    for (let i = 0; i < idx.length; i++) {
      const j = loadJob_(idx[i]);
      if (j && j.state !== 'COMPLETED' && j.state !== 'FAILED') active++;
    }
    return jsonOutM_({
      ok: true,
      version: '7.0',
      account: 'A',
      drafts: (GmailApp.getDrafts() || []).length,
      dailySends: getDailySendCountM_(),
      activeJobs: active,
    });
  }

  if (action === 'wake') {
    orchestratorTick();
    return jsonOutM_({ ok: true, woke: true, woken: true, version: '7.0' });
  }

  if (action === 'publish_job') {
    return jsonOutM_(publishLocalJobToDriveAndDocs_(payload));
  }

  return jsonOutM_({ ok: false, error: 'UNKNOWN_ACTION:' + action });
}

function publishLocalJobToDriveAndDocs_(payload) {
  const now = Date.now();
  const jobId = String(payload.jobId || generateJobId_(now)).trim();
  const title = String(payload.title || 'Untitled Research').trim();
  const finalMarkdown = String(payload.finalMarkdown || '');
  const extraFiles = Array.isArray(payload.extraFiles) ? payload.extraFiles : [];

  if (!finalMarkdown.trim()) return { ok: false, error: 'EMPTY_MARKDOWN' };

  try {
    const rootFolder = getOrCreateRootFolder_();
    const folderName = jobId + '_' + sanitizeFilename_(title).slice(0, 48);
    const jobFolder = rootFolder.createFolder(folderName);

    const mdFileId = saveTextFile_(jobFolder, '00_FINAL_REPORT.md', finalMarkdown);
    for (let i = 0; i < extraFiles.length; i++) {
      const ef = extraFiles[i];
      if (ef && ef.name && ef.content !== undefined) {
        saveTextFile_(jobFolder, String(ef.name), String(ef.content));
      }
    }

    const fakeJob = {
      jobId: jobId,
      title: title,
      branch: String(payload.branch || 'LOCAL_V7').toUpperCase(),
      callsA: Number(payload.callsA || 0),
      callsB: Number(payload.callsB || 0),
      createdAt: payload.durationMs ? (now - Number(payload.durationMs)) : Number(payload.startedAtMs || now),
      qualityReport: payload.qualityReport || null,
      urlAudit: payload.urlAudit || null,
    };
    const docTitle = '[최종][v7] ' + title + ' (' + jobId + ')';
    const docInfo = createFormattedGoogleDoc_(jobFolder, docTitle, finalMarkdown, fakeJob, now);

    if (payload.sendEmail) {
      try {
        const mdBlob = DriveApp.getFileById(mdFileId).getBlob().setName(jobId + '_FINAL_REPORT.md');
        GmailApp.sendEmail(
          CONFIG.MASTER_EMAIL,
          '[UR 완료][OK] ' + title,
          'JOB_ID: ' + jobId + '\nGOOGLE_DOCS_URL: ' + docInfo.url + '\nDRIVE_FOLDER_URL: ' + jobFolder.getUrl(),
          { attachments: [mdBlob] }
        );
      } catch (mailErr) {
        logM_('Non-fatal publish_job email error: ' + mailErr);
      }
    }

    return {
      ok: true,
      jobId: jobId,
      folder_id: jobFolder.getId(),
      drive_folder_url: jobFolder.getUrl(),
      doc_id: docInfo.id,
      google_docs_url: docInfo.url,
      md_file_id: mdFileId,
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
