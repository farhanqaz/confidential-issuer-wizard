#!/usr/bin/env bash
# Deploy the OpenZeppelin confidential token suite to Stellar testnet (retry-safe).
set -euo pipefail
cd "$(dirname "$0")/stellar-contracts"
export PATH="$HOME/.local/bin:$PATH"
W=target/wasm32v1-none/release
OUT="${OUT_DIR:-../deploy-out}"
mkdir -p "$OUT"
LOG="$OUT/deploy.log"; : > "$LOG"
TMP=$(mktemp)

sx() {
  local n=0 err="$TMP.err"
  while true; do
    if stellar "$@" >"$TMP" 2>"$err"; then cat "$err" >>"$LOG"; return 0; fi
    cat "$err" >>"$LOG"
    if grep -q "Usage: stellar" "$err"; then echo "BAD ARGS: stellar $*" >&2; return 1; fi
    n=$((n+1))
    if [ $n -ge 20 ]; then echo "FAILED: stellar $*" >&2; tail -3 "$err" >&2; return 1; fi
    sleep $((n*3))
  done
}

export ASSET=CONF:$(stellar keys address issuer)
echo "== underlying asset $ASSET"
if stellar contract alias show underlying >/dev/null 2>&1; then
  UNDERLYING=$(stellar contract alias show underlying)
else
  sx contract asset deploy --asset "$ASSET" --alias underlying --source-account deployer
  UNDERLYING=$(tail -1 "$TMP")
fi
echo "  underlying=$UNDERLYING"

echo "== verifier"
if VERIFIER=$(stellar contract alias show verifier 2>/dev/null); then
  echo "  reuse verifier=$VERIFIER"
else
  sx contract deploy --alias verifier --source-account deployer --wasm $W/confidential_verifier_example.wasm -- \
    --admin admin --manager admin
  VERIFIER=$(tail -1 "$TMP")
fi
echo "  verifier=$VERIFIER"

register_vk() {
  if stellar contract invoke --id "$VERIFIER" --source-account admin --send=no -- get_verification_key --circuit_type "$2" >/dev/null 2>&1; then
    echo "  vk $1 already present"; return 0
  fi
  sx contract invoke --id "$VERIFIER" --source-account admin -- \
    register_verification_key \
    --circuit_type "$2" \
    --verification_key-file-path "packages/confidential/circuits/vks/$1.vk.bin" \
    --operator admin || { echo "  vk $1 FAILED"; return 1; }
  echo "  vk $1 registered"
}
register_vk register 0
register_vk withdraw 1
register_vk transfer 2
register_vk spender_transfer 3
register_vk set_spender 4
register_vk clawback 100

echo "== auditor"
if AUDITOR=$(stellar contract alias show auditor 2>/dev/null); then
  echo "  reuse auditor=$AUDITOR"
else
  sx contract deploy --alias auditor --source-account deployer --wasm $W/confidential_auditor_example.wasm -- \
    --admin admin --manager admin
  AUDITOR=$(tail -1 "$TMP")
fi
echo "  auditor=$AUDITOR"

echo "== upload wasm hashes"
sx contract upload --source-account deployer --wasm $W/confidential_compliant_token_example.wasm
TOKEN_WASM_HASH=$(tail -1 "$TMP")
sx contract upload --source-account deployer --wasm $W/confidential_allowlist_policy_example.wasm
ALLOWLIST_WASM_HASH=$(tail -1 "$TMP")

echo "== factory"
if FACTORY=$(stellar contract alias show confidential-factory 2>/dev/null); then
  echo "  reuse factory=$FACTORY"
else
  sx contract deploy --alias confidential-factory --source-account deployer --wasm $W/confidential_factory_example.wasm -- \
    --token_wasm_hash "$TOKEN_WASM_HASH" --allowlist_wasm_hash "$ALLOWLIST_WASM_HASH"
  FACTORY=$(tail -1 "$TMP")
fi
echo "  factory=$FACTORY"

sx contract invoke --id "$FACTORY" --source-account admin -- predict_allowlist_address --admin admin --manager admin --salt 0
ALLOWLIST_ADDRESS=$(tail -1 "$TMP" | tr -d '"')
sx contract invoke --id "$FACTORY" --source-account admin -- predict_token_address \
  --admin admin --underlying_asset "$UNDERLYING" --verifier "$VERIFIER" --auditor "$AUDITOR" \
  --compliance "{\"policy\": \"$ALLOWLIST_ADDRESS\", \"sac_passthrough\": true}" --salt 0
TOKEN_ADDRESS=$(tail -1 "$TMP" | tr -d '"')
echo "  allowlist=$ALLOWLIST_ADDRESS token=$TOKEN_ADDRESS"

echo "== deploy allowlist + token"
if stellar contract alias show confidential-token >/dev/null 2>&1; then
  echo "  token already deployed, skipping"
else
sx contract invoke --id "$FACTORY" --source-account deployer -- deploy_allowlist_and_token \
  --policy_admin admin --policy_manager admin --token_admin admin \
  --underlying_asset "$UNDERLYING" --verifier "$VERIFIER" --auditor "$AUDITOR" \
  --sac_passthrough true --salt 0
fi
sx contract alias add allowlist --id "$ALLOWLIST_ADDRESS"
sx contract alias add confidential-token --id "$TOKEN_ADDRESS"

for r in freezer config_manager clawback; do
  sx contract invoke --id "$TOKEN_ADDRESS" --source-account admin -- grant_role --account admin --role $r --caller admin
  echo "  role $r granted"
done

echo "== auditor key"
sx contract invoke --id "$AUDITOR" --source-account admin -- register_key \
  --auditor_id 0 \
  --point 083e7911d835097629f0067531fc15cafd79a89beecb39903f69572c636f4a5a1a7f5efaad7f315c25a918f30cc8d7333fccab7ad7c90f14de81bcc528f9935d \
  --operator admin
echo "  auditor key registered"

for h in alice bob; do
  sx contract invoke --id "$ALLOWLIST_ADDRESS" --source-account admin -- allow --account $h --operator admin || true
  sx tx new change-trust --source-account $h --line "$ASSET" || true
  echo "  onboarded $h"
done
sx contract invoke --id "$UNDERLYING" --source-account issuer -- mint --to alice --amount 1000000000
echo "  minted 100 CONF to alice"

cat > "$OUT/addresses.env" <<EOF
ASSET=$ASSET
UNDERLYING=$UNDERLYING
VERIFIER=$VERIFIER
AUDITOR=$AUDITOR
FACTORY=$FACTORY
ALLOWLIST=$ALLOWLIST_ADDRESS
TOKEN=$TOKEN_ADDRESS
TOKEN_WASM_HASH=$TOKEN_WASM_HASH
ALLOWLIST_WASM_HASH=$ALLOWLIST_WASM_HASH
EOF
cat "$OUT/addresses.env"
echo "DONE"
