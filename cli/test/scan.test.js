"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { scan, kindOf } = require("../src/scan.js");

test("address kinds", () => {
  assert.equal(kindOf("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"), "evm");
  assert.equal(kindOf("bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh"), "btc");
  assert.equal(kindOf("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"), "btc");
  assert.equal(kindOf("not-an-address"), null);
  assert.equal(kindOf("0x123"), null);
});

test("bad address throws", async () => {
  await assert.rejects(() => scan("nope"), /Not an EVM or Bitcoin address/);
});

// Offline: point every RPC at a local fake node.
test("evm exposure from nonce and code", async () => {
  const http = require("node:http");
  const srv = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
      const { method } = JSON.parse(b);
      const result = method === "eth_getTransactionCount" ? (req.url === "/zero" ? "0x0" : "0x5") : (req.url === "/contract" ? "0x6080" : "0x");
      res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    });
  });
  await new Promise((r) => srv.listen(0, r));
  const u = `http://127.0.0.1:${srv.address().port}`;
  const all = (p) => ({ RPC_ROBINHOOD: u + p, RPC_ETHEREUM: u + p, RPC_BASE: u + p, RPC_ARBITRUM: u + p });
  const a = "0x1111111111111111111111111111111111111111";
  try {
    const hot = await scan(a, { env: all("/sent") });
    assert.equal(hot.exposed, true); assert.equal(hot.chains[0].nonce, 5);
    const cold = await scan(a, { env: all("/zero") });
    assert.equal(cold.exposed, false); assert.equal(cold.kind, "evm");
    const k = await scan(a, { env: all("/contract") });
    assert.equal(k.kind, "contract"); assert.equal(k.exposed, false);
    const burn = await scan("0x000000000000000000000000000000000000dEaD", { env: all("/sent") });
    assert.equal(burn.kind, "burn"); assert.equal(burn.exposed, false);
  } finally { srv.close(); }
});

test("unreachable rpc is reported, not thrown", async () => {
  const dead = "http://127.0.0.1:9";
  const r = await scan("0x1111111111111111111111111111111111111111", { env: { RPC_ROBINHOOD: dead, RPC_ETHEREUM: dead, RPC_BASE: dead, RPC_ARBITRUM: dead }, timeout: 1500 });
  assert.ok(r.chains.every((c) => c.error)); assert.equal(r.exposed, false);
});
