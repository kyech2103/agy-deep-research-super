/**
 * Ultimate Gemini Solver v5 — Master Orchestrator (Account A · Pure-Google v5)
 * ----------------------------------------------------------------------------
 * Serverless 2-Account 11~13-Call Adaptive Breakthrough Engine ($0 External API)
 * powered solely by official Google features:
 *   Gmail + Gemini Web Scheduled Actions (4 Neon) + Google Apps Script + Drive/Docs + UrlFetchApp.
 *
 * Pure-Google v5 Architecture (11 calls clean / 13 calls w/ conditional Discard-All Re-Evolution + First-Principles Guards):
 *   Wave 0 (A#1 — Ambiguity & Decomposition Router):
 *     • SPEC_ROUTER: Locks input into SPEC_CONTRACT (SOLUTION_FREE_GOAL vs REQUESTED_MEANS, [REAL_LIMIT|INHERITED_LIMIT|UNVERIFIED]) + <=3 ASSUMPTION_BRANCHES + MODE_S/MODE_P
 *   Wave 1 (A#2 || B#1 PARALLEL — NGT Blind Dual Scout):
 *     • BONE_SCOUT (Official specs/boundaries) || FLESH_SCOUT (GitHub issues/field failures)
 *   Wave 2 (A#3 || B#2 PARALLEL — Absence-First Killer vs Constrained Zero-Shared-SPOF Reframer):
 *     • ADVERSARIAL_KILLER || CONSTRAINED_REFRAMER (3-lock contract + SPOF-disjoint axes)
 *   Wave 3 (A#4 || B#3 PARALLEL — NGT Blind Breakthrough + Meta-Review Injection):
 *     • BREAK_FRONTAL || BREAK_LATERAL
 *   Wave 4 (A#5 || B#4 PARALLEL — Blind Cross-Audit, Dedicated Sniping):
 *     • CROSS_AUDIT_LATERAL (attacks B#3) || CROSS_AUDIT_FRONTAL (attacks A#4)
 *   Wave 4.5 (CONDITIONAL A#6 || B#5 PARALLEL — Discard-All Fresh-Context Re-Evolution):
 *     • Triggered automatically if either Wave 4 verdict != SURVIVED (NEEDS_PATCH / KILLED)
 *     • Discards noisy prior logs; feeds ONLY SPEC_CONTRACT + Raw Ledger + Wave 4 fatal traps
 *     • REEVOLVE_PRIMARY (patches all fatal traps) || REEVOLVE_PLANB_SPOF (Zero-Shared-SPOF Plan B)
 *   Wave 5 (A#6 or A#7 — Anonymized Clean Judge w/ Absence-First Veto + RACE Pairwise + Temporal Drift Check)
 *   Wave 6 (B#5 or B#6 — Independent 3-Tier Triage QA, NO Binary Deletion)
 *
 * Zero-Quota Code Intelligence & Safety Guards:
 *   - Flash-Lite Silent Downgrade Canary Gate (1x auto-retry on degraded drafts, 0% AI quota)
 *   - Diff-Gated Drive Writes (prevents 100-revision auto-purge)
 *   - Append-Only Raw Evidence Ledger (`00_evidence_ledger.json`) & Meta-Review (`00_meta_review.json`)
 *   - Safe Adaptive Polling (15-min idle -> 1-min active) + 145KB Drive offload + Daily 92-send safety cap
 */

const CONFIG = {
  MASTER_EMAIL: 'account_a_master@gmail.com',
  WORKER_B_EMAIL: 'account_b_worker@gmail.com',
  NOTIFY_EMAIL: '',
  MASTER_ALIAS_TAG: 'ur',
  DRIVE_ROOT_FOLDER: 'UltimateResearch',

  // Adaptive Trigger Cadence (minutes)
  IDLE_INTERVAL_MIN: 15,
  ACTIVE_INTERVAL_MIN: 1,

  // Pure-Google v5 Budget (up to 7 calls/acct normal, 8 calls/acct w/ --max; ~25-40% 5h quota actual)
  DEFAULT_MAX_CALLS_PER_ACCOUNT: 7,
  EMERGENCY_MAX_CALLS_PER_ACCOUNT: 8,
  ALLOW_EMERGENCY_EXTRA_CALL: false,

  EST_QUOTA_PCT_PER_CALL_A: 4.5,
  EST_QUOTA_PCT_PER_CALL_B: 3.5,

  COOLDOWN_MS: 0,

  // Stage Timeouts & Self-Healing Auto-Nudge (minutes)
  AUTO_NUDGE_MIN: 10,
  PARALLEL_PARTIAL_TIMEOUT_MIN: 18,
  STAGE_HARD_TIMEOUT_MIN: 24,

  // Quality Gate & Flash-Lite Canary Thresholds
  MIN_FINAL_CHARS: 5500,
  MIN_FINAL_URLS: 6,
  MIN_STAGE_BODY_CHARS: 200,
  ENABLE_CANARY_GATE: true,
  CANARY_MIN_CHARS: 1800,
  CANARY_MIN_QUOTES: 3,
  CANARY_MIN_URLS: 3,

  HANDOFF_MAX_CHARS: 7500,
  MAX_EMAIL_BODY_CHARS: 145000,
  MAX_DAILY_SENDS: 92,

  ENABLE_URL_HEALTH_CHECK: true,
  MAX_URLS_TO_CHECK: 24,

  LABEL_PROCESSED: 'UR/Processed',
  RETENTION_DAYS: 30,
  DEBUG_LOG: true,
};

const MASTER_KEYS = {
  JOBS_INDEX: 'UR_MASTER_JOBS_INDEX',
  JOB_PREFIX: 'UR_JOB_',
  QUOTA_LOG: 'UR_QUOTA_LOG',
  TRIGGER_MODE: 'UR_MASTER_TRIGGER_MODE',
};

const RES_RE = /^\[UR\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$/i;
const PLAN_RE = /^\[UR-PLAN(?:-(MAX|RAW))?\]\s*(.*)$/i;
const START_RE = /^\[UR-(START|MAX|RAW|RAW-MAX)\]\s*(.*)$/i;

const PINNED_CONSTRAINTS_BLOCK = [
  '## PINNED_CONSTRAINTS (IMMUTABLE — DO NOT COMPRESS OR VIOLATE)',
  '- NO_SHELL_OR_PYTHON_EXEC: Never run bash/python/terminal commands.',
  '- GMAIL_DRAFT_ONLY_NEVER_SEND: Save output ONLY to Gmail Drafts with exact REPLY_SUBJECT.',
  '- SOFT_DEADLINE_CIRCUIT_BREAKER: Stop searching at 4 min elapsed OR 24 lookups and save Draft immediately.',
  '- CANARY_MINIMUM: Intermediate waves MUST include >=2500 chars, >=5 unique https:// URLs, and >=5 verbatim 5+ word QUOTE:"..." entries.',
].join('\n');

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
// Step 1: Job Start Triggers (Chat Draft, Email, AGY/Claude Code CLI)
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
      (/##\s*(?:SCOUT|DIRECTIONS|SCOUT_A)/i.test(rawBody) || rawBody.length >= 250);

    if (!hasEndMarker && !hasProblemAndDirection) {
      logM_('Skipping incomplete [UR-PLAN] draft "' + subject + '"');
      continue;
    }

    const flag = (match[1] || '').toUpperCase();
    const allowMax = flag === 'MAX';
    const rawA2A = flag === 'RAW';
    const title = (match[2] || 'Untitled Research').trim();
    const cleaned = rawBody.replace(/===END_UR_PLAN===/g, '').trim();
    const parsed = parsePlanDocument_(cleaned, title);

    const job = createAndLaunchJob_(
      title,
      parsed.problemBrief,
      parsed.scoutFocus,
      parsed.trackAFocus,
      parsed.trackBFocus,
      'CHAT_PLAN_DRAFT',
      allowMax,
      rawA2A,
      '',
      now
    );

    draft.deleteDraft();
    logM_('Launched Pure-Google v5 job ' + job.jobId + ' from [UR-PLAN] draft.');
  }
}

function detectEmailStartTriggers_(now) {
  const query =
    'in:inbox is:unread (subject:"[UR-START]" OR subject:"[UR-MAX]" OR subject:"[UR-RAW]" OR subject:"[UR-RAW-MAX]")';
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

    const modeTag = match[1].toUpperCase();
    const allowMax = modeTag === 'MAX' || modeTag === 'RAW-MAX';
    const rawA2A = modeTag === 'RAW' || modeTag === 'RAW-MAX';
    const title = (match[2] || 'Untitled Problem').trim();
    const rawBody = sanitizeText_(getMsgPlain_(msg));

    const clientReqMatch = rawBody.match(/^CLIENT_REQ_ID\s*:\s*([A-Z0-9_-]+)/im);
    const clientReqId = clientReqMatch ? clientReqMatch[1].trim() : '';
    const userBody = rawBody.replace(/^CLIENT_REQ_ID\s*:[^\n]*\n?/im, '').trim();

    const parsed = parsePlanDocument_(userBody, title);
    const sourceTag = clientReqId ? 'AGENT_CLI_START' : 'EMAIL_START';

    const job = createAndLaunchJob_(
      title,
      parsed.problemBrief,
      parsed.scoutFocus,
      parsed.trackAFocus,
      parsed.trackBFocus,
      sourceTag,
      allowMax,
      rawA2A,
      clientReqId,
      now
    );

    thread.markRead();
    if (processedLabel) thread.addLabel(processedLabel);
    thread.moveToArchive();
    logM_('Launched Pure-Google v5 job ' + job.jobId + ' from ' + sourceTag + ' (' + sender + ', rawA2A=' + rawA2A + ').');
  }
}

function makeParallelWave_(roleA, roleB) {
  return {
    roleA: roleA,
    roleB: roleB,
    dispatchedA: false,
    dispatchedB: false,
    receivedA: false,
    receivedB: false,
    nudgedA: false,
    nudgedB: false,
  };
}

function createAndLaunchJob_(
  title,
  problemBrief,
  scoutFocus,
  trackAFocus,
  trackBFocus,
  source,
  allowMax,
  rawA2A,
  clientReqId,
  now
) {
  const jobId = generateJobId_(now);
  const rootFolder = getOrCreateRootFolder_();
  const safeFolderName = jobId + '_' + sanitizeFilename_(title).slice(0, 48);
  const jobFolder = rootFolder.createFolder(safeFolderName);

  const briefFile = jobFolder.createFile(
    '00_input_brief.md',
    '# Input Brief: ' +
      title +
      '\n\n- Job ID: `' + jobId + '`' +
      '\n- Client Request ID: `' + (clientReqId || 'N/A') + '`' +
      '\n- Trigger Source: `' + source + '`' +
      '\n- Topology: `Pure-Google v5 (Wave 0 SPEC_ROUTER + 6-Wave + Conditional Wave 4.5 Discard-All Re-Evolution + Flash-Lite Canary)`' +
      '\n- Output Mode: `' + (rawA2A ? 'RAW_A2A_V5' : 'HUMAN_PLAYBOOK_DOCS_V5') + '`' +
      '\n- Emergency 8th Slot Allowed: `' + Boolean(allowMax || CONFIG.ALLOW_EMERGENCY_EXTRA_CALL) + '`' +
      '\n- Created: `' + formatKst_(now) + '`' +
      '\n\n## Problem & Criteria\n\n' + problemBrief +
      '\n\n## Initial Scout Focus\n\n' + scoutFocus +
      '\n\n## Track A Focus (Bone / Frontal)\n\n' + trackAFocus +
      '\n\n## Track B Focus (Flesh / Lateral)\n\n' + trackBFocus + '\n',
    MimeType.PLAIN_TEXT
  );

  const urlMemFile = jobFolder.createFile(
    '00_a2a_url_memory.json',
    JSON.stringify({ visited: [], blocked: [] }, null, 2),
    MimeType.PLAIN_TEXT
  );

  const stateGraphFile = jobFolder.createFile(
    '00_state_graph.json',
    JSON.stringify({ lockedAxioms: [], killedGraveyard: [], activeWalls: [] }, null, 2),
    MimeType.PLAIN_TEXT
  );

  const ledgerFile = jobFolder.createFile(
    '00_evidence_ledger.json',
    JSON.stringify({ entries: [], unknownUnknowns: [] }, null, 2),
    MimeType.PLAIN_TEXT
  );

  const metaReviewFile = jobFolder.createFile(
    '00_meta_review.json',
    JSON.stringify({ rules: [] }, null, 2),
    MimeType.PLAIN_TEXT
  );

  const job = {
    version: 'v5-pure-google',
    jobId: jobId,
    clientReqId: clientReqId || '',
    title: title,
    source: source,
    rawA2A: Boolean(rawA2A),
    allowEmergencyExtra: Boolean(allowMax || CONFIG.ALLOW_EMERGENCY_EXTRA_CALL),
    state: 'WAVE0_SPEC_RUNNING',
    branch: 'PURE_GOOGLE_V5',
    executionMode: 'MODE_P', // updated by Wave 0 SPEC_ROUTER ('MODE_S' | 'MODE_P')
    verdictFrontal: '',
    verdictLateral: '',
    reevolveTriggered: false,
    qaVerdict: '',
    canaryRetried: {},
    canaryAlertsCount: 0,
    folderId: jobFolder.getId(),
    folderUrl: jobFolder.getUrl(),
    files: {
      brief: briefFile.getId(),
      urlMemory: urlMemFile.getId(),
      stateGraph: stateGraphFile.getId(),
      evidenceLedger: ledgerFile.getId(),
      metaReview: metaReviewFile.getId(),
    },
    waves: {
      w1: makeParallelWave_('BONE_SCOUT', 'FLESH_SCOUT'),
      w2: makeParallelWave_('ADVERSARIAL_KILLER', 'CONSTRAINED_REFRAMER'),
      w3: makeParallelWave_('BREAK_FRONTAL', 'BREAK_LATERAL'),
      w4: makeParallelWave_('CROSS_AUDIT_LATERAL', 'CROSS_AUDIT_FRONTAL'),
      w45: makeParallelWave_('REEVOLVE_PRIMARY', 'REEVOLVE_PLANB_SPOF'),
    },
    callsA: 0,
    callsB: 0,
    createdAt: now,
    stageStartedAt: now,
    lastSentA: 0,
    lastSentB: 0,
    lastFinishedA: 0,
    lastFinishedB: 0,
    nudgeSentStage: '',
    qualityRetryCount: 0,
    qualityReport: null,
    urlAudit: null,
    warnings: [],
    timeline: ['[' + formatKst_(now) + '] Job started (' + source + ', Pure-Google v5, rawA2A=' + Boolean(rawA2A) + ')'],
    completedAt: 0,
  };

  // Wave 0: Dispatch SPEC_ROUTER to Account A (A#1) to lock SPEC_CONTRACT & MODE_S/MODE_P
  dispatchStageEmail_(job, 'A', 'SPEC_ROUTER', buildWave0SpecRouterPayload_(job, problemBrief, trackAFocus, trackBFocus), now);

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
    const stage = match[2].toUpperCase();
    const body = sanitizeText_(getMsgPlain_(msg));

    if (body.length < CONFIG.MIN_STAGE_BODY_CHARS) {
      logM_('Account A draft too short (' + body.length + ' chars) for ' + jobId + ':' + stage);
      continue;
    }

    if (ingestStageResult_(jobId, stage, 'A', body, now)) {
      draft.deleteDraft();
      archiveMasterRequestThread_(jobId, stage);
    }
  }
}

