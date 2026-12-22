# DoraHacks submission notes

Paste-ready text for the Stellar Hacks: Full Orbit submission form.

## Name

Confidential Issuer Wizard

## Tagline

Deploy a private token, pay your team, hand the auditor a report they can verify.

## Description

Tokenized funds and treasuries on Stellar crossed $5B, but moving them fully on-chain hits one wall: every transfer amount is public. OpenZeppelin's Confidential Token library solves the cryptography (encrypted balances, zero-knowledge proofs, auditor decryption). It does not solve the issuer's day to day.

This is the issuer side. Six commands:

- deploy a confidential token and its allowlist from the factory, register the auditor key, grant roles
- onboard holders (keypair, friendbot, allowlist, registration proof)
- deposit into and withdraw from the confidential pool
- run a private payroll: one proof and one transaction per recipient, amounts hidden on-chain
- freeze, unfreeze, allow and disallow holders for compliance
- produce an auditor report from chain events with the view key

The report is the piece nobody else ships. It reads only public chain events and the auditor's secret key, decrypts every transfer, rebuilds each holder's balance, checks every sender checkpoint, and asserts the invariant that the sum of decrypted balances equals deposits minus withdrawals. The included web page shows two views of the same data: what the auditor sees and what the public sees.

Everything is live on testnet. Token CABC3OUK4EVKCYEFV7XCR6MMAC24YM74KEDX57MGXARBXPBBPU3ZOOJZ, with alice depositing 100 XLM, paying bob 25 and carol 10 privately, bob withdrawing 5, and the issuer freezing and unfreezing carol. Transaction hashes are in the README. `npm run report` and `npm run verify` reproduce the auditor's numbers straight from testnet, no wallet or admin key needed.

## Track

Open track (All BUIDLs). Built on Stellar testnet with Soroban and OpenZeppelin Contracts v0.8.0.

## Links

- Repo: https://github.com/farhanqaz/confidential-issuer-wizard
- Live demo: none hosted; local page via `npm run web` (http://localhost:4173)
- Demo video: not recorded (optional)

## What is unfinished

XLM only as the underlying asset in the live demo, single auditor id, clawback and spender delegation not wired into the CLI yet, no browser proof generation. See the "What is not finished" section of the README.
