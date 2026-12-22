#!/usr/bin/env bash
# One-command check: rebuild the auditor report from chain events and assert the
# supply invariant. Exits non-zero if anything does not add up.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
node src/cli.mjs report --format json > "$TMP"
node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const s = r.supply;
console.log(`token              ${r.token}`);
console.log(`deposited          ${s.deposited}`);
console.log(`withdrawn          ${s.withdrawn}`);
console.log(`confidential total ${s.confidentialTotal}`);
console.log(`transfers decrypted ${r.events.filter(e => e.type === "transfer").length}`);
if (!s.invariantOk || r.problems.length) {
  console.error("FAIL: " + (r.problems.join("; ") || "supply invariant does not hold"));
  process.exit(1);
}
console.log("PASS: sum of decrypted balances equals deposits minus withdrawals");
' "$TMP"