function collectAccountBInboxResults_(now) {
  const query = 'in:inbox is:unread subject:"[UR][RES]"';
  const threads = GmailApp.search(query, 0, 20);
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
    const stage = match[2].toUpperCase();
    const body = sanitizeText_(getMsgPlain_(msg));

    if (body.length < CONFIG.MIN_STAGE_BODY_CHARS) {
      logM_('Account B reply too short (' + body.length + ' chars) for ' + jobId + ':' + stage);
      continue;
    }

    if (ingestStageResult_(jobId, stage, 'B', body, now)) {
      thread.markRead();
      if (processedLabel) thread.addLabel(processedLabel);
      thread.moveToArchive();
    }
  }
}

function pushTimeline_(job, entry) {
  job.timeline = job.timeline || [];
  job.timeline.push(entry);
  if (job.timeline.length > 55) job.timeline = job.timeline.slice(-55);
}

function pushWarning_(job, entry) {
  job.warnings = job.warnings || [];
  job.warnings.push(entry);
  if (job.warnings.length > 20) job.warnings = job.warnings.slice(-20);
}

/**
 * Flash-Lite Silent Downgrade Canary Gate (0% AI quota)
 * Checks length, unique 5+ word QUOTE:"...", and unique https:// URLs on intermediate A2A waves.
 */
