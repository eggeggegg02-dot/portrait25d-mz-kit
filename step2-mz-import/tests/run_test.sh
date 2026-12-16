#!/usr/bin/env bash
# 用法：bash run_test.sh <MZ專案> <輸出資料夾> --id=<素材ID>
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ ! -d "$HOME/mzrunner/node_modules/@sparticuz/chromium" ]; then
  mkdir -p "$HOME/mzrunner" && cd "$HOME/mzrunner" && { [ -f package.json ] || npm init -y >/dev/null; } && npm i @sparticuz/chromium puppeteer-core && cd - >/dev/null
fi
NODE_PATH="$HOME/mzrunner/node_modules" node "$HERE/l2dmz_headless_test.js" "$@"
