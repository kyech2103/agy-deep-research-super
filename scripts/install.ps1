$ErrorActionPreference = "Stop"
$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$AppDir = Join-Path $HOME ".deep_research_super"
$LegacyDir = Join-Path $HOME ".ur_solver"
New-Item -ItemType Directory -Force -Path $AppDir | Out-Null

foreach ($f in @("deep_research.py", "gemini_mail.py", "updates.py", "ur_solver.py", "ur_prompts.py", "ur_verify.py", "ur_web_bridge.py")) {
    Copy-Item -Force (Join-Path $Repo "scripts\$f") (Join-Path $AppDir $f)
}
foreach ($state in @(".env", "slot_history.json", "usage.json")) {
    $dst = Join-Path $AppDir $state
    $src = Join-Path $LegacyDir $state
    if (-not (Test-Path $dst) -and (Test-Path $src)) {
        Copy-Item $src $dst
    }
}
$LegacyAsks = Join-Path $LegacyDir "asks"
$AppAsks = Join-Path $AppDir "asks"
if ((Test-Path $LegacyAsks) -and -not (Test-Path $AppAsks)) {
    Copy-Item -Recurse $LegacyAsks $AppAsks
}
$EnvPath = Join-Path $AppDir ".env"
if (-not (Test-Path $EnvPath)) {
    Copy-Item (Join-Path $Repo ".env.example") $EnvPath
}
foreach ($pair in @(
    @("deep-research-super", ".claude\skills\deep-research-super"), @("deep-research-super", ".gemini\config\skills\deep_research_super"),
    @("deep-ask", ".claude\skills\deep-ask"), @("deep-ask", ".gemini\config\skills\deep_ask")
)) {
    $dir = Join-Path $HOME $pair[1]
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Copy-Item -Force (Join-Path $Repo "skills\$($pair[0])\SKILL.md") (Join-Path $dir "SKILL.md")
}
Write-Host "[OK] Installed to $AppDir. Next: docs\SETUP_GUIDE.md, then: python `"$AppDir\ur_solver.py`" status"
