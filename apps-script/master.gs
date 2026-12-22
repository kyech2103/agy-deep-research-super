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
 *   Wave 1 (4~6 Parallel Workers across 12 Cooldown-Aware `4 Neon` Slots):
 *     • BONE_SPEC || FLESH_ISSUES || PLANB_SPOF || CONTRADICTION (+ SECURITY_POLICY || COST_LATENCY in ultra)
 *     • 4-Layer Jina Orthogonality + Reject-First Evidence + Beast Mode on hard constraints
 *     • Straggler Quorum Grace (proceeds 3m after quorum; late stragglers quarantined cleanly)
 *   Markov Barrier Reflection (0s / $0 Code Compaction):
 *     • `ALREADY_VISITED_URLS`, `uncovered_aspects`, `active_disputes`, `source_confidence_summary`,
 *       parallel `UrlFetchApp.fetchAll` dead-404 quarantine, `LOCK/KILL/WALL` State Graph
 *   Wave 2 (2 Parallel Workers — skipped in quick mode):
 *     • W2_PRIMARY_CRITIC || W2_PLANB_VERIFIER (Zero-Shared-SPOF proof + blind-spot closure)
 *   Wave 3 (Clean Synthesis Judge + `0.95x` Anti-Shrink Base + `## 0.` Top Errata):
 *     • `SYNTH_JUDGE` (or `DEEP_BREAK_FINAL` in RAW_A2A mode)
 *   Wave 3.5 (Conditional Closed-Loop QA — triggered ONLY when 8-Gate < 8/8 or FAIL):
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
  DEFAULT_MAX_CALLS_PER_JOB: 10,
  ULTRA_MAX_CALLS_PER_JOB: 12,
  EST_QUOTA_PCT_PER_CALL_A: 4.5,
  EST_QUOTA_PCT_PER_CALL_B: 3.5,

  // Stage Timeouts & Self-Healing Auto-Nudge (minutes)
  AUTO_NUDGE_MIN: 10,
  STAGE_HARD_TIMEOUT_MIN: 24,

  // Quality Gate & Flash-Lite Canary Thresholds
  MIN_FINAL_CHARS: 5500,
  MIN_QUICK_CHARS: 3200,
  MIN_RAW_CHARS: 2200,
  MIN_FINAL_URLS: 6,
  MIN_QUICK_URLS: 4,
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
const PLAN_RE = /^\[UR-PLAN(?:-(QUICK|FAST|SUPER|MAX|ULTRA|RAW|RAW-QUICK|RAW-MAX|RAW-ULTRA))?\]\s*(.*)$/i;
const START_RE = /^\[UR-(START|QUICK|FAST|SUPER|MAX|ULTRA|RAW|RAW-QUICK|RAW-MAX|RAW-ULTRA)\]\s*(.*)$/i;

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
// Mode Resolution & Step 1 Trigger Detection
// ============================================================================

function resolveRunProfile_(rawTag) {
  const t = String(rawTag || '').toUpperCase().trim();
  const rawA2A = t.indexOf('RAW') !== -1;
  // FAST/SUPER/MAX are retired names that already-installed Gems may still send.
  const mode = t.indexOf('QUICK') !== -1 || t === 'FAST' ? 'quick' : 'ultra';
  return { mode: mode, rawA2A: rawA2A, allowUltra: mode === 'ultra' };
}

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

    const prof = resolveRunProfile_(match[1] || '');
    const title = (match[2] || 'Untitled Research').trim();
    const cleaned = rawBody.replace(/===END_UR_PLAN===/g, '').trim();
    const parsed = parsePlanDocument_(cleaned, title);

    const job = createAndLaunchJobV7_(
      title,
      parsed.problemBrief,
      parsed.scoutFocus,
      parsed.trackAFocus,
      parsed.trackBFocus,
      'CHAT_PLAN_DRAFT',
      prof,
      '',
      now
    );

    draft.deleteDraft();
    logM_('Launched Cloud v7 job ' + job.jobId + ' (' + prof.mode + ', rawA2A=' + prof.rawA2A + ') from draft.');
  }
}

