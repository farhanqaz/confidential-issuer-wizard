#!/usr/bin/env bash
# The demo story, end to end. Assumes a deployment exists (see README: init).
#   alice deposits 100 XLM -> pays bob 25 and carol 10 privately -> bob withdraws 5
# Every step prints a transaction hash you can open on stellar.expert.
# Note: this sends real testnet transactions and changes the balances shown in README.
set -euo pipefail
cd "$(dirname "$0")/.."

for h in alice bob carol; do
  if [ ! -f "state/holders/$h.json" ]; then
    echo "== creating holder $h"
    node src/cli.mjs holder add "$h"
  fi
done

echo "== 1. alice deposits 100 into the confidential pool"
node src/cli.mjs deposit alice 100

echo "== 2. alice runs a private payroll: bob 25, carol 10"
node src/cli.mjs payroll alice --to bob:25 --to carol:10

echo "== 3. bob withdraws 5 back to a public balance"
node src/cli.mjs withdraw bob 5

echo "== 4. issuer compliance: freeze then unfreeze carol"
node src/cli.mjs freeze carol
node src/cli.mjs unfreeze carol

echo "== 5. auditor rebuilds balances from chain events with the view key"
node src/cli.mjs report

echo
echo "Now open the report page:  node web/server.mjs  ->  http://localhost:4173"