function validateDraftCanaryV5_(stage, text) {
  if (!CONFIG.ENABLE_CANARY_GATE) return { ok: true };
  const skipStages = { SPEC_ROUTER: 1, CLEAN_JUDGE: 1, JUDGE: 1, JUDGE_REWRITE: 1, TRIAGE_QA: 1, DEEP_BREAK_FINAL: 1 };
  if (skipStages[stage]) return { ok: true };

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

  const urls = new Set((body.match(/https:\/\/[^\s|)>\]"',;`]+/gi) || []).map(function (u) { return u.replace(/[.,;:]+$/, ''); }));
  if (urls.size < CONFIG.CANARY_MIN_URLS) {
    return { ok: false, reason: 'UNIQUE_URLS_LOW (' + urls.size + '<' + CONFIG.CANARY_MIN_URLS + ')' };
  }

  return { ok: true };
}

function ingestStageResult_(jobId, stage, account, body, now) {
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

  // Flash-Lite Silent Downgrade Canary Gate (1x auto-retry per stage, never deadlocks!)
  const canary = validateDraftCanaryV5_(stage, body);
  if (!canary.ok) {
    job.canaryAlertsCount = (job.canaryAlertsCount || 0) + 1;
    job.canaryRetried = job.canaryRetried || {};
    if (!job.canaryRetried[stage]) {
      job.canaryRetried[stage] = true;
      pushWarning_(job, '[CANARY_RETRY] ' + stage + ' 무음 강등/부실 의심(' + canary.reason + ') -> 1회 자동 재요청');
      pushTimeline_(job, '[' + formatKst_(now) + '] CANARY REJECT ' + stage + ' (' + canary.reason + ') -> auto-retrying');
      reDispatchCanaryStage_(job, account, stage, canary.reason, now);
      saveJob_(job);
      return true; // consume degraded draft so it is deleted/archived cleanly
    } else {
      pushWarning_(job, '[CANARY_PASS_2ND] ' + stage + ' 재시도 후에도 미달(' + canary.reason + ') -> 교착 방지로 통과');
    }
  }

  // Code-managed zero-quota memory updates (Diff-Gated Drive writes)
  if (stage !== 'CLEAN_JUDGE' && stage !== 'JUDGE' && stage !== 'JUDGE_REWRITE' && stage !== 'TRIAGE_QA') {
    updateA2AUrlMemory_(job, body);
    updateStateGraph_(job, body);
    updateEvidenceLedger_(job, body, stage);
    updateMetaReview_(job, body, stage);
  }

  const folder = DriveApp.getFolderById(job.folderId);

  // --- Wave 0: SPEC_ROUTER (A#1) -> Locks SPEC_CONTRACT + MODE_S/MODE_P -> Wave 1 ---
  if (stage === 'SPEC_ROUTER' && job.state === 'WAVE0_SPEC_RUNNING') {
    job.files.specContract = saveTextFile_(folder, '00_spec_contract.md', body);
    job.executionMode = parseExecutionMode_(body);
    job.branch = 'PURE_GOOGLE_V5_' + job.executionMode;
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 0 SPEC_ROUTER arrived -> mode=' + job.executionMode + ' (' + body.length + ' chars)');
    job.state = 'WAVE1_PARALLEL_ACTIVE';
    job.stageStartedAt = now;
    job.nudgeSentStage = '';
    saveJob_(job);
    return true;
  }

  // --- Wave 1: BONE_SCOUT || FLESH_SCOUT ---
  if (job.state === 'WAVE1_PARALLEL_ACTIVE') {
    return ingestParallelSlot_(job, folder, 'w1', stage, body, now, {
      fileA: '01a_wave1_bone_scout_a.md',
      keyA: 'w1Bone',
      fileB: '01b_wave1_flesh_scout_b.md',
      keyB: 'w1Flesh',
      nextState: 'WAVE2_PARALLEL_ACTIVE',
    });
  }

  // --- Wave 2: ADVERSARIAL_KILLER || CONSTRAINED_REFRAMER ---
  if (job.state === 'WAVE2_PARALLEL_ACTIVE') {
    return ingestParallelSlot_(job, folder, 'w2', stage, body, now, {
      fileA: '02a_wave2_killer_a.md',
      keyA: 'w2Killer',
      fileB: '02b_wave2_reframer_b.md',
      keyB: 'w2Reframer',
      nextState: 'WAVE3_PARALLEL_ACTIVE',
    });
  }

  // --- Wave 3: BREAK_FRONTAL || BREAK_LATERAL ---
  if (job.state === 'WAVE3_PARALLEL_ACTIVE') {
    return ingestParallelSlot_(job, folder, 'w3', stage, body, now, {
      fileA: '03a_wave3_break_frontal_a.md',
      keyA: 'w3Frontal',
      fileB: '03b_wave3_break_lateral_b.md',
      keyB: 'w3Lateral',
      nextState: 'WAVE4_PARALLEL_ACTIVE',
    });
  }

  // --- Wave 4: CROSS_AUDIT_LATERAL (A) || CROSS_AUDIT_FRONTAL (B) -> Conditional Wave 4.5 Gate! ---
  if (job.state === 'WAVE4_PARALLEL_ACTIVE') {
    if (stage === 'CROSS_AUDIT_LATERAL') job.verdictLateral = parseTargetVerdict_(body);
    if (stage === 'CROSS_AUDIT_FRONTAL') job.verdictFrontal = parseTargetVerdict_(body);

    const w4 = job.waves.w4;
    let ingested = false;
    if (stage === w4.roleA && !w4.receivedA) {
      job.files.w4AuditLateral = saveTextFile_(folder, '04a_wave4_audit_lateral_a.md', body);
      w4.receivedA = true;
      pushTimeline_(job, '[' + formatKst_(now) + '] W4-A CROSS_AUDIT_LATERAL arrived -> verdict=' + job.verdictLateral);
      ingested = true;
    } else if (stage === w4.roleB && !w4.receivedB) {
      job.files.w4AuditFrontal = saveTextFile_(folder, '04b_wave4_audit_frontal_b.md', body);
      w4.receivedB = true;
      pushTimeline_(job, '[' + formatKst_(now) + '] W4-B CROSS_AUDIT_FRONTAL arrived -> verdict=' + job.verdictFrontal);
      ingested = true;
    }

    if (ingested) {
      if (w4.receivedA && w4.receivedB) {
        routeAfterWave4_(job, now);
      }
      saveJob_(job);
      return true;
    }
    return false;
  }

  // --- Wave 4.5 (Conditional): REEVOLVE_PRIMARY (A) || REEVOLVE_PLANB_SPOF (B) ---
  if (job.state === 'WAVE45_REEVOLVE_ACTIVE') {
    return ingestParallelSlot_(job, folder, 'w45', stage, body, now, {
      fileA: '045a_wave45_reevolve_primary_a.md',
      keyA: 'w45Primary',
      fileB: '045b_wave45_reevolve_planb_spof_b.md',
      keyB: 'w45PlanB',
      nextState: 'WAVE5_JUDGE_WAIT',
    });
  }

  // --- Wave 5: RAW_A2A DEEP_BREAK_FINAL ---
  if (stage === 'DEEP_BREAK_FINAL' && job.state === 'WAVE5_JUDGE_RUNNING') {
    job.files.finalDraft = saveTextFile_(folder, '05_wave5_deep_break_final_a.md', body);
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 5 DEEP_BREAK_FINAL (RAW_A2A) arrived (' + body.length + ' chars)');
    finalizeRawA2AJob_(job, body, now);
    saveJob_(job);
    return true;
  }

  // --- Wave 5: CLEAN_JUDGE or Emergency JUDGE_REWRITE ---
  if (
    (stage === 'CLEAN_JUDGE' || stage === 'JUDGE' || stage === 'JUDGE_REWRITE') &&
    (job.state === 'WAVE5_JUDGE_RUNNING' || job.state === 'QUALITY_RETRY_RUNNING')
  ) {
    const fname = stage === 'JUDGE_REWRITE' ? '05_wave5_clean_judge_v2_rewrite.md' : '05_wave5_clean_judge_v1.md';
    job.files.finalDraft = saveTextFile_(folder, fname, body);

    const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(body) : null;
    job.urlAudit = urlAudit;

    const qResult = evaluateQualityGate_(body, urlAudit);
    job.qualityReport = qResult;
    pushTimeline_(
      job,
      '[' + formatKst_(now) + '] Wave 5 ' + stage + ' arrived -> QualityGate ' +
        (qResult.passed ? 'PASS' : 'FAIL') + ' (' + qResult.score + '/' + qResult.maxScore + ')' +
        (urlAudit ? ' | URLs ok=' + urlAudit.ok + ' restricted=' + urlAudit.restricted + ' dead404=' + urlAudit.dead.length : '')
    );

    if (!qResult.passed && job.qualityRetryCount < 1 && job.allowEmergencyExtra) {
      const retryAcct = pickQualityRetryAccount_(job);
      if (retryAcct) {
        job.qualityRetryCount += 1;
        job.retryTargetAccount = retryAcct;
        pushWarning_(job, '품질 게이트 미달(' + qResult.failedReasons.join(', ') + ') -> Account ' + retryAcct + ' 비상 재작성 1회');
        job.state = 'QUALITY_RETRY_WAIT';
        job.stageStartedAt = now;
        saveJob_(job);
        return true;
      }
    }

    job.state = 'WAVE6_QA_WAIT';
    job.stageStartedAt = now;
    saveJob_(job);
    return true;
  }

  // --- Wave 6: Independent 3-Tier TRIAGE_QA ---
  if (stage === 'TRIAGE_QA' && job.state === 'WAVE6_QA_RUNNING') {
    job.files.triageQa = saveTextFile_(folder, '06_wave6_triage_qa_b.md', body);
    job.qaVerdict = parseQaVerdict_(body);
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 6 TRIAGE_QA arrived -> verdict=' + job.qaVerdict);
    const judgeBody = readDriveFile_(job.files.finalDraft);
    finalizeHumanJob_(job, judgeBody, body, now);
    saveJob_(job);
    return true;
  }

  logM_('Unexpected stage ' + stage + ' while job ' + jobId + ' is in state ' + job.state);
  return false;
}

function routeAfterWave4_(job, now) {
  const needReevolve = job.verdictFrontal !== 'SURVIVED' || job.verdictLateral !== 'SURVIVED';
  if (needReevolve) {
    job.reevolveTriggered = true;
    job.state = 'WAVE45_REEVOLVE_ACTIVE';
    pushTimeline_(
      job,
      '[' + formatKst_(now) + '] Wave 4 Gate -> TRIGGERING Wave 4.5 Discard-All Re-Evolution (Frontal=' +
        (job.verdictFrontal || 'UNKNOWN') + ', Lateral=' + (job.verdictLateral || 'UNKNOWN') + ')'
    );
  } else {
    job.reevolveTriggered = false;
    job.state = 'WAVE5_JUDGE_WAIT';
    pushTimeline_(job, '[' + formatKst_(now) + '] Wave 4 Gate -> Both SURVIVED! Skipping Wave 4.5 -> Wave 5 Clean Judge');
  }
  job.stageStartedAt = now;
  job.nudgeSentStage = '';
}

function ingestParallelSlot_(job, folder, waveKey, stage, body, now, spec) {
  const w = job.waves[waveKey];
  if (stage === w.roleA && !w.receivedA) {
    job.files[spec.keyA] = saveTextFile_(folder, spec.fileA, body);
    w.receivedA = true;
    pushTimeline_(job, '[' + formatKst_(now) + '] ' + waveKey.toUpperCase() + '-A ' + stage + ' arrived (' + body.length + ' chars)');
    if (w.receivedA && w.receivedB) {
      job.state = spec.nextState;
      job.stageStartedAt = now;
      job.nudgeSentStage = '';
    }
    saveJob_(job);
    return true;
  }
  if (stage === w.roleB && !w.receivedB) {
    job.files[spec.keyB] = saveTextFile_(folder, spec.fileB, body);
    w.receivedB = true;
    pushTimeline_(job, '[' + formatKst_(now) + '] ' + waveKey.toUpperCase() + '-B ' + stage + ' arrived (' + body.length + ' chars)');
    if (w.receivedA && w.receivedB) {
      job.state = spec.nextState;
      job.stageStartedAt = now;
      job.nudgeSentStage = '';
    }
    saveJob_(job);
    return true;
  }
  return false;
}

// ============================================================================
// Step 3: State Machine Advancement (Wave 0 + Parallel Waves 1~4.5 + Wave 5~6)
// ============================================================================

function advanceActiveJobs_(now) {
  const jobIds = loadJobIndex_();
  let activeCount = 0;

  for (let i = 0; i < jobIds.length; i++) {
    const job = loadJob_(jobIds[i]);
    if (!job || job.state === 'COMPLETED' || job.state === 'FAILED') continue;

    // Parallel Waves 1, 2, 3, 4, 4.5
    const parallelSpecs = [
      { state: 'WAVE1_PARALLEL_ACTIVE', waveKey: 'w1', nextState: 'WAVE2_PARALLEL_ACTIVE' },
      { state: 'WAVE2_PARALLEL_ACTIVE', waveKey: 'w2', nextState: 'WAVE3_PARALLEL_ACTIVE' },
      { state: 'WAVE3_PARALLEL_ACTIVE', waveKey: 'w3', nextState: 'WAVE4_PARALLEL_ACTIVE' },
      { state: 'WAVE4_PARALLEL_ACTIVE', waveKey: 'w4', nextState: '__AFTER_WAVE4__' },
      { state: 'WAVE45_REEVOLVE_ACTIVE', waveKey: 'w45', nextState: 'WAVE5_JUDGE_WAIT' },
    ];

    let handledParallel = false;
    for (let p = 0; p < parallelSpecs.length; p++) {
      const ps = parallelSpecs[p];
      if (job.state === ps.state) {
        advanceParallelWave_(job, ps.waveKey, ps.nextState, now);
        handledParallel = true;
        if (job.state === 'COMPLETED' || job.state === 'FAILED') break;
      }
    }
    if (job.state === 'COMPLETED' || job.state === 'FAILED') continue;
    if (handledParallel && job.state !== 'WAVE5_JUDGE_WAIT') {
      activeCount++;
      continue;
    }

    const elapsedMin = (now - job.stageStartedAt) / 60000;

    // --- Wave 5 Dispatch: CLEAN_JUDGE or DEEP_BREAK_FINAL -> Account A ---
    if (job.state === 'WAVE5_JUDGE_WAIT') {
      if (isCooledDown_(job, 'A', now)) {
        const role = job.rawA2A ? 'DEEP_BREAK_FINAL' : 'CLEAN_JUDGE';
        const payload = job.rawA2A ? buildWave5RawFinalPayload_(job) : buildWave5CleanJudgePayload_(job, null);
        dispatchStageEmail_(job, 'A', role, payload, now);
        job.state = 'WAVE5_JUDGE_RUNNING';
        job.stageStartedAt = now;
        job.nudgeSentStage = '';
        saveJob_(job);
      }
      activeCount++;
      continue;
    }

    // --- Optional Emergency Quality Retry Dispatch ---
    if (job.state === 'QUALITY_RETRY_WAIT') {
      const retryAcct = job.retryTargetAccount || 'A';
      if (isCooledDown_(job, retryAcct, now)) {
        dispatchStageEmail_(job, retryAcct, 'JUDGE_REWRITE', buildWave5CleanJudgePayload_(job, job.qualityReport), now);
        job.state = 'QUALITY_RETRY_RUNNING';
        job.stageStartedAt = now;
        job.nudgeSentStage = '';
        saveJob_(job);
      }
      activeCount++;
      continue;
    }

    // --- Wave 6 Dispatch: Independent 3-Tier TRIAGE_QA -> Account B ---
    if (job.state === 'WAVE6_QA_WAIT') {
      if (isCooledDown_(job, 'B', now)) {
        dispatchStageEmail_(job, 'B', 'TRIAGE_QA', buildWave6TriageQaPayload_(job), now);
        job.state = 'WAVE6_QA_RUNNING';
        job.stageStartedAt = now;
        job.nudgeSentStage = '';
        saveJob_(job);
      }
      activeCount++;
      continue;
    }

    // --- Auto-Nudge for Sequential Running States (Wave 0, 5, 6, Retry) ---
    if (
      /_RUNNING$/.test(job.state) &&
      CONFIG.AUTO_NUDGE_MIN > 0 &&
      elapsedMin >= CONFIG.AUTO_NUDGE_MIN &&
      elapsedMin < CONFIG.STAGE_HARD_TIMEOUT_MIN &&
      job.nudgeSentStage !== job.state
    ) {
      nudgeStalledSequentialStage_(job, now);
      saveJob_(job);
      activeCount++;
      continue;
    }

    // --- Hard Timeout Guard for Sequential Running States ---
    if (/_RUNNING$/.test(job.state) && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN) {
      handleStageHardTimeout_(job, now);
      saveJob_(job);
      if (job.state !== 'COMPLETED' && job.state !== 'FAILED') activeCount++;
      continue;
    }

    activeCount++;
  }

  return activeCount;
}

function advanceParallelWave_(job, waveKey, nextState, now) {
  const w = job.waves[waveKey];
  const elapsedMin = (now - job.stageStartedAt) / 60000;
  let changed = false;

  if (!w.dispatchedA && isCooledDown_(job, 'A', now)) {
    dispatchStageEmail_(job, 'A', w.roleA, buildPayloadForWaveRole_(job, waveKey, 'A'), now);
    w.dispatchedA = true;
    changed = true;
  }
  if (!w.dispatchedB && isCooledDown_(job, 'B', now)) {
    dispatchStageEmail_(job, 'B', w.roleB, buildPayloadForWaveRole_(job, waveKey, 'B'), now);
    w.dispatchedB = true;
    changed = true;
  }

  if (CONFIG.AUTO_NUDGE_MIN > 0 && elapsedMin >= CONFIG.AUTO_NUDGE_MIN && elapsedMin < CONFIG.PARALLEL_PARTIAL_TIMEOUT_MIN) {
    if (w.dispatchedA && !w.receivedA && !w.nudgedA) {
      dispatchStageEmail_(job, 'A', w.roleA, buildPayloadForWaveRole_(job, waveKey, 'A'), now, { isNudge: true });
      w.nudgedA = true;
      changed = true;
    }
    if (w.dispatchedB && !w.receivedB && !w.nudgedB) {
      dispatchStageEmail_(job, 'B', w.roleB, buildPayloadForWaveRole_(job, waveKey, 'B'), now, { isNudge: true });
      w.nudgedB = true;
      changed = true;
    }
  }

  const gotCount = (w.receivedA ? 1 : 0) + (w.receivedB ? 1 : 0);
  if (gotCount === 1 && elapsedMin >= CONFIG.PARALLEL_PARTIAL_TIMEOUT_MIN) {
    const missing = w.receivedA ? w.roleB : w.roleA;
    pushWarning_(job, waveKey.toUpperCase() + ' 병렬 트랙 중 ' + missing + '이 18분 지연되어 도착한 트랙만으로 다음 단계 진행');
    pushTimeline_(job, '[' + formatKst_(now) + '] ' + waveKey.toUpperCase() + ' partial timeout: proceeding without ' + missing);
    if (nextState === '__AFTER_WAVE4__') {
      routeAfterWave4_(job, now);
    } else {
      job.state = nextState;
      job.stageStartedAt = now;
      job.nudgeSentStage = '';
    }
    changed = true;
  } else if (gotCount === 0 && elapsedMin >= CONFIG.STAGE_HARD_TIMEOUT_MIN) {
    handleStageHardTimeout_(job, now);
    changed = true;
  }

  if (changed) saveJob_(job);
}

function handleStageHardTimeout_(job, now) {
  const stalled = job.state;
  pushWarning_(job, stalled + ' 단계가 ' + CONFIG.STAGE_HARD_TIMEOUT_MIN + '분 타임아웃에 걸렸습니다.');
  pushTimeline_(job, '[' + formatKst_(now) + '] Hard timeout at ' + stalled);

  // Wave 0 timeout -> fall back cleanly to Wave 1 with default MODE_P
  if (stalled === 'WAVE0_SPEC_RUNNING') {
    job.executionMode = 'MODE_P';
    job.state = 'WAVE1_PARALLEL_ACTIVE';
    job.stageStartedAt = now;
    return;
  }
  if (stalled === 'WAVE6_QA_RUNNING' && job.files.finalDraft) {
    finalizeHumanJob_(job, readDriveFile_(job.files.finalDraft), '', now);
    return;
  }
  if ((stalled === 'WAVE5_JUDGE_RUNNING' || stalled === 'QUALITY_RETRY_RUNNING') && job.files.finalDraft) {
    finalizeHumanJob_(job, readDriveFile_(job.files.finalDraft), '', now);
    return;
  }
  if (
    (stalled === 'WAVE2_PARALLEL_ACTIVE' ||
      stalled === 'WAVE3_PARALLEL_ACTIVE' ||
      stalled === 'WAVE4_PARALLEL_ACTIVE' ||
      stalled === 'WAVE45_REEVOLVE_ACTIVE') &&
    (job.files.w1Bone || job.files.w1Flesh)
  ) {
    job.state = 'WAVE5_JUDGE_WAIT';
    job.stageStartedAt = now;
    return;
  }

  failJob_(job, stalled + ' 단계 응답 타임아웃으로 중단되었습니다. Drive 아카이브를 확인하세요.', now);
}

// ============================================================================
// Account Cooldown, Canary Retry & Safe Dispatch Helpers
// ============================================================================

function isCooledDown_(job, acct, now) {
  if (!CONFIG.COOLDOWN_MS || CONFIG.COOLDOWN_MS <= 0) return true;
  const lastFinished = acct === 'A' ? job.lastFinishedA : job.lastFinishedB;
  if (!lastFinished) return true;
  return now - lastFinished >= CONFIG.COOLDOWN_MS;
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

function reDispatchCanaryStage_(job, acct, stage, reason, now) {
  const waveMap = {
    BONE_SCOUT: 'w1', FLESH_SCOUT: 'w1',
    ADVERSARIAL_KILLER: 'w2', CONSTRAINED_REFRAMER: 'w2',
    BREAK_FRONTAL: 'w3', BREAK_LATERAL: 'w3',
    CROSS_AUDIT_LATERAL: 'w4', CROSS_AUDIT_FRONTAL: 'w4',
    REEVOLVE_PRIMARY: 'w45', REEVOLVE_PLANB_SPOF: 'w45',
  };
  const wk = waveMap[stage];
  if (!wk) return;
  const basePayload = buildPayloadForWaveRole_(job, wk, acct);
  const warningHeader =
    '## [CANARY RETRY — PREVIOUS DRAFT REJECTED: ' + reason + ']\n' +
    '- Your previous draft failed our automated anti-downgrade quality check.\n' +
    '- You MUST produce >=2,500 chars with >=5 unique live https:// URLs and >=5 verbatim 5+ word QUOTE:"..." entries.\n\n';
  dispatchStageEmail_(job, acct, stage, warningHeader + basePayload, now, { isNudge: true });
}

function nudgeStalledSequentialStage_(job, now) {
  job.nudgeSentStage = job.state;
  if (job.state === 'WAVE0_SPEC_RUNNING') {
    const briefFull = readDriveFile_(job.files.brief);
    const problemBrief = readSectionOrBound_(briefFull, 'Problem & Criteria', 2200);
    const trackA = readSectionOrBound_(briefFull, 'Track A Focus', 1200);
    const trackB = readSectionOrBound_(briefFull, 'Track B Focus', 1200);
    dispatchStageEmail_(job, 'A', 'SPEC_ROUTER', buildWave0SpecRouterPayload_(job, problemBrief, trackA, trackB), now, { isNudge: true });
  } else if (job.state === 'WAVE5_JUDGE_RUNNING') {
    const role = job.rawA2A ? 'DEEP_BREAK_FINAL' : 'CLEAN_JUDGE';
    const payload = job.rawA2A ? buildWave5RawFinalPayload_(job) : buildWave5CleanJudgePayload_(job, null);
    dispatchStageEmail_(job, 'A', role, payload, now, { isNudge: true });
  } else if (job.state === 'QUALITY_RETRY_RUNNING') {
    const retryAcct = job.retryTargetAccount || 'A';
    dispatchStageEmail_(job, retryAcct, 'JUDGE_REWRITE', buildWave5CleanJudgePayload_(job, job.qualityReport), now, { isNudge: true });
  } else if (job.state === 'WAVE6_QA_RUNNING') {
    dispatchStageEmail_(job, 'B', 'TRIAGE_QA', buildWave6TriageQaPayload_(job), now, { isNudge: true });
  }
}

function pickQualityRetryAccount_(job) {
  const maxPerAcct = job.allowEmergencyExtra ? CONFIG.EMERGENCY_MAX_CALLS_PER_ACCOUNT : CONFIG.DEFAULT_MAX_CALLS_PER_ACCOUNT;
  const candidates = [
    { acct: 'A', calls: job.callsA, lastFinished: job.lastFinishedA },
    { acct: 'B', calls: job.callsB, lastFinished: job.lastFinishedB },
  ].filter(function (c) {
    return c.calls < maxPerAcct;
  });

  if (candidates.length === 0) return null;
  candidates.sort(function (x, y) {
    if (x.calls !== y.calls) return x.calls - y.calls;
    return x.lastFinished - y.lastFinished;
  });
  return candidates[0].acct;
}

function dispatchStageEmail_(job, acct, stage, body, now, opts) {
  const isNudge = Boolean(opts && opts.isNudge);

  const sentToday = getDailySendCountM_();
  if (sentToday >= CONFIG.MAX_DAILY_SENDS) {
    pushWarning_(job, '일일 이메일 안전 한도 도달(' + sentToday + '/' + CONFIG.MAX_DAILY_SENDS + ')으로 ' + stage + ' 발송 지연');
    logM_('CRITICAL: Daily send safety cap reached ' + sentToday + '/' + CONFIG.MAX_DAILY_SENDS);
    return;
  }

  const recipient = acct === 'A' ? toPlusAlias_(CONFIG.MASTER_EMAIL, CONFIG.MASTER_ALIAS_TAG) : CONFIG.WORKER_B_EMAIL;
  const reqSubject = '[UR][REQ][' + job.jobId + '][' + stage + '] ' + job.title + (isNudge ? ' [RETRY]' : '');
  const resSubject = '[UR][RES][' + job.jobId + '][' + stage + '] ' + job.title;
  const maxCalls = job.allowEmergencyExtra ? CONFIG.EMERGENCY_MAX_CALLS_PER_ACCOUNT : CONFIG.DEFAULT_MAX_CALLS_PER_ACCOUNT;
  const budgetLeftA = Math.max(0, maxCalls - job.callsA - (!isNudge && acct === 'A' ? 1 : 0));
  const budgetLeftB = Math.max(0, maxCalls - job.callsB - (!isNudge && acct === 'B' ? 1 : 0));

  let fullBody =
    'JOB_ID: ' + job.jobId +
    '\nROLE: ' + stage +
    '\nREPLY_SUBJECT: ' + resSubject +
    '\nTODAY_DATE: ' + formatDateOnly_(now) +
    '\nTOPOLOGY: PURE_GOOGLE_V5' +
    '\nEXECUTION_MODE: ' + (job.executionMode || 'MODE_P') +
    '\nBUDGET_REMAINING_AFTER_THIS: A=' + budgetLeftA + ', B=' + budgetLeftB +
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
      logM_('Offloaded oversized payload for ' + stage + ' to Drive (' + offId + ').');
    } catch (e) {
      fullBody = fullBody.slice(0, CONFIG.MAX_EMAIL_BODY_CHARS);
    }
  }

  GmailApp.sendEmail(recipient, reqSubject, fullBody);
  incrementDailySendCountM_();

  if (!isNudge) {
    if (acct === 'A') {
      job.callsA += 1;
      job.lastSentA = now;
    } else {
      job.callsB += 1;
      job.lastSentB = now;
    }
    recordQuotaUsage_(acct, job.jobId, stage, now);
    pushTimeline_(job, '[' + formatKst_(now) + '] Dispatched ' + stage + ' -> Account ' + acct + ' (A:' + job.callsA + ', B:' + job.callsB + ')');
  } else {
    pushTimeline_(job, '[' + formatKst_(now) + '] Auto-nudge/canary retry ' + stage + ' -> Account ' + acct);
  }
}

// ============================================================================
// Pure-Google v5 A2A Payload Builders (Wave 0 + Blind Waves + Discard-All 4.5)
// ============================================================================

function readSpecContractBlock_(job, maxChars) {
  if (!job.files || !job.files.specContract) return '';
  const raw = readDriveFile_(job.files.specContract);
  if (!raw) return '';
  return '## WAVE 0 SPEC_CONTRACT & EXECUTION_MODE (' + (job.executionMode || 'MODE_P') + ')\n' + boundText_(raw, maxChars || 3200);
}

function buildPayloadForWaveRole_(job, waveKey, acct) {
  const briefFull = readDriveFile_(job.files.brief);
  const problemBrief = readSectionOrBound_(briefFull, 'Problem & Criteria', 2200);
  const trackA = readSectionOrBound_(briefFull, 'Track A Focus', 1200);
  const trackB = readSectionOrBound_(briefFull, 'Track B Focus', 1200);

  if (waveKey === 'w1') {
    return acct === 'A'
      ? buildWave1BoneScoutPayload_(job, problemBrief, trackA)
      : buildWave1FleshScoutPayload_(job, problemBrief, trackB);
  }
  if (waveKey === 'w2') {
    return acct === 'A' ? buildWave2KillerPayload_(job, problemBrief) : buildWave2ReframerPayload_(job, problemBrief);
  }
  if (waveKey === 'w3') {
    return acct === 'A'
      ? buildWave3BreakFrontalPayload_(job, problemBrief, trackA)
      : buildWave3BreakLateralPayload_(job, problemBrief, trackB);
  }
  if (waveKey === 'w4') {
    return acct === 'A' ? buildWave4AuditLateralPayload_(job, problemBrief) : buildWave4AuditFrontalPayload_(job, problemBrief);
  }
  return acct === 'A' ? buildWave45ReevolvePrimaryPayload_(job, problemBrief) : buildWave45ReevolvePlanBPayload_(job, problemBrief);
}

function buildWave0SpecRouterPayload_(job, problemBrief, trackA, trackB) {
  return (
    '## ORIGINAL USER REQUEST\n' + problemBrief +
    (trackA ? '\n\n## INITIAL TRACK A HINT\n' + trackA : '') +
    (trackB ? '\n\n## INITIAL TRACK B HINT\n' + trackB : '') +
    '\n\n## WAVE 0: SPEC_ROUTER (TREE OF CLARIFICATIONS & DECOMPOSITION ROUTER — 10~14 LOOKUPS, <=3.5 MIN)\n' +
    '- Line 1 MUST be `EXECUTION_MODE: MODE_S` (tightly-coupled sequential constraints -> preserve deep constraint chain) OR `EXECUTION_MODE: MODE_P` (cleanly decomposable into orthogonal axes).\n' +
    '- Disambiguate every underspecified requirement into a concrete `## SPEC_CONTRACT` with: (a) `SOLUTION_FREE_GOAL` (1 sentence stating the true desired outcome WITHOUT naming any tool, API, or implementation method), (b) `REQUESTED_MEANS` (user-mentioned tools/methods that remain replaceable unless bound by a real limit), (c) constraints tagged `[REAL_LIMIT]` (physical/engine/legal/hard-budget fact), `[INHERITED_LIMIT]` (convention/legacy habit — state origin/why for Wave 1 re-check), or `[UNVERIFIED]`, and (d) measurable pass/fail criteria & forbidden actions.\n' +
    '- List <=3 `## ASSUMPTION_BRANCHES` + `## INITIAL_SPOF_HYPOTHESES` + initial `## EVIDENCE_LEDGER` (5+ primary URLs w/ 5+ word quotes) + required footer blocks.'
  );
}

function buildWave1BoneScoutPayload_(job, problemBrief, trackAFocus) {
  const specBlock = readSpecContractBlock_(job, 2800);
  const urlBlock = buildDoNotRevisitBlock_(job);
  return (
    (specBlock ? specBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 1-A: BONE_SCOUT (NGT BLIND OFFICIAL SPEC & ARCHITECTURE RECON — 20~24 LOOKUPS)\n' +
    (trackAFocus ? 'Focus hint: ' + trackAFocus + '\n' : '') +
    (job.executionMode === 'MODE_S'
      ? '- MODE_S DIRECTIVE: Maintain strict end-to-end sequential constraint alignment with SPEC_CONTRACT.\n'
      : '- MODE_P DIRECTIVE: Map orthogonal official spec axes cleanly.\n') +
    '- Verify every `[INHERITED_LIMIT]` / `[UNVERIFIED]` constraint in SPEC_CONTRACT against current primary docs: if its original cause no longer exists, explicitly retire it in `## STATE_DIFF` (`LOCK:` / `SOLVE_WALL:`).\n' +
    '- Run completely BLIND in parallel with FLESH_SCOUT. Output CAND-BONE-1/2, official walls, ## EVIDENCE_LEDGER (>=5 verbatim quotes & URLs), ## UNKNOWN_UNKNOWNS, ## STATE_DIFF, ## META_REVIEW_OUT.'
  );
}

function buildWave1FleshScoutPayload_(job, problemBrief, trackBFocus) {
  const specBlock = readSpecContractBlock_(job, 2800);
  const urlBlock = buildDoNotRevisitBlock_(job);
  return (
    (specBlock ? specBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 1-B: FLESH_SCOUT (NGT BLIND FIELD FAILURES, GITHUB ISSUES & BYPASS RECON — 20~24 LOOKUPS)\n' +
    (trackBFocus ? 'Focus hint: ' + trackBFocus + '\n' : '') +
    '- Run completely BLIND in parallel with BONE_SCOUT. Focus strictly on real GitHub issues, production breakages, hidden billing/OS/ToS traps, and working workarounds.\n' +
    '- Audit `[INHERITED_LIMIT]` / `[UNVERIFIED]` constraints in SPEC_CONTRACT against current field evidence to separate outdated folklore from still-active traps.\n' +
    '- Output CAND-FLESH-1/2, field walls, ## EVIDENCE_LEDGER (>=5 verbatim quotes & URLs), ## UNKNOWN_UNKNOWNS, ## STATE_DIFF, ## META_REVIEW_OUT.'
  );
}

function buildWave2KillerPayload_(job, problemBrief) {
  const specBlock = readSpecContractBlock_(job, 2500);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 45);
  const stateBlock = buildStateGraphBlock_(job);
  const urlBlock = buildDoNotRevisitBlock_(job);
  return (
    '## WAVE 2-A: ADVERSARIAL_KILLER (ABSENCE-FIRST FALSIFICATION BOUNTY AUDITOR — 18~22 NEW LOOKUPS)\n' +
    '- Absence-First rule: Agreeing = 0 pts. Hunt factual errors, constraint violations, hidden quotas, and ToS collisions in the Raw Evidence Ledger.\n' +
    '- Explicitly enumerate `## PRIMARY_SPOF_SET` (single points of failure of mainstream candidates) and `## CHEAPEST_KILL_TESTS`.\n\n' +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## REQUIRED OUTPUT\n## OPEN_BLOCKERS, ## KILLED_IDEAS, ## PRIMARY_SPOF_SET, ## CHEAPEST_KILL_TESTS, ## EVIDENCE_LEDGER, ## UNKNOWN_UNKNOWNS, ## STATE_DIFF, ## META_REVIEW_OUT, ## NEXT_AI_DIRECTIVE.'
  );
}

function buildWave2ReframerPayload_(job, problemBrief) {
  const specBlock = readSpecContractBlock_(job, 2500);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 45);
  const stateBlock = buildStateGraphBlock_(job);
  const urlBlock = buildDoNotRevisitBlock_(job);
  return (
    '## WAVE 2-B: CONSTRAINED_REFRAMER (XY-PREMISE DESTROYER + ZERO-SHARED-SPOF — 18~22 NEW LOOKUPS)\n' +
    '- Destroy flawed XY premises and discover orthogonal axes whose single points of failure have ZERO overlap with the mainstream approach.\n' +
    '- Anchor reframing strictly to `SOLUTION_FREE_GOAL` + `[REAL_LIMIT]` facts; freely drop or replace `REQUESTED_MEANS` and retired `[INHERITED_LIMIT]` rules.\n' +
    '- 3-LOCK CONTRACT: (1) >=2 [E##] refs, (2) PRIOR_ART_GATE w/ 5+ word quote, (3) WORKABILITY_SKETCH + CHEAPEST_KILL_TEST + ZERO_SHARED_SPOF_PROOF.\n\n' +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## REQUIRED OUTPUT\n## REFRAMED_AXES, ## EVIDENCE_LEDGER, ## UNKNOWN_UNKNOWNS, ## STATE_DIFF, ## META_REVIEW_OUT, ## NEXT_AI_DIRECTIVE.'
  );
}

function buildWave3BreakFrontalPayload_(job, problemBrief, trackAFocus) {
  const specBlock = readSpecContractBlock_(job, 2400);
  const metaBlock = buildMetaReviewBlock_(job);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 45);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const killerRaw = job.files.w2Killer ? boundText_(readDriveFile_(job.files.w2Killer), 6000) : '(Killer pending)';
  return (
    (metaBlock ? metaBlock + '\n\n' : '') +
    (specBlock ? specBlock + '\n\n' : '') +
    '## WAVE 3-A: BREAK_FRONTAL (NGT BLIND HEAD-ON BREAKTHROUGH — 20~24 NEW LOOKUPS)\n' +
    '- Run completely BLIND in parallel with BREAK_LATERAL. Eliminate OPEN_BLOCKERS directly via verified configs, APIs, patches, and runnable commands.\n' +
    (trackAFocus ? '- Track A Hint: ' + trackAFocus + '\n' : '') +
    '- Enforce PROPOSAL_CONTRACT including explicit SPOF_LIST, CHEAPEST_KILL_TEST, and SUSPECTED_2ND_ORDER_TRAPS.\n' +
    '- MINIMUM-VIABLE-BASELINE CHECK: State the simplest version that satisfies `SOLUTION_FREE_GOAL` + `[REAL_LIMIT]`; every added module/layer above that baseline MUST map 1:1 to a proven blocker or `[E##]` failure, else drop it.\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 2 ADVERSARIAL KILLER FINDINGS\n' + killerRaw
  );
}

