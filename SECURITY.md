# Security notes

## Keys in this repository

This is a testnet hackathon project. To let anyone reproduce the auditor report and the selective-disclosure check from a fresh clone, two throwaway testnet keys are committed on purpose:

- `deployments/testnet.json` → `auditorSecret`: the auditor view key `k` for the demo token. Its public half `K_aud` is registered on testnet under auditor id 1. It opens only the testnet demo token.
- `disclosures/demo-regulator.json` → `rR`: the demo requester key that answers the committed sample disclosure request. It protects nothing.

No mainnet key, no Stellar account seed phrase, and no holder key or holder root is committed. Those live under `state/`, which is gitignored, and are written with mode 0600. `git ls-files | grep ^state/` returns nothing.

If you fork this for a real deployment: delete both demo keys from git, regenerate the auditor key, and keep it offline.

## What an attacker can and cannot do with the committed demo keys

- The auditor key lets anyone decrypt the demo token's on-chain events. That is the point of the demo; the token holds XLM that testnet faucets hand out freely.
- The regulator key lets anyone decrypt the one sample disclosure bundle, which is already public in this repo.
- Neither key can move funds. Movement needs a holder's own Stellar secret and the holder root, neither of which is in the repo.

## Reporting

This is not a production system and has no bug bounty. For anything else in the hackathon, use the official Stellar Hacks channels.
