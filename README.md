# Confidential Issuer Wizard

Issuer-side tooling for [OpenZeppelin Confidential Tokens](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/confidential) on Stellar: deploy a private token in one command, onboard holders, run a private payroll, and hand an auditor a report that anyone can re-run from chain events.

Built for **Stellar Hacks: Full Orbit** (December 2026). Everything here runs on **testnet** and needs no real funds.

Live report page: https://farhanqaz.github.io/confidential-issuer-wizard/ (static copy built from `docs/`, updated after every report run)

Walkthrough video (47s, silent captions, `docs/demo.mp4`): payroll commands with real tx hashes, the report page, the selective-disclosure checks, and the verify output.

![Auditor report page](docs/report.png)

## What it does

A confidential token keeps balances and transfer amounts encrypted on-chain. Each operation carries a zero-knowledge proof that the `verifier` contract checks; the contract never sees an amount. Only the holder (with their own key) and the auditor (with the auditor key) can decrypt.

The OpenZeppelin v0.8.0 library gives you the contracts and a TypeScript SDK. What it does not give you is the issuer's workflow. This repo is that workflow:

| Command | What it does |
|---|---|
| `init` | Registers an auditor key, deploys a fresh allowlist + compliant token from the factory, grants roles |
| `holder add <name>` | Creates a keypair, funds it on testnet, allowlists it, registers the confidential account (with a real proof) |
| `deposit <holder> <amount>` | Moves the underlying asset into the confidential pool and merges it into the spendable balance |
| `payroll <from> --to name:amt ...` | Sends one private transfer per recipient, each with its own proof and tx hash |
| `withdraw <holder> <amount>` | Moves funds back out to a public balance |
| `freeze` / `unfreeze <holder>` | Issuer compliance: freeze or unfreeze a holder's account |
| `allow` / `disallow <holder>` | Add or remove a holder from the allowlist policy |
| `disclose request <name>` | A third party (regulator, tax desk) mints a request: a public key and a nonce |
| `disclose answer <holder> --request f --tx h` | Holder proves one transfer's amount to that requester, sender or recipient side |
| `disclose verify <bundle> --request f --as n` | Requester verifies the proof against chain state and reads the amount |
| `report` | Decrypts every event with the auditor key, rebuilds balances, writes `reports/report.json` + `report.md` |
| `status` | Shows deployment, allowlist, frozen state, registration |
| `web` | Serves the report page at `http://localhost:4173` |

### Who this is for

Issuers bringing real-world assets on-chain on Stellar: tokenized funds, treasuries, private credit. They need balances hidden from the public ledger, and they need a regulator or auditor to still be able to see everything. Today that means wiring an OpenZeppelin confidential token suite by hand from a CLI checklist. This wizard turns that into a short set of commands, then produces the one artifact a compliance officer actually asks for, an auditor report that a third party can regenerate from chain events and a view key.

### A concrete use: fund distribution

A tokenized treasury fund with a few thousand holders pays a quarterly distribution. The top-up into the confidential pool is public, investor cash-outs are public, and every payment in between is encrypted. The fund's auditor rebuilds the books with `report` and checks them against the public supply. A regulator who asks about one investor gets a `disclose` bundle for that single payment. The issuer runs each payout batch from the CLI, one proof per recipient.

### Why this is not just a wallet

A confidential wallet shows one holder their own balance. This is the issuer's side and the auditor's side: deploy and wire the contracts, onboard and police holders, pay many people in one batch, and reconcile every balance afterwards. The report is a pure function of public chain events plus the auditor key, so a judge can verify it without holding any funds, running a wallet, or trusting our state files.

## What runs right now (testnet)

