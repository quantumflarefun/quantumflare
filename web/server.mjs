// Quantum Flare site server. Static files + a small read-only API.
//   GET /api/exposure?address=…  has this address revealed its public key? (EVM chains via RPC, Bitcoin via mempool.space)
//   GET /api/stats               scan count + token view for the live page
//   GET /api/token, /api/burns   the $QFLARE CA, burned supply and the burn log (checked on chain)
//   /owner-<key> + /api/panel/*  the private owner panel: post the CA, buy back & burn, dev burn. It never holds a key:
//                                every transaction is signed by the owner's own wallet.
import http from "node:http";
import crypto from "node:crypto";
import { ethers } from "ethers";
import { createToken } from "./owner/token.mjs";
import { createProof } from "./proof.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(DIR, "public");
// BUILD.json is written at deploy time: { commit, builtAt } of the public GitHub commit this server runs
const BUILD = (() => { try { const b = JSON.parse(fs.readFileSync(path.join(DIR, "BUILD.json"), "utf8")); return /^[0-9a-f]{40}$/.test(b.commit) ? b : null; } catch { return null; } })();
const STARTED = Date.now();
const MEMPOOL = process.env.MEMPOOL_API || "https://mempool.space/api";
const PORT = +process.env.PORT || 5660;
const EVM = [
  { name: "Robinhood Chain", sym: "ETH", rpc: process.env.RPC_ROBINHOOD || "https://rpc.mainnet.chain.robinhood.com", alt: "https://robinhood-rpc.publicnode.com" },
  { name: "Ethereum", sym: "ETH", rpc: process.env.RPC_ETHEREUM || "https://ethereum-rpc.publicnode.com", alt: "https://eth.drpc.org" },
  { name: "Base", sym: "ETH", rpc: process.env.RPC_BASE || "https://mainnet.base.org", alt: "https://base-rpc.publicnode.com" },
  { name: "Arbitrum", sym: "ETH", rpc: process.env.RPC_ARBITRUM || "https://arb1.arbitrum.io/rpc", alt: "https://arbitrum-one-rpc.publicnode.com" },
];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };
const HEADERS = {
  "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
};

const json = (res, code, body) => { res.writeHead(code, { ...HEADERS, "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };

// --- small per-IP rate limit for the API (30 requests / minute)
const hits = new Map();
// per-IP, per-bucket: many phone users share one carrier IP, so the cheap endpoints get a wide limit and only fresh scans a tighter one
const limited = (ip, bucket = "api", max = 240) => { const k = bucket + "|" + ip, now = Date.now(), h = (hits.get(k) || []).filter((t) => now - t < 60_000); h.push(now); hits.set(k, h); return h.length > max; };
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k); }, 60_000).unref();

