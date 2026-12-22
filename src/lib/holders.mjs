import { Keypair } from "@stellar/stellar-sdk";
import {
  StateEngine, deriveSk, deriveKeys, buildRegisterWitness,
  buildTransferWitness, buildWithdrawWitness,
  submitRegister, submitDeposit, submitMerge, submitTransfer, submitWithdraw,
} from "stellar-confidential-token-sdk";
import { JsonFileStore } from "stellar-confidential-token-sdk/state/json-store";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { STORE_DIR, fromStroops, loadHolder, saveHolder } from "./config.mjs";
import { signerOf, provers } from "./chain.mjs";

export function keysOf(holder, dep) {
  const root = Buffer.from(holder.root, "hex");
  const d = deriveSk(root, dep.token, holder.address);
  return deriveKeys(d.sk, d.addrF);
}

export function engineOf(holder, dep, client) {
  return new StateEngine({
    client,
    store: new JsonFileStore(join(STORE_DIR, `${holder.name}.json`)),
    keys: keysOf(holder, dep),
    address: holder.address,
    fromLedger: holder.fromLedger,
  });
}

export function signerOfHolder(holder, dep) {
  return signerOf(holder.secret, dep);
}

export async function friendbotFund(address, dep) {
  let lastErr;
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(`${dep.friendbot}?addr=${address}`);
      if (res.ok) return;
      lastErr = new Error(`friendbot ${res.status}: ${await res.text()}`);
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  throw lastErr;
}

/** Phase 1: create the Stellar keypair, fund it, allowlist it, and register the confidential account. */
export async function createHolder(name, dep, client, adminSigner) {
  const { allowUser: allow } = await import("stellar-confidential-token-sdk");
  const kp = Keypair.random();
  await friendbotFund(kp.publicKey(), dep);
  await allow(client, adminSigner, dep.allowlist, kp.publicKey(), dep.adminAddress);

  const fromLedger = await client.latestLedger();
  const root = randomBytes(32);
  const holder = {
    name,
    address: kp.publicKey(),
    secret: kp.secret(),
    root: Buffer.from(root).toString("hex"),
    fromLedger,
    registeredLedger: null,
    createdAt: new Date().toISOString(),
  };
  saveHolder(holder);

  const keys = keysOf(holder, dep);
  const rw = buildRegisterWitness(keys, holder.address);
  const { proof } = await provers().register.prove(rw.inputs);
  const res = await submitRegister(client, signerOfHolder(holder, dep), holder.address, dep.auditorId, rw, proof);
  holder.registeredLedger = res.hash;
  saveHolder(holder);
  return holder;
}

export async function depositFor(name, dep, client, amount) {
  const holder = loadHolder(name);
  const signer = signerOfHolder(holder, dep);
  const res = await submitDeposit(client, signer, holder.address, holder.address, amount);
  await submitMerge(client, signer, holder.address);
  return { hash: res.hash, amount };
}

export async function transferFrom(fromName, dep, client, toAddress, amount) {
  const from = loadHolder(fromName);
  const engine = engineOf(from, dep, client);
  await engine.sync();
  const { v, r } = await engine.spendableForProof();
  const [sender, recipient] = await Promise.all([
    client.confidentialBalance(from.address),
    client.confidentialBalance(toAddress),
  ]);
  if (!recipient) throw new Error("Recipient is not registered as a confidential account");
  const tw = buildTransferWitness({
    keys: keysOf(from, dep),
    v,
    r,
    amount,
    pvkB: recipient.viewingPublicKey,
    kAudR: await client.auditorKey(recipient.auditorId),
    kAudS: await client.auditorKey(sender.auditorId),
  });
  const { proof } = await provers().transfer.prove(tw.inputs);
  const res = await submitTransfer(client, signerOfHolder(from, dep), from.address, toAddress, tw, proof);
  return { hash: res.hash, amount, from: from.address, to: toAddress, availableBefore: fromStroops(v) };
}

export async function withdrawFor(name, dep, client, amount) {
  const holder = loadHolder(name);
  const acct = await client.confidentialBalance(holder.address);
  if (!acct) throw new Error(`${name} is not registered as a confidential account`);
  const signer = signerOfHolder(holder, dep);
  const engine = engineOf(holder, dep, client);
  let s = await engine.sync();
  if (s.receiving.v !== 0n) {
    await submitMerge(client, signer, holder.address);
    s = await engine.sync();
  }
  if (amount <= 0n) throw new Error("Withdraw amount must be positive");
  if (amount > s.spendable.v) throw new Error(`Insufficient spendable balance: have ${fromStroops(s.spendable.v)}, asked ${fromStroops(amount)}`);
  const ww = buildWithdrawWitness({
    keys: keysOf(holder, dep),
    v: s.spendable.v,
    r: s.spendable.r,
    amount,
    kAudS: await client.auditorKey(acct.auditorId),
  });
  const { proof } = await provers().withdraw.prove(ww.inputs);
  const res = await submitWithdraw(client, signer, holder.address, holder.address, amount, ww, proof);
  return { hash: res.hash, amount };
}