Deployment (all public, verifiable on [stellar.expert](https://stellar.expert/explorer/testnet)):

| Piece | Address |
|---|---|
| Confidential token | `CABC3OUK4EVKCYEFV7XCR6MMAC24YM74KEDX57MGXARBXPBBPU3ZOOJZ` |
| Allowlist policy | `CBD5GSCSG6QS5MQKGI3FWMLVOHBE45U4MCXSD3TSQYLEX7T4BHQ6JE2F` |
| Verifier (shared) | `CBVXXHQ3XEA7774T7O46GHNKUWFIWRZOMVUO63IWKAEXALXTJABDVVOU` |
| Auditor registry (shared) | `CBUL5WWJA5D6MJF3RQ4C766NLEEFB2UUD3A4IUV3NGGOVYBTITNL5ARB` |
| Factory (shared) | `CD3YT4CZQRTLMGHA2MEPH3EWEK4O32AVJDMTGAPIF3BDSBFZFQBBYSY4` |
| Underlying | native XLM SAC `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

Transactions from the demo run on 22 Dec 2026:

- alice registered: `a85dbfd7d2dd16a6835435fa751fda78177105e8ee6c69734e4275e9f5de115c`
- bob registered: `dcd6e5ca942bf827c433d705aa1bd69399f7b4168e38e6c8a234d6a297215339`
- carol registered: `f531b3388e130384e62ef4a129a22b3b67936aceb918664c821c1f285cd487c5`
- alice deposited 100 XLM: `bf20c9315c730453f829471004cf44937f4cc0d5e07007d3c1053e6a9faf6481`
- alice → bob 25 (amount hidden on-chain): `ec19c4a258d46716aaab1e3505c490400cf9d83179e7c80d679a5831ccfb5f73`
- alice → carol 10 (amount hidden on-chain): `642494ab8cc14547a577c3091b2b839229e91123c56f63828097f23ea8f406ec`
- bob withdrew 5: `67844780a036f87a19124337d66b71071265e581a64dcdaf37a9395777c22adc`
- issuer froze carol: `bdcfc4ecf4b4428cb8aa019670e588116565d586b22e8e85d76ad32737748003`
- issuer unfroze carol: `d477d880657651c975a8cb5cd4e291648645fa5b7a8f6b0062bd7fc0ce1e1e42`

What the auditor report rebuilds from those events: alice 65, bob 20, carol 10, total 95 = 100 deposited − 5 withdrawn. `npm run verify` asserts it.

## How to run

Requirements: Node 20+ (22 tested), and for a *fresh* deployment a `stellar` CLI 30+ identity named `admin` funded on testnet. Re-running the report needs neither.

```bash
git clone <repo> && cd stellar-confidential-wizard
npm install

# 1. Judge check: rebuild the auditor report straight from testnet events (no wallet, no admin key)
npm run report
npm run verify        # asserts: sum of decrypted balances == deposits - withdrawals
npm test              # offline unit tests (amount parsing, report rendering)

# 1b. Judge check: verify the sample selective disclosure (sender proves one payment to a regulator)
npm run verify:disclosure

# 2. See it as a page (bound to 127.0.0.1; /api/report always carries the full auditor data,
#    the "Public view" toggle is a presentation aid for demos, not an access control)
npm run web           # http://localhost:4173

# 3. Full demo from the existing deployment. Creates alice/bob/carol if state/ is empty,
#    then sends real testnet transactions (this changes the balances shown above).
bash scripts/demo.sh
```

The deployment file `deployments/testnet.json` contains the **testnet-only demo auditor key**. That is the view key the report needs. It is not a secret for anything of value.

### Fresh deployment (optional)

With a funded `stellar` CLI identity `admin`:

```bash
node src/cli.mjs init --salt 9 --auditor-id 1   # deploys allowlist + token, registers our auditor key
node src/cli.mjs holder add alice
node src/cli.mjs holder add bob
node src/cli.mjs holder add carol
bash scripts/demo.sh
```

`state/` holds holder secrets and roots (testnet demo keys, gitignored). Losing a holder root means losing access to those funds; that is how confidential tokens work.

## How it works

```
issuer/admin ──► init ──► factory.deploy_allowlist_and_token() ──► token + allowlist
                              auditorRegistry.register_key(id, K_aud = k·H)

holder ──► register(proof) ──► deposit (public) ──► merge
holder ──► transfer(proof) ──► encrypted balance delta on-chain
auditor ──► auditTransfer(k, event) ──► amounts + balance checkpoints
```

- **Balances** are Pedersen commitments; amounts are encrypted to the holder and to the auditor (`k`), so the auditor can decrypt every transfer without the holder doing anything.
- **Proofs** are UltraHonk proofs over Noir circuits (`register`, `transfer`, `withdraw`). The circuits and verification keys are pinned to the SDK commit in `package.json`; a proof built against a different circuit version is rejected (`InvalidProof`, 3506). This is the reason the README tells you to keep the pinned SDK.
- **The report** is a pure function of `(public chain events, auditor key)`, plus three recorded inputs: the deployment's token address, its `startLedger` (events before that ledger are not read, so a too-new value would silently drop history) and optional holder names for display. It walks events in ledger order, drops duplicate event ids, applies deposits/merges/withdraws from public fields, decrypts each transfer with `auditTransfer(k, ev)`, and checks every sender's balance checkpoint. The final invariant compares the sum of decrypted balances with deposits minus withdrawals, both public. A balance-changing event the report does not reconstruct (clawback, delegation events) is reported as a problem instead of being ignored.
- **Events** come from Soroban RPC `getEvents`, which keeps about 7 days. Each report run also merges in the committed `snapshot/events.json` (decoded events captured while they were still served) for any id the RPC has aged out, and prints how many events came from each source. Every snapshot event carries its tx hash, so it can be checked on stellar.expert by hand. Two things still need live events and therefore a recent deployment: selective-disclosure verification (the SDK resolves the event from RPC itself) and holder state sync. `REFRESH.md` covers redeploying close to the deadline.

## Selective disclosure: one fact, not the master key

The auditor report needs the auditor's secret key `k`, which opens every balance. That is the right tool for the regulator of record, and the wrong tool for everyone else. A counterparty, an exchange doing KYC on one payment, or a tax desk asking about a single invoice should learn one amount, not the whole book.

`disclose` gives them that. It is an off-chain protocol built on the two disclosure circuits shipped in the SDK:

1. The requester runs `disclose request regulator`. It generates a Grumpkin keypair `(r_R, P_R)` and a fresh nonce `nu`, and writes a tiny JSON with only `(P_R, nu)` plus an id. The secret `r_R` stays in `state/disclosers/`.
2. A holder answers one transfer: `disclose answer alice --request requests/... --tx <hash>`. Alice proves either "I sent this payment" (D-sender) or, if the payment came in, "I received it" (D-recipient). Out comes a bundle: an UltraHonk proof, the event reference, and a ciphertext sealed under `P_R`. No key, no balance, no other transaction is in the bundle.
3. The requester runs `disclose verify <bundle> --request ... --as regulator`. The verifier re-reads the event and the accounts' viewing keys from chain, rebuilds the public inputs itself, checks the proof against the pinned verification key, and only then decrypts the amount with `r_R`. A tampered proof fails at `verify-proof`; a bundle answered to someone else's request fails at `decrypt`.

Sample runs committed in this repo, both about the same 25 XLM payroll payment from alice to bob: alice answers as sender, bob answers as recipient, each against its own request. `npm run verify:disclosure` re-checks both bundles against testnet, prints `verified=true amount=25` for each, and confirms that a tampered proof is rejected. The demo regulator key sits in `disclosures/demo-regulator.json` so the check works on a fresh clone; it protects nothing of value. `SECURITY.md` explains why that key and the auditor key are committed.

This is what makes the product usable for a regulated issuer: full disclosure to the auditor of record, single-fact disclosure to anyone else, both without trusting the issuer or the holder.

## Repo layout

```
src/cli.mjs              command router
src/lib/config.mjs       paths, deployment file, amount helpers
src/lib/chain.mjs        ChainClient + circuit provers
src/lib/holders.mjs      holder lifecycle: create, deposit, transfer, withdraw
src/commands/            init, holder, money (deposit/payroll/withdraw), report, status
web/                     report page + tiny server (no framework)
scripts/demo.sh          the end-to-end story
scripts/verify.sh        report invariant check, exits non-zero on failure
scripts/verify-disclosure.sh  re-verifies both sample disclosures and a tampered one
requests/                sample disclosure requests (public key + nonce, one per bundle)
disclosures/             sample bundles + testnet demo regulator key
snapshot/events.json     committed event snapshot the report falls back to after RPC expiry
test/                    offline unit tests (amount parsing, report rendering)
REFRESH.md               how to redeploy the demo so events stay inside RPC's 7-day window
SECURITY.md              what the committed testnet demo keys are and what they cannot do
payroll.csv              example payroll batch
```

## Third-party code and licenses

This project is MIT licensed (see `LICENSE`). It stands on:

- OpenZeppelin `stellar-contracts` v0.8.0 (MIT): the confidential token, verifier, auditor registry, allowlist policy and factory contracts deployed on testnet. Not vendored; addresses are recorded in `deployments/testnet.json`.
- `stellar-confidential-token-sdk` (MIT), pinned to commit `aad17067` by brozorec: TypeScript client, witness builders, UltraHonk provers, auditor decryption and the disclosure circuits used here.
- `@stellar/stellar-sdk`, `@aztec/bb.js` 0.87.0, `@noir-lang/noir_js` (MIT / Apache-2.0): transaction building, proving backend and circuit execution.

Everything under `src/`, `web/` and `scripts/` was written for this hackathon during the submission period (20-22 December 2026). The demo keys committed for reproducibility are described in `SECURITY.md`.

## What is not finished (honest list)

- **Underlying is XLM (native SAC)** in the live demo, chosen so anyone can run it with zero setup. `init` is coded against the native SAC stub; pointing it at a custom SEP-41 issuer asset needs one extra step (trustlines), not implemented here.
- **Clawback and spender delegation** exist in the contracts and are listed in `status`, but the wizard does not drive them yet. (Freeze/unfreeze and allowlist allow/disallow are wired.)
- **Single auditor id** for all holders (auditor id 1). The library supports different ids per holder; the report assumes one.
- **View key handling**: the demo auditor key lives in `deployments/testnet.json` for reproducibility. Production would keep `k` in an HSM or the auditor's own machine.
- **Browser proofs** are not implemented. Proof generation runs in Node (about 1-2 seconds per operation).
- **Disclosure scope**: only the two presentation proofs (one transfer, sender or recipient side) are wired. D-auditor, D-balance (prove a balance above a threshold) and aggregate disclosures are specified upstream but not implemented in the SDK we depend on, so they are not here either. Disclosure covers `Transfer` events; a `SpenderTransfer` is disclosable only by the spender.
- **No indexer**: live reads still depend on RPC's ~7-day event window. The report falls back to the committed event snapshot after expiry; disclosure verification and state sync do not, and rely on the deployment being recent at judging time.
