#!/usr/bin/env node
"use strict";
const { scan, kindOf } = require("../src/scan.js");
const pkg = require("../package.json");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("-")));
const addrs = args.filter((a) => !a.startsWith("-"));
const color = process.stdout.isTTY && !process.env.NO_COLOR && !flags.has("--no-color");
const c = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (s) => c("2", s), bold = (s) => c("1", s);
const SPECTRUM = [35, 34, 36, 32, 33, 31]; // violet, blue, cyan, green, yellow, red
const spectral = (s) => (color ? [...s].map((ch, i) => `\x1b[1;${SPECTRUM[i % SPECTRUM.length]}m${ch}`).join("") + "\x1b[0m" : s);

const HELP = `
  ${spectral("Quantum Flare")} ${dim("v" + pkg.version)}
  Is your wallet already in the light? Checks if an address has revealed its public key on chain.

  ${bold("Usage")}
    npx quantumflare <address> [more addresses]
    npx quantumflare 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
    npx quantumflare bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh

  ${bold("Options")}
    --json        print machine-readable JSON
    --no-color    plain output
    -h, --help    this help
    -v, --version version

  ${bold("Chains")}  Robinhood Chain, Ethereum, Base, Arbitrum (EVM) and Bitcoin.
  ${bold("RPC")}     override with RPC_ROBINHOOD, RPC_ETHEREUM, RPC_BASE, RPC_ARBITRUM, MEMPOOL_API.

  Read-only. Nothing is signed, nothing is stored. Web version: https://quantumflare.fun
`;

function line(ch) {
  if (ch.error) return `    ${ch.name.padEnd(17)} ${dim("no answer")}`;
  if (ch.contract) return `    ${ch.name.padEnd(17)} ${dim("contract, no key")}`;
  if (ch.spent != null) return `    ${ch.name.padEnd(17)} ${ch.exposed ? c("33", ch.spent > 0 ? `spent ${ch.spent}x · key out` : "taproot · key out") : c("36", "key hidden")}`;
  return `    ${ch.name.padEnd(17)} ${ch.exposed ? c("33", `key out · ${ch.nonce.toLocaleString("en-US")} tx`) : c("36", "key hidden")}`;
}

function verdict(r) {
  if (r.kind === "burn") return `${bold("A burn address.")} Nobody holds its key.`;
  if (r.kind === "contract") return `${bold("A contract.")} No private key to crack.`;
  if (r.exposed) return `${spectral("Exposed.")} Its key is in the light.`;
  if (r.chains.every((x) => x.error)) return `${bold("No answer.")} No chain responded, try again.`;
  return `${c("36", bold("Hidden."))} Its key is still in the dark.`;
}

(async () => {
  if (flags.has("-v") || flags.has("--version")) return console.log(pkg.version);
  if (flags.has("-h") || flags.has("--help") || !addrs.length) { console.log(HELP); process.exitCode = addrs.length ? 0 : flags.size ? 0 : 1; return; }
  const bad = addrs.filter((a) => !kindOf(a));
  if (bad.length) { console.error(`Not an EVM or Bitcoin address: ${bad.join(", ")}`); process.exitCode = 2; return; }
  const results = [];
  for (const a of addrs) results.push(await scan(a));
  if (flags.has("--json")) { console.log(JSON.stringify(addrs.length === 1 ? results[0] : results, null, 2)); return; }
  for (const r of results) {
    console.log(`\n  ${dim(r.address)}\n  ${verdict(r)}\n`);
    r.chains.forEach((ch) => console.log(line(ch)));
    if (r.exposed) console.log(`\n  ${dim("Funds here would be among the first a quantum computer could reach.")}\n  ${dim("A fresh address that has never spent keeps its key hidden.")}`);
  }
  console.log(`\n  ${dim("Check before the flare ·")} https://quantumflare.fun\n`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
