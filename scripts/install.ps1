param(
    [ValidateSet("all", "antigravity", "claude-code", "cli-only")]
    [string]$Target = "all",
    [switch]$SkipWizard
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$HomeUr = Join-Path $HOME ".ur_solver"
$PromptsDir = Join-Path $HomeUr "prompts"
$ReportsDir = Join-Path $HomeUr "reports"

Write-Host "== agy-deep-research-super v7 Installer ==" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $HomeUr | Out-Null
New-Item -ItemType Directory -Force -Path $PromptsDir | Out-Null
New-Item -ItemType Directory -Force -Path $ReportsDir | Out-Null

$PyScripts = @("ur_solver.py", "ur_prompts.py", "ur_verify.py", "ur_web_bridge.py", "setup_wizard.py")
foreach ($script in $PyScripts) {
    $src = Join-Path $RepoRoot "scripts\$script"
    if (Test-Path $src) {
        Copy-Item -Force $src (Join-Path $HomeUr $script)
    }
}

$EnvExample = Join-Path $RepoRoot ".env.example"
Copy-Item -Force $EnvExample (Join-Path $HomeUr ".env.example")

$EnvTarget = Join-Path $HomeUr ".env"
if (-not (Test-Path $EnvTarget)) {
    Copy-Item $EnvExample $EnvTarget
    Write-Host "[OK] Created $EnvTarget from template." -ForegroundColor Green
} else {
    Write-Host "[SKIP] Existing $EnvTarget kept intact." -ForegroundColor Yellow
}

$WorkerPromptSrc = Join-Path $RepoRoot "prompts\gemini_worker_prompt.md"
$GemPromptSrc = Join-Path $RepoRoot "prompts\web_gemini_gem_prompt.md"
Copy-Item -Force $WorkerPromptSrc (Join-Path $PromptsDir "gemini_worker_prompt.md")
if (Test-Path $GemPromptSrc) {
    Copy-Item -Force $GemPromptSrc (Join-Path $PromptsDir "web_gemini_gem_prompt.md")
}

if ($Target -eq "all" -or $Target -eq "antigravity") {
    $AgySkillDir = Join-Path $HOME ".gemini\config\skills\deep_research_super"
    New-Item -ItemType Directory -Force -Path $AgySkillDir | Out-Null
    Copy-Item -Force (Join-Path $RepoRoot "skills\antigravity\deep-research-super\SKILL.md") (Join-Path $AgySkillDir "SKILL.md")
    Write-Host "[OK] Installed Antigravity skill -> $AgySkillDir\SKILL.md" -ForegroundColor Green
}

if ($Target -eq "all" -or $Target -eq "claude-code") {
    $CcSkillDir = Join-Path $HOME ".claude\skills\deep-research-super"
    New-Item -ItemType Directory -Force -Path $CcSkillDir | Out-Null
    Copy-Item -Force (Join-Path $RepoRoot "skills\claude-code\deep-research-super\SKILL.md") (Join-Path $CcSkillDir "SKILL.md")
    Write-Host "[OK] Installed Claude Code skill -> $CcSkillDir\SKILL.md" -ForegroundColor Green
}

Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
if (-not $SkipWizard) {
    Write-Host "  1. Run setup wizard: python `"$HomeUr\setup_wizard.py`""
} else {
    Write-Host "  1. Edit $EnvTarget with Account A Gmail + 16-char App Password."
}
Write-Host "  2. Deploy deploy_ready\master.gs (Account A) & deploy_ready\worker.gs (Account B)."
Write-Host "  3. Set up 4-Neon Scheduled Actions on both accounts via prompts\gemini_worker_prompt.md."
Write-Host "  4. Verify: python `"$HomeUr\ur_solver.py`" status"
