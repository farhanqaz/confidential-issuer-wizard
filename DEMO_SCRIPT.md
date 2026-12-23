# 90-second demo recording script

Record with OBS (or any screen recorder) at 1080p, browser zoom 100%, terminal font large. No narration needed; short on-screen titles and the real output are enough. Total about 90 seconds.

## Before you hit record

```bash
cd ~/projects/stellar-confidential-wizard
node web/server.mjs &          # leave it running, open http://localhost:4173
# a second terminal window, clean:
clear
```

## Shot list

**0:00 – 0:08 · Terminal.** Type slowly, run:

```bash
node src/cli.mjs deposit alice 100
node src/cli.mjs payroll alice --to bob:25 --to carol:10
```

Show the tx hashes printed. On-screen note: "each line is a real testnet transaction, amounts encrypted".

**0:08 – 0:20 · Terminal.**

```bash
node src/cli.mjs withdraw bob 5
node src/cli.mjs freeze carol
node src/cli.mjs unfreeze carol
```

**0:20 – 0:30 · Terminal.**

```bash
npm run report
```

Let the table print: alice 65, bob 20, carol 10, total 95, supply check PASS.

**0:30 – 0:55 · Browser: http://localhost:4173.** Scroll slowly from top to bottom. Pause 3 seconds on:
1. the supply check card and the flow bar,
2. holder balances with the bars,
3. the transfer ledger (amounts visible to the auditor),
4. click **Public** at the top, scroll back to holder balances (amounts now masked), click **Auditor** again,
5. the selective disclosure card at the bottom (verified, 7 checks).

**0:55 – 1:10 · Terminal.**

```bash
npm run verify
npm run verify:disclosure
```

Show the two PASS lines, including "tampered proof: rejected".

**1:10 – 1:25 · Browser (optional).** On the disclosure card, point at the tx link; open the tx on stellar.expert in a new tab so the viewer sees the real chain transaction.

**1:25 – 1:30 · End card.** Show:

```
github.com/farhanqaz/confidential-issuer-wizard
farhanqaz.github.io/confidential-issuer-wizard
```

## Tips that keep it from looking like a slide deck

- Record in one take, mouse moves deliberately.
- Do not cut between terminal and browser more than four times.
- If your voice is comfortable in English or Indonesian, add narration over the same shots; captions only is fine too.
- Keep it under 2 minutes. Judges watch many entries.
