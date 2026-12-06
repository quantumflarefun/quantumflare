// Server tests. No network: every chain RPC and the Bitcoin API point at a fake node started here.
//   cd web && npm test
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SENT = "0x1111111111111111111111111111111111111111";   // has sent 5 transactions, holds 2 ETH
const FRESH = "0x2222222222222222222222222222222222222222";  // never sent anything
const CONTRACT = "0x3333333333333333333333333333333333333333";

// fake EVM node + fake mempool API
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url.startsWith("/btc/address/")) {
      const a = decodeURIComponent(req.url.slice(13));
      const spent = a.startsWith("bc1qspent") ? 3 : 0;
      return res.end(JSON.stringify({ chain_stats: { spent_txo_count: spent, funded_txo_sum: 150000000, spent_txo_sum: 50000000 }, mempool_stats: { spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 } }));
    }
    const { method, params } = JSON.parse(b || "{}"), a = String(params?.[0] || "").toLowerCase();
    const result = method === "eth_getTransactionCount" ? (a === SENT ? "0x5" : "0x0")
      : method === "eth_getCode" ? (a === CONTRACT ? "0x6080604052" : "0x")
      : method === "eth_getBalance" ? (a === SENT ? "0x1bc16d674ec80000" : "0x0")
      : method === "eth_blockNumber" ? "0x10" : method === "eth_chainId" ? "0x1237" : "0x";
    res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
  });
});

