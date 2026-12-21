#!/usr/bin/env bash
set -euo pipefail

TARGET="all"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      TARGET="${2:-all}"
      shift 2
      ;;
    -h|--help)
      echo "Usage: ./scripts/install.sh [--target all|antigravity|claude-code|cli-only]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

case "$TARGET" in
  all|antigravity|claude-code|cli-only) ;;
  *)
    echo "Invalid --target '$TARGET'. Choose: all, antigravity, claude-code, cli-only" >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
HOME_UR="${HOME}/.ur_solver"
PROMPTS_DIR="${HOME_UR}/prompts"
REPORTS_DIR="${HOME_UR}/reports"

echo "== agy-deep-research-super v7 Installer =="
mkdir -p "${HOME_UR}" "${PROMPTS_DIR}" "${REPORTS_DIR}"

for script in ur_solver.py ur_prompts.py ur_verify.py ur_web_bridge.py setup_wizard.py; do
  if [[ -f "${REPO_ROOT}/scripts/${script}" ]]; then
    cp -f "${REPO_ROOT}/scripts/${script}" "${HOME_UR}/${script}"
    chmod +x "${HOME_UR}/${script}"
  fi
done

cp -f "${REPO_ROOT}/.env.example" "${HOME_UR}/.env.example"

if [[ ! -f "${HOME_UR}/.env" ]]; then
  cp "${REPO_ROOT}/.env.example" "${HOME_UR}/.env"
  chmod 600 "${HOME_UR}/.env"
  echo "[OK] Created ${HOME_UR}/.env from template."
else
  echo "[SKIP] Existing ${HOME_UR}/.env kept intact."
fi

cp -f "${REPO_ROOT}/prompts/gemini_worker_prompt.md" "${PROMPTS_DIR}/gemini_worker_prompt.md"
if [[ -f "${REPO_ROOT}/prompts/web_gemini_gem_prompt.md" ]]; then
  cp -f "${REPO_ROOT}/prompts/web_gemini_gem_prompt.md" "${PROMPTS_DIR}/web_gemini_gem_prompt.md"
fi

if [[ "${TARGET}" == "all" || "${TARGET}" == "antigravity" ]]; then
  AGY_SKILL_DIR="${HOME}/.gemini/config/skills/deep_research_super"
  mkdir -p "${AGY_SKILL_DIR}"
  cp -f "${REPO_ROOT}/skills/antigravity/deep-research-super/SKILL.md" "${AGY_SKILL_DIR}/SKILL.md"
  echo "[OK] Installed Antigravity skill -> ${AGY_SKILL_DIR}/SKILL.md"
fi

if [[ "${TARGET}" == "all" || "${TARGET}" == "claude-code" ]]; then
  CC_SKILL_DIR="${HOME}/.claude/skills/deep-research-super"
  mkdir -p "${CC_SKILL_DIR}"
  cp -f "${REPO_ROOT}/skills/claude-code/deep-research-super/SKILL.md" "${CC_SKILL_DIR}/SKILL.md"
  echo "[OK] Installed Claude Code skill -> ${CC_SKILL_DIR}/SKILL.md"
fi

echo ""
echo "Next steps:"
echo "  1. Run setup wizard: python3 \"${HOME_UR}/setup_wizard.py\""
echo "  2. Deploy deploy_ready/master.gs (Account A) & deploy_ready/worker.gs (Account B)."
echo "  3. Set up 4-Neon Scheduled Actions via prompts/gemini_worker_prompt.md."
echo "  4. Verify: python3 \"${HOME_UR}/ur_solver.py\" status"
