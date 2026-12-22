import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEPLOYMENT_FILE = join(ROOT, "deployments", "testnet.json");
export const STATE_DIR = join(ROOT, "state");
export const HOLDER_DIR = join(STATE_DIR, "holders");
export const STORE_DIR = join(STATE_DIR, "stores");
export const REPORTS_DIR = join(ROOT, "reports");

export const NETWORKS = {
  testnet: {
    rpcUrl: "https://soroban-testnet.stellar.org",
    passphrase: "Test SDF Network ; September 2015",
    explorer: "https://stellar.expert/explorer/testnet",
    friendbot: "https://friendbot.stellar.org",
    // Protocol 30 native SAC, shared wiring deployed once per network.
    nativeSac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    factory: "CD3YT4CZQRTLMGHA2MEPH3EWEK4O32AVJDMTGAPIF3BDSBFZFQBBYSY4",
    verifier: "CBVXXHQ3XEA7774T7O46GHNKUWFIWRZOMVUO63IWKAEXALXTJABDVVOU",
    auditorRegistry: "CBUL5WWJA5D6MJF3RQ4C766NLEEFB2UUD3A4IUV3NGGOVYBTITNL5ARB",
  },
};

export function ensureDirs() {
  for (const d of [STATE_DIR, HOLDER_DIR, STORE_DIR, REPORTS_DIR, dirname(DEPLOYMENT_FILE)]) {
    mkdirSync(d, { recursive: true, mode: 0o700 });
  }
}

export function loadDeployment() {
  if (!existsSync(DEPLOYMENT_FILE)) {
    throw new Error("No deployment found. Run `node src/cli.mjs init` first.");
  }
  return JSON.parse(readFileSync(DEPLOYMENT_FILE, "utf8"));
}

export function saveDeployment(dep) {
  ensureDirs();
  writeFileSync(DEPLOYMENT_FILE, JSON.stringify(dep, null, 2) + "\n", { mode: 0o600 });
}

export function listHolderNames() {
  if (!existsSync(HOLDER_DIR)) return [];
  return readdirSync(HOLDER_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
}

export function holderFile(name) {
  if (!/^[a-z0-9_-]+$/i.test(name)) throw new Error(`Invalid holder name: ${name}`);
  return join(HOLDER_DIR, `${name}.json`);
}

export function loadHolder(name) {
  const f = holderFile(name);
  if (!existsSync(f)) throw new Error(`Unknown holder "${name}". Add it with: node src/cli.mjs holder add ${name}`);
  return JSON.parse(readFileSync(f, "utf8"));
}

export function saveHolder(h) {
  ensureDirs();
  writeFileSync(holderFile(h.name), JSON.stringify(h, null, 2) + "\n", { mode: 0o600 });
}

/** Parse a decimal amount like "12.5" into stroops (bigint, 7 decimals). */
export function toStroops(text) {
  const s = String(text).trim();
  if (!/^\d+(\.\d{1,7})?$/.test(s)) throw new Error(`Invalid amount: ${text}`);
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 10_000_000n + BigInt((frac + "0000000").slice(0, 7));
}

export function fromStroops(v) {
  const n = BigInt(v);
  const neg = n < 0n;
  const a = neg ? -n : n;
  const whole = a / 10_000_000n;
  const frac = (a % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole}${frac ? "." + frac : ""}`;
}

export function short(addr) {
  const s = String(addr);
  return s.length > 12 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s;
}
