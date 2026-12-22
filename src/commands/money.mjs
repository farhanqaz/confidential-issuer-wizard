import { loadDeployment, loadHolder, listHolderNames, toStroops, fromStroops, short } from "../lib/config.mjs";
import { makeClient, explorerTx } from "../lib/chain.mjs";
import { depositFor, transferFrom, withdrawFor } from "../lib/holders.mjs";

export async function depositCmd(name, amountText) {
  const dep = loadDeployment();
  const client = makeClient(dep);
  const amount = toStroops(amountText);
  const r = await depositFor(name, dep, client, amount);
  console.log(`deposit ${fromStroops(amount)} -> ${name}`);
  console.log(`  tx ${explorerTx(dep, r.hash)}`);
  return r;
}

/**
 * Private payroll: one transfer per line, each with its own proof.
 * Accepts `--to name:amount` repeated, or `--file payroll.csv` with name,amount rows.
 */
export async function payrollCmd(fromName, { to = [], file } = {}) {
  const dep = loadDeployment();
  const client = makeClient(dep);
  const lines = [...to];
  if (file) {
    const { readFileSync } = await import("node:fs");
    for (const row of readFileSync(file, "utf8").split(/\r?\n/)) {
      const t = row.trim();
      if (!t || t.startsWith("#") || /^name\s*,/i.test(t)) continue;
      const [n, a] = t.split(",").map((x) => x.trim());
      if (n && a) lines.push(`${n}:${a}`);
    }
  }
  if (!lines.length) throw new Error("Nothing to pay. Use --to bob:2.5 (repeatable) or --file payroll.csv");

  const receipts = [];
  for (const line of lines) {
    const [toName, amt] = line.split(":");
    if (!toName || !amt) throw new Error(`Bad payroll row "${line}", expected name:amount`);
    const holder = loadHolder(toName);
    const amount = toStroops(amt);
    const r = await transferFrom(fromName, dep, client, holder.address, amount);
    receipts.push({ to: toName, toAddress: holder.address, amount: fromStroops(amount), tx: r.hash });
    console.log(`  paid ${toName} ${fromStroops(amount)}  tx ${r.hash}`);
  }
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { REPORTS_DIR } = await import("../lib/config.mjs");
  mkdirSync(REPORTS_DIR, { recursive: true });
  const batch = { from: fromName, at: new Date().toISOString(), transfers: receipts };
  writeFileSync(join(REPORTS_DIR, "payroll-latest.json"), JSON.stringify(batch, null, 2) + "\n");
  console.log(`payroll from ${fromName}: ${receipts.length} transfer(s), amounts encrypted on-chain`);
  console.log(`receipts written: reports/payroll-latest.json`);
  return receipts;
}

export async function withdrawCmd(name, amountText) {
  const dep = loadDeployment();
  const client = makeClient(dep);
  const amount = toStroops(amountText);
  const r = await withdrawFor(name, dep, client, amount);
  console.log(`withdraw ${fromStroops(amount)} from ${name} -> public balance`);
  console.log(`  tx ${explorerTx(dep, r.hash)}`);
  return r;
}

export function parseHoldersArg() {
  return listHolderNames();
}

export { short };