function detectEmailStartTriggers_(now) {
  const subjects = [
    '[UR-START]', '[UR-QUICK]', '[UR-FAST]', '[UR-SUPER]', '[UR-MAX]',
    '[UR-ULTRA]', '[UR-RAW]', '[UR-RAW-QUICK]', '[UR-RAW-MAX]', '[UR-RAW-ULTRA]'
  ];
  const query =
    'in:inbox is:unread (' +
    subjects.map(function (s) { return 'subject:"' + s + '"'; }).join(' OR ') +
    ')';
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

    const prof = resolveRunProfile_(match[1]);
    const title = (match[2] || 'Untitled Problem').trim();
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
      prof,
      clientReqId,
      now
    );

    thread.markRead();
    if (processedLabel) thread.addLabel(processedLabel);
    thread.moveToArchive();
    logM_('Launched Cloud v7 job ' + job.jobId + ' (' + prof.mode + ') from ' + sourceTag + ' (' + sender + ').');
  }
}

// ============================================================================
// Wave 0 Zero-Cost Intelligence: Pre-Scout, Aspect Extractor, STORM Personas
// ============================================================================

function extractRequiredAspects_(problemText, title) {
  const src = String(problemText || '') + '\n' + String(title || '');
  const aspects = [];
  const seen = new Set();

  function addAspect(raw) {
    const cleaned = String(raw || '')
      .replace(/^[-*•\d.)\s]+/, '')
      .replace(/[`*_#]/g, '')
      .trim();
    if (cleaned.length < 6) return;
    const key = cleaned.toLowerCase().slice(0, 64);
    if (!seen.has(key)) {
      seen.add(key);
      aspects.push(cleaned.slice(0, 140));
    }
  }

  const lines = src.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || /^#{1,4}\s/.test(line)) continue;
    if (/^(?:\d+[.)]\s+|[-*•]\s+)/.test(line) || /[?？]$/.test(line)) {
      addAspect(line);
    } else if (/(?:비교|차이|한계|비용|보안|성능|아키텍처|장단점|마이그레이션|해결|전략)/.test(line) && line.length <= 160) {
      addAspect(line);
    }
  }

  // Fallback: split sentences with safe comma boundaries (avoid splitting "1,000원" -> "000원")
  if (aspects.length === 0) {
    const chunks = String(problemText || title || '')
      .split(/(?<![0-9]),(?!\d)|[;\n.?!]+/)
      .map(function (c) { return c.trim(); })
      .filter(function (c) { return c.length >= 6; });
    for (let i = 0; i < Math.min(4, chunks.length); i++) {
      addAspect(chunks[i]);
    }
  }

  return aspects.slice(0, 12);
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

function pickStormPersonas_(problemText, title) {
  const txt = (String(title || '') + ' ' + String(problemText || '')).toLowerCase();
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

function getWave1RoleList_(mode) {
  if (mode === 'ultra') {
    return [
      'W1_BONE_SPEC',
      'W1_FLESH_ISSUES',
      'W1_PLANB_SPOF',
      'W1_CONTRADICTION',
      'W1_SECURITY_POLICY',
      'W1_COST_LATENCY',
    ];
  }
  return ['W1_BONE_SPEC', 'W1_FLESH_ISSUES', 'W1_PLANB_SPOF', 'W1_CONTRADICTION'];
}

function createAndLaunchJobV7_(
  title,
  problemBrief,
  scoutFocus,
  trackAFocus,
  trackBFocus,
  source,
  prof,
  clientReqId,
  now
) {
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
    '\n- Mode: `' + prof.mode.toUpperCase() + '` | RAW_A2A: `' + Boolean(prof.rawA2A) + '`' +
    '\n- Architecture: `Cloud v7 (Pre-Scout + Wave 1 Hyper-Parallel -> Markov Barrier -> Conditional Wave 2 Duel -> Wave 3 Synth -> Conditional Wave 3.5 QA)`' +
    '\n- Created: `' + formatKst_(now) + '`' +
    '\n\n## Required Aspects (8-Gate Tracked)\n' +
    requiredAspects.map(function (a, idx) { return (idx + 1) + '. ' + a; }).join('\n') +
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

  const w1Roles = getWave1RoleList_(prof.mode);
  const w1Status = {};
  for (let i = 0; i < w1Roles.length; i++) {
    w1Status[w1Roles[i]] = { dispatched: false, received: false, fileId: '', acct: '', slot: -1 };
  }

  const job = {
    version: 'v7-cloud-3wave',
    jobId: jobId,
    clientReqId: clientReqId || '',
    title: title,
    source: source,
    mode: prof.mode,
    rawA2A: Boolean(prof.rawA2A),
    allowUltra: Boolean(prof.allowUltra),
    state: 'WAVE1_DISCOVERY',
    branch: 'CLOUD_V7_' + prof.mode.toUpperCase(),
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
    w2Skipped: false,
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
    timeline: ['[' + formatKst_(now) + '] Cloud v7 Job started (mode=' + prof.mode + ', rawA2A=' + Boolean(prof.rawA2A) + ')'],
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
    const body = sanitizeText_(getMsgPlain_(msg));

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

function validateDraftCanaryV7_(stage, text) {
  if (!CONFIG.ENABLE_CANARY_GATE) return { ok: true };
  const skip = { SYNTH_JUDGE: 1, DEEP_BREAK_FINAL: 1, QA_PATCH_MERGE: 1 };
  if (skip[stage]) return { ok: true };

  const body = String(text || '');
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
  const canary = validateDraftCanaryV7_(stage, body);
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
  if (job.state === 'WAVE3_JUDGE' && (stage === 'SYNTH_JUDGE' || stage === 'DEEP_BREAK_FINAL')) {
    job.w3Received = true;
    job.files.w3Judge = saveTextFile_(folder, 'w3_synth_judge.md', body);
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 3 ' + stage + ' arrived (' + body.length + ' chars)');

    if (job.rawA2A) {
      finalizeRawA2AJobV7_(job, body, now);
      saveJob_(job);
      return true;
    }

    const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(body) : null;
    job.urlAudit = urlAudit;
    const gate = evaluateEightGateAudit_(job, body, urlAudit, { isWave35: false });
    job.qualityReport = gate;

    if (gate.passed && gate.score >= 8) {
      finalizeHumanJobV7_(job, body, '', now);
    } else {
      job.state = 'WAVE35_CLOSED_LOOP_QA';
      job.stageStartedAt = now;
      job.nudgeSentStage = '';
      pushWarning_(job, '[WAVE3.5_TRIGGER] 8-Gate 점수 ' + gate.score + '/8 (' + gate.failedReasons.join('; ') + ') -> Closed-Loop QA 패치 실행');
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
    const mergedBody = applyAntiShrinkAndErrataMerge_(w3Body, body);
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
      reflectWave1AndRoute_(job, now);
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
      const role = job.rawA2A ? 'DEEP_BREAK_FINAL' : 'SYNTH_JUDGE';
      dispatchStageEmailV7_(job, 'A', role, buildWave3JudgePayload_(job), now, { isNudge: true });
      pushTimeline_(job, '[' + formatKst_(now) + '] Auto-nudge sent for Wave 3 ' + role);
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

function reflectWave1AndRoute_(job, now) {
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
    source_confidence_summary: w1UrlAudit
      ? 'W1 live=' + w1UrlAudit.ok + ', restricted=' + w1UrlAudit.restricted + ', dead404=' + w1UrlAudit.dead.length
      : 'URL check disabled',
  };
  writeDriveContentIfChanged_(job.files.reflection, JSON.stringify(reflectionObj, null, 2));

  if (job.mode === 'quick') {
    job.w2Skipped = true;
    pushTimeline_(job, '[' + formatKst_(now) + '] Markov Reflection: ' + reflectionObj.coverage_ratio + ' covered -> skipping Wave 2 directly to Wave 3');
    transitionToWave3_(job, now);
    return;
  }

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
  job.state = 'WAVE3_JUDGE';
  job.stageStartedAt = now;
  job.nudgeSentStage = '';
  const role = job.rawA2A ? 'DEEP_BREAK_FINAL' : 'SYNTH_JUDGE';
  dispatchStageEmailV7_(job, 'A', role, buildWave3JudgePayload_(job), now, { isNudge: false });
  job.w3Dispatched = true;
  pushTimeline_(job, '[' + formatKst_(now) + '] Dispatched Wave 3 ' + role);
}

// ============================================================================
// Prompt Builders (9 Verified Benchmark Techniques)
// ============================================================================

function buildWave1RolePayload_(job, role, idx) {
  const brief = readDriveFile_(job.files.brief);
  const personas = job.personas || [];
  const p = personas.length ? personas[idx % personas.length] : { id: 'GENERAL', name: 'Lead Researcher', lens: 'Primary evidence' };

  const instructionsMap = {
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
  };

  return (
    '## CLOUD V7 WAVE 1: ' + role + ' (BLIND HYPER-PARALLEL WORKER)\n' +
    '- Assigned STORM Persona: `' + p.name + '` (`' + p.id + '`)\n' +
    '- Orthogonality Lens: ' + p.lens + '\n' +
    '- Role Mandate: ' + (instructionsMap[role] || instructionsMap.W1_BONE_SPEC) + '\n' +
    '- Beast Mode & Reject-First Rule: Do NOT trust memory or surface summaries; verify exact quotes (`QUOTE:"..."` >= 5 words) + live `https://` URLs.\n' +
    '- Minimum Output: >= 2,000 chars, structured `LOCK:`, `KILL:`, `WALL:`, `DISPUTE:`, and ledger rows `[E#] | Claim | QUOTE:"..." | https://...`.\n\n' +
    boundText_(brief, 9000)
  );
}

function buildWave2Payload_(job, role) {
  const reflectionRaw = readDriveFile_(job.files.reflection);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 60);
  const stateBlock = buildStateGraphBlock_(job);
  const urlBlock = buildDoNotRevisitBlock_(job);

  const mandate =
    role === 'W2_PRIMARY_CRITIC'
      ? 'Attack the strongest primary approach synthesized from Wave 1, close EVERY `uncovered_aspects` gap, resolve `active_disputes` with new primary URLs, and explicitly forbid reviving anything in `KILLED_GRAVEYARD`.'
      : 'Verify an independent Zero-Shared-SPOF Plan B (`SPOF_DISJOINT_PROOF`), design the 5-minute Cheapest Kill-Test, and independently cross-check questionable Wave 1 citations.';

  return (
    '## CLOUD V7 WAVE 2: ' + role + ' (MARKOV BARRIER DUEL & GAP CLOSURE)\n' +
    '- Mandate: ' + mandate + '\n' +
    '- NEVER re-crawl `ALREADY_VISITED_URLS` unless resolving an active contradiction.\n\n' +
    '## MARKOV REFLECTION STATE (COMPACTED W1 HANDOFF)\n```json\n' + reflectionRaw + '\n```\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## REQUIRED OUTPUT\n1. Gap & Dispute Resolution (`LOCK:`, `KILL:`, `DISPUTE:`)\n2. Verbatim Evidence (`[E#] | Claim | QUOTE:"..." | https://...`)\n3. Actionable Architecture Delta\n'
  );
}

