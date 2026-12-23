#!/usr/bin/env bash
# Build the static GitHub Pages copy of the report page into docs/.
# The page loads docs/report.json; run after every `npm run report` (and after a demo refresh).
set -euo pipefail
cd "$(dirname "$0")/.."
cp web/index.html docs/index.html
cp reports/report.json docs/report.json
echo "docs/index.html + docs/report.json updated ($(node -e 'const r=require("./docs/report.json");console.log(r.supply.confidentialTotal+" total, ok="+r.supply.ok)'))"
