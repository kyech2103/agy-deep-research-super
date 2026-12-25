$ErrorActionPreference = "Stop"
$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$AppDir = Join-Path $HOME ".deep_research_super"
$LegacyEnv = Join-Path $HOME ".ur_solver\.env"
New-Item -ItemType Directory -Force -Path $AppDir | Out-Null

foreach ($f in @("deep_research.py", "gemini_mail.py", "updates.py")) {
    Copy-Item -Force (Join-Path $Repo "scripts\$f") (Join-Path $AppDir $f)
}
$EnvPath = Join-Path $AppDir ".env"
if (-not (Test-Path $EnvPath)) {
    if (Test-Path $LegacyEnv) {
        Copy-Item $LegacyEnv $EnvPath
    } else {
        Copy-Item (Join-Path $Repo ".env.example") $EnvPath
    }
}
foreach ($d in @(".claude\skills\deep-research-super", ".gemini\config\skills\deep_research_super")) {
    $dir = Join-Path $HOME $d
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Copy-Item -Force (Join-Path $Repo "skills\deep-research-super\SKILL.md") (Join-Path $dir "SKILL.md")
}
Write-Host "[OK] Installed to $AppDir. Next: docs\SETUP_GUIDE.md, then: python `"$AppDir\deep_research.py`" --status"