function buildWave3BreakLateralPayload_(job, problemBrief, trackBFocus) {
  const specBlock = readSpecContractBlock_(job, 2400);
  const metaBlock = buildMetaReviewBlock_(job);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 45);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const reframerRaw = job.files.w2Reframer ? boundText_(readDriveFile_(job.files.w2Reframer), 6000) : '(Reframer pending)';
  return (
    (metaBlock ? metaBlock + '\n\n' : '') +
    (specBlock ? specBlock + '\n\n' : '') +
    '## WAVE 3-B: BREAK_LATERAL (NGT BLIND LATERAL BYPASS & INDEPENDENT PLAN B — 20~24 NEW LOOKUPS)\n' +
    '- Run completely BLIND in parallel with BREAK_FRONTAL. Route AROUND OPEN_BLOCKERS on Reframer axes to build a complete, battle-tested lateral architecture with explicit SPOF_LIST.\n' +
    (trackBFocus ? '- Track B Hint: ' + trackBFocus + '\n' : '') +
    '- Enforce PROPOSAL_CONTRACT including SPOF_LIST, CHEAPEST_KILL_TEST, and SUSPECTED_2ND_ORDER_TRAPS.\n' +
    '- GROUND-UP REBUILD & MINIMUM-BASELINE CHECK: Design first purely from `SOLUTION_FREE_GOAL` + `[REAL_LIMIT]` + verified `[E##]` facts without referencing mainstream/legacy architecture; compare against mainstream ONLY after the design is complete, and justify every component above Minimum Viable Baseline 1:1.\n\n' +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 2 CONSTRAINED REFRAMER AXES\n' + reframerRaw
  );
}

