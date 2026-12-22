import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { loadDeployment, saveDeployment, listHolderNames, loadHolder, short } from "../lib/config.mjs";
import { makeClient, signerOf } from "../lib/chain.mjs";
import { createHolder } from "../lib/holders.mjs";

function adminSignerOf(dep) {
  if (process.env.CONF_ADMIN_SECRET) return signerOf(process.env.CONF_ADMIN_SECRET.trim(), dep);
  const bin = join(process.env.HOME, ".local", "bin", "stellar");
  const secret = execFileSync(bin, ["keys", "secret", "admin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  return signerOf(secret, dep);
}

export async function holderAdd(name) {
  const dep = loadDeployment();
  const client = makeClient(dep);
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
    const acct = await client.confidentialBalance(h.address).catch(() => null);
    console.log(`${n.padEnd(12)} ${short(h.address)}  ${acct ? `auditorId=${acct.auditorId} registered` : "not registered"}`);
  }
}
