$ErrorActionPreference = "Stop"
$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$UrDir = Join-Path $HOME ".ur_solver"
New-Item -ItemType Directory -Force -Path $UrDir | Out-Null

foreach ($f in @("deep_research.py", "gemini_mail.py", "updates.py")) {
    Copy-Item -Force (Join-Path $Repo "scripts\$f") (Join-Path $UrDir $f)
}
if (-not (Test-Path (Join-Path $UrDir ".env"))) {
    Copy-Item (Join-Path $Repo ".env.example") (Join-Path $UrDir ".env")
}
foreach ($d in @(".claude\skills\deep-research-super", ".gemini\config\skills\deep_research_super")) {
    $dir = Join-Path $HOME $d
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Copy-Item -Force (Join-Path $Repo "skills\deep-research-super\SKILL.md") (Join-Path $dir "SKILL.md")
}
Write-Host "[OK] Installed to $UrDir. Next: docs\SETUP_GUIDE.md, then: python `"$UrDir\deep_research.py`" --status"