function buildWave4AuditLateralPayload_(job, problemBrief) {
  const specBlock = readSpecContractBlock_(job, 2200);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 40);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const lateralRaw = job.files.w3Lateral ? boundText_(readDriveFile_(job.files.w3Lateral), 9000) : '(BREAK_LATERAL missing)';
  return (
    '## WAVE 4-A: CROSS_AUDIT_LATERAL (DEDICATED HOSTILE SNIPER ON LATERAL PROPOSAL — 16~20 NEW LOOKUPS)\n' +
    '- ANTI-SYCOPHANCY RULE: Deference phrases are FORBIDDEN. Run fresh primary lookups to find fatal 2nd-order traps.\n' +
    '- PLAIN-LANGUAGE CAUSAL & BLOAT AUDIT: Strip jargon/buzzwords and trace the core breakthrough in 3 plain causal sentences; flag any hand-waved leap, unverified assumption, or complexity above Minimum Viable Baseline lacking a 1:1 `[REAL_LIMIT]`/`[E##]` justification as a defect.\n' +
    '- Line 1 MUST be `TARGET_VERDICT: SURVIVED | NEEDS_PATCH | KILLED` (if NEEDS_PATCH or KILLED -> automatically unlocks Wave 4.5 Discard-All Re-Evolution!).\n\n' +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## TARGET PROPOSAL TO SNIPE: BREAK_LATERAL\n' + lateralRaw +
    '\n\n## REQUIRED OUTPUT\nTARGET_VERDICT + ## FATAL_AND_2ND_ORDER_TRAPS + ## REQUIRED_PATCHES + ## DISAGREEMENT_POINTS + ## EVIDENCE_LEDGER + ## STATE_DIFF + ## META_REVIEW_OUT.'
  );
}

function buildWave4AuditFrontalPayload_(job, problemBrief) {
  const specBlock = readSpecContractBlock_(job, 2200);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 40);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const frontalRaw = job.files.w3Frontal ? boundText_(readDriveFile_(job.files.w3Frontal), 9000) : '(BREAK_FRONTAL missing)';
  return (
    '## WAVE 4-B: CROSS_AUDIT_FRONTAL (DEDICATED HOSTILE SNIPER ON FRONTAL PROPOSAL — 16~20 NEW LOOKUPS)\n' +
    '- ANTI-SYCOPHANCY RULE: Deference phrases are FORBIDDEN. Run fresh primary lookups to find fatal 2nd-order traps.\n' +
    '- PLAIN-LANGUAGE CAUSAL & BLOAT AUDIT: Strip jargon/buzzwords and trace the core breakthrough in 3 plain causal sentences; flag any hand-waved leap, unverified assumption, or complexity above Minimum Viable Baseline lacking a 1:1 `[REAL_LIMIT]`/`[E##]` justification as a defect.\n' +
    '- Line 1 MUST be `TARGET_VERDICT: SURVIVED | NEEDS_PATCH | KILLED` (if NEEDS_PATCH or KILLED -> automatically unlocks Wave 4.5 Discard-All Re-Evolution!).\n\n' +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## TARGET PROPOSAL TO SNIPE: BREAK_FRONTAL\n' + frontalRaw +
    '\n\n## REQUIRED OUTPUT\nTARGET_VERDICT + ## FATAL_AND_2ND_ORDER_TRAPS + ## REQUIRED_PATCHES + ## DISAGREEMENT_POINTS + ## EVIDENCE_LEDGER + ## STATE_DIFF + ## META_REVIEW_OUT.'
  );
}

function buildWave45ReevolvePrimaryPayload_(job, problemBrief) {
  // DISCARD-ALL FRESH CONTEXT RESET: NO Wave 1~3 noisy transcripts! ONLY SPEC_CONTRACT + Raw Ledger + Wave 4 Fatal Traps!
  const specBlock = readSpecContractBlock_(job, 2600);
  const metaBlock = buildMetaReviewBlock_(job);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 55);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const auditF = job.files.w4AuditFrontal ? boundText_(readDriveFile_(job.files.w4AuditFrontal), 5500) : '';
  const auditL = job.files.w4AuditLateral ? boundText_(readDriveFile_(job.files.w4AuditLateral), 5500) : '';

  return (
    '## WAVE 4.5-A: REEVOLVE_PRIMARY (DISCARD-ALL FRESH CONTEXT RE-EVOLUTION — 18~22 NEW LOOKUPS)\n' +
    '- DISCARD-ALL RESET: Prior failed drafts were intentionally purged to eliminate Context Rot (+12.1pt lift).\n' +
    '- Synthesize a brand-new, production-hardened PRIMARY WINNER (or hybrid) that resolves EVERY fatal trap & required patch caught in Wave 4 with verified primary commands/configs/versions.\n' +
    '- ANTI-BLOAT DELTA RULE: Compare the patched winner against Minimum Viable Baseline; retain ONLY components that map 1:1 to a `[REAL_LIMIT]` or verified Wave 4 fatal trap (cut defensive/speculative bloat).\n\n' +
    (metaBlock ? metaBlock + '\n\n' : '') +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 4 FATAL TRAPS & REQUIRED PATCHES (FRONTAL AUDIT: ' + (job.verdictFrontal || '-') + ')\n' + auditF +
    '\n\n## WAVE 4 FATAL TRAPS & REQUIRED PATCHES (LATERAL AUDIT: ' + (job.verdictLateral || '-') + ')\n' + auditL +
    '\n\n## REQUIRED OUTPUT\n## PATCHED_WINNER_SPEC (1:1 patch matrix + verified code/commands + SPOF_LIST + CHEAPEST_KILL_TEST) + ## EVIDENCE_LEDGER + ## STATE_DIFF.'
  );
}

function buildWave45ReevolvePlanBPayload_(job, problemBrief) {
  // DISCARD-ALL FRESH CONTEXT RESET for ZERO-SHARED-SPOF PLAN B!
  const specBlock = readSpecContractBlock_(job, 2600);
  const metaBlock = buildMetaReviewBlock_(job);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 55);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const auditF = job.files.w4AuditFrontal ? boundText_(readDriveFile_(job.files.w4AuditFrontal), 4500) : '';
  const auditL = job.files.w4AuditLateral ? boundText_(readDriveFile_(job.files.w4AuditLateral), 4500) : '';

  return (
    '## WAVE 4.5-B: REEVOLVE_PLANB_SPOF (DISCARD-ALL ZERO-SHARED-SPOF INDEPENDENT PLAN B — 18~22 NEW LOOKUPS)\n' +
    '- DISCARD-ALL RESET: Assume EVERY single point of failure of the primary solution collapses simultaneously.\n' +
    '- Design a fully verified, independently runnable Plan B whose SPOF set has ZERO intersection with the primary solution, with concrete Switchover Triggers.\n\n' +
    (metaBlock ? metaBlock + '\n\n' : '') +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + problemBrief +
    '\n\n## WAVE 4 AUDITS (FAILURE MODES TO AVOID SHARING)\n' + auditF + '\n\n' + auditL +
    '\n\n## REQUIRED OUTPUT\n## ZERO_SHARED_SPOF_PLAN_B + ## SPOF_DISJOINT_PROOF + ## SWITCHOVER_TRIGGERS + ## EVIDENCE_LEDGER + ## STATE_DIFF.'
  );
}

function stripNumericScores_(text) {
  return String(text || '').replace(/\b\d{1,2}\s*\/\s*10\b/g, '[SCORE_HIDDEN]');
}

function buildWave5CleanJudgePayload_(job, failedQualityReport) {
  const brief = readSectionOrBound_(readDriveFile_(job.files.brief), 'Problem & Criteria', 2200);
  const specBlock = readSpecContractBlock_(job, 2600);
  const stateBlock = buildStateGraphBlock_(job);
  const metaBlock = buildMetaReviewBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 60);
  const urlBlock = buildDoNotRevisitBlock_(job);

  const chunks = [
    '## WAVE 5: CLEAN_JUDGE (ANONYMIZED ABSENCE-FIRST VETO + RACE PAIRWISE + TEMPORAL DRIFT CHECK — 8~12 PRECISION LOOKUPS)\n' +
      '- ANTI-BIAS PROTOCOL (Pure-Google Self-Preference Mitigation): Treat Candidate Alpha and Candidate Beta anonymously; apply Absence-First Veto (fatal errors beat polished prose), ban additive numeric score sums, score RACE `R` strictly against `SOLUTION_FREE_GOAL` + `[REAL_LIMIT]` (never penalize replacing replaceable `REQUESTED_MEANS` or retired `[INHERITED_LIMIT]` rules), run CoT-List top-5 fragile claim verification (8~12 lookups max), and perform Temporal Drift Check against Wave 1 Raw Ledger.\n' +
      '- MINIMUM-BASELINE DELTA CHECK: Include a concise `최소 작동 기준선 대비 추가 복잡도 근거(Minimum-Baseline Delta)` audit in Section 1/2 — trim or downgrade to Optional any module/step lacking a 1:1 `[REAL_LIMIT]` or `[E##]` failure justification.\n' +
      '- Write a complete Korean Playbook (10,000~18,000자, min 5,500자) with all 5 mandatory sections, Zero-Shared-SPOF Plan B, Critic Disagreement Map, Cheapest Kill-Test, and >=8 live https:// URLs.\n' +
      '- Also print a crisp Korean completion summary in your Gemini chat reply.',
    '## 원래 문제 및 성공 기준\n' + brief,
  ];

  if (specBlock) chunks.push(specBlock);
  if (metaBlock) chunks.push(metaBlock);
  if (stateBlock) chunks.push(stateBlock);
  if (ledgerBlock) chunks.push(ledgerBlock);
  if (urlBlock) chunks.push(urlBlock);

  if (job.reevolveTriggered && (job.files.w45Primary || job.files.w45PlanB)) {
    if (job.files.w45Primary) chunks.push('## CANDIDATE ALPHA (WAVE 4.5 DISCARD-ALL RE-EVOLVED PRIMARY)\n' + boundText_(readDriveFile_(job.files.w45Primary), 8500));
    if (job.files.w45PlanB) chunks.push('## CANDIDATE BETA (WAVE 4.5 ZERO-SHARED-SPOF INDEPENDENT PLAN B)\n' + boundText_(readDriveFile_(job.files.w45PlanB), 7500));
    if (job.files.w4AuditFrontal) chunks.push('## WAVE 4 AUDIT TRAIL A (ANONYMIZED)\n' + stripNumericScores_(boundText_(readDriveFile_(job.files.w4AuditFrontal), 4000)));
    if (job.files.w4AuditLateral) chunks.push('## WAVE 4 AUDIT TRAIL B (ANONYMIZED)\n' + stripNumericScores_(boundText_(readDriveFile_(job.files.w4AuditLateral), 4000)));
  } else {
    if (job.files.w3Frontal) chunks.push('## CANDIDATE ALPHA (ANONYMIZED PROPOSAL A)\n' + boundText_(readDriveFile_(job.files.w3Frontal), 7500));
    if (job.files.w3Lateral) chunks.push('## CANDIDATE BETA (ANONYMIZED PROPOSAL B)\n' + boundText_(readDriveFile_(job.files.w3Lateral), 7500));
    if (job.files.w4AuditFrontal) chunks.push('## AUDIT AGAINST CANDIDATE ALPHA\n' + stripNumericScores_(boundText_(readDriveFile_(job.files.w4AuditFrontal), 5000)));
    if (job.files.w4AuditLateral) chunks.push('## AUDIT AGAINST CANDIDATE BETA\n' + stripNumericScores_(boundText_(readDriveFile_(job.files.w4AuditLateral), 5000)));
  }

  if (failedQualityReport) {
    chunks.push('## [긴급] 이전 최종본 품질 게이트 탈락 사유 — 반드시 보완하여 전면 재작성하라\n- 탈락 사유: ' + failedQualityReport.failedReasons.join(' / '));
  }
  return chunks.join('\n\n');
}

