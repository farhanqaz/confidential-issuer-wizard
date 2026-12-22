import { loadDeployment, listHolderNames, loadHolder, short, fromStroops } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { isAllowed, isFrozen, readComplianceConfig } from "stellar-confidential-token-sdk";

export async function statusCmd() {
  const dep = loadDeployment();
  const client = makeClient(dep);
  console.log(`token      ${dep.token}`);
  console.log(`allowlist  ${dep.allowlist}`);
  console.log(`verifier   ${dep.verifier}`);
  console.log(`auditor    ${dep.auditorRegistry} (id ${dep.auditorId})`);
  console.log(`underlying ${dep.underlyingLabel}`);
  const cfg = await readComplianceConfig(client, dep.token).catch(() => null);
  if (cfg) console.log(`compliance policy=${cfg.policy ?? "none"} sac_passthrough=${cfg.sacPassthrough}`);
  const names = listHolderNames();
  if (!names.length) return console.log("holders    none");
  console.log("\nholders:");
  for (const n of names) {
    const h = loadHolder(n);
    const acct = await client.confidentialBalance(h.address).catch(() => null);
    const allowed = await isAllowed(client, dep.allowlist, h.address).catch(() => null);
    const frozen = await isFrozen(client, dep.token, h.address).catch(() => null);
    console.log(`  ${n.padEnd(10)} ${short(h.address)}  ${acct ? "registered" : "unregistered"}  allowed=${allowed}  frozen=${frozen}`);
  }
}
