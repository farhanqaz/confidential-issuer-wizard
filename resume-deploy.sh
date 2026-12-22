#!/usr/bin/env bash
# Resume: deploy allowlist + token from the already-deployed v0.8.0 factory, then onboard holders.
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH"
LOG="$PWD/resume.log"; : > "$LOG"; TMP=$(mktemp); ERR=$(mktemp)
sx() {
  local n=0
  while true; do
    if stellar "$@" >"$TMP" 2>"$ERR"; then cat "$ERR" >>"$LOG"; return 0; fi
    cat "$ERR" >>"$LOG"
    if grep -q "Usage: stellar" "$ERR"; then echo "BAD ARGS: stellar $*" >&2; cat "$ERR" >&2; return 1; fi
    n=$((n+1)); if [ $n -ge 20 ]; then echo "FAILED: stellar $*" >&2; tail -3 "$ERR" >&2; return 1; fi
    sleep $((n*3))
  done
}
OUT="$PWD/deploy-out"; mkdir -p "$OUT"
V=$(stellar contract alias show verifier); A=$(stellar contract alias show auditor)
F=$(stellar contract alias show confidential-factory); U=$(stellar contract alias show underlying)
echo "verifier=$V auditor=$A factory=$F underlying=$U"

sx contract invoke --id "$F" --source-account admin -- predict_allowlist_address --admin admin --manager admin --salt 0
AL=$(tail -1 "$TMP" | tr -d '"')
sx contract invoke --id "$F" --source-account admin -- predict_token_address \
  --admin admin --underlying_asset "$U" --verifier "$V" --auditor "$A" \
  --compliance "{\"policy\": \"$AL\", \"sac_passthrough\": true}" --salt 0
TK=$(tail -1 "$TMP" | tr -d '"')
echo "allowlist=$AL token=$TK"

if stellar contract alias show confidential-token >/dev/null 2>&1; then echo "token alias already set"; else
  sx contract invoke --id "$F" --source-account deployer -- deploy_allowlist_and_token \
    --policy_admin admin --policy_manager admin --token_admin admin \
    --underlying_asset "$U" --verifier "$V" --auditor "$A" --sac_passthrough true --salt 0
  sx contract alias add allowlist --id "$AL"
  sx contract alias add confidential-token --id "$TK"
fi

for r in freezer config_manager clawback; do
  sx contract invoke --id "$TK" --source-account admin -- grant_role --account admin --role $r --caller admin || echo "role $r already"
done
echo "== auditor key"
sx contract invoke --id "$A" --source-account admin -- register_key --auditor_id 0 \
  --point 083e7911d835097629f0067531fc15cafd79a89beecb39903f69572c636f4a5a1a7f5efaad7f315c25a918f30cc8d7333fccab7ad7c90f14de81bcc528f9935d \
  --operator admin || echo "auditor key already"
for h in alice bob; do
  sx contract invoke --id "$AL" --source-account admin -- allow --account $h --operator admin || true
  sx tx new change-trust --source-account $h --line "CONF:$(stellar keys address issuer)" || true
done
sx contract invoke --id "$U" --source-account issuer -- mint --to alice --amount 1000000000 || true

cat > "$OUT/addresses.env" <<EOF
ASSET=CONF:$(stellar keys address issuer)
UNDERLYING=$U
VERIFIER=$V
AUDITOR=$A
FACTORY=$F
ALLOWLIST=$AL
TOKEN=$TK
EOF
cat "$OUT/addresses.env"; echo DONE
