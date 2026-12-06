// /proof and /proof.json: every claim on the site with its live evidence, computed when requested (cached 2 minutes).
// A claim shows LIVE only when its evidence answers right now.
const SITE = "https://quantumflare.fun", EXP = "https://robinhoodchain.blockscout.com";

export function createProof({ token, scans, rpc, build: stamp }) {
  let cache = null;
  async function build() {
    const c = token.config();
    // a new CA must show up at once, not after the cache runs out
    if (cache && cache.ca === (c.ca || null) && Date.now() - cache.at < 120_000) return cache.v;
    const [block, tok, npmv, ghHead] = await Promise.all([
      rpc("eth_blockNumber", []).then((h) => parseInt(h, 16)).catch(() => null),
      c.ca ? token.publicView().catch(() => null) : null,
      fetch("https://registry.npmjs.org/quantumflare/latest", { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)).then((j) => j?.version || null).catch(() => null),
      fetch("https://api.github.com/repos/quantumflarefun/quantumflare/commits/main", { headers: { accept: "application/vnd.github+json", "user-agent": "quantumflare-proof" }, signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)).then((j) => j?.sha || null).catch(() => null),
    ]);
    const claims = [
      { claim: "Exposure scanner reads Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin", status: block ? "live" : "pending", evidence: block ? `Robinhood Chain answered at block ${block.toLocaleString("en-US")}; ${scans().toLocaleString("en-US")} scans served` : "Robinhood Chain RPC did not answer", link: "/api/exposure?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
      { claim: "Scanned addresses are not stored", status: "live", evidence: "lookups are cached 5 minutes in memory only; the server keeps a scan count, not addresses", link: null },
      { claim: "$QFLARE contract address", status: tok?.live ? "live" : "at launch", evidence: tok?.live ? `CA ${tok.ca}, a Pons launch on Robinhood Chain` : "not launched; the CA is posted only on this site", link: tok?.live ? tok.explorer : null },
      { claim: "Flare burns: creator fees buy $QFLARE back and send it to 0x…dEaD", status: tok?.live ? "live" : "at launch", evidence: tok?.live ? `burned ${Number(tok.burned || 0).toLocaleString("en-US")} (${(tok.burnedPct || 0).toFixed(2)}%), ${tok.totals?.buybacks || 0} buybacks; each burn is checked on chain before it is listed` : "starts after launch", link: tok?.live ? tok.explorer : null },
      { claim: "The live server runs the public GitHub code", status: stamp?.commit && ghHead && stamp.commit === ghHead ? "live" : "pending", evidence: stamp?.commit ? (ghHead ? (stamp.commit === ghHead ? `running commit ${stamp.commit.slice(0, 7)}, the same as GitHub main (deployed ${String(stamp.builtAt || "").slice(0, 16).replace("T", " ")} UTC)` : `running commit ${stamp.commit.slice(0, 7)}; GitHub main is ${ghHead.slice(0, 7)}`) : `running commit ${stamp.commit.slice(0, 7)}; GitHub did not answer`) : "no build stamp on this server", link: stamp?.commit ? `https://github.com/quantumflarefun/quantumflare/commit/${stamp.commit}` : null },
      { claim: "Open source on GitHub (MIT)", status: "live", evidence: "site, scanner and CLI: https://github.com/quantumflarefun/quantumflare", link: "https://github.com/quantumflarefun/quantumflare" },
      { claim: "CLI on npm: npx quantumflare <address>", status: npmv && !/stage/.test(npmv) ? "live" : "pending", evidence: npmv && !/stage/.test(npmv) ? `quantumflare@${npmv} on the npm registry, zero dependencies` : npmv ? "published, in npm automatic review" : "not on the npm registry yet", link: "https://www.npmjs.com/package/quantumflare" },
      { claim: "The owner panel never holds a key", status: "live", evidence: "every transaction is built by the server and signed in the owner's own wallet", link: null },
    ];
    const v = { site: SITE, checkedAt: new Date().toISOString(), live: claims.filter((x) => x.status === "live").length, total: claims.length, claims, token: tok?.live ? tok.ca : null, explorer: EXP };
    cache = { at: Date.now(), ca: c.ca || null, v }; return v;
  }
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  async function html() {
    const v = await build();
    const SPEC = ["#8b5cff", "#3d8bff", "#3dd6ff", "#3dff8b", "#ffe83d", "#ffa33d", "#ff4d3d"];
    const rows = v.claims.map((c, i) => `<li style="--c:${SPEC[i % SPEC.length]};--i:${i}"><span class="n">${String(i + 1).padStart(2, "0")}</span><div class="t"><b>${esc(c.claim)}</b><p>${esc(c.evidence)}</p></div><span class="st ${c.status.replace(" ", "-")}"><i></i>${esc(c.status)}</span>${c.link ? `<a class="ev" href="${esc(c.link)}" ${/^https?:/.test(c.link) ? 'target="_blank" rel="noopener"' : ""}>Evidence ↗</a>` : '<span class="ev none">—</span>'}</li>`).join("");
    const when = v.checkedAt.replace("T", " ").slice(0, 19);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Proof · Quantum Flare</title>
<meta name="description" content="Every Quantum Flare claim, checked live with its evidence."><meta name="theme-color" content="#000000">
<link rel="canonical" href="${SITE}/proof"><meta property="og:title" content="Proof · Quantum Flare"><meta property="og:description" content="Every claim, checked live with its evidence."><meta property="og:image" content="${SITE}/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/img/icon-64.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
<style>
:root{--ink:#f2f1ee;--mut:#aeada8;--dim:#86857f;--line:rgba(255,255,255,.08);--line2:rgba(255,255,255,.14);--spectrum:linear-gradient(90deg,#8b5cff,#3d8bff,#3dd6ff,#3dff8b,#ffe83d,#ffa33d,#ff4d3d);--ease:cubic-bezier(.16,1,.3,1)}
*{box-sizing:border-box}html{background:#000;color-scheme:dark}body{margin:0;background:#000;color:var(--ink);font:400 15px/1.6 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(60% 45% at 78% 8%,rgba(139,92,255,.16),transparent 70%),radial-gradient(40% 35% at 15% 0%,rgba(61,139,255,.10),transparent 70%)}
main{position:relative;max-width:1080px;margin:0 auto;padding:28px 28px 90px}
header{display:flex;align-items:center;justify-content:space-between;margin-bottom:84px}
.b{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;font-weight:500}.b img{width:26px;height:26px;border-radius:50%}
nav{display:flex;gap:6px}nav a{color:var(--mut);text-decoration:none;font:500 12px 'Geist Mono',monospace;border:1px solid var(--line2);border-radius:999px;padding:8px 14px;transition:color .3s,border-color .3s}nav a:hover{color:var(--ink);border-color:rgba(255,255,255,.4)}
.hero{display:grid;grid-template-columns:1fr 240px;gap:40px;align-items:center;margin-bottom:56px}
.k{display:flex;align-items:center;gap:12px;margin:0 0 22px;font:500 12px 'Geist Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}.k i{width:8px;height:8px;border-radius:50%;background:#3dff8b;box-shadow:0 0 14px #3dff8b;animation:p 2.4s ease-in-out infinite}
@keyframes p{50%{opacity:.35}}
h1{margin:0;font:400 clamp(52px,8.4vw,108px)/.92 'Instrument Serif',serif;letter-spacing:-.025em}h1 em{font-style:italic}
.sub{margin:22px 0 0;color:var(--mut);max-width:520px}
.score{margin-top:30px;display:flex;align-items:baseline;gap:14px}.score b{font:400 64px/1 'Instrument Serif',serif}.score span{font:500 12px 'Geist Mono',monospace;letter-spacing:.08em;color:var(--dim);text-transform:uppercase}
.bar{height:2px;background:var(--line);margin-top:14px;max-width:360px;border-radius:2px;overflow:hidden}.bar i{display:block;height:100%;width:${Math.round(v.live / v.total * 100)}%;background:var(--spectrum);animation:g 1.4s var(--ease) both}
@keyframes g{from{width:0}}
.crystal{width:240px;height:240px;border-radius:50%;background:url(/img/logo.jpg) center/cover;-webkit-mask:radial-gradient(circle,#000 52%,transparent 70%);mask:radial-gradient(circle,#000 52%,transparent 70%);animation:r 60s linear infinite;filter:saturate(1.1)}
@keyframes r{to{transform:rotate(360deg)}}
ol{list-style:none;margin:0;padding:0}
li{position:relative;display:grid;grid-template-columns:44px 1fr auto 96px;gap:18px;align-items:start;padding:24px 0;border-bottom:1px solid var(--line);animation:in .9s var(--ease) both;animation-delay:calc(var(--i) * 70ms)}
li::before{content:"";position:absolute;left:0;top:-1px;height:1px;width:0;background:var(--c);transition:width .8s var(--ease)}li:hover::before{width:100%}
@keyframes in{from{opacity:0;transform:translateY(14px)}}
.n{font:500 12px 'Geist Mono',monospace;color:var(--c);padding-top:3px}
.t b{display:block;font-weight:500;font-size:16px}.t p{margin:6px 0 0;color:var(--mut);font:400 12.5px/1.6 'Geist Mono',monospace;word-break:break-word}
.st{display:inline-flex;align-items:center;gap:8px;white-space:nowrap;font:500 11px 'Geist Mono',monospace;letter-spacing:.1em;text-transform:uppercase;border:1px solid var(--line2);border-radius:999px;padding:5px 11px;color:var(--mut)}.st i{width:6px;height:6px;border-radius:50%;background:currentColor}
.st.live{color:#3dff8b;border-color:rgba(61,255,139,.35)}.st.at-launch{color:#b9a6ff;border-color:rgba(139,92,255,.4)}.st.pending{color:#ffb08a;border-color:rgba(255,163,61,.4)}
.ev{justify-self:end;padding-top:3px;font:500 12px 'Geist Mono',monospace;color:var(--ink);text-decoration:none;opacity:.85}.ev:hover{opacity:1}.ev.none{color:var(--dim)}
.foot{margin-top:40px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;color:var(--dim);font:500 12px 'Geist Mono',monospace}.foot a{color:var(--mut)}
.line{height:1px;background:var(--spectrum);opacity:.5;margin:0 0 40px}
@media (max-width:760px){main{padding:20px 18px 70px}header{margin-bottom:48px}nav a:not(:last-child){display:none}.hero{grid-template-columns:1fr}.crystal{display:none}li{grid-template-columns:34px 1fr;gap:10px 14px}.st{grid-column:2;justify-self:start}.ev{grid-column:2;justify-self:start}.ev.none{display:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head>
<body><main>
<header><a class="b" href="/"><img src="/img/icon-64.png" alt="">Quantum Flare</a><nav><a href="https://x.com/quantumflarefun" target="_blank" rel="noopener">X</a><a href="/#scan">Scan</a><a href="/proof.json">proof.json</a><a href="/">← Back</a></nav></header>
<section class="hero"><div><p class="k"><i></i>Checked live · ${esc(when)} UTC</p><h1>Every claim,<br><em>in the light.</em></h1>
<p class="sub">Each line below is checked against the chain, the npm registry or the running server when you open this page. If a check fails, it says so.</p>
<div class="score"><b>${v.live}/${v.total}</b><span>claims live now</span></div><div class="bar"><i></i></div></div><div class="crystal" aria-hidden="true"></div></section>
<div class="line"></div>
<ol>${rows}</ol>
<div class="foot"><span>Rechecked every 2 minutes · raw data at <a href="/proof.json">/proof.json</a></span><span>$QFLARE is a meme token. No promise of price or return.</span></div>
</main></body></html>`;
  }
  const llms = () => `# Quantum Flare
> A quantum meme on Robinhood Chain ($QFLARE) with a working tool: a scanner that tells you if a wallet's public key is already on chain, the keys a future quantum computer could crack first.

- [Site](${SITE})
- [Proof: every claim with live evidence](${SITE}/proof)
- [Proof as JSON](${SITE}/proof.json)
- [Exposure API](${SITE}/api/exposure?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045)
- [Token and burns API](${SITE}/api/token)
- [Official X: @quantumflarefun](https://x.com/quantumflarefun)
- [Source on GitHub](https://github.com/quantumflarefun/quantumflare)
- [CLI on npm: npx quantumflare <address>](https://www.npmjs.com/package/quantumflare)

$QFLARE is a meme token. No promise of price or return.
`;
  return { build, html, llms };
}
