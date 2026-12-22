import { freezeAccount, unfreezeAccount, allowUser, disallowUser } from "stellar-confidential-token-sdk";
import { loadDeployment, loadHolder, short } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { adminSignerOf } from "../lib/admin.mjs";

async function ctx(name) {
  const dep = loadDeployment();
  const holder = loadHolder(name);
  return { dep, holder, client: makeClient(dep), signer: adminSignerOf(dep) };
}

export async function freezeCmd(name, on = true) {
  const { dep, holder, client, signer } = await ctx(name);
  const fn = on ? freezeAccount : unfreezeAccount;
  const res = await fn(client, signer, dep.token, holder.address, dep.adminAddress);
  console.log(`${on ? "frozen" : "unfrozen"} ${name} (${short(holder.address)})  tx ${res.hash}`);
  return res;
}

export async function allowCmd(name, on = true) {
  const { dep, holder, client, signer } = await ctx(name);
  const fn = on ? allowUser : disallowUser;
  const res = await fn(client, signer, dep.allowlist, holder.address, dep.adminAddress);
  console.log(`${on ? "allowed" : "disallowed"} ${name} (${short(holder.address)}) in allowlist  tx ${res.hash}`);
  return res;
}
