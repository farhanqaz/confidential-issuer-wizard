import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Address, xdr } from "@stellar/stellar-sdk";
import {
  deployAllowlistAndToken, grantRole, randomScalar, auditorPublicKey, pointToBytes,
  TOKEN_ROLES,
} from "stellar-confidential-token-sdk";
import { NETWORKS, STATE_DIR, DEPLOYMENT_FILE, ensureDirs, saveDeployment } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { adminSignerOf } from "../lib/admin.mjs";

/** First auditor id on the shared registry that has no key yet. */
async function findFreeAuditorId(client, preferred) {
  const candidates = preferred ? [preferred] : Array.from({ length: 64 }, (_, i) => i + 1);
  for (const id of candidates) {
    try {
      await client.auditorKey(id);
    } catch {
      return id; // not registered yet
    }
  }
  throw new Error("No free auditor id in 1..64 on the shared auditor registry. Pass --auditor-id.");
}

/**
 * Deploy a fresh confidential token + allowlist from the shared factory,
 * register our own auditor key, and grant the token roles.
 * The admin identity pays the fees; everything is testnet.
 */
export async function init({ salt, auditorId, name = "CONF", force = false } = {}) {
  ensureDirs();
  const net = NETWORKS.testnet;
  if (existsSync(DEPLOYMENT_FILE) && !force && !process.env.CONF_FORCE_INIT) {
    throw new Error("deployments/testnet.json already exists. Delete it or set CONF_FORCE_INIT=1 to redeploy.");
  }

  const adminSigner = adminSignerOf(net);
  const admin = adminSigner.publicKey;
  const client = makeClient({
    rpcUrl: net.rpcUrl, passphrase: net.passphrase,
    token: null, verifier: net.verifier, auditorRegistry: net.auditorRegistry,
  });

  // 1. auditor key pair (k, K_aud = k*H): the auditor keeps k, the chain keeps K_aud.
  // Write k to disk before anything touches the chain, so a failed run never strands it.
  const k = randomScalar();
  const point = Buffer.from(pointToBytes(auditorPublicKey(k)));
  const pendingFile = join(STATE_DIR, "auditor-pending.json");
  writeFileSync(pendingFile, JSON.stringify({ k: k.toString(16).padStart(64, "0"), point: point.toString("hex") }, null, 2) + "\n", { mode: 0o600 });

  // 2. allowlist + compliant token, wired to the native XLM SAC for zero-setup deposits.
  const deploySalt = salt ?? randomBytes(4).readUInt32BE(0) % 0xfffffff;
  console.log(`deploying allowlist + token from factory ${net.factory.slice(0, 8)}... salt=${deploySalt}`);
  const { policy, token } = await deployAllowlistAndToken(
    client,
    adminSigner,
    { factory: net.factory, underlying: net.nativeSac, verifier: net.verifier, auditor: net.auditorRegistry },
    { policyAdmin: admin, policyManager: admin, tokenAdmin: admin, sacPassthrough: true },
    deploySalt,
  );

  // 3. register the auditor key under an id nobody on this registry uses yet.
  const id = await findFreeAuditorId(client, auditorId);
  console.log(`registering auditor key id=${id} (${point.toString("hex").slice(0, 16)}...)`);
  await client.invoke(
    net.auditorRegistry,
    "register_key",
    [xdr.ScVal.scvU32(id), xdr.ScVal.scvBytes(point), new Address(admin).toScVal()],
    adminSigner,
  );

  // 4. roles are not granted at construction; the admin must grant each one.
  for (const role of Object.values(TOKEN_ROLES)) {
    await grantRole(client, adminSigner, token, admin, role, admin);
    console.log(`granted role ${role}`);
  }

  const startLedger = await client.latestLedger();
  const dep = {
    name,
    network: "testnet",
    rpcUrl: net.rpcUrl,
    passphrase: net.passphrase,
    explorer: net.explorer,
    friendbot: net.friendbot,
    underlying: net.nativeSac,
    underlyingLabel: "XLM (native SAC)",
    factory: net.factory,
    verifier: net.verifier,
    auditorRegistry: net.auditorRegistry,
    allowlist: policy,
    token,
    auditorId: id,
    auditorPoint: point.toString("hex"),
    auditorSecret: k.toString(16).padStart(64, "0"),
    adminAddress: admin,
    salt: deploySalt,
    startLedger,
    createdAt: new Date().toISOString(),
  };
  saveDeployment(dep);
  rmSync(pendingFile, { force: true });
  console.log(`\ntoken      ${token}\nallowlist  ${policy}\nauditor id ${id}`);
  console.log("\nDeployment written to deployments/testnet.json (contains the TESTNET-ONLY demo auditor key).");
  return dep;
}