function buildWave5RawFinalPayload_(job) {
  const brief = readSectionOrBound_(readDriveFile_(job.files.brief), 'Problem & Criteria', 2000);
  const specBlock = readSpecContractBlock_(job, 2200);
  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 60);
  const urlBlock = buildDoNotRevisitBlock_(job);
  const primaryTxt = job.files.w45Primary ? readDriveFile_(job.files.w45Primary) : (job.files.w3Frontal ? readDriveFile_(job.files.w3Frontal) : '');
  const planBTxt = job.files.w45PlanB ? readDriveFile_(job.files.w45PlanB) : (job.files.w3Lateral ? readDriveFile_(job.files.w3Lateral) : '');
  return (
    '## WAVE 5: DEEP_BREAK_FINAL (RAW_A2A MODE — 14~18 PRECISION LOOKUPS)\n' +
    '- Compact English/code spec for local coding agents (AGY / Claude Code). No Korean prose.\n' +
    '- Score strictly against `SOLUTION_FREE_GOAL` + `[REAL_LIMIT]` and trim any component above Minimum Viable Baseline lacking a 1:1 verified constraint/failure citation.\n\n' +
    (specBlock ? specBlock + '\n\n' : '') +
    (stateBlock ? stateBlock + '\n\n' : '') +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    (urlBlock ? urlBlock + '\n\n' : '') +
    '## ORIGINAL PROBLEM\n' + brief +
    '\n\n## PRIMARY SPEC\n' + boundText_(primaryTxt, 7500) +
    '\n\n## INDEPENDENT PLAN B SPEC\n' + boundText_(planBTxt, 6500) +
    '\n\n## REQUIRED OUTPUT\n1. ## FINAL_WINNER_SPEC\n2. ## VERIFIED_PLAN_B_SPEC\n3. ## KILLED_AND_TRAP_SUMMARY\n4. ## VERIFIED_URLS\n5. ## AUDIT_COUNTS & AUDIT_SUMMARY'
  );
}

function buildWave6TriageQaPayload_(job) {
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 60);
  const judgeBody = readDriveFile_(job.files.finalDraft);
  return (
    '## WAVE 6: TRIAGE_QA (INDEPENDENT 3-TIER PREDEFINED-RUBRIC QA — 8~12 TARGETED LOOKUPS)\n' +
    '- STRICT ANTI-OVER-DELETION RULE: Zero deletion authority. Never drop insights due to paraphrase differences.\n' +
    '- Verify commands, syntax, API headers, config keys, version thresholds, prices, and URLs against Raw Evidence Ledger + 8~12 targeted live primary checks.\n' +
    '- Classify ONLY into: [CONTRADICTED_WITH_QUOTE] (must supply 5+ word quote + URL + exact patch), [FLAGGED_UNVERIFIED] (preserve with badge), [SUPPORTED] (semantic equivalence).\n\n' +
    (ledgerBlock ? ledgerBlock + '\n\n' : '') +
    '## WAVE 5 FINAL PLAYBOOK TO AUDIT\n' + boundText_(judgeBody, 26000) +
    '\n\n## REQUIRED OUTPUT FORMAT\n' +
    'Line 1: `QA_VERDICT: CLEAN_PASS | PASS_WITH_PATCHES | NEEDS_ATTENTION`\n' +
    '## 1. [CONTRADICTED_WITH_QUOTE] 명백한 충돌 및 필수 수정 패치\n' +
    '## 2. [FLAGGED_UNVERIFIED] 미확인 / 교차검증 필요 배지 목록\n' +
    '## 3. [SUPPORTED] 핵심 검증 통과 요약\n' +
    'AUDIT_COUNTS: ... & QA_SUMMARY: supported=N, flagged=N, contradicted=N'
  );
}

// ============================================================================
// Zero-Quota Code Intelligence (Diff-Gated Drive Writes to prevent 100-rev purge)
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
    logM_('Non-fatal evidence ledger read/parse error (' + stage + '): ' + e);
  }

  const lines = String(body).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*]\s*/, '');
    let m;
    if ((m = line.match(/^UNKNOWN_UNKNOWN\s*:\s*(.+)$/i))) {
      addUniqueBounded_(ledger.unknownUnknowns, '[' + stage + '] ' + m[1].trim(), 20);
      continue;
    }
    if (/^(?:\[?E\d+\]?|ID\s*:)/i.test(line) && /https?:\/\//i.test(line) && line.indexOf('|') !== -1) {
      addUniqueBounded_(ledger.entries, '[' + stage + '] ' + line.slice(0, 360), 80);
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
      const slice = ledger.entries.slice(-(maxEntries || 50));
      parts.push(
        'IMMUTABLE RAW EVIDENCE LEDGER (' + slice.length + '/' + ledger.entries.length + ' entries — reference by [E##], never rewrite quotes):\n- ' +
          slice.join('\n- ')
      );
    }
    if (ledger.unknownUnknowns && ledger.unknownUnknowns.length) {
      parts.push('UNKNOWN_UNKNOWNS (unverified blind spots surfaced upstream):\n- ' + ledger.unknownUnknowns.slice(-12).join('\n- '));
    }
    if (parts.length === 0) return '';
    return '## RAW_EVIDENCE_LEDGER (CODE-MANAGED APPEND-ONLY MEMORY)\n' + parts.join('\n\n');
  } catch (e) {
    return '';
  }
}

function updateMetaReview_(job, body, stage) {
  if (!job.files || !job.files.metaReview || !body) return;
  let mr = { rules: [] };
  try {
    const raw = readDriveFile_(job.files.metaReview);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p.rules)) mr.rules = p.rules;
    }
  } catch (e) {
    logM_('Non-fatal meta-review read/parse error (' + stage + '): ' + e);
  }

  const lines = String(body).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*]\s*/, '');
    const m = line.match(/^META_RULE\s*:\s*(.+)$/i);
    if (m) addUniqueBounded_(mr.rules, '[' + stage + '] ' + m[1].trim(), 14);
  }

  writeDriveContentIfChanged_(job.files.metaReview, JSON.stringify(mr, null, 2));
}

function buildMetaReviewBlock_(job) {
  if (!job.files || !job.files.metaReview) return '';
  try {
    const raw = readDriveFile_(job.files.metaReview);
    if (!raw) return '';
    const mr = JSON.parse(raw);
    if (!mr.rules || mr.rules.length === 0) return '';
    return '## META_REVIEW_RULES (RECURRING FAILURE/BIAS GUARDS — MANDATORY)\n- ' + mr.rules.slice(-12).join('\n- ');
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
    logM_('Non-fatal state graph read/parse error: ' + e);
  }

  const lines = String(body).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*]\s*/, '');
    let m;
    if ((m = line.match(/^LOCK\s*:\s*(.+)$/i))) {
      addUniqueBounded_(graph.lockedAxioms, m[1].trim(), 40);
    } else if ((m = line.match(/^KILL\s*:\s*(.+)$/i))) {
      addUniqueBounded_(graph.killedGraveyard, m[1].trim(), 35);
    } else if ((m = line.match(/^WALL\s*:\s*(.+)$/i))) {
      addUniqueBounded_(graph.activeWalls, m[1].trim(), 25);
    } else if ((m = line.match(/^SOLVE_WALL\s*:\s*(.+)$/i))) {
      const needle = m[1].trim().toLowerCase().slice(0, 24);
      graph.activeWalls = graph.activeWalls.filter(function (w) {
        return w.toLowerCase().indexOf(needle) === -1;
      });
    }
  }

  writeDriveContentIfChanged_(job.files.stateGraph, JSON.stringify(graph, null, 2));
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

function buildStateGraphBlock_(job) {
  if (!job.files || !job.files.stateGraph) return '';
  try {
    const raw = readDriveFile_(job.files.stateGraph);
    if (!raw) return '';
    const g = JSON.parse(raw);
    const parts = [];
    if (g.lockedAxioms && g.lockedAxioms.length) {
      parts.push('LOCKED_AXIOMS (settled facts — do NOT re-research):\n- ' + g.lockedAxioms.join('\n- '));
    }
    if (g.killedGraveyard && g.killedGraveyard.length) {
      parts.push('KILLED_GRAVEYARD (dead ends — strictly FORBIDDEN to revive):\n- ' + g.killedGraveyard.join('\n- '));
    }
    if (g.activeWalls && g.activeWalls.length) {
      parts.push('ACTIVE_WALLS (unresolved blockers — concentrate firepower here):\n- ' + g.activeWalls.join('\n- '));
    }
    if (parts.length === 0) return '';
    return '## LIVE STATE GRAPH (CODE-MANAGED MEMORY)\n' + parts.join('\n\n');
  } catch (e) {
    return '';
  }
}

function updateA2AUrlMemory_(job, body) {
  if (!job.files || !job.files.urlMemory || !body) return;
  let mem = { visited: [], blocked: [] };
  try {
    const raw = readDriveFile_(job.files.urlMemory);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.visited)) mem.visited = parsed.visited;
      if (Array.isArray(parsed.blocked)) mem.blocked = parsed.blocked;
    }
  } catch (e) {
    logM_('Non-fatal URL memory read/parse error: ' + e);
  }

  const visitedSet = new Set(mem.visited);
  const blockedSet = new Set(mem.blocked);

  const blockedLines = body.match(/^BLOCKED_(?:URLS|DOMAINS)\s*:\s*(.+)$/gim) || [];
  for (let i = 0; i < blockedLines.length; i++) {
    const rhs = blockedLines[i].replace(/^BLOCKED_(?:URLS|DOMAINS)\s*:\s*/i, '');
    const tokens = rhs.split(/[\s,;]+/).filter(Boolean);
    for (let j = 0; j < tokens.length; j++) {
      const cleaned = tokens[j].replace(/[)>\]"']+$/, '');
      if (cleaned && cleaned.toLowerCase() !== 'none' && cleaned !== '-') blockedSet.add(cleaned);
    }
  }

  const allUrls = body.match(/https?:\/\/[^\s)>\]"',;]+/gi) || [];
  for (let i = 0; i < allUrls.length; i++) {
    const u = allUrls[i].replace(/[.,;:]+$/, '');
    if (!blockedSet.has(u)) visitedSet.add(u);
  }

  const nextMem = {
    visited: Array.from(visitedSet).slice(-160),
    blocked: Array.from(blockedSet).slice(-60),
  };

  writeDriveContentIfChanged_(job.files.urlMemory, JSON.stringify(nextMem, null, 2));
}

function buildDoNotRevisitBlock_(job) {
  if (!job.files || !job.files.urlMemory) return '';
  try {
    const raw = readDriveFile_(job.files.urlMemory);
    if (!raw) return '';
    const mem = JSON.parse(raw);
    const lines = [];
    if (mem.visited && mem.visited.length > 0) {
      lines.push('VISITED_ALREADY (' + mem.visited.length + ', skip unless verifying contradiction):');
      lines.push(mem.visited.slice(-55).join('\n'));
    }
    if (mem.blocked && mem.blocked.length > 0) {
      lines.push('BLOCKED_403_SKIP (' + mem.blocked.length + '): ' + mem.blocked.join(', '));
    }
    if (lines.length === 0) return '';
    return '## DO_NOT_REVISIT (A2A URL DEDUPLICATION)\n' + lines.join('\n');
  } catch (e) {
    return '';
  }
}