function buildWave3JudgePayload_(job) {
  const brief = readDriveFile_(job.files.brief);
  const reflectionRaw = readDriveFile_(job.files.reflection);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 75);

  const artifactSnippets = [];
  for (let i = 0; i < job.w1Roles.length; i++) {
    const r = job.w1Roles[i];
    if (job.w1Status[r] && job.w1Status[r].fileId) {
      artifactSnippets.push('### ' + r + '\n' + boundText_(readDriveFile_(job.w1Status[r].fileId), 3200));
    }
  }
  const w2Keys = Object.keys(job.w2Status || {});
  for (let i = 0; i < w2Keys.length; i++) {
    const r = w2Keys[i];
    if (job.w2Status[r] && job.w2Status[r].fileId) {
      artifactSnippets.push('### ' + r + '\n' + boundText_(readDriveFile_(job.w2Status[r].fileId), 3500));
    }
  }

  if (job.rawA2A) {
    return (
      '## CLOUD V7 WAVE 3: DEEP_BREAK_FINAL (RAW_A2A CODING-AGENT SPEC)\n' +
      '- Compact technical specification in English/code with zero fluff.\n' +
      '- Address ALL `Required Aspects`, cite live `https://` URLs, include `FINAL_WINNER_SPEC`, `VERIFIED_PLAN_B_SPEC`, `KILLED_AND_TRAP_SUMMARY`, `VERIFIED_URLS`, and `AUDIT_COUNTS`.\n\n' +
      (stateBlock ? stateBlock + '\n\n' : '') +
      (ledgerBlock ? ledgerBlock + '\n\n' : '') +
      '## ORIGINAL PROBLEM\n' + boundText_(brief, 5500) +
      '\n\n## WORKER EVIDENCE\n' + artifactSnippets.join('\n\n')
    );
  }

  return (
    '## CLOUD V7 WAVE 3: SYNTH_JUDGE (CLEAN PLAYBOOK SYNTHESIS)\n' +
    '- Write a complete Korean executive engineering playbook (>= ' + (job.mode === 'quick' ? CONFIG.MIN_QUICK_CHARS : CONFIG.MIN_FINAL_CHARS) + ' chars) covering ALL Required Aspects.\n' +
    '- Mandatory Top Section `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)` summarizing key traps & unverified risks.\n' +
    '- Required Sections:\n' +
    '  - `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)`\n' +
    '  - `## 1. 최종 권장 해법 (Primary Solution)` with numbered `Step 1..N` actionable commands/steps\n' +
    '  - `## 2. 돌파 및 기각 이력 (Breakthrough & Killed Graveyard)`\n' +
    '  - `## 3. 독립 차선책 플랜 B (Zero-Shared-SPOF Plan B)`\n' +
    '  - `## 4. 검증 근거 및 출처 원장 (Verified Sources & Ledger)` with `>= ' + (job.mode === 'quick' ? CONFIG.MIN_QUICK_URLS : CONFIG.MIN_FINAL_URLS) + '` live `https://` URLs + `[E#]` / `QUOTE:"..."`\n' +
    '- STRICT RULE: NEVER revive items in `KILLED_GRAVEYARD` as primary recommendations.\n' +
    '- End with `AUDIT_COUNTS: claims=N, verified_urls=N, killed_respected=N` and `AUDIT_SUMMARY: ...`.\n\n' +
    '## MARKOV REFLECTION\n' + reflectionRaw + '\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    '## PROBLEM BRIEF\n' + boundText_(brief, 5500) +
    '\n\n## COLLECTED WORKER REPORTS\n' + boundText_(artifactSnippets.join('\n\n'), 18000)
  );
}