// --- exposure check, cached 5 minutes
const cache = new Map();
async function rpcOnce(url, method, params) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(7000) });
  if (r.status === 429 || r.status >= 500) throw new Error("http " + r.status);
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
async function rpc(url, method, params, alt) {
  try { return await rpcOnce(url, method, params); }
  catch (e) {
    if (alt) { try { return await rpcOnce(alt, method, params); } catch {} }
    await new Promise((ok) => setTimeout(ok, 500 + Math.random() * 500));
    return rpcOnce(alt || url, method, params);
  }
}
// ENS names resolve on Ethereum mainnet, cached 10 minutes
const ensProviders = [process.env.RPC_ETHEREUM || "https://ethereum-rpc.publicnode.com", "https://eth.drpc.org"].map((u) => new ethers.JsonRpcProvider(u, 1, { staticNetwork: true }));
const ensCache = new Map();
async function resolveEns(name) {
  const k = name.toLowerCase(), hit = ensCache.get(k);
  if (hit && Date.now() - hit.at < 600_000) return hit.v;
  let v;
  for (const p of ensProviders) {
    v = await Promise.race([p.resolveName(k), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 7000))])
      .catch((e) => (e?.code === "CALL_EXCEPTION" || /revert/i.test(e?.message || "") ? null : undefined)); // a revert means: no resolver for this name
    if (v !== undefined) break;
  }
  if (v !== undefined) { ensCache.set(k, { at: Date.now(), v }); if (ensCache.size > 2000) ensCache.delete(ensCache.keys().next().value); }
  return v;
}
async function exposure(addr) {
  const key = addr.toLowerCase(), hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.v.chains.some((c) => c.error) ? 20_000 : 300_000)) return hit.v;
  let v;
  if (/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    const chains = await Promise.all(EVM.map(async (c) => {
      try {
        const [nc, code, bal] = await Promise.all([rpc(c.rpc, "eth_getTransactionCount", [addr, "latest"], c.alt), rpc(c.rpc, "eth_getCode", [addr, "latest"], c.alt), rpc(c.rpc, "eth_getBalance", [addr, "latest"], c.alt).catch(() => null)]);
        const n = parseInt(nc, 16), delegated = /^0xef0100/i.test(code || ""), contract = !!code && code !== "0x" && !delegated;
        // a contract has no private key, so its nonce (contracts it created) reveals nothing
        return { name: c.name, nonce: contract ? 0 : n, contract, exposed: !contract && n > 0, balance: bal == null ? null : Number(ethers.formatEther(BigInt(bal))), sym: c.sym };
      }
      catch { return { name: c.name, error: true }; }
    }));
    const burn = /^0x0{40}$/i.test(addr) || /^0x0{36}dead$/i.test(addr) || /^0x000000000000000000000000000000000000dead$/i.test(addr);
    const contract = chains.some((c) => c.contract);
    v = { kind: burn ? "burn" : contract ? "contract" : "evm", chains, exposed: !burn && !contract && chains.some((c) => c.exposed) };
  } else {
    let row;
    try {
      let r = await fetch(MEMPOOL + "/address/" + encodeURIComponent(addr), { signal: AbortSignal.timeout(7000) }).catch(() => null);
      if ((!r || !r.ok) && !process.env.MEMPOOL_API) r = await fetch("https://blockstream.info/api/address/" + encodeURIComponent(addr), { signal: AbortSignal.timeout(7000) });
      if (!r.ok) throw new Error("http " + r.status);
      const j = await r.json(), spent = (j.chain_stats?.spent_txo_count || 0) + (j.mempool_stats?.spent_txo_count || 0);
      const sats = (j.chain_stats?.funded_txo_sum || 0) - (j.chain_stats?.spent_txo_sum || 0) + (j.mempool_stats?.funded_txo_sum || 0) - (j.mempool_stats?.spent_txo_sum || 0);
      row = { name: "Bitcoin", spent, exposed: spent > 0 || /^bc1p/i.test(addr), balance: sats / 1e8, sym: "BTC" };
    } catch { row = { name: "Bitcoin", error: true }; }
    v = { kind: "btc", chains: [row], exposed: !!row.exposed };
  }
  cache.set(key, { at: Date.now(), v });
  if (cache.size > 5000) cache.delete(cache.keys().next().value);
  return v;
}


