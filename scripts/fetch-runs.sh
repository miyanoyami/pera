#!/bin/sh
# 指定した年月の練習記録を Garmin から取得し、src/data/runs.json を更新する。
# 使い方: API_KEY=xxx ./scripts/fetch-runs.sh 2026-11
set -eu

if [ $# -ne 1 ]; then
  echo "使い方: API_KEY=xxx $0 <YYYY-MM>" >&2
  exit 1
fi
if [ -z "${API_KEY:-}" ]; then
  echo "環境変数 API_KEY を設定してください。" >&2
  exit 1
fi

export API_KEY
exec node "$(dirname "$0")/sync-garmin.mjs" "$1"