function buildWave35QaPayload_(job, wave3Body, gate, urlAudit) {
  const deadList = urlAudit && urlAudit.dead && urlAudit.dead.length
    ? urlAudit.dead.map(function (d) { return '- [' + d.code + '] ' + d.url; }).join('\n')
    : '- None';
  return (
    '## CLOUD V7 WAVE 3.5: QA_PATCH_MERGE (CONDITIONAL CLOSED-LOOP FIX)\n' +
    '- Wave 3 scored ' + (gate ? gate.score : 0) + '/8 on the automated 8-Gate Audit.\n' +
    '- Failed Gates: ' + (gate && gate.failedReasons ? gate.failedReasons.join(' | ') : 'UNKNOWN') + '\n' +
    '- Dead 404 URLs to remove/replace:\n' + deadList + '\n' +
    '- ANTI-SHRINK RULE: Output the COMPLETE corrected Korean playbook (>= 95% length of Wave 3, keeping all valid sections and code blocks), update `## 0. 핵심 정정 및 전제 주의사항 (Top Errata)`, fill missing Required Aspects, fix any dead 404 URLs, and remove any leaked killed items.\n\n' +
    '## WAVE 3 DRAFT TO PATCH\n' + boundText_(wave3Body, 60000)
  );
}

// ============================================================================
// 8-Gate Audit, Fixed Aspect/Package/Killed Linters & 0.95x Anti-Shrink
// ============================================================================

