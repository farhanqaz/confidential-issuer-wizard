#!/usr/bin/env bash
# Verify the committed sample selective disclosure: the sender of the 25 XLM
# payroll payment answered a regulator request without handing over any key.
# Needs only public chain data plus the testnet-only demo regulator key in disclosures/.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
node src/cli.mjs disclose verify \
  disclosures/ec19c4a258d4-alice.json \
  --request requests/regulator-1797917031550.json \
  --as regulator --json > "$TMP"
node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
console.log(`verified          ${r.verified}`);
console.log(`role              ${r.role}`);
console.log(`disclosing account ${r.disclosingAccount}`);
console.log(`amount            ${r.amount}`);
console.log(`tx                ${r.txHash}`);
console.log(`steps             ${r.steps.length}`);
if (!r.verified || r.amount !== "25" || r.role !== "sender") {
  console.error("FAIL: sample disclosure did not verify as expected");
  process.exit(1);
}
console.log("PASS: selective disclosure verified against chain state");
' "$TMP"