let srv, BASE, DATA, log = "";
const get = async (p, opt = {}) => { const r = await fetch(BASE + p, { redirect: "manual", ...opt }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t, h: r.headers }; };
const post = (p, body, headers = {}) => get(p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

test.before(async () => {
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  const F = `http://127.0.0.1:${fake.address().port}`;
  DATA = fs.mkdtempSync(path.join(os.tmpdir(), "qf-test-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  BASE = `http://127.0.0.1:${port}`;
  srv = spawn(process.execPath, ["server.mjs"], { cwd: WEB, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: DATA, RPC_ROBINHOOD: F, RPC_ETHEREUM: F, RPC_BASE: F, RPC_ARBITRUM: F, MEMPOOL_API: F + "/btc" } });
  srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 80 && !/Quantum Flare on/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(log, /Quantum Flare on/, "server did not start: " + log);
});
test.after(() => { srv?.kill(); fake.close(); fs.rmSync(DATA, { recursive: true, force: true }); });

test("health and stats", async () => {
  const h = await get("/api/health"); assert.equal(h.s, 200); assert.equal(h.j.ok, true); assert.match(h.j.source, /github\.com\/quantumflarefun/);
  const s = await get("/api/stats"); assert.equal(s.s, 200); assert.equal(s.j.scans, 0); assert.equal(s.j.token.live, false);
});

test("an address that has sent a transaction is exposed, with its balance", async () => {
  const r = await get("/api/exposure?address=" + SENT);
  assert.equal(r.s, 200); assert.equal(r.j.kind, "evm"); assert.equal(r.j.exposed, true);
  assert.equal(r.j.chains.length, 4);
  for (const c of r.j.chains) { assert.equal(c.exposed, true); assert.equal(c.nonce, 5); assert.equal(c.balance, 2); }
});

test("a fresh address keeps its key hidden", async () => {
  const r = await get("/api/exposure?address=" + FRESH);
  assert.equal(r.j.exposed, false); assert.ok(r.j.chains.every((c) => c.exposed === false));
});

test("contracts and burn addresses have no key to expose", async () => {
  assert.equal((await get("/api/exposure?address=" + CONTRACT)).j.kind, "contract");
  const b = await get("/api/exposure?address=0x000000000000000000000000000000000000dEaD");
  assert.equal(b.j.kind, "burn"); assert.equal(b.j.exposed, false);
});

test("bitcoin: spent = exposed, unspent = hidden, taproot = exposed", async () => {
  const spent = await get("/api/exposure?address=bc1qspent0000000000000000000000000000000000");
  assert.equal(spent.j.exposed, true); assert.equal(spent.j.chains[0].spent, 3); assert.equal(spent.j.chains[0].balance, 1);
  const fresh = await get("/api/exposure?address=bc1qfresh0000000000000000000000000000000000");
  assert.equal(fresh.j.exposed, false);
  const tr = await get("/api/exposure?address=bc1pfresh000000000000000000000000000000000000000000000000000");
  assert.equal(tr.j.exposed, true);
});

test("bad input is refused and never echoed as HTML", async () => {
  for (const a of ["", "hello", "0x123", "<script>alert(1)</script>", "a".repeat(300) + ".eth"]) {
    const r = await get("/api/exposure?address=" + encodeURIComponent(a));
    assert.equal(r.s, 400, a); assert.doesNotMatch(r.t, /<script>/);
  }
});

test("scans are counted, addresses are never written to disk", async () => {
  await new Promise((r) => setTimeout(r, 10_500));
  const s = await get("/api/stats"); assert.ok(s.j.scans >= 6, JSON.stringify(s.j));
  const saved = fs.readFileSync(path.join(DATA, "scans.json"), "utf8");
  assert.doesNotMatch(saved, /0x|bc1/);
});

test("pages, compression, cache and security headers", async () => {
  const home = await get("/", { headers: { "accept-encoding": "br" } });
  assert.equal(home.s, 200); assert.equal(home.h.get("content-encoding"), "br");
  assert.equal(home.h.get("x-frame-options"), "DENY"); assert.match(home.h.get("content-security-policy"), /frame-ancestors 'none'/);
  const css = await get("/css/site.css?v=1"); assert.match(css.h.get("cache-control"), /immutable/);
  const again = await get("/", { headers: { "if-none-match": home.h.get("etag") } }); assert.equal(again.s, 304);
  assert.equal((await get("/nope")).s, 404);
  assert.equal((await get("/%E0%A4%A")).s, 400);
  assert.equal((await get("/../server.mjs")).s, 404);
  assert.equal((await get("/owner-wrong")).s, 404);
  assert.match((await get("/robots.txt")).t, /Disallow: \/owner-/);
});

test("owner panel: sign-in, first wallet with the key owns it, everyone else is refused", async () => {
  const key = JSON.parse(fs.readFileSync(path.join(DATA, "token", "panel.json"), "utf8")).key;
  assert.equal((await get("/owner-" + key)).s, 200);
  const A = ethers.Wallet.createRandom(), B = ethers.Wallet.createRandom();
  const signIn = async (w) => {
    const n = (await post("/api/auth/nonce", { wallet: w.address })).j;
    const v = await post("/api/auth/verify", { wallet: w.address, nonce: n.nonce, signature: await w.signMessage(n.message) });
    assert.equal(v.s, 200); assert.match(v.h.get("set-cookie"), /HttpOnly; SameSite=Strict/);
    return v.h.get("set-cookie").split(";")[0];
  };
  const n = (await post("/api/auth/nonce", { wallet: A.address })).j;
  assert.equal((await post("/api/auth/verify", { wallet: A.address, nonce: n.nonce, signature: await B.signMessage(n.message) })).s, 401, "foreign signature");
  assert.equal((await post("/api/auth/verify", { wallet: A.address, nonce: n.nonce, signature: await A.signMessage(n.message) })).s, 401, "nonce replay");
  const a = await signIn(A), b = await signIn(B);
  assert.equal((await post("/api/panel/quote", { usd: 5 })).s, 401, "no session");
  assert.equal((await post("/api/panel/quote", { usd: 5 }, { cookie: a })).s, 403, "no key");
  assert.equal((await get("/api/panel/me", { headers: { cookie: a, "x-panel-key": key } })).j.owner, true, "A claims");
  assert.equal((await get("/api/panel/me", { headers: { cookie: b, "x-panel-key": key } })).j.owner, false, "B refused");
  assert.equal((await get("/api/panel/me", { headers: { cookie: "qf_s=" + "f".repeat(64), "x-panel-key": key } })).j.wallet, null, "forged cookie");
  assert.equal((await post("/api/auth/nonce", "{bad")).s, 400);
  assert.equal((await post("/api/auth/nonce", JSON.stringify({ wallet: "x".repeat(20000) }))).s, 413);
  await post("/api/auth/logout", {}, { cookie: a });
  assert.equal((await get("/api/panel/me", { headers: { cookie: a, "x-panel-key": key } })).j.wallet, null, "logged out");
  for (const f of ["panel-owner.json", "sessions.json"]) assert.equal(fs.statSync(path.join(DATA, f)).mode & 0o077, process.platform === "win32" ? fs.statSync(path.join(DATA, f)).mode & 0o077 : 0, f + " private");
});

test("the server never crashed", () => { assert.equal(srv.exitCode, null); assert.doesNotMatch(log, /unhandled|TypeError|ReferenceError/); });