function findUncoveredAspects_(aspects, text) {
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
  const minChars = job.rawA2A
    ? CONFIG.MIN_RAW_CHARS
    : (job.mode === 'quick' ? CONFIG.MIN_QUICK_CHARS : CONFIG.MIN_FINAL_CHARS);
  const minUrls = (job.mode === 'quick' || job.rawA2A) ? CONFIG.MIN_QUICK_URLS : CONFIG.MIN_FINAL_URLS;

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
  const urlMatches = clean.match(/https?:\/\/[^\s)>\]"',;`]+/gi) || [];
  const uniqueUrls = new Set(urlMatches).size;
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

  // Gate 6: Citation Grounding (QUOTE / [E#])
  const okGrounding = /(?:QUOTE\s*:\s*"[^"]{15,}"|\[E\d+\])/i.test(clean) || uniqueUrls >= minUrls;
  checks.push({ name: 'citation_grounding', ok: okGrounding });
  if (!okGrounding) failedReasons.push('근거 인용/QUOTE 부족');

  // Gate 7: Killed Graveyard Leak Guard
  const leaks = detectKilledLeaks_(job, clean);
  const okNoLeak = leaks.length === 0;
  checks.push({ name: 'killed_leak_guard', ok: okNoLeak });
  if (!okNoLeak) failedReasons.push('기각 항목 재등장(' + leaks.join(', ') + ')');

  // Gate 8: Audit Metadata & Top Errata
  const hasTopErrata = /##\s*0\.\s*/.test(clean);
  const hasAudit = /AUDIT_COUNTS\s*:/i.test(clean) && /AUDIT_SUMMARY\s*:/i.test(clean);
  const okMeta = hasAudit && (job.rawA2A || hasTopErrata);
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
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|example\.com|example\.org|example\.net|your[-_.]?domain)$/i.test(host)) {
    return true;
  }
  return false;
}

