#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
app_dir="${HOME}/.deep_research_super"
legacy_dir="${HOME}/.ur_solver"
mkdir -p "$app_dir"
cp -f "$repo"/scripts/{deep_research,gemini_mail,updates,ur_solver,ur_prompts,ur_verify,ur_web_bridge}.py "$app_dir/"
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
for skill in deep-research-super deep-ask; do
  for d in ".claude/skills/$skill" ".gemini/config/skills/${skill//-/_}"; do
    mkdir -p "${HOME}/$d"
    cp -f "$repo/skills/$skill/SKILL.md" "${HOME}/$d/SKILL.md"
  done
done
echo "[OK] Installed to $app_dir. Next: docs/SETUP_GUIDE.md, then: python3 $app_dir/ur_solver.py status"
