#!/usr/bin/env bash
# Verify the committed sample selective disclosures against chain state:
#   1. sender side: alice proves she sent 25 XLM to bob
#   2. recipient side: bob proves he received the same 25 XLM
#   3. negative: a tampered proof is rejected
# Needs only public chain data plus the testnet-only demo regulator key in disclosures/.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp)
BAD=$(mktemp)
trap 'rm -f "$TMP" "$BAD"' EXIT

check() {
  local bundle="$1" request="$2" role="$3" label="$4"
  node src/cli.mjs disclose verify "$bundle" --request "$request" --as regulator --json > "$TMP"
  node -e '
    const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const [role, label] = process.argv.slice(2);
    console.log(`${label}: verified=${r.verified} role=${r.role} amount=${r.amount} steps=${r.steps.length}`);
    if (!r.verified || r.amount !== "25" || r.role !== role) {
      console.error(`FAIL: ${label} did not verify as expected`);
      process.exit(1);
    }
  ' "$TMP" "$role" "$label"
}

check disclosures/ec19c4a258d4-alice.json requests/regulator-1797917031550.json sender "sender proof "
check disclosures/ec19c4a258d4-bob.json requests/regulator-1797933165472.json recipient "recipient proof"

# Negative check: flip one byte of the proof and expect a rejection.
node -e '
  const fs = require("fs");
  const b = JSON.parse(fs.readFileSync("disclosures/ec19c4a258d4-alice.json", "utf8"));
  b.proof = (b.proof.startsWith("00") ? "11" : "00") + b.proof.slice(2);
  fs.writeFileSync(process.argv[1], JSON.stringify(b));
' "$BAD"
if node src/cli.mjs disclose verify "$BAD" --request requests/regulator-1797917031550.json --as regulator >/dev/null 2>&1; then
  echo "FAIL: tampered proof was accepted" >&2
  exit 1
fi
echo "tampered proof: rejected"

echo "PASS: selective disclosure verified for sender and recipient, tampered proof rejected"
