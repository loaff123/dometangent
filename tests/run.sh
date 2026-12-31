#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs >dist/core.json
cat dist/core.json
python3 -B tests/reference.py >dist/oracle.json
cat dist/oracle.json
node cli.mjs >dist/orion.json
node cli.mjs --verify dist/orion.json
if [ "${BENCH:-0}" = 1 ]; then
  node tests/bench.mjs >dist/bench.json
  node -e 'let {batches,comparison,p95,peakMiB}=require("./dist/bench.json");console.log({batches,comparison,p95,peakMiB})'
fi
if [ "${BROWSER:-0}" = 1 ]; then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