function verifyUrlsHttp_(markdown) {
  const matches = String(markdown || '').match(/https?:\/\/[^\s)>\]"',;`]+/gi) || [];
  const unique = [];
  const seen = new Set();
  for (let i = 0; i < matches.length; i++) {
    const u = matches[i].replace(/[.,;:]+$/, '');
    if (!seen.has(u) && !/^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(u)) {
      seen.add(u);
      unique.push(u);
    }
  }

  const targets = unique.slice(0, CONFIG.MAX_URLS_TO_CHECK);
  let ok = 0;
  let restricted = 0;
  const dead = [];

  for (let i = 0; i < targets.length; i++) {
    const url = targets[i];
    try {
      const resp = UrlFetchApp.fetch(url, {
        method: 'get',
        muteHttpExceptions: true,
        followRedirects: true,
        validateHttpsCertificates: true,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; URSolverLinkAudit/3.0)' },
      });
      const code = resp.getResponseCode();
      if (code >= 200 && code < 400) ok++;
      else if (code === 401 || code === 403 || code === 405 || code === 429 || code >= 500) restricted++;
      else if (code === 404 || code === 410) dead.push({ url: url, code: code });
      else restricted++;
    } catch (e) {
      dead.push({ url: url, code: 'ERR:' + String(e).slice(0, 60) });
    }
  }

  return { checked: targets.length, totalUnique: unique.length, ok: ok, restricted: restricted, dead: dead };
}

// ============================================================================
// Parsers & Quality Gate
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
      ? '정공법 초점: ' + (scoutA || '공식 스펙/최선책') + '\n실전/우회 초점: ' + (scoutB || '정책/기술/비용 제약')
      : '주제("' + fallbackTitle + '")의 공식 스펙(Bone)과 실전 장애·우회(Flesh)를 양면 정찰하라.');

  return {
    problemBrief: problem.trim(),
    scoutFocus: scoutFocus.trim(),
    trackAFocus: (scoutA || '공식 스펙·아키텍처 경계 매핑 및 막힌 벽 정면 돌파').trim(),
    trackBFocus: (scoutB || '현장 장애·이슈 발굴 및 XY 전제 파괴 기반 측면 우회').trim(),
  };
}

function parseExecutionMode_(text) {
  const m = String(text || '').match(/EXECUTION_MODE\s*:\s*(MODE_S|MODE_P)/i);
  return m ? m[1].toUpperCase() : 'MODE_P';
}

function parseTargetVerdict_(text) {
  const m = String(text || '').match(/TARGET_VERDICT\s*:\s*(SURVIVED|NEEDS_PATCH|KILLED)/i);
  return m ? m[1].toUpperCase() : 'NEEDS_PATCH';
}

function parseQaVerdict_(text) {
  const m = String(text || '').match(/QA_VERDICT\s*:\s*(CLEAN_PASS|PASS_WITH_PATCHES|NEEDS_ATTENTION)/i);
  return m ? m[1].toUpperCase() : 'COMPLETED';
}

function evaluateQualityGate_(text, urlAudit) {
  const clean = (text || '').trim();
  const checks = [];
  const failedReasons = [];

  const okLen = clean.length >= CONFIG.MIN_FINAL_CHARS;
  checks.push({ name: 'min_length', ok: okLen, value: clean.length });
  if (!okLen) failedReasons.push('분량 부족(' + clean.length + '자 < ' + CONFIG.MIN_FINAL_CHARS + '자)');

  const hasSolution = /##\s*.*(?:최종\s*권장\s*해법|결론|실행\s*해법|권장\s*아키텍처)/i.test(clean);
  const hasTrace = /##\s*.*(?:돌파|기각\s*이력|벽\s*해결|Wall|Breakthrough)/i.test(clean);
  const hasPlanB = /##\s*.*(?:플랜\s*B|차선책|대안|Fallback)/i.test(clean);
  const hasEvidence = /##\s*.*(?:검증\s*근거|출처|전제\s*조건|References|Sources)/i.test(clean);
  const missingSections = [];
  if (!hasSolution) missingSections.push('최종 권장 해법');
  if (!hasTrace) missingSections.push('돌파/기각 이력');
  if (!hasPlanB) missingSections.push('플랜 B(차선책)');
  if (!hasEvidence) missingSections.push('검증 근거/출처');
  const okSections = missingSections.length === 0;
  checks.push({ name: 'mandatory_sections', ok: okSections });
  if (!okSections) failedReasons.push('필수 섹션 누락(' + missingSections.join(', ') + ')');

  const hasSteps = /(?:Step\s*1|1단계|\n1\.\s)/i.test(clean);
  checks.push({ name: 'actionable_steps', ok: hasSteps });
  if (!hasSteps) failedReasons.push('구체적 실행 단계(Step 1~N) 부재');

  const urlMatches = clean.match(/https?:\/\/[^\s)>\]"',;`]+/gi) || [];
  const uniqueUrls = new Set(urlMatches).size;
  const deadCount = urlAudit && urlAudit.dead ? urlAudit.dead.length : 0;
  const liveUrls = Math.max(0, uniqueUrls - deadCount);
  const okUrls = liveUrls >= CONFIG.MIN_FINAL_URLS;
  checks.push({ name: 'citations', ok: okUrls, count: uniqueUrls, dead: deadCount });
  if (!okUrls) {
    failedReasons.push('살아있는 출처 URL 부족(유효 ' + liveUrls + '개 / 404 ' + deadCount + '개 < ' + CONFIG.MIN_FINAL_URLS + '개)');
  }

  const hasAuditCounts = /AUDIT_COUNTS\s*:/i.test(clean);
  const hasAuditSummary = /AUDIT_SUMMARY\s*:/i.test(clean);
  const hasAudit = hasAuditCounts && hasAuditSummary;
  checks.push({ name: 'audit_metadata', ok: hasAudit });
  if (!hasAudit) failedReasons.push('AUDIT 영수증 누락');

  const score = checks.filter(function (c) { return c.ok; }).length;
  const passed = okLen && okSections && hasSteps && okUrls;

  return {
    passed: passed,
    score: score,
    maxScore: checks.length,
    failedReasons: failedReasons,
    urlCount: uniqueUrls,
    deadUrlCount: deadCount,
    charCount: clean.length,
  };
}

// ============================================================================
// Finalization: Human Playbook + Wave 6 Triage QA (Google Docs) & RAW_A2A
// ============================================================================

function finalizeRawA2AJob_(job, wave5Body, now) {
  const folder = DriveApp.getFolderById(job.folderId);
  const urlAudit = CONFIG.ENABLE_URL_HEALTH_CHECK ? verifyUrlsHttp_(wave5Body) : null;
  job.urlAudit = urlAudit;

  const stateBlock = buildStateGraphBlock_(job);
  const ledgerBlock = buildEvidenceLedgerBlock_(job, 65);
  const estA = Math.round(job.callsA * CONFIG.EST_QUOTA_PCT_PER_CALL_A);
  const estB = Math.round(job.callsB * CONFIG.EST_QUOTA_PCT_PER_CALL_B);

  const bundle =
    '# RAW_A2A PURE-GOOGLE V5 SOLVER BUNDLE: ' + job.title +
    '\n\n- Job ID: `' + job.jobId + '`' +
    '\n- Mode: `' + job.executionMode + '` | Re-Evolved(W4.5): `' + Boolean(job.reevolveTriggered) + '`' +
    '\n- Calls: Account A `' + job.callsA + '` (~' + estA + '% 5h), Account B `' + job.callsB + '` (~' + estB + '% 5h)' +
    (urlAudit ? '\n- HTTP Link Audit: checked=' + urlAudit.checked + ', ok=' + urlAudit.ok + ', restricted=' + urlAudit.restricted + ', dead404=' + urlAudit.dead.length : '') +
    '\n\n' + stateBlock +
    '\n\n' + ledgerBlock +
    '\n\n---\n\n' + wave5Body +
    (urlAudit && urlAudit.dead.length ? '\n\n## [MECHANICAL WARNING] DEAD_404_URLS\n' + urlAudit.dead.map(function (d) { return '- [' + d.code + '] ' + d.url; }).join('\n') : '');

  const bundleFileId = saveTextFile_(folder, '00_RAW_A2A_BUNDLE.md', bundle);
  job.state = 'COMPLETED';
  job.completedAt = now;
  pushTimeline_(job, '[' + formatKst_(now) + '] RAW_A2A Pure-Google v5 bundle completed.');
  writeAuditLogFile_(folder, job, now);

  const mdBlob = DriveApp.getFileById(bundleFileId).getBlob().setName(job.jobId + '_RAW_A2A_BUNDLE.md');
  const mailBody =
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
    'JOB_ID: ' + job.jobId + '\n' +
    'OUTPUT_MODE: RAW_A2A\n' +
    'DRIVE_FOLDER_URL: ' + job.folderUrl + '\n' +
    'QUALITY_GATE: RAW_A2A_PURE_GOOGLE_V5\n' +
    '---\n' +
    'Pure-Google v5 RAW_A2A 돌파 번들이 완료되었습니다.\n\n' +
    boundText_(bundle, 1400);

  GmailApp.sendEmail(CONFIG.MASTER_EMAIL, '[UR 완료][RAW_A2A] ' + job.title, mailBody, {
    attachments: [mdBlob],
  });
}

function finalizeHumanJob_(job, finalMarkdown, qaMarkdown, now) {
  const folder = DriveApp.getFolderById(job.folderId);
  let enrichedMd = finalMarkdown || '';

  if (qaMarkdown && qaMarkdown.trim()) {
    enrichedMd +=
      '\n\n---\n\n## 6. 독립 3티어 팩트체크 검증 리포트 (Wave 6 Triage QA · ' +
      (job.qaVerdict || 'VERIFIED') +
      ')\n\n' +
      qaMarkdown.trim() +
      '\n';
  }

  if (job.urlAudit && job.urlAudit.dead && job.urlAudit.dead.length > 0) {
    enrichedMd +=
      '\n\n## [자동 HTTP 링크 검증 경고 (토큰 0% 기계 검사)]\n' +
      '아래 URL은 `UrlFetchApp` 실존 검사에서 응답 오류(404/연결 실패)가 감지되었으니 사용 전 확인하세요:\n' +
      job.urlAudit.dead.map(function (d) { return '- `[' + d.code + ']` ' + d.url; }).join('\n') +
      '\n';
  }

  const finalMdFileId = saveTextFile_(folder, '00_FINAL_REPORT.md', enrichedMd);
  const docTitle = '[최종][v5] ' + job.title + ' (' + job.jobId + ')';
  const docInfo = createFormattedGoogleDoc_(folder, docTitle, enrichedMd, job, now);

  job.finalDocId = docInfo.id;
  job.finalDocUrl = docInfo.url;
  job.state = 'COMPLETED';
  job.completedAt = now;
  pushTimeline_(job, '[' + formatKst_(now) + '] Completed -> Google Doc created: ' + docInfo.url);

  writeAuditLogFile_(folder, job, now);

  const qBadge =
    job.qualityReport && job.qualityReport.passed
      ? 'PASS (' + job.qualityReport.score + '/' + job.qualityReport.maxScore + ')'
      : 'WARN (' + (job.qualityReport ? job.qualityReport.failedReasons.join(', ') : 'N/A') + ')';

  const linkBadge = job.urlAudit
    ? 'checked=' + job.urlAudit.checked + ', ok=' + job.urlAudit.ok + ', restricted=' + job.urlAudit.restricted + ', dead404=' + job.urlAudit.dead.length
    : 'disabled';

  const estA = Math.round(job.callsA * CONFIG.EST_QUOTA_PCT_PER_CALL_A);
  const estB = Math.round(job.callsB * CONFIG.EST_QUOTA_PCT_PER_CALL_B);

  const mailSubject =
    '[UR 완료][' + (job.qualityReport && job.qualityReport.passed ? 'OK' : '품질확인') + '] ' + job.title;

  const mailBody =
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
    'JOB_ID: ' + job.jobId + '\n' +
    'GOOGLE_DOCS_URL: ' + docInfo.url + '\n' +
    'DRIVE_FOLDER_URL: ' + job.folderUrl + '\n' +
    'QUALITY_GATE: ' + qBadge + '\n' +
    'QA_VERDICT: ' + (job.qaVerdict || 'SKIPPED') + '\n' +
    'EXECUTION_MODE: ' + (job.executionMode || 'MODE_P') + ' (W4.5_REEVOLVE=' + Boolean(job.reevolveTriggered) + ', CANARY_ALERTS=' + (job.canaryAlertsCount || 0) + ')\n' +
    'URL_HEALTH_AUDIT: ' + linkBadge + '\n' +
    '---\n' +
    'Ultimate Gemini Solver v5 (Pure-Google) 작업이 완료되었습니다.\n\n' +
    '■ Google Docs 최종 보고서:\n' + docInfo.url + '\n\n' +
    '■ Google Drive 전체 아카이브 (Wave 0 계약 + 원시 원장 + Wave 4.5 재진화 + 3티어 QA):\n' + job.folderUrl + '\n\n' +
    '■ 실행 요약:\n' +
    '- Job ID: ' + job.jobId + '\n' +
    '- 토폴로지: Pure-Google v5 (Mode=' + job.executionMode + ' · Wave4.5 재진화=' + (job.reevolveTriggered ? '발동' : '스킵') + ' · QA=' + (job.qaVerdict || 'N/A') + ' · Canary경보=' + (job.canaryAlertsCount || 0) + ')\n' +
    '- 소요 시간: ' + formatDuration_(now - job.createdAt) + '\n' +
    '- 5h 실측 추정 소모: Account A ' + job.callsA + '회 (~' + estA + '%) / Account B ' + job.callsB + '회 (~' + estB + '%)\n' +
    '- 품질 게이트: ' + qBadge + '\n' +
    '- HTTP 링크 기계 검증: ' + linkBadge + '\n' +
    (job.warnings.length ? '- 경고 메모:\n  * ' + job.warnings.join('\n  * ') + '\n' : '') +
    '\n============================================================\n' +
    '최종 보고서 미리보기 (전체 원문은 첨부 .md 및 Google Docs 참조)\n' +
    '============================================================\n\n' +
    boundText_(enrichedMd, 1400);

  const mdBlob = DriveApp.getFileById(finalMdFileId).getBlob().setName(job.jobId + '_FINAL_REPORT.md');
  GmailApp.sendEmail(CONFIG.MASTER_EMAIL, mailSubject, mailBody, {
    attachments: [mdBlob],
  });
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
      '- Topology: `Pure-Google v5 (Wave 0 + Conditional Wave 4.5 Discard-All + Canary Gate)`\n' +
      '- Execution Mode: `' + (job.executionMode || 'MODE_P') + '`\n' +
      '- Wave 4 Verdicts: Frontal=`' + (job.verdictFrontal || '-') + '`, Lateral=`' + (job.verdictLateral || '-') + '` -> Re-Evolve=`' + Boolean(job.reevolveTriggered) + '`\n' +
      '- Canary Alerts: `' + (job.canaryAlertsCount || 0) + '`\n' +
      '- State: `' + job.state + '`\n' +
      '- QA Verdict: `' + (job.qaVerdict || 'N/A') + '`\n' +
      '- Calls: Account A=' + job.callsA + ', Account B=' + job.callsB + '\n' +
      '- Duration: ' + formatDuration_(now - job.createdAt) + '\n' +
      (job.finalDocUrl ? '- Google Docs: ' + job.finalDocUrl + '\n' : '') +
      '\n## Timeline\n' +
      (job.timeline || []).map(function (t) { return '- ' + t; }).join('\n') +
      '\n\n## Warnings\n' +
      ((job.warnings || []).length ? job.warnings.map(function (w) { return '- ' + w; }).join('\n') : '- None') +
      '\n'
  );
}

