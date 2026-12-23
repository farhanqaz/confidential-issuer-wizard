import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { auditTransfer, auditWithdraw, fetchEvents } from "stellar-confidential-token-sdk";
import { ROOT, REPORTS_DIR, loadDeployment, listHolderNames, loadHolder, fromStroops, short } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { mergeEvents, saveSnapshot } from "../lib/events.mjs";

/**
 * Auditor report. Reads only public chain events and the auditor's secret key k
 * (the same key whose public half K_aud is registered on-chain). No holder
 * cooperation, no wallets, no proofs to generate.
 */
export async function buildReport(dep = loadDeployment(), client = makeClient(dep)) {
  const k = BigInt("0x" + dep.auditorSecret);
  const problems = [];
  const { events: rawEvents } = await fetchEvents(client, { startLedger: dep.startLedger });
  // RPC pages can repeat an event; cursor is the source-independent event id.
  const seen = new Set();
  const liveEvents = rawEvents.filter((e) => (seen.has(e.cursor) ? false : (seen.add(e.cursor), true)));
  if (liveEvents.length !== rawEvents.length) {
    problems.push(`duplicate events in RPC response: ${rawEvents.length - liveEvents.length} dropped`);
  }
  // Live events win; the committed snapshot fills ids that aged out of the RPC window.
  const { events, sources } = mergeEvents(dep, liveEvents);
  if (events.length > 0) saveSnapshot(dep, events);

  const names = new Map(Object.entries(dep.holders ?? {}));
  for (const n of listHolderNames()) names.set(loadHolder(n).address, n);
  const accounts = new Map();
  const acct = (addr) => {
    if (!accounts.has(addr)) accounts.set(addr, { address: addr, name: names.get(addr) ?? null, spendable: 0n, receiving: 0n });
    return accounts.get(addr);
  };
  let deposited = 0n;
  let withdrawn = 0n;
  const rows = [];

  for (const ev of events) {
    const row = { ledger: ev.ledger, type: ev.type, txHash: ev.txHash, amount: null, publicAmount: null };

    if (ev.type === "register") {
      acct(ev.account);
      row.account = ev.account;
      row.auditorId = ev.auditorId;
    } else if (ev.type === "deposit") {
      const a = acct(ev.to);
      a.receiving += ev.amount;
      deposited += ev.amount;
      row.from = ev.from;
      row.to = ev.to;
      row.publicAmount = fromStroops(ev.amount);
    } else if (ev.type === "merge") {
      const a = acct(ev.account);
      a.spendable += a.receiving;
      a.receiving = 0n;
      row.account = ev.account;
    } else if (ev.type === "transfer") {
      const a = auditTransfer(k, ev);
      row.from = ev.from;
      row.to = ev.to;
      row.amount = fromStroops(a.amount);
      row.channelsAgree = a.channelsAgree;
      const sender = acct(ev.from);
      const recipient = acct(ev.to);
      if (!a.channelsAgree) problems.push(`ledger ${ev.ledger}: transfer channels disagree`);
      if (sender.spendable - a.amount !== a.senderBalance) {
        problems.push(`ledger ${ev.ledger}: sender balance checkpoint mismatch`);
      }
      sender.spendable = a.senderBalance;
      recipient.receiving += a.amount;
    } else if (ev.type === "withdraw") {
      const w = auditWithdraw(k, ev);
      const sender = acct(ev.from);
      if (sender.spendable - ev.amount !== w.senderBalance) {
        problems.push(`ledger ${ev.ledger}: withdraw balance checkpoint mismatch`);
      }
      sender.spendable = w.senderBalance;
      withdrawn += ev.amount;
      row.from = ev.from;
      row.to = ev.to;
      row.publicAmount = fromStroops(ev.amount);
    } else if (["frozen", "unfrozen", "user_allowed", "user_disallowed", "user_blocked", "user_unblocked"].includes(ev.type)) {
      row.account = ev.account;
      row.note = "compliance event, balances unchanged";
    } else if (["clawback", "set_spender", "spender_transfer", "revoke_spender"].includes(ev.type)) {
      row.note = "balance-changing event not reconstructed by this report";
      problems.push(`ledger ${ev.ledger}: ${ev.type} is not folded into the balances; this report only handles register/deposit/merge/transfer/withdraw`);
    } else {
      row.note = "event not used in balance reconstruction";
    }
    rows.push(row);
  }

  const accountRows = [...accounts.values()]
    .map((a) => ({
      address: a.address,
      name: a.name,
      spendable: fromStroops(a.spendable),
      receiving: fromStroops(a.receiving),
      total: fromStroops(a.spendable + a.receiving),
    }))
    .sort((x, y) => (x.name ?? "~").localeCompare(y.name ?? "~"));

  const confidentialTotal = [...accounts.values()].reduce((s, a) => s + a.spendable + a.receiving, 0n);
  const netSupply = deposited - withdrawn;

  return {
    generatedAt: new Date().toISOString(),
    network: dep.network,
    token: dep.token,
    allowlist: dep.allowlist,
    verifier: dep.verifier,
    auditorRegistry: dep.auditorRegistry,
    auditorId: dep.auditorId,
    explorer: dep.explorer,
    startLedger: dep.startLedger,
    sources,
    supply: {
      deposited: fromStroops(deposited),
      withdrawn: fromStroops(withdrawn),
      net: fromStroops(netSupply),
      confidentialTotal: fromStroops(confidentialTotal),
      invariantOk: confidentialTotal === netSupply,
      ok: confidentialTotal === netSupply && problems.length === 0,
    },
    problems,
    accounts: accountRows,
    events: rows,
  };
}

