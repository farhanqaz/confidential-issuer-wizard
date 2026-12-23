import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./config.mjs";

/**
 * The Soroban RPC keeps only about 7 days of contract events. To keep the
 * auditor report reproducible after that window, every report run also keeps a
 * committed snapshot of the decoded events (snapshot/events.json). The report
 * always prefers live events and only falls back to the snapshot for ids the
 * RPC no longer serves. Every event carries its tx hash, so any snapshot entry
 * can be checked on stellar.expert by hand.
 */
export const SNAPSHOT_FILE = join(ROOT, "snapshot", "events.json");

const encode = (value) => JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? { $big: v.toString(16) } : v));
const decode = (text) =>
  JSON.parse(text, (_k, v) => (v && typeof v === "object" && typeof v.$big === "string" && Object.keys(v).length === 1 ? BigInt("0x" + v.$big) : v));

export function loadSnapshot(dep) {
  if (!existsSync(SNAPSHOT_FILE)) return null;
  let snap;
  try {
    snap = decode(readFileSync(SNAPSHOT_FILE, "utf8"));
  } catch {
    return null;
  }
  if (snap.token !== dep.token || snap.startLedger !== dep.startLedger) return null;
  return snap;
}

export function mergeEvents(dep, liveEvents) {
  const snap = loadSnapshot(dep);
  const byId = new Map();
  for (const e of liveEvents) byId.set(e.cursor, e);
  let fromSnapshot = 0;
  for (const e of snap?.events ?? []) {
    if (!byId.has(e.cursor)) {
      byId.set(e.cursor, e);
      fromSnapshot++;
    }
  }
  const events = [...byId.values()].sort((a, b) => a.ledger - b.ledger || String(a.cursor).localeCompare(String(b.cursor)));
  const sources = {
    live: liveEvents.length,
    snapshot: fromSnapshot,
    snapshotCapturedAt: snap?.capturedAt ?? null,
  };
  return { events, sources };
}

export function saveSnapshot(dep, events) {
  // Keep the file byte-stable across runs: only rewrite when the set of events changed.
  const existing = loadSnapshot(dep);
  if (existing && existing.events.length === events.length && existing.events.every((e, i) => e.cursor === events[i].cursor)) {
    return false;
  }
  mkdirSync(join(ROOT, "snapshot"), { recursive: true });
  const doc = { token: dep.token, network: dep.network, startLedger: dep.startLedger, capturedAt: new Date().toISOString(), events };
  writeFileSync(SNAPSHOT_FILE, encode(doc) + "\n");
  return true;
}

export { encode as encodeSnapshot, decode as decodeSnapshot };
