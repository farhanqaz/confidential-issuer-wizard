#!/usr/bin/env node
// Confidential issuer wizard: deploy, onboard, private payroll, auditor report.
import { parseArgs } from "node:util";

// Holder secrets, balance openings and the demo auditor key live in files; keep them private.
process.umask(0o077);

const USAGE = `Confidential issuer wizard (Stellar + OpenZeppelin Confidential Tokens)

Usage:
  node src/cli.mjs init [--salt N] [--auditor-id N]
  node src/cli.mjs holder add <name>
  node src/cli.mjs holder list
  node src/cli.mjs deposit <holder> <amount>
  node src/cli.mjs payroll <from> --to <name:amount> [--to ...] [--file payroll.csv]
  node src/cli.mjs withdraw <holder> <amount>
  node src/cli.mjs freeze|unfreeze <holder>
  node src/cli.mjs allow|disallow <holder>
  node src/cli.mjs disclose request <name>
  node src/cli.mjs disclose answer <holder> --request <file> --tx <hash>
  node src/cli.mjs disclose verify <bundle.json> --request <file> --as <name>
  node src/cli.mjs report [--format json|md|all]
  node src/cli.mjs status

Examples:
  node src/cli.mjs holder add alice
  node src/cli.mjs deposit alice 100
  node src/cli.mjs payroll alice --to bob:25 --to carol:10
  node src/cli.mjs withdraw bob 5
  node src/cli.mjs report
`;

const [cmd, sub, ...rest] = process.argv.slice(2);

async function main() {
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    console.log(USAGE);
    return;
  }
  if (cmd === "init") {
    const { values } = parseArgs({ args: rest, options: { salt: { type: "string" }, "auditor-id": { type: "string" } } });
    const { init } = await import("./commands/init.mjs");
    await init({ salt: values.salt ? Number(values.salt) : 9, auditorId: values["auditor-id"] ? Number(values["auditor-id"]) : 1 });
    return;
  }
  if (cmd === "holder") {
    const mod = await import("./commands/holder.mjs");
    if (sub === "add") {
      if (!rest[0]) throw new Error("Usage: holder add <name>");
      await mod.holderAdd(rest[0]);
    } else if (sub === "list" || !sub) {
      await mod.holderList();
    } else throw new Error(`Unknown holder subcommand: ${sub}`);
    return;
  }
  if (cmd === "deposit") {
    const { depositCmd } = await import("./commands/money.mjs");
    if (!sub || !rest[0]) throw new Error("Usage: deposit <holder> <amount>");
    await depositCmd(sub, rest[0]);
    return;
  }
  if (cmd === "payroll") {
    const { payrollCmd } = await import("./commands/money.mjs");
    const [from, ...args] = [sub, ...rest].filter((x) => x !== undefined);
    if (!from) throw new Error("Usage: payroll <from> --to name:amount ...");
    const { values } = parseArgs({ args, options: { to: { type: "string", multiple: true }, file: { type: "string" } }, allowPositionals: false });
    await payrollCmd(from, { to: values.to ?? [], file: values.file });
    return;
  }
  if (cmd === "withdraw") {
    const { withdrawCmd } = await import("./commands/money.mjs");
    if (!sub || !rest[0]) throw new Error("Usage: withdraw <holder> <amount>");
    await withdrawCmd(sub, rest[0]);
    return;
  }
  if (cmd === "freeze" || cmd === "unfreeze" || cmd === "allow" || cmd === "disallow") {
    const { freezeCmd, allowCmd } = await import("./commands/compliance.mjs");
    if (!sub) throw new Error(`Usage: ${cmd} <holder>`);
    if (cmd === "freeze") await freezeCmd(sub, true);
    else if (cmd === "unfreeze") await freezeCmd(sub, false);
    else await allowCmd(sub, cmd === "allow");
    return;
  }
  if (cmd === "disclose") {
    const mod = await import("./commands/disclose.mjs");
    if (sub === "request") {
      if (!rest[0]) throw new Error("Usage: disclose request <name>");
      await mod.requestCmd(rest[0]);
      return;
    }
    if (sub === "answer") {
      const { values, positionals } = parseArgs({ args: rest, options: { request: { type: "string" }, tx: { type: "string" } }, allowPositionals: true });
      if (!positionals[0] || !values.request || !values.tx) throw new Error("Usage: disclose answer <holder> --request <file> --tx <hash>");
      await mod.answerCmd(positionals[0], { request: values.request, tx: values.tx });
      return;
    }
    if (sub === "verify") {
      const { values, positionals } = parseArgs({
        args: rest,
        options: { request: { type: "string" }, as: { type: "string" }, json: { type: "boolean", default: false } },
        allowPositionals: true,
      });
      if (!positionals[0] || !values.request || !values.as) throw new Error("Usage: disclose verify <bundle.json> --request <file> --as <name>");
      await mod.verifyCmd(positionals[0], { request: values.request, as: values.as, json: values.json });
      return;
    }
    throw new Error("Usage: disclose request <name> | disclose answer <holder> --request <file> --tx <hash> | disclose verify <bundle> --request <file> --as <name>");
  }
  if (cmd === "report") {
    const { values } = parseArgs({ args: [sub, ...rest].filter(Boolean), options: { format: { type: "string", default: "all" } } });
    const { reportCmd } = await import("./commands/report.mjs");
    await reportCmd({ format: values.format });
    return;
  }
  if (cmd === "status") {
    const { statusCmd } = await import("./commands/status.mjs");
    await statusCmd();
    return;
  }
  throw new Error(`Unknown command: ${cmd}\n\n${USAGE}`);
}

main().then(() => {
  // The SDK/RPC client can leave timers or sockets open; exit cleanly once the command is done.
  process.exit(0);
}).catch((e) => {
  console.error(`\nError: ${e.message ?? e}`);
  if (process.env.DEBUG) console.error(e);
  process.exit(1);
});
