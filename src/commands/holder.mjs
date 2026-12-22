import { existsSync } from "node:fs";
import { loadDeployment, saveDeployment, holderFile, listHolderNames, loadHolder, short } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { adminSignerOf } from "../lib/admin.mjs";
import { createHolder } from "../lib/holders.mjs";

export async function holderAdd(name) {
  const dep = loadDeployment();
  const client = makeClient(dep);
  if (existsSync(holderFile(name))) {
    throw new Error(`Holder "${name}" already exists in state/holders. Its root is the only way to spend its funds; refusing to overwrite.`);
  }
  console.log(`creating holder "${name}": keypair, friendbot, allowlist, register proof...`);
  const h = await createHolder(name, dep, client, adminSignerOf(dep));
  dep.holders = { ...(dep.holders ?? {}), [h.address]: name };
  saveDeployment(dep);
  console.log(`holder ${name} ready`);
  console.log(`  address    ${h.address}`);
  console.log(`  registered ${h.registeredLedger}`);
  return h;
}

export async function holderList() {
  const dep = loadDeployment();
  const client = makeClient(dep);
  const names = listHolderNames();
  if (!names.length) return console.log("No holders yet. Add one: node src/cli.mjs holder add alice");
  for (const n of names) {
    const h = loadHolder(n);
    const acct = await client.confidentialBalance(h.address);
    console.log(`${n.padEnd(12)} ${short(h.address)}  ${acct ? `auditorId=${acct.auditorId} registered` : "not registered"}`);
  }
}
