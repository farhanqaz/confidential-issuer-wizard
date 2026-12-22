import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Address, xdr } from "@stellar/stellar-sdk";
import {
  deployAllowlistAndToken, grantRole, randomScalar, auditorPublicKey, pointToBytes,
  TOKEN_ROLES,
} from "stellar-confidential-token-sdk";
import { NETWORKS, ROOT, ensureDirs, loadDeployment, saveDeployment } from "../lib/config.mjs";
import { makeClient, signerOf } from "../lib/chain.mjs";

function adminSecret() {
  if (process.env.CONF_ADMIN_SECRET) return process.env.CONF_ADMIN_SECRET.trim();
  const bin = join(process.env.HOME, ".local", "bin", "stellar");
  try {
    return execFileSync(bin, ["keys", "secret", "admin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error("No admin key. Set CONF_ADMIN_SECRET or create a stellar CLI identity named 'admin'.");
  }
}

/**
 * Deploy a fresh confidential token + allowlist from the shared factory,
 * register our own auditor key, and grant the token roles.
 * The admin identity pays the fees; everything is testnet.
 */
export async function init({ salt = 9, auditorId = 1, name = "CONF" } = {}) {
  ensureDirs();
  const net = NETWORKS.testnet;
  if (existsSync(join(ROOT, "deployments", "testnet.json")) && !process.env.CONF_FORCE_INIT) {
    throw new Error("deployments/testnet.json already exists. Delete it or set CONF_FORCE_INIT=1 to redeploy.");
  }

  const adminSigner = signerOf(adminSecret(), net);
  const admin = adminSigner.publicKey;
  const client = makeClient({
    rpcUrl: net.rpcUrl, passphrase: net.passphrase,
    token: null, verifier: net.verifier, auditorRegistry: net.auditorRegistry,
  });

  // 1. auditor key pair (k, K_aud = k*H): the auditor keeps k, the chain keeps K_aud.
  const k = randomScalar();
  const point = Buffer.from(pointToBytes(auditorPublicKey(k)));
  console.log(`registering auditor key id=${auditorId} (${point.toString("hex").slice(0, 16)}...)`);
  await client.invoke(
    net.auditorRegistry,
    "register_key",
    [xdr.ScVal.scvU32(auditorId), xdr.ScVal.scvBytes(point), new Address(admin).toScVal()],
    adminSigner,
  );

  // 2. allowlist + compliant token, wired to the native XLM SAC for zero-setup deposits.
  console.log(`deploying allowlist + token from factory ${net.factory.slice(0, 8)}... salt=${salt}`);
  const { policy, token } = await deployAllowlistAndToken(
    client,
    adminSigner,
    { factory: net.factory, underlying: net.nativeSac, verifier: net.verifier, auditor: net.auditorRegistry },
    { policyAdmin: admin, policyManager: admin, tokenAdmin: admin, sacPassthrough: true },
    salt,
  );

  // 3. roles are not granted at construction; the admin must grant each one.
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
    auditorId,
    auditorPoint: point.toString("hex"),
    auditorSecret: k.toString(16).padStart(64, "0"),
    adminAddress: admin,
    salt,
    startLedger,
    createdAt: new Date().toISOString(),
  };
  saveDeployment(dep);
  console.log(`\ntoken      ${token}\nallowlist  ${policy}\nauditor id ${auditorId}`);
  console.log("\nDeployment written to deployments/testnet.json (contains the TESTNET-ONLY demo auditor key).");
  return dep;
}
