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
    const rows = readFileSync(file, "utf8").split(/\r?\n/);
    rows.forEach((row, i) => {
      const t = row.trim();
      if (!t || t.startsWith("#") || /^name\s*,\s*amount$/i.test(t)) return;
      const cells = t.split(",").map((x) => x.trim());
      if (cells.length !== 2 || !cells[0] || !cells[1]) {
        throw new Error(`${file}:${i + 1}: expected "name,amount", got "${t}"`);
      }
      lines.push(`${cells[0]}:${cells[1]}`);
    });
  }
  if (!lines.length) throw new Error("Nothing to pay. Use --to bob:2.5 (repeatable) or --file payroll.csv");

  // Validate the whole batch before the first transaction, so a typo cannot leave it half paid.
  const plan = lines.map((line) => {
    const parts = line.split(":");
    if (parts.length !== 2) throw new Error(`Bad payroll row "${line}", expected name:amount`);
    const [toName, amt] = parts;
    const holder = loadHolder(toName);
    const amount = toStroops(amt);
    if (amount <= 0n) throw new Error(`Bad payroll amount for ${toName}: ${amt}`);
    return { toName, holder, amount };
  });

  const receipts = [];
  for (const { toName, holder, amount } of plan) {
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
