import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CircuitProver, fetchEvents, isDisclosableEvent,
  generateRecipientKeys, recipientKeysFromSecret, newDisclosureRequest,
  proveSenderDisclosure, proveRecipientDisclosure, verifyDisclosure,
} from "stellar-confidential-token-sdk";
import { ROOT, STATE_DIR, loadDeployment, loadHolder, toStroops, fromStroops, short } from "../lib/config.mjs";
import { makeClient } from "../lib/chain.mjs";
import { keysOf } from "../lib/holders.mjs";

const REQUEST_DIR = join(ROOT, "requests");
const BUNDLE_DIR = join(ROOT, "disclosures");
const DISCLOSER_DIR = join(STATE_DIR, "disclosers");

const SDK_ROOT = join(dirname(fileURLToPath(import.meta.resolve("stellar-confidential-token-sdk"))), "..");

/** Disclosure circuits ship as compiled ACIR + a pinned verification key. */
function disclosureProver(circuitId) {
  const circuit = JSON.parse(readFileSync(join(SDK_ROOT, "circuits", "disclosure", `${circuitId}.json`), "utf8"));
  return new CircuitProver(circuit, { zk: true });
}

function pinnedVk(circuitId) {
  const vk = JSON.parse(readFileSync(join(SDK_ROOT, "circuits", "disclosure", `${circuitId}.vk.json`), "utf8"));
  return Buffer.from(vk.vkBase64, "base64");
}

function loadDiscloser(name) {
  // Local key first, then the committed testnet demo key (so judges can re-verify a sample bundle).
  const candidates = [join(DISCLOSER_DIR, `${name}.json`), join(BUNDLE_DIR, `demo-${name}.json`)];
  const f = candidates.find((p) => existsSync(p));
  if (!f) throw new Error(`No disclosure keys for "${name}". Create them with: node src/cli.mjs disclose request ${name}`);
  const d = JSON.parse(readFileSync(f, "utf8"));
  return { ...d, keys: recipientKeysFromSecret(BigInt("0x" + d.rR)) };
}

/**
 * Step 1 (third party): mint a request. The third party keeps rR; only the
 * public half P_R and a fresh nonce nu are handed to the holder.
 */
export async function requestCmd(name) {
  mkdirSync(DISCLOSER_DIR, { recursive: true });
  mkdirSync(REQUEST_DIR, { recursive: true });
  const f = join(DISCLOSER_DIR, `${name}.json`);
  let d;
  if (existsSync(f)) {
    d = JSON.parse(readFileSync(f, "utf8"));
  } else {
    const keys = generateRecipientKeys();
    d = { name, rR: keys.rR.toString(16).padStart(64, "0"), createdAt: new Date().toISOString() };
    writeFileSync(f, JSON.stringify(d, null, 2) + "\n", { mode: 0o600 });
  }
  const keys = recipientKeysFromSecret(BigInt("0x" + d.rR));
  const req = newDisclosureRequest(keys);
  const id = `${name}-${Date.now()}`;
  const record = { id, pR: req.pR, nu: req.nu, createdAt: new Date().toISOString() };
  const out = join(REQUEST_DIR, `${id}.json`);
  writeFileSync(out, JSON.stringify(record, null, 2) + "\n");
  console.log(`request created for ${name}`);
  console.log(`  file ${out}`);
  console.log(`  hand this file to the holder. It contains only a public key and a nonce.`);
  return { record, file: out };
}

/**
 * Step 2 (holder): answer a request about one transfer. Works from either side:
 * the sender proves "I sent this", the recipient proves "I received this".
 */
export async function answerCmd(holderName, { request, tx }) {
  mkdirSync(BUNDLE_DIR, { recursive: true });
  const dep = loadDeployment();
  const client = makeClient(dep);
  const holder = loadHolder(holderName);
  const req = JSON.parse(readFileSync(request, "utf8"));

  const { events } = await fetchEvents(client, { startLedger: dep.startLedger });
  const ev = events.find((e) => isDisclosableEvent(e) && e.txHash === tx);
  if (!ev) {
    const known = events.filter(isDisclosableEvent).map((e) => e.txHash);
    throw new Error(`No transfer with tx ${tx}. Known transfers:\n  ${known.join("\n  ")}`);
  }
  const keys = keysOf(holder, dep);
  let bundle;
  if (ev.from === holder.address) {
    const recipient = await client.confidentialBalance(ev.to);
    const prover = disclosureProver("disclose_sender");
    const out = await proveSenderDisclosure({ keys, event: ev, pvkB: recipient.viewingPublicKey, request: req, prover });
    if (!out.disclosable) throw new Error(`Event not disclosable by sender: ${out.reason}`);
    bundle = out.bundle;
  } else if (ev.to === holder.address) {
    const prover = disclosureProver("disclose_recipient");
    bundle = await proveRecipientDisclosure({ keys, event: ev, request: req, prover });
  } else {
    throw new Error(`${holderName} (${short(holder.address)}) is neither sender nor recipient of tx ${tx}`);
  }
  const out = join(BUNDLE_DIR, `${tx.slice(0, 12)}-${holderName}.json`);
  writeFileSync(out, JSON.stringify(bundle, null, 2) + "\n");
  console.log(`bundle written for ${holderName} as ${bundle.circuitId}`);
  console.log(`  file ${out}`);
  console.log(`  send this file back to the requester. It carries a proof, the event reference and a sealed ciphertext.`);
  return { bundle, file: out };
}

/**
 * Step 3 (third party): verify the bundle against chain state and decrypt the
 * amount. The event and accounts are re-read from chain, never from the bundle.
 */
export async function verifyCmd(bundleFile, { request, as, json = false }) {
  const dep = loadDeployment();
  const client = makeClient(dep);
  const bundle = JSON.parse(readFileSync(bundleFile, "utf8"));
  const req = JSON.parse(readFileSync(request, "utf8"));
  const discloser = loadDiscloser(as);
  const res = await verifyDisclosure({
    client,
    bundle,
    request: req,
    keys: discloser.keys,
    prover: disclosureProver(bundle.circuitId),
    pinnedVk: pinnedVk(bundle.circuitId),
  });
  const result = {
    verified: true,
    amount: fromStroops(res.amount),
    amountStroops: res.amount.toString(),
    role: res.role,
    disclosingAccount: res.disclosingAccount,
    ledger: res.event.ledger,
    txHash: res.event.txHash,
    counterParty: res.role === "sender" ? res.event.to : res.event.from,
    steps: res.steps,
  };
  // Keep the latest verification for the report page (no secrets in it, only the public result).
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const { REPORTS_DIR } = await import("../lib/config.mjs");
  mkdirSync(REPORTS_DIR, { recursive: true });
  writeFileSync(join(REPORTS_DIR, "disclosure-latest.json"), JSON.stringify(result, null, 2) + "\n");
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`VERIFIED`);
    console.log(`  ${result.role} ${short(result.disclosingAccount)} disclosed ${result.amount} of tx ${result.txHash}`);
    console.log(`  ledger ${result.ledger}, counterparty ${short(result.counterParty)}`);
    console.log(`  steps:`);
    for (const s of result.steps) console.log(`    - ${s}`);
  }
  return result;
}
