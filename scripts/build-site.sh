#!/usr/bin/env bash
# Build the static GitHub Pages copy of the report page into docs/.
# The page loads docs/report.json; run after every `npm run report` (and after a demo refresh).
set -euo pipefail
cd "$(dirname "$0")/.."
cp web/index.html docs/index.html
cp reports/report.json docs/report.json
# Refresh the selective-disclosure verification panel; keep the previous file if the RPC is unavailable.
if node src/cli.mjs disclose verify disclosures/ec19c4a258d4-alice.json \
     --request requests/regulator-1797917031550.json --as regulator --json > /dev/null 2>&1; then
  cp reports/disclosure-latest.json docs/disclosure.json
fi
echo "docs/index.html + docs/report.json updated ($(node -e 'const r=require("./docs/report.json");console.log(r.supply.confidentialTotal+" total, ok="+r.supply.ok)'))"