// ---------- the owner panel (token engine copied from the tested Shikigami panel) ----------
const DATA = process.env.DATA_DIR || path.join(DIR, ".data");
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
const token = createToken({ dataDir: DATA });
// scans are counted, addresses are not stored
const SCANS_FILE = path.join(DATA, "scans.json");
const scanSaved = (() => { try { return JSON.parse(fs.readFileSync(SCANS_FILE, "utf8")); } catch { return {}; } })();
let scans = scanSaved.n || 0, exposedScans = scanSaved.x || 0, scansDirty = false;
setInterval(() => { if (!scansDirty) return; scansDirty = false; const t = SCANS_FILE + ".tmp"; fs.writeFileSync(t, JSON.stringify({ n: scans, x: exposedScans })); fs.renameSync(t, SCANS_FILE); }, 10_000).unref();
const proof = createProof({ token, scans: () => scans, rpc: (m, p) => rpc(EVM[0].rpc, m, p, EVM[0].alt), build: BUILD });
const OWNER_HTML = path.join(DIR, "owner", "panel.html"), WALLET_JS = path.join(DIR, "owner", "wallet.js");
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const COOKIE = "qf_s", nonces = new Map();
const SESS_FILE = path.join(DATA, "sessions.json");
const sessions = new Map(Object.entries((() => { try { return JSON.parse(fs.readFileSync(SESS_FILE, "utf8")); } catch { return {}; } })()));
const saveSessions = () => { const now = Date.now(), o = {}; for (const [k, v] of sessions) if (v.exp > now) o[k] = v; const t = SESS_FILE + ".tmp"; fs.writeFileSync(t, JSON.stringify(o), { mode: 0o600 }); fs.renameSync(t, SESS_FILE); };
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");
function nonce(wallet) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(String(wallet || ""))) throw fail("Connect a wallet first.");
  const n = crypto.randomBytes(16).toString("hex"), w = wallet.toLowerCase();
  const message = `Quantum Flare owner panel\n\nSign to sign in. This is free and sends nothing.\n\nWallet: ${w}\nNonce: ${n}`;
  for (const [k, v] of nonces) if (v.exp < Date.now()) nonces.delete(k);
  nonces.set(n, { w, message, exp: Date.now() + 5 * 60_000 });
  return { nonce: n, message };
}
function verify(wallet, n, sig) {
  const r = nonces.get(String(n)); nonces.delete(String(n));
  if (!r || r.exp < Date.now() || r.w !== String(wallet).toLowerCase()) throw fail("Sign-in expired. Try again.", 401);
  let who; try { who = ethers.verifyMessage(r.message, String(sig)).toLowerCase(); } catch { who = ""; }
  if (who !== r.w) throw fail("That signature is not from this wallet.", 401);
  const t = crypto.randomBytes(32).toString("hex"); sessions.set(sha(t), { w: who, exp: Date.now() + 30 * 864e5 }); saveSessions();
  return t;
}
// QFLARE_OWNER_WALLETS (comma-separated) is the allowlist. Without it, the first wallet that signs in on the private panel
// address becomes the owner (DATA/panel-owner.json) and every other wallet is refused.
const OWNER_FILE = path.join(DATA, "panel-owner.json");
const isW = (a) => /^0x[0-9a-f]{40}$/.test(a);
const envOwners = () => (process.env.QFLARE_OWNER_WALLETS || "").split(",").map((x) => x.trim().toLowerCase()).filter(isW);
const savedOwner = () => { try { const o = JSON.parse(fs.readFileSync(OWNER_FILE, "utf8")).wallet; return isW(o) ? o : null; } catch { return null; } };
const ownerList = () => { const e = envOwners(); if (e.length) return e; const x = savedOwner(); return x ? [x] : []; };
function panelOwner(wallet, keyOk) {
  if (!keyOk || !wallet) return false;
  const list = ownerList(); if (list.length) return list.includes(wallet);
  const t = OWNER_FILE + ".tmp"; fs.writeFileSync(t, JSON.stringify({ wallet, at: new Date().toISOString() }), { mode: 0o600 }); fs.renameSync(t, OWNER_FILE);
  console.log(`panel owner set to ${wallet} (first sign-in with the panel key)`); return true;
}
const tokenOf = (req) => (new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`).exec(req.headers.cookie || "") || [])[1];
const who = (req) => { const t = tokenOf(req), x = t && sessions.get(sha(t)); return x && x.exp > Date.now() ? x.w : null; };
// reads a JSON body up to 16 KB; a bigger one is drained (not buffered) and answered with 413
const body = (req) => new Promise((ok, no) => { let d = "", big = false; req.on("data", (c) => { if (big) return; d += c; if (d.length > 16384) { big = true; d = ""; no(fail("Request too large.", 413)); } }); req.on("end", () => { if (big) return; try { ok(d ? JSON.parse(d) : {}); } catch { no(fail("Bad JSON.")); } }); req.on("error", no); });
const PANEL_CSP = HEADERS["content-security-policy"].replace("connect-src 'self'", "connect-src 'self' https://rpc.mainnet.chain.robinhood.com");
async function api(req, res, url, ip) {
  const k = `${req.method} ${url.pathname}`;
  if (k === "GET /api/token" || k === "GET /api/burns") return json(res, 200, await token.publicView().catch(() => ({ live: false })));
  if (k === "POST /api/auth/nonce") { const b = await body(req); return json(res, 200, nonce(b.wallet)); }
  if (k === "POST /api/auth/verify") { const b = await body(req), t = verify(b.wallet, b.nonce, b.signature); res.setHeader("set-cookie", `${COOKIE}=${t}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Strict${req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""}`); return json(res, 200, { ok: true }); }
  if (k === "POST /api/auth/logout") { const t = tokenOf(req); if (t) { sessions.delete(sha(t)); saveSessions(); } res.setHeader("set-cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`); return json(res, 200, { ok: true }); }
  if (!url.pathname.startsWith("/api/panel/")) return false;
  const w = who(req);
  if (!w && k === "GET /api/panel/me") return json(res, 200, { wallet: null });
  if (!w) return json(res, 401, { error: "Sign in with your wallet first." });
  const b = req.method === "POST" ? await body(req) : {};
  const owner = panelOwner(w, String(req.headers["x-panel-key"] || "") === token.panelKey());
  if (k === "GET /api/panel/me") { const c = token.config(); return json(res, 200, { wallet: w, owner, ownersSet: ownerList().length > 0, chainId: token.chainId, ca: c.ca || null, symbol: c.symbol, route: c.route || null }); }
  if (!owner) return json(res, 403, { error: "This wallet is not an owner of the panel." });
  if (k === "POST /api/panel/ca") return json(res, 200, await token.setCa(b.ca, w));
  if (k === "POST /api/panel/quote") return json(res, 200, await token.quote(b.usd, w));
  if (k === "POST /api/panel/devburn") return json(res, 200, await token.devBurnTx(w));
  if (k === "POST /api/panel/record") return json(res, 200, await token.recordBurn(b.hash));
  return json(res, 404, { error: "Not found." });
}
const sendFile = (res, f, extra = {}) => fs.readFile(f, (e, d) => { if (e) { res.writeHead(404, HEADERS); return res.end("Not found"); } res.writeHead(200, { ...HEADERS, "content-type": TYPES[path.extname(f)] || "text/plain", "cache-control": "no-cache", ...extra }); res.end(d); });

