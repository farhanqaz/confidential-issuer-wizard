import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { signerOf } from "./chain.mjs";

/** The issuer/admin signer. Secret comes from CONF_ADMIN_SECRET or `stellar keys secret admin`. */
export function adminSignerOf(dep) {
  if (process.env.CONF_ADMIN_SECRET) return signerOf(process.env.CONF_ADMIN_SECRET.trim(), dep);
  const candidates = ["stellar", join(process.env.HOME, ".local", "bin", "stellar")];
  let lastErr;
  for (const bin of candidates) {
    try {
      const secret = execFileSync(bin, ["keys", "secret", "admin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      return signerOf(secret, dep);
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`No admin key. Set CONF_ADMIN_SECRET or create a stellar CLI identity named 'admin'. (${lastErr?.message ?? "stellar CLI not found"})`);
}
