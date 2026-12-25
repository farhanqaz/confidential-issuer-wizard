# Refreshing the live demo before the deadline

Soroban RPC `getEvents` keeps about 7 days of history. The demo was deployed on 22 December 2026. If a judge runs `npm run verify` after roughly 29 December, the early events (register, deposit) may have aged out and the report will come up short. Refresh the deployment on 27 or 28 December so every event is fresh at judging time.

The auditor report survives this: it falls back to the committed `snapshot/events.json`. Selective-disclosure verification and state sync do not, so commit a fresh `snapshot/events.json` after the refresh (any `npm run report` does it) and keep the new disclosure bundles inside the window.

Run from the repo root with a funded `stellar` CLI identity named `admin` and the project's `state/` directory present (holder keys live there; back it up first).

```bash
# 1. Fresh token, fresh auditor key, fresh allowlist (new addresses; old ones stay on chain harmlessly)
CONF_FORCE_INIT=1 node src/cli.mjs init
#    -> note token, allowlist, auditor id; deployments/testnet.json is rewritten

# 2. Fresh holders (the old state/holders files belong to the old token; move them aside first)
mkdir -p state/old && mv state/holders state/stores state/old/ 2>/dev/null || true
for h in alice bob carol; do node src/cli.mjs holder add "$h"; done

# 3. The demo story
node src/cli.mjs deposit alice 100
node src/cli.mjs payroll alice --to bob:25 --to carol:10     # note the two tx hashes
node src/cli.mjs withdraw bob 5
node src/cli.mjs freeze carol && node src/cli.mjs unfreeze carol

# 4. New selective-disclosure samples (move old requests/ and disclosures/ bundles aside first)
mkdir -p old && mv requests old/requests 2>/dev/null || true
mkdir -p disclosures/old && find disclosures -maxdepth 1 -name 'ec19*.json' -exec mv {} disclosures/old/ \;
REQ=$(node src/cli.mjs disclose request regulator | grep -o '/[^ ]*\.json')
node src/cli.mjs disclose answer alice --request "$REQ" --tx <payroll tx to bob>
node src/cli.mjs disclose verify disclosures/<first-12-of-tx>-alice.json --request "$REQ" --as regulator
REQ2=$(node src/cli.mjs disclose request regulator | grep -o '/[^ ]*\.json')
node src/cli.mjs disclose answer bob --request "$REQ2" --tx <payroll tx to bob>
```

Then update the files that pin the old sample names:

- `scripts/verify-disclosure.sh`: replace the two bundle/request paths with the new files.
- `scripts/verify.sh` / `scripts/demo.sh`: no change needed.
- `README.md`, `SUBMISSION.md`: replace the contract addresses, the tx hashes table, the ledger in the prose, and any mention of the sample bundle names. The balances stay alice 65, bob 20, carol 10, total 95 if the demo amounts do not change.
- Run `bash scripts/build-site.sh` so `docs/report.json` and `docs/disclosure.json` (the static GitHub Pages copy) point at the new token and balances, then commit `docs/`.
- Replace the old token short id in the demo video source (`/home/dell/projects/full-orbit-video/src/scenes/ReportScene.tsx`, `CABC3OUK…OOJZ`) with the new token's short id, run `npx remotion render src/index.ts Demo out/demo.mp4 --codec=h264 --crf=20`, copy `out/demo.mp4` to `docs/demo.mp4`.
- Re-take `docs/report.png` from the report page (`node web/server.mjs`, screenshot at 1280px wide) and commit it.
- Refresh `snapshot/events.json` (any `npm run report` does it) and commit.
- `REFRESH.md` itself and the README table: update any tx hash that changed.

Final checks before tagging the submission:

```bash
npm test
npm run verify
npm run verify:disclosure
git status   # state/, requests/, disclosures/ are new or modified; commit everything except state/
```

`disclosures/demo-regulator.json` stays the same across refreshes; the regulator key is yours and the new requests are minted under it.
