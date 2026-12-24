# DoraHacks submission notes

Paste-ready text for the Stellar Hacks: Full Orbit submission form.

## Name

Confidential Issuer Wizard

## Tagline

Deploy a private token, pay your team privately, and prove one payment to a regulator without handing over the master key.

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

Then selective disclosure, the part that matters for anyone who is not the auditor of record. A regulator generates a request (a public key and a nonce). A holder answers about one transfer and gets back a bundle: a zero-knowledge proof, the event reference, and a ciphertext sealed under the regulator's key. The regulator verifies it against chain state and reads one amount. No auditor key, no balance, no other transaction. Tampered proofs and wrong-request bundles are rejected. Both sender-side and recipient-side proofs work, all on the same testnet deployment.

Everything is live on testnet: a demo token with alice depositing 100 XLM, paying bob 25 and carol 10 privately, bob withdrawing 5, the issuer freezing and unfreezing carol, and two committed selective-disclosure bundles for the 25 XLM payment. Contract addresses and transaction hashes are in the README (kept there so they stay current). `npm run verify`, `npm run verify:disclosure` and `npm test` reproduce every claim from a fresh clone, no wallet or admin key needed.

## Track

Open track (All BUIDLs). Built on Stellar testnet with Soroban and OpenZeppelin Contracts v0.8.0.

## Links

- Repo: https://github.com/farhanqaz/confidential-issuer-wizard
- Live demo: https://farhanqaz.github.io/confidential-issuer-wizard/ (static auditor report page; the same page also runs locally with `npm run web`)
- Demo video: https://github.com/farhanqaz/confidential-issuer-wizard/raw/master/docs/demo.mp4 (52s, narrated with subtitles: payroll, auditor report, public view, selective disclosure, verify output)

## What is unfinished

XLM only as the underlying asset in the live demo, single auditor id, clawback and spender delegation not wired into the CLI yet, no browser proof generation. See the "What is not finished" section of the README.
