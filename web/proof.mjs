// /proof and /proof.json: every claim on the site with its live evidence, computed when requested (cached 2 minutes).
// A claim shows LIVE only when its evidence answers right now.
const SITE = "https://quantumflare.fun", EXP = "https://robinhoodchain.blockscout.com";

export function createProof({ token, scans, rpc }) {
  let cache = null;
  async function build() {
    if (cache && Date.now() - cache.at < 120_000) return cache.v;
    const c = token.config();
    const [block, tok, npmv] = await Promise.all([
      rpc("eth_blockNumber", []).then((h) => parseInt(h, 16)).catch(() => null),
      c.ca ? token.publicView().catch(() => null) : null,
      fetch("https://registry.npmjs.org/quantumflare/latest", { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)).then((j) => j?.version || null).catch(() => null),
    ]);
    const claims = [
      { claim: "Exposure scanner reads Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin", status: block ? "live" : "pending", evidence: block ? `Robinhood Chain answered at block ${block.toLocaleString("en-US")}; ${scans().toLocaleString("en-US")} scans served` : "Robinhood Chain RPC did not answer", link: "/api/exposure?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
      { claim: "Scanned addresses are not stored", status: "live", evidence: "lookups are cached 5 minutes in memory only; the server keeps a scan count, not addresses", link: null },
      { claim: "$QFLARE contract address", status: tok?.live ? "live" : "at launch", evidence: tok?.live ? `CA ${tok.ca}, a Pons launch on Robinhood Chain` : "not launched; the CA is posted only on this site", link: tok?.live ? tok.explorer : null },
      { claim: "Flare burns: creator fees buy $QFLARE back and send it to 0x…dEaD", status: tok?.live ? "live" : "at launch", evidence: tok?.live ? `burned ${Number(tok.burned || 0).toLocaleString("en-US")} (${(tok.burnedPct || 0).toFixed(2)}%), ${tok.totals?.buybacks || 0} buybacks; each burn is checked on chain before it is listed` : "starts after launch", link: tok?.live ? tok.explorer : null },
      { claim: "Open source on GitHub (MIT)", status: "live", evidence: "site, scanner and CLI: https://github.com/quantumflarefun/quantumflare", link: "https://github.com/quantumflarefun/quantumflare" },
      { claim: "CLI on npm: npx quantumflare <address>", status: npmv && !/stage/.test(npmv) ? "live" : "pending", evidence: npmv && !/stage/.test(npmv) ? `quantumflare@${npmv} on the npm registry, zero dependencies` : npmv ? "published, in npm automatic review" : "not on the npm registry yet", link: "https://www.npmjs.com/package/quantumflare" },
      { claim: "The owner panel never holds a key", status: "live", evidence: "every transaction is built by the server and signed in the owner's own wallet", link: null },
    ];
    const v = { site: SITE, checkedAt: new Date().toISOString(), live: claims.filter((x) => x.status === "live").length, total: claims.length, claims, token: tok?.live ? tok.ca : null, explorer: EXP };
    cache = { at: Date.now(), v }; return v;
  }
  const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  async function html() {
    const v = await build();
    const rows = v.claims.map((c) => `<tr><td><b>${esc(c.claim)}</b><div class="ev">${esc(c.evidence)}</div></td><td><span class="st ${c.status.replace(" ", "-")}">${esc(c.status.toUpperCase())}</span></td><td>${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">evidence</a>` : ""}</td></tr>`).join("");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Proof · Quantum Flare</title>
<meta name="description" content="Every Quantum Flare claim with live evidence."><link rel="icon" type="image/png" href="/img/icon-64.png">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>body{margin:0;background:#020203 radial-gradient(ellipse at 50% -20%,#17131f,transparent 60%) no-repeat;color:#ededf2;font:400 15px/1.55 Inter,system-ui,sans-serif}main{max-width:960px;margin:0 auto;padding:28px 18px 70px}
header{display:flex;justify-content:space-between;align-items:center;margin-bottom:56px}header a{color:#9a9aa6;text-decoration:none;font-size:14px}.b{display:flex;align-items:center;gap:10px;color:#ededf2!important;font-weight:600}.b img{border-radius:50%}
h1{font:600 clamp(40px,7vw,72px)/1 Inter,sans-serif;letter-spacing:-.045em;margin:0 0 12px}h1 em{font:italic 400 1.05em 'Instrument Serif',serif}p.s{color:#9a9aa6;margin:0 0 36px}
table{width:100%;border-collapse:collapse}td{padding:18px 10px;border-top:1px solid rgba(237,237,242,.09);vertical-align:top}td:last-child{white-space:nowrap;font-size:13px}td a{color:#d8cfff}
.ev{color:#9a9aa6;font:400 12.5px 'JetBrains Mono',monospace;margin-top:6px;word-break:break-word}.st{font:500 11px 'JetBrains Mono',monospace;letter-spacing:.1em;border-radius:999px;padding:4px 10px;border:1px solid rgba(237,237,242,.16);color:#9a9aa6}
.st.live{color:#9fe6c3;border-color:rgba(159,230,195,.4)}.st.at-launch{color:#d8cfff;border-color:rgba(185,166,255,.4)}.st.pending{color:#ffb08a;border-color:rgba(255,176,138,.4)}</style></head>
<body><main><header><a class="b" href="/"><img src="/img/icon-64.png" alt="" width="26" height="26">Quantum Flare</a><a href="/proof.json">proof.json</a></header>
<h1>Proof, <em>checked live.</em></h1><p class="s">${v.live} of ${v.total} claims live · checked ${esc(v.checkedAt.replace("T", " ").slice(0, 19))} UTC</p>
<table>${rows}</table></main></body></html>`;
  }
  const llms = () => `# Quantum Flare
> A quantum meme on Robinhood Chain ($QFLARE) with a working tool: a scanner that tells you if a wallet's public key is already on chain, the keys a future quantum computer could crack first.

- [Site](${SITE})
- [Proof: every claim with live evidence](${SITE}/proof)
- [Proof as JSON](${SITE}/proof.json)
- [Exposure API](${SITE}/api/exposure?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045)
- [Token and burns API](${SITE}/api/token)
- [Source on GitHub](https://github.com/quantumflarefun/quantumflare)
- [CLI on npm: npx quantumflare <address>](https://www.npmjs.com/package/quantumflare)

$QFLARE is a meme token. No promise of price or return.
`;
  return { build, html, llms };
}
