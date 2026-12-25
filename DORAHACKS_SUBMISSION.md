# DoraHacks BUIDL form — copy-paste answers

## Logo

Upload `docs/logo.png` (512x512, PNG).

## Name of your Build

Confidential Issuer Wizard

## Brief description (one line, shows on the card)

Private payroll and fund distributions on Stellar, with an auditor report and one-payment disclosure to regulators.

## Tags

Stellar, Soroban, Privacy, RWA, Payments, Compliance, Developer Tools

## Track

Open track (All BUIDLs)

## Description (Markdown, paste into the editor)

```markdown
Tokenized funds and treasuries on Stellar crossed **$5B** this year. But every transfer amount on Stellar is public. An issuer paying a quarterly distribution to a thousand investors, or a company running payroll, exposes who got how much to everyone.

OpenZeppelin's Confidential Token library (v0.8.0) solves the cryptography: encrypted balances, zero-knowledge proofs checked by an on-chain verifier, an auditor key that can decrypt. What it does not solve is the issuer's workflow. That is what this project is.

## How it works

**1. Issuer wizard.** One command deploys the allowlist and compliant token from the factory, registers an auditor key, and grants the token roles. `holder add` creates a keypair, funds it on testnet, allowlists it and registers the confidential account with a real proof. `deposit`, `payroll` and `withdraw` each carry an UltraHonk proof verified by the on-chain verifier. `freeze` / `unfreeze` and `allow` / `disallow` cover issuer compliance.

**2. Auditor report.** A pure function of public chain events plus the auditor's view key. It decrypts every transfer, rebuilds each holder's balance, checks every sender checkpoint, and asserts the invariant: sum of decrypted balances = deposits − withdrawals (both public). It prints how many events came from the RPC and how many from the committed snapshot it falls back to after the RPC's ~7-day event window. A fresh clone reproduces the whole report in about two minutes, no wallet and no admin key needed.

**3. Selective disclosure.** The auditor key opens everything, which is wrong for everyone except the auditor of record. A regulator instead mints a request (a Grumpkin public key and a nonce). A holder answers about **one** transfer: sender-side ("I sent this") or recipient-side ("I received this"). Out comes a bundle: an UltraHonk proof, the event reference, and a ciphertext sealed under the requester's key. The requester verifies against chain state and learns a single amount. No master key, no balances, no other transactions. Tampered proofs fail at `verify-proof`; a bundle answered to someone else's request fails at `decrypt`.

## Live on Stellar testnet

- Confidential token: `CABC3OUK4EVKCYEFV7XCR6MMAC24YM74KEDX57MGXARBXPBBPU3ZOOJZ`
- Allowlist policy: `CBD5GSCSG6QS5MQKGI3FWMLVOHBE45U4MCXSD3TSQYLEX7T4BHQ6JE2F`
- Verifier (shared): `CBVXXHQ3XEA7774T7O46GHNKUWFIWRZOMVUO63IWKAEXALXTJABDVVOU`
- Auditor registry (shared): `CBUL5WWJA5D6MJF3RQ4C766NLEEFB2UUD3A4IUV3NGGOVYBTITNL5ARB`
- Factory (shared): `CD3YT4CZQRTLMGHA2MEPH3EWEK4O32AVJDMTGAPIF3BDSBFZFQBBYSY4`

Demo run: alice deposits 100 XLM, pays bob 25 and carol 10 privately, bob withdraws 5, issuer freezes and unfreezes carol. The auditor report rebuilds alice 65, bob 20, carol 10, total 95 = 100 − 5. Two disclosure bundles are committed for the 25 XLM payment, sender side and recipient side. All transaction hashes are in the README.

## Try it (no wallet, no admin key)

```bash
git clone https://github.com/farhanqaz/confidential-issuer-wizard
cd confidential-issuer-wizard && npm ci
npm run report              # rebuild balances from chain events
npm run verify              # PASS: supply invariant holds
npm run verify:disclosure   # sender + recipient proofs verify, tampered proof rejected
npm test                    # 8 offline unit tests
```

Live report page: https://farhanqaz.github.io/confidential-issuer-wizard/

## Tech stack

Node 22, `stellar-confidential-token-sdk` (pinned commit), OpenZeppelin `stellar-contracts` v0.8.0 (confidential token, verifier, auditor registry, allowlist policy, factory), `@stellar/stellar-sdk`, Noir + UltraHonk via `@aztec/bb.js` 0.87.0, Soroban RPC. Report page is plain HTML/CSS/JS with a small Node server, plus a static GitHub Pages copy.

## What is unfinished (honest list)

Underlying asset is native XLM in the live demo (chosen for zero setup); a custom SEP-41 asset needs trustlines, not wired. Single auditor id for all holders. Clawback and spender delegation exist in the contracts but the wizard does not drive them yet. Proofs run in Node, not the browser. D-auditor and D-balance disclosures are not implemented in the SDK we depend on. No indexer: the report falls back to a committed snapshot after RPC expiry, while disclosure verification still needs live events (the deployment is refreshed close to the deadline).
```

## Team Info

Solo builder. Isi nama kamu dan satu baris peran, contoh:

```
<NAMA KAMU> — solo builder, D4 Cyber Security, Magelang, Indonesia
```

## Links

- GitHub Repo: https://github.com/farhanqaz/confidential-issuer-wizard
- Video: https://github.com/farhanqaz/confidential-issuer-wizard/raw/master/docs/demo.mp4
- Website: https://farhanqaz.github.io/confidential-issuer-wizard/
- X / LinkedIn: opsional, kosongkan kalau tidak ada

## Contact Info (only visible to organizers)

Isi email aktif kamu (untuk verifikasi kalau menang).

## Sebelum klik Create

- [ ] Repo GitHub sudah public dan link bisa dibuka di jendela incognito.
- [ ] Video bisa diputar dari link.
- [ ] Website terbuka dan menampilkan PASS.
- [ ] Klik Create. BUIDL bisa diedit sampai deadline kalau ada yang perlu diubah setelah refresh 29 Des.
