#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
app_dir="${HOME}/.deep_research_super"
legacy_env="${HOME}/.ur_solver/.env"
mkdir -p "$app_dir"
cp -f "$repo/scripts/deep_research.py" "$repo/scripts/gemini_mail.py" "$repo/scripts/updates.py" "$app_dir/"
if [[ ! -f "$app_dir/.env" ]]; then
  if [[ -f "$legacy_env" ]]; then
    cp "$legacy_env" "$app_dir/.env"
  else
    cp "$repo/.env.example" "$app_dir/.env"
  fi
  chmod 600 "$app_dir/.env"
fi
for d in .claude/skills/deep-research-super .gemini/config/skills/deep_research_super; do
  mkdir -p "${HOME}/$d"
  cp -f "$repo/skills/deep-research-super/SKILL.md" "${HOME}/$d/SKILL.md"
done
echo "[OK] Installed to $app_dir. Next: docs/SETUP_GUIDE.md, then: python3 $app_dir/deep_research.py --status"
