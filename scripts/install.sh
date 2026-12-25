#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
app_dir="${HOME}/.deep_research_super"
legacy_dir="${HOME}/.ur_solver"
mkdir -p "$app_dir"
cp -f "$repo/scripts/deep_research.py" "$repo/scripts/gemini_mail.py" "$repo/scripts/updates.py" "$app_dir/"
for state in .env slot_history.json usage.json; do
  if [[ ! -f "$app_dir/$state" && -f "$legacy_dir/$state" ]]; then
    cp "$legacy_dir/$state" "$app_dir/$state"
    [[ "$state" == ".env" ]] && chmod 600 "$app_dir/.env"
  fi
done
if [[ -d "$legacy_dir/asks" && ! -d "$app_dir/asks" ]]; then
  cp -r "$legacy_dir/asks" "$app_dir/asks"
fi
if [[ ! -f "$app_dir/.env" ]]; then
  cp "$repo/.env.example" "$app_dir/.env"
  chmod 600 "$app_dir/.env"
fi
for d in .claude/skills/deep-research-super .gemini/config/skills/deep_research_super; do
  mkdir -p "${HOME}/$d"
  cp -f "$repo/skills/deep-research-super/SKILL.md" "${HOME}/$d/SKILL.md"
done
echo "[OK] Installed to $app_dir. Next: docs/SETUP_GUIDE.md, then: python3 $app_dir/deep_research.py --status"
