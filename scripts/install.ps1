<#
.SYNOPSIS
    Installs agy-deep-research-super (ur_solver.py, .env template, and AGY/Claude Code skills).
.PARAMETER Target
    Which agent skill(s) to install: all (default), antigravity, or claude.
.EXAMPLE
    .\scripts\install.ps1 -Target all
#>
[CmdletBinding()]
param(
    [ValidateSet("all", "antigravity", "claude")]
    [string]$Target = "all"
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$SolverDir = if ($env:UR_SOLVER_DIR) { $env:UR_SOLVER_DIR } else { Join-Path $env:USERPROFILE ".ur_solver" }
$ReportsDir = Join-Path $SolverDir "reports"

Write-Host "[1/3] Installing ur_solver.py into $SolverDir ..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $SolverDir, $ReportsDir | Out-Null
Copy-Item (Join-Path $RepoRoot "scripts\ur_solver.py") (Join-Path $SolverDir "ur_solver.py") -Force

$EnvPath = Join-Path $SolverDir ".env"
if (-not (Test-Path $EnvPath)) {
    Copy-Item (Join-Path $RepoRoot ".env.example") $EnvPath
    Write-Host "  -> Created $EnvPath from .env.example (edit with Account A Gmail & App Password)." -ForegroundColor Yellow
} else {
    Write-Host "  -> Existing $EnvPath preserved (not overwritten)." -ForegroundColor Green
}

Write-Host "[2/3] Installing agent skill(s) (Target: $Target) ..." -ForegroundColor Cyan
if ($Target -in @("all", "antigravity")) {
    $AgySkillDir = Join-Path $env:USERPROFILE ".gemini\config\skills\deep-research-super"
    New-Item -ItemType Directory -Force -Path $AgySkillDir | Out-Null
    Copy-Item (Join-Path $RepoRoot "skills\antigravity\deep-research-super\SKILL.md") (Join-Path $AgySkillDir "SKILL.md") -Force
    Write-Host "  -> Installed Antigravity skill: $AgySkillDir\SKILL.md" -ForegroundColor Green
}

if ($Target -in @("all", "claude")) {
    $ClaudeSkillDir = Join-Path $env:USERPROFILE ".claude\skills\deep-research-super"
    New-Item -ItemType Directory -Force -Path $ClaudeSkillDir | Out-Null
    Copy-Item (Join-Path $RepoRoot "skills\claude-code\deep-research-super\SKILL.md") (Join-Path $ClaudeSkillDir "SKILL.md") -Force
    Write-Host "  -> Installed Claude Code skill: $ClaudeSkillDir\SKILL.md" -ForegroundColor Green
}

Write-Host "[3/3] Running offline self-tests ..." -ForegroundColor Cyan
& python -I (Join-Path $RepoRoot "tests\test_ur_solver.py")
if ($LASTEXITCODE -ne 0) {
    throw "Python self-test failed with exit code $LASTEXITCODE"
}
if (Get-Command node -ErrorAction SilentlyContinue) {
    & node (Join-Path $RepoRoot "tests\test_apps_script.mjs")
    if ($LASTEXITCODE -ne 0) {
        throw "Apps Script Node self-test failed with exit code $LASTEXITCODE"
    }
}

Write-Host ""
Write-Host "Installation complete! Next steps (see docs\SETUP_GUIDE.md):" -ForegroundColor Green
Write-Host "  1. Edit $EnvPath with Account A Gmail & 16-char Google App Password."
Write-Host "  2. Deploy apps-script\master.gs (Account A) and apps-script\worker.gs (Account B)."
Write-Host "  3. Configure Gemini Scheduled Action (4 Neon) on BOTH accounts with prompts\gemini_worker_prompt.md."
Write-Host "  4. Run: python `"$SolverDir\ur_solver.py`" status"