function verifyUrlsHttp_(markdown) {
  const matches = String(markdown || '').match(/https?:\/\/[^\s)>\]"',;`]+/gi) || [];
  const unique = [];
  const seen = new Set();
  for (let i = 0; i < matches.length; i++) {
    const u = matches[i].replace(/[.,;:]+$/, '');
    if (!seen.has(u) && !isPlaceholderUrl_(u)) {
      seen.add(u);
      unique.push(u);
    }
  }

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
        if (/SSL|certificate/i.test(msg)) restricted++;
        else dead.push({ url: url, code: 'ERR:' + msg.slice(0, 60) });
      }
    }
  }

  return { checked: targets.length, totalUnique: unique.length, ok: ok, restricted: restricted, dead: dead };
}

// ============================================================================
// Finalization (Google Docs + Drive Archive + Gmail Notification)
// ============================================================================

function finalizeRawA2AJobV7_(job, wave3Body, now) {
  const folder = DriveApp.getFolderById(job.folderId);
  const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(wave3Body) : null;
  job.urlAudit = urlAudit;

  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 70);
  const bundle =
    '# RAW_A2A CLOUD V7 SOLVER BUNDLE: ' + job.title +
    '\n\n- Job ID: `' + job.jobId + '` | Mode: `' + job.mode + '`' +
    '\n- Calls: Account A `' + job.callsA + '`, Account B `' + job.callsB + '`' +
    (urlAudit ? '\n- HTTP Audit: ok=' + urlAudit.ok + ', restricted=' + urlAudit.restricted + ', dead404=' + urlAudit.dead.length : '') +
    '\n\n' + stateBlock + '\n\n' + ledgerBlock + '\n\n---\n\n' + wave3Body;

  const bundleFileId = saveTextFile_(folder, '00_RAW_A2A_BUNDLE.md', bundle);
  job.state = 'COMPLETED';
  job.completedAt = now;
  pushTimeline_(job, '[' + formatKst_(now) + '] RAW_A2A Cloud v7 bundle completed.');
  writeAuditLogFile_(folder, job, now);

  const mdBlob = DriveApp.getFileById(bundleFileId).getBlob().setName(job.jobId + '_RAW_A2A_BUNDLE.md');
  GmailApp.sendEmail(
    CONFIG.MASTER_EMAIL,
    '[UR 완료][RAW_A2A] ' + job.title,
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
      'JOB_ID: ' + job.jobId + '\nOUTPUT_MODE: RAW_A2A_V7\nDRIVE_FOLDER_URL: ' + job.folderUrl + '\n---\n' +
      boundText_(bundle, 1400),
    { attachments: [mdBlob] }
  );
}

function finalizeHumanJobV7_(job, finalMarkdown, extraNotes, now) {
  const folder = DriveApp.getFolderById(job.folderId);
  let enrichedMd = String(finalMarkdown || '');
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
    '- Mode: ' + (job.mode || 'ultra') + ' (W2_SKIPPED=' + Boolean(job.w2Skipped) + ', W35_QA=' + Boolean(job.w35Dispatched) + ')\n' +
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
      '- Mode: `' + (job.mode || 'ultra') + '` | W2_Skipped: `' + Boolean(job.w2Skipped) + '` | W35_QA: `' + Boolean(job.w35Dispatched) + '`\n' +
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
    '- Must contain >=1,400 chars, >=2 live https:// URLs, and >=2 verbatim 5+ word QUOTE:"..." entries.\n\n';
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
    '\nMODE: ' + String(job.mode || 'ultra').toUpperCase() +
    '\nSLOT: ' + acct + '-S' + slot + (acct !== preferredAcct ? ' (COLD_SPILL_FROM_' + preferredAcct + ')' : '') +
    '\n---\n\n' +
    PINNED_CONSTRAINTS_BLOCK + '\n\n' +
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
      addUniqueBounded_(ledger.entries, '[' + stage + '] ' + line.slice(0, 360), 90);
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

function addUniqueBounded_(arr, item, maxLen) {
  if (!item) return;
  const norm = item.toLowerCase().slice(0, 70);
  for (let i = 0; i < arr.length; i++) {
    if (arr[i].toLowerCase().slice(0, 70) === norm) return;
  }
  arr.push(item.slice(0, 360));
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

// A script property holds 9 KB at most, and a Korean ultra job outgrows that; 2800 chars is under 9 KB in UTF-8.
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
      branch: String(payload.branch || payload.mode || 'LOCAL_V7').toUpperCase(),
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
