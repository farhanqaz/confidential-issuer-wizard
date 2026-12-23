#!/usr/bin/env node
// Tiny static server for the auditor report page. No framework, no build step.
//   node web/server.mjs            -> http://localhost:4173
//   PORT=8080 node web/server.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_DIR = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(WEB_DIR, "..");
const REPORT = join(ROOT, "reports", "report.json");
const PORT = Number(process.env.PORT ?? 4173);

const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/report") {
      if (!existsSync(REPORT)) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "No report yet. Run: node src/cli.mjs report" }));
        return;
      }
      const body = await readFile(REPORT);
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(body);
      return;
    }
    if (url.pathname === "/api/disclosure") {
      const candidates = [join(ROOT, "reports", "disclosure-latest.json"), join(ROOT, "docs", "disclosure.json")];
      const file = candidates.find((p) => existsSync(p));
      if (!file) {
        res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: "no disclosure result yet" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(await readFile(file));
      return;
    }
    const rel = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = normalize(join(WEB_DIR, rel));
    const inside = relative(WEB_DIR, file);
    if (inside.startsWith("..") || inside.includes(".." + "/") || /^([A-Za-z]:)?[\\/]/.test(inside)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    const body = await readFile(file).catch(() => null);
    if (!body) {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch (e) {
    res.writeHead(500, { "content-type": "text/plain" }).end(String(e?.message ?? e));
  }
});

// Loopback only: the report contains auditor-decrypted balances.
server.listen(PORT, "127.0.0.1", () => {
  console.log(`auditor report page: http://localhost:${PORT}`);
  if (!existsSync(REPORT)) console.log("note: reports/report.json does not exist yet. Run: node src/cli.mjs report");
});
