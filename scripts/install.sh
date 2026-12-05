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
      echo "Usage: ./scripts/install.sh [--target all|antigravity|claude]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

case "$TARGET" in
  all|antigravity|claude) ;;
  *)
    echo "Invalid --target '$TARGET'. Must be one of: all, antigravity, claude" >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SOLVER_DIR="${UR_SOLVER_DIR:-$HOME/.ur_solver}"

echo "[1/3] Installing ur_solver.py into $SOLVER_DIR ..."
mkdir -p "$SOLVER_DIR/reports"
cp "$REPO_ROOT/scripts/ur_solver.py" "$SOLVER_DIR/ur_solver.py"
chmod +x "$SOLVER_DIR/ur_solver.py"

ENV_PATH="$SOLVER_DIR/.env"
if [[ ! -f "$ENV_PATH" ]]; then
  cp "$REPO_ROOT/.env.example" "$ENV_PATH"
  chmod 600 "$ENV_PATH"
  echo "  -> Created $ENV_PATH from .env.example (edit with Account A Gmail & App Password)."
else
  echo "  -> Existing $ENV_PATH preserved (not overwritten)."
fi

echo "[2/3] Installing agent skill(s) (target: $TARGET) ..."
if [[ "$TARGET" == "all" || "$TARGET" == "antigravity" ]]; then
  AGY_DIR="$HOME/.gemini/config/skills/deep-research-super"
  mkdir -p "$AGY_DIR"
  cp "$REPO_ROOT/skills/antigravity/deep-research-super/SKILL.md" "$AGY_DIR/SKILL.md"
  echo "  -> Installed Antigravity skill: $AGY_DIR/SKILL.md"
fi

if [[ "$TARGET" == "all" || "$TARGET" == "claude" ]]; then
  CLAUDE_DIR="$HOME/.claude/skills/deep-research-super"
  mkdir -p "$CLAUDE_DIR"
  cp "$REPO_ROOT/skills/claude-code/deep-research-super/SKILL.md" "$CLAUDE_DIR/SKILL.md"
  echo "  -> Installed Claude Code skill: $CLAUDE_DIR/SKILL.md"
fi

echo "[3/3] Running offline self-tests ..."
PY="$(command -v python3 || command -v python)"
"$PY" -I "$REPO_ROOT/tests/test_ur_solver.py"
if command -v node >/dev/null 2>&1; then
  node "$REPO_ROOT/tests/test_apps_script.mjs"
fi

echo ""
echo "Installation complete! Next steps (see docs/SETUP_GUIDE.md):"
echo "  1. Edit $ENV_PATH with Account A Gmail & 16-char Google App Password."
echo "  2. Deploy apps-script/master.gs (Account A) and apps-script/worker.gs (Account B)."
echo "  3. Configure Gemini Scheduled Action (4 Neon) on BOTH accounts with prompts/gemini_worker_prompt.md."
echo "  4. Run: $PY \"$SOLVER_DIR/ur_solver.py\" status"