export function renderMarkdown(r) {
  const lines = [];
  lines.push(`# Auditor report`, "");
  lines.push(`Token \`${r.token}\` on Stellar ${r.network}, auditor id ${r.auditorId}.`);
  lines.push(`Generated ${r.generatedAt} from ledger ${r.startLedger} onward.`);
  if (r.sources) {
    lines.push(`Events: ${r.sources.live} from the RPC, ${r.sources.snapshot} from the committed snapshot (captured ${r.sources.snapshotCapturedAt ?? "n/a"}).`);
  }
  lines.push("");
  const clean = r.supply.invariantOk && r.problems.length === 0;
  lines.push(`**Supply check: ${clean ? "PASS" : "FAIL"}**${r.supply.invariantOk && r.problems.length ? " (balances add up, but the report flagged problems below)" : ""}`);
  lines.push(`Deposited ${r.supply.deposited}, withdrawn ${r.supply.withdrawn}, net confidential ${r.supply.net}.`);
  lines.push(`Sum of all holder balances: ${r.supply.confidentialTotal}.`, "");
  lines.push(`## Holder balances`, "", "| holder | address | spendable | receiving | total |", "|---|---|---|---|---|");
  for (const a of r.accounts) {
    lines.push(`| ${a.name ?? "(external)"} | \`${short(a.address)}\` | ${a.spendable} | ${a.receiving} | ${a.total} |`);
  }
  lines.push("", "## Decrypted transfers", "", "| ledger | from | to | amount | tx |", "|---|---|---|---|---|");
  for (const e of r.events.filter((e) => e.type === "transfer")) {
    lines.push(`| ${e.ledger} | ${e.from.slice(0, 6)}… | ${e.to.slice(0, 6)}… | ${e.amount ?? "—"} | \`${e.txHash.slice(0, 16)}…\` |`);
  }
  lines.push("", "## Public events (what an outsider sees)", "", "| ledger | type | amount visible |", "|---|---|---|");
  for (const e of r.events) {
    const vis = e.publicAmount !== null ? e.publicAmount : e.type === "transfer" ? "hidden" : "—";
    lines.push(`| ${e.ledger} | ${e.type} | ${vis} |`);
  }
  if (r.problems.length) {
    lines.push("", "## Problems", "", ...r.problems.map((p) => `- ${p}`));
  }
  lines.push("");
  return lines.join("\n");
}

export async function reportCmd({ format = "all", quiet = false } = {}) {
  if (!existsSync(REPORTS_DIR)) mkdirSync(REPORTS_DIR, { recursive: true });
  const dep = loadDeployment();
  // Testnet RPC occasionally drops a getEvents page under load; retry only network-ish errors.
  const transient = /fetch|network|timeout|ECONN|socket|503|502|504|429|rpc/i;
  let report;
  for (let attempt = 1; ; attempt++) {
    try {
      report = await buildReport(dep);
      break;
    } catch (e) {
      const msg = String(e?.message ?? e);
      if (attempt >= 3 || !transient.test(msg)) throw e;
      console.error(`rpc error (${msg}), retrying ${attempt}/2...`);
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
  writeFileSync(join(REPORTS_DIR, "report.json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(join(REPORTS_DIR, "report.md"), renderMarkdown(report));
  if (format === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else if (!quiet) {
    console.log(renderMarkdown(report));
    console.log(`\nwritten: reports/report.json, reports/report.md`);
  }
  return report;
}
