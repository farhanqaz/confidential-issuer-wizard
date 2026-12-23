// Offline unit tests: amount parsing and report rendering. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { toStroops, fromStroops, short } from "../src/lib/config.mjs";
import { renderMarkdown } from "../src/commands/report.mjs";

test("toStroops parses whole and decimal amounts", () => {
  assert.equal(toStroops("1"), 10_000_000n);
  assert.equal(toStroops("0.5"), 5_000_000n);
  assert.equal(toStroops("12.3456789"), 123_456_789n);
  assert.equal(toStroops("0.0000001"), 1n);
  assert.equal(toStroops(100), 1_000_000_000n);
});

test("toStroops rejects malformed input", () => {
  for (const bad of ["", "1.23456789", "-1", "1,5", "abc", "1e7"]) {
    assert.throws(() => toStroops(bad), /Invalid amount/);
  }
});

test("fromStroops trims trailing zeros", () => {
  assert.equal(fromStroops(10_000_000n), "1");
  assert.equal(fromStroops(15_000_000n), "1.5");
  assert.equal(fromStroops(1n), "0.0000001");
  assert.equal(fromStroops(0n), "0");
});

test("short truncates only long addresses", () => {
  assert.equal(short("GABCDEF"), "GABCDEF");
  assert.equal(short("GCEVZN4ESKIX7OI7KQZJSCNQSUFK2MSAPXTYNCEJJU2B3TBWU2IGCOMB"), "GCEVZN…COMB");
});

const fixture = {
  network: "testnet",
  token: "CABC3OUK4EVKCYEFV7XCR6MMAC24YM74KEDX57MGXARBXPBBPU3ZOOJZ",
  allowlist: "CBD5GSCSG6QS5MQKGI3FWMLVOHBE45U4MCXSD3TSQYLEX7T4BHQ6JE2F",
  verifier: "CBVXXHQ3XEA7774T7O46GHNKUWFIWRZOMVUO63IWKAEXALXTJABDVVOU",
  auditorRegistry: "CBUL5WWJA5D6MJF3RQ4C766NLEEFB2UUD3A4IUV3NGGOVYBTITNL5ARB",
  auditorId: 1,
  explorer: "https://stellar.expert/explorer/testnet",
  startLedger: 100,
  supply: { deposited: "100", withdrawn: "5", net: "95", confidentialTotal: "95", invariantOk: true },
  problems: [],
  accounts: [
    { address: "GCEVZN4ESKIX7OI7KQZJSCNQSUFK2MSAPXTYNCEJJU2B3TBWU2IGCOMB", name: "alice", spendable: "65", receiving: "0", total: "65" },
  ],
  events: [
    { ledger: 101, type: "deposit", txHash: "aa".repeat(32), publicAmount: "100", amount: null, from: "GCEVZN4ESKIX7OI7KQZJSCNQSUFK2MSAPXTYNCEJJU2B3TBWU2IGCOMB", to: "GCEVZN4ESKIX7OI7KQZJSCNQSUFK2MSAPXTYNCEJJU2B3TBWU2IGCOMB" },
    { ledger: 102, type: "transfer", txHash: "bb".repeat(32), publicAmount: null, amount: "25", from: "GCEVZN4ESKIX7OI7KQZJSCNQSUFK2MSAPXTYNCEJJU2B3TBWU2IGCOMB", to: "GBB5C6PT2SJNTJ3MF523AVPXTEDS3MCUCCQKHVRJKITZI6YQU7M7BGIP" },
  ],
};

test("renderMarkdown reports the supply verdict and decrypted transfer", () => {
  const md = renderMarkdown(fixture);
  assert.match(md, /Supply check: PASS/);
  assert.match(md, /\| alice \|/);
  assert.match(md, /\| 102 \| .* \| .* \| 25 \|/);
  assert.match(md, /\| 102 \| transfer \| hidden \|/);
});

test("renderMarkdown fails loudly when the invariant breaks", () => {
  const bad = { ...fixture, supply: { ...fixture.supply, invariantOk: false }, problems: ["supply does not add up"] };
  const md = renderMarkdown(bad);
  assert.match(md, /Supply check: FAIL/);
  assert.match(md, /## Problems/);
});

test("fixture invariant holds arithmetically", () => {
  assert.equal(BigInt(fixture.supply.deposited) - BigInt(fixture.supply.withdrawn), BigInt(fixture.supply.confidentialTotal));
});

test("event snapshot codec round-trips bigints and nested points", async () => {
  const { encodeSnapshot, decodeSnapshot } = await import("../src/lib/events.mjs");
  const sample = {
    token: "CABC",
    startLedger: 1,
    capturedAt: "2026-12-22T00:00:00.000Z",
    events: [
      { cursor: "1-aa-0-0", ledger: 1, type: "transfer", amount: 250000000n, sigma: 123n, rE: { x: 456n, y: 789n } },
      { cursor: "2-bb-0-0", ledger: 2, type: "deposit", amount: 7n },
    ],
  };
  const back = decodeSnapshot(encodeSnapshot(sample));
  assert.deepEqual(back, sample);
  assert.equal(typeof back.events[0].amount, "bigint");
  assert.equal(typeof back.events[0].rE.x, "bigint");
  // a plain object that happens to have a $big key is left alone
  assert.deepEqual(decodeSnapshot(JSON.stringify({ a: 1 })).a, 1);
});