function failJob_(job, reason, now) {
  job.state = 'FAILED';
  job.completedAt = now;
  job.warnings.push(reason);
  job.timeline.push('[' + formatKst_(now) + '] FAILED: ' + reason);

  GmailApp.sendEmail(
    CONFIG.MASTER_EMAIL,
    '[UR 중단] ' + job.title + ' (' + job.jobId + ')',
    (job.clientReqId ? 'CLIENT_REQ_ID: ' + job.clientReqId + '\n' : '') +
      'JOB_ID: ' + job.jobId + '\n---\n' +
      '작업이 중단되었습니다.\n\n- 사유: ' + reason +
      '\n- Drive 아카이브: ' + job.folderUrl +
      '\n- 사용 호출 수: Account A ' + job.callsA + '회 / Account B ' + job.callsB + '회\n\nTimeline:\n' +
      job.timeline.join('\n')
  );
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

    if (
      trimmed.indexOf('|') !== -1 &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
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

  const titlePara = body.appendParagraph(job.title);
  titlePara.setHeading(DocumentApp.ParagraphHeading.TITLE);
  titlePara.editAsText().setForegroundColor('#0F172A');

  const metaLine =
    'Job ID: ' + job.jobId +
    '  |  생성: ' + formatKst_(now) +
    '  |  경로: ' + job.branch +
    '  |  호출: A ' + job.callsA + '회 · B ' + job.callsB + '회' +
    '  |  소요: ' + formatDuration_(now - job.createdAt) +
    '  |  품질: ' + (job.qualityReport ? (job.qualityReport.passed ? 'PASS ' : 'WARN ') + job.qualityReport.score + '/' + job.qualityReport.maxScore : 'N/A') +
    (job.urlAudit ? '  |  링크검증: OK ' + job.urlAudit.ok + ' / 404 ' + job.urlAudit.dead.length : '');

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
      if (end >= start) {
        textObj.setLinkUrl(start, end, match[2]);
        textObj.setForegroundColor(start, end, '#2563EB');
      }
    } else if (match[3]) {
      textObj.appendText(match[3]);
      const end = textObj.getText().length - 1;
      if (end >= start) textObj.setBold(start, end, true);
    } else if (match[4]) {
      textObj.appendText(match[4]);
      const end = textObj.getText().length - 1;
      if (end >= start) {
        textObj.setFontFamily(start, end, 'Courier New');
        textObj.setBackgroundColor(start, end, '#F1F5F9');
      }
    } else if (match[5]) {
      textObj.appendText(match[5]);
      const end = textObj.getText().length - 1;
      if (end >= start) {
        textObj.setLinkUrl(start, end, match[5]);
        textObj.setForegroundColor(start, end, '#2563EB');
      }
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < rawText.length) textObj.appendText(rawText.slice(lastIdx));
}

// ============================================================================
// Text Extraction, Sanitization & Persistence Helpers
// ============================================================================

function extractHandoffSection_(text, headingKeyword, maxChars) {
  if (!text) return '';
  const escaped = headingKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^##\\s*.*' + escaped + '.*$', 'im');
  const extracted = extractMarkdownSection_(text, re);
  if (extracted && extracted.length >= 120) return boundText_(extracted, maxChars);
  return boundText_(text, maxChars);
}

function readSectionOrBound_(text, headingKeyword, maxChars) {
  return extractHandoffSection_(text, headingKeyword, maxChars);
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
  out = out.replace(
    /https?:\/\/(?:www\.)?google\.com\/url\?[^\s)>\]]+/gi,
    function (fullUrl) {
      const qMatch = fullUrl.match(/[?&](?:q|url)=([^&]+)/i);
      if (!qMatch) return fullUrl;
      let decoded = qMatch[1];
      try { decoded = decodeURIComponent(decoded); } catch (e) { logM_('Non-fatal URL decode fallback: ' + e); }
      return stripSyntheticHttp_(decoded);
    }
  );
  out = out.replace(/\bhttp:\/\/(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2})/gi, '$1');
  out = out.replace(/\n{4,}/g, '\n\n\n');
  return out.trim();
}

function stripSyntheticHttp_(url) {
  if (!/^http:\/\//i.test(url)) return url;
  const rest = url.slice(7);
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/]|$)/i.test(rest)) return url;
  if (/^[^/\s]+:\d+(?:\/|$)/.test(rest)) return url;
  if (
    /^\*\./.test(rest) ||
    /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/.test(rest) ||
    /^[a-z0-9.-]+\.[a-z]{2,}\/?$/i.test(rest)
  ) {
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
    const threads = GmailApp.search('in:inbox subject:"[UR][REQ][' + jobId + '][' + stage + ']"', 0, 5);
    const label = getOrCreateLabel_(CONFIG.LABEL_PROCESSED);
    for (let i = 0; i < threads.length; i++) {
      threads[i].markRead();
      if (label) threads[i].addLabel(label);
      threads[i].moveToArchive();
    }
  } catch (e) {
    logM_('Non-fatal archive error for ' + jobId + ':' + stage + ' -> ' + e);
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
  const raw = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.JOB_PREFIX + jobId);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function saveJob_(job) {
  PropertiesService.getScriptProperties().setProperty(MASTER_KEYS.JOB_PREFIX + job.jobId, JSON.stringify(job));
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
      props.deleteProperty(MASTER_KEYS.JOB_PREFIX + job.jobId);
      continue;
    }
    kept.push(idx[i]);
  }
  if (kept.length !== idx.length) props.setProperty(MASTER_KEYS.JOBS_INDEX, JSON.stringify(kept));
}

function recordQuotaUsage_(acct, jobId, stage, now) {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(MASTER_KEYS.QUOTA_LOG);
  let entries = [];
  if (raw) { try { entries = JSON.parse(raw); } catch (e) { logM_('Non-fatal quota log parse reset: ' + e); } }
  const fiveHoursAgo = now - 5 * 60 * 60 * 1000;
  entries = entries.filter(function (e) { return e.ts >= fiveHoursAgo; });
  entries.push({ acct: acct, jobId: jobId, stage: stage, ts: now });
  props.setProperty(MASTER_KEYS.QUOTA_LOG, JSON.stringify(entries));
}

function generateJobId_(now) {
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
  return (
    d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
    ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + ' KST'
  );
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
  if (CONFIG.DEBUG_LOG) Logger.log('[UR-Master] ' + msg);
}


// ============================================================================
// One-time Setup, Diagnostics & Quota Status (v5 · Pure-Google)
// ============================================================================

function setupTrigger() {
  if (!isValidEmail_(CONFIG.MASTER_EMAIL) || !isValidEmail_(CONFIG.WORKER_B_EMAIL)) {
    throw new Error('먼저 CONFIG.MASTER_EMAIL과 CONFIG.WORKER_B_EMAIL을 실제 주소로 수정하세요.');
  }
  removeTriggers();
  ScriptApp.newTrigger('orchestratorTick')
    .timeBased()
    .everyMinutes(CONFIG.IDLE_INTERVAL_MIN)
    .create();
  PropertiesService.getScriptProperties().setProperty(MASTER_KEYS.TRIGGER_MODE, 'IDLE');
  Logger.log(
    '[UR-Master-v5] Adaptive trigger installed (IDLE=' +
      CONFIG.IDLE_INTERVAL_MIN + 'm, ACTIVE=' + CONFIG.ACTIVE_INTERVAL_MIN + 'm).'
  );
}

function removeTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'orchestratorTick') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function retryStalledStage() {
  const now = Date.now();
  const idx = loadJobIndex_();
  let target = null;
  for (let i = idx.length - 1; i >= 0; i--) {
    const j = loadJob_(idx[i]);
    if (j && j.state !== 'COMPLETED' && j.state !== 'FAILED') {
      target = j;
      break;
    }
  }
  if (!target) {
    Logger.log('[UR-Master-v5] No active job found.');
    return;
  }

  target.nudgeSentStage = '';
  target.stageStartedAt = now - CONFIG.AUTO_NUDGE_MIN * 60000 - 1000;
  saveJob_(target);
  Logger.log('[UR-Master-v5] Forcing nudge retry for ' + target.jobId + ' at ' + target.state + '...');
  orchestratorTick();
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

function checkStatus() {
  const now = Date.now();
  const fiveHoursAgo = now - 5 * 60 * 60 * 1000;
  const rawLog = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.QUOTA_LOG);
  const entries = rawLog ? JSON.parse(rawLog) : [];
  const recent = entries.filter(function (e) { return e.ts >= fiveHoursAgo; });
  const countA = recent.filter(function (e) { return e.acct === 'A'; }).length;
  const countB = recent.filter(function (e) { return e.acct === 'B'; }).length;
  const mode = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.TRIGGER_MODE) || 'NONE';

  Logger.log('=== Ultimate Gemini Solver v5 (Pure-Google) — Status ===');
  Logger.log('Trigger Mode: ' + mode + ' (IDLE=' + CONFIG.IDLE_INTERVAL_MIN + 'm, ACTIVE=' + CONFIG.ACTIVE_INTERVAL_MIN + 'm)');
  Logger.log(
    '5h Rolling Usage: Account A = ' + countA + ' calls (~' + Math.round(countA * CONFIG.EST_QUOTA_PCT_PER_CALL_A) + '%) | ' +
    'Account B = ' + countB + ' calls (~' + Math.round(countB * CONFIG.EST_QUOTA_PCT_PER_CALL_B) + '%)'
  );
  Logger.log('Daily Sends Today: ' + getDailySendCountM_() + '/' + CONFIG.MAX_DAILY_SENDS);

  const idx = loadJobIndex_();
  for (let i = 0; i < idx.length; i++) {
    const job = loadJob_(idx[i]);
    if (!job) continue;
    Logger.log(
      'Job ' + job.jobId + ' | ' + job.state + ' | mode=' + (job.executionMode || '-') +
      ' | W45=' + Boolean(job.reevolveTriggered) + ' | QA=' + (job.qaVerdict || '-') +
      ' | A:' + job.callsA + ' B:' + job.callsB + ' | ' + job.title
    );
  }
}

function runSelfCheck() {
  const okA = isValidEmail_(CONFIG.MASTER_EMAIL);
  const okB = isValidEmail_(CONFIG.WORKER_B_EMAIL);
  const root = getOrCreateRootFolder_();
  const drafts = GmailApp.getDrafts().length;
  const sentToday = getDailySendCountM_();
  const triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'orchestratorTick';
  }).length;
  const mode = PropertiesService.getScriptProperties().getProperty(MASTER_KEYS.TRIGGER_MODE) || 'NONE';

  Logger.log('=== Ultimate Gemini Solver v5 (Pure-Google) — Master Self-Check ===');
  Logger.log('Master Email (A): ' + CONFIG.MASTER_EMAIL + (okA ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Worker Email (B): ' + CONFIG.WORKER_B_EMAIL + (okB ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Drive Root Folder: ' + root.getName() + ' (' + root.getUrl() + ') [OK]');
  Logger.log('Gmail Drafts readable: ' + drafts + ' [OK]');
  Logger.log('Daily Sends Today: ' + sentToday + '/' + CONFIG.MAX_DAILY_SENDS + ' [OK]');
  Logger.log('Canary Gate: ' + (CONFIG.ENABLE_CANARY_GATE ? 'ENABLED' : 'DISABLED') + ' [OK]');
  Logger.log('Triggers: ' + triggers + ' (mode=' + mode + ', idle=' + CONFIG.IDLE_INTERVAL_MIN + 'm)' + (triggers === 1 ? ' [OK]' : ' [Run setupTrigger()]'));
  if (!okA || !okB) {
    throw new Error('CONFIG.MASTER_EMAIL과 CONFIG.WORKER_B_EMAIL을 실제 Gmail 주소로 입력하세요.');
  }
}
