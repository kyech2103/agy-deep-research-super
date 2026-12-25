#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ur="${HOME}/.ur_solver"
mkdir -p "$ur"
cp -f "$repo/scripts/deep_research.py" "$repo/scripts/gemini_mail.py" "$repo/scripts/updates.py" "$ur/"
if [[ ! -f "$ur/.env" ]]; then
  cp "$repo/.env.example" "$ur/.env"
  chmod 600 "$ur/.env"
fi
for d in .claude/skills/deep-research-super .gemini/config/skills/deep_research_super; do
  mkdir -p "${HOME}/$d"
  cp -f "$repo/skills/deep-research-super/SKILL.md" "${HOME}/$d/SKILL.md"
done
echo "[OK] Installed to $ur. Next: docs/SETUP_GUIDE.md, then: python3 $ur/deep_research.py --status"