const TEXT = new Set([".html", ".css", ".js", ".json", ".svg", ".txt", ".xml", ".webmanifest"]);
const memo = new Map();
function loadStatic(file) {
  const st = fs.statSync(file), hit = memo.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit;
  const raw = fs.readFileSync(file), ext = path.extname(file).toLowerCase(), text = TEXT.has(ext) && raw.length > 512;
  const v = { mtime: st.mtimeMs, ext, raw, etag: '"' + crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 20) + '"',
    br: text ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : null, gz: text ? zlib.gzipSync(raw, { level: 9 }) : null };
  memo.set(file, v); return v;
}
function serveStatic(req, res, file, url, accept) {
  let v; try { v = loadStatic(file); } catch {
    res.writeHead(404, { ...HEADERS, "content-type": TYPES[".html"], "cache-control": "no-cache" });
    try { return res.end(loadStatic(path.join(PUB, "404.html")).raw); } catch { return res.end("Not found"); }
  }
  const versioned = url.searchParams.has("v") || file.includes(path.sep + "vendor" + path.sep);
  const cache = v.ext === ".html" ? "no-cache" : versioned ? "public, max-age=31536000, immutable" : [".css", ".js"].includes(v.ext) ? "no-cache" : "public, max-age=604800";
  const h = { ...HEADERS, "content-type": TYPES[v.ext] || "application/octet-stream", "cache-control": cache, etag: v.etag, vary: "Accept-Encoding" };
  if (req.headers["if-none-match"] === v.etag) { res.writeHead(304, h); return res.end(); }
  let body = v.raw;
  if (v.br && /\bbr\b/.test(accept)) { body = v.br; h["content-encoding"] = "br"; }
  else if (v.gz && /\bgzip\b/.test(accept)) { body = v.gz; h["content-encoding"] = "gzip"; }
  h["content-length"] = body.length;
  res.writeHead(200, h); res.end(req.method === "HEAD" ? undefined : body);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();
  if (req.method === "GET" && url.pathname === "/owner-" + token.panelKey()) return sendFile(res, OWNER_HTML, { "x-robots-tag": "noindex, nofollow", "content-security-policy": PANEL_CSP });
  if (req.method === "GET" && url.pathname === "/owner-wallet.js") return sendFile(res, WALLET_JS);
  if (req.method === "GET" && (url.pathname === "/proof" || url.pathname === "/proof/")) { const h = await proof.html().catch(() => null); res.writeHead(h ? 200 : 503, { ...HEADERS, "content-type": TYPES[".html"], "cache-control": "no-cache" }); return res.end(h || "The proof checks did not answer. Try again in a minute."); }
  if (req.method === "GET" && url.pathname === "/proof.json") return json(res, 200, await proof.build().catch(() => ({ error: "checks did not answer" })));
  if (req.method === "GET" && url.pathname === "/llms.txt") { res.writeHead(200, { ...HEADERS, "content-type": TYPES[".txt"] }); return res.end(proof.llms()); }
  if (url.pathname === "/robots.txt") { res.writeHead(200, { ...HEADERS, "content-type": "text/plain" }); return res.end("User-agent: *\nDisallow: /owner-\nDisallow: /api/\nSitemap: https://quantumflare.fun/sitemap.xml\n"); }
  if (url.pathname === "/sitemap.xml") { res.writeHead(200, { ...HEADERS, "content-type": "application/xml" }); return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://quantumflare.fun/</loc></url><url><loc>https://quantumflare.fun/proof</loc></url></urlset>'); }
  if (url.pathname.startsWith("/api/")) {
    if (limited(ip)) return json(res, 429, { error: "Too many requests. Try again in a minute." });
    try { if ((await api(req, res, url, ip)) !== false) return; }
    catch (e) { if (!e.status) console.error(e); return json(res, e.status || 500, { error: e.status ? e.message : "Server error." }); }
    if (req.method !== "GET") return json(res, 405, { error: "GET only" });
    if (url.pathname === "/api/exposure") {
      let a = (url.searchParams.get("address") || "").trim(), ens = null;
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/i.test(a) && a.length <= 100) {
        const r = await resolveEns(a);
        if (r === undefined) return json(res, 502, { error: "Could not reach ENS. Try again." });
        if (!r) return json(res, 404, { error: "That ENS name has no address." });
        ens = a.toLowerCase(); a = r;
      }
      const ok = /^0x[0-9a-fA-F]{40}$/.test(a) || /^(bc1[02-9ac-hj-np-z]{39,59}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/i.test(a);
      if (!ok) return json(res, 400, { error: "Not an EVM address, ENS name or Bitcoin address" });
      const fresh = !cache.has(a.toLowerCase()) || Date.now() - cache.get(a.toLowerCase()).at >= 20_000;
      if (fresh && limited(ip, "scan", 40)) return json(res, 429, { error: "Too many scans from your network. Try again in a minute." });
      const v = await exposure(a);
      if (v.chains.some((c) => !c.error)) { scans++; if (v.exposed && (v.kind === "evm" || v.kind === "btc")) exposedScans++; scansDirty = true; }
      return json(res, 200, { address: a, ens, ...v });
    }
    if (url.pathname === "/api/stats") return json(res, 200, { scans, exposed: exposedScans, token: await token.publicView().catch(() => ({ live: false })) });
    if (url.pathname === "/api/health") return json(res, 200, { ok: true, commit: BUILD?.commit || null, builtAt: BUILD?.builtAt || null, uptimeSec: Math.round((Date.now() - STARTED) / 1000), source: "https://github.com/quantumflarefun/quantumflare" });
    return json(res, 404, { error: "Not found" });
  }
  let p; try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400, HEADERS); return res.end("Bad request"); }
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(PUB, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
  if (!file.startsWith(PUB)) { res.writeHead(403, HEADERS); return res.end("Forbidden"); }
  const accept = String(req.headers["accept-encoding"] || "");
  return serveStatic(req, res, file, url, accept);
}).listen(PORT, process.env.HOST || "0.0.0.0", () => console.log(`Quantum Flare on http://${process.env.HOST || "localhost"}:${PORT}`));
// a failed request must never take the whole site down
process.on("unhandledRejection", (e) => console.error("unhandled:", e?.message || e));
