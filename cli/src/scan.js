// Quantum Flare exposure check. Reads public chain data only: nothing is signed, nothing is sent anywhere else.
"use strict";

const EVM = [
  { name: "Robinhood Chain", env: "RPC_ROBINHOOD", rpc: "https://rpc.mainnet.chain.robinhood.com" },
  { name: "Ethereum", env: "RPC_ETHEREUM", rpc: "https://ethereum-rpc.publicnode.com" },
  { name: "Base", env: "RPC_BASE", rpc: "https://mainnet.base.org" },
  { name: "Arbitrum", env: "RPC_ARBITRUM", rpc: "https://arb1.arbitrum.io/rpc" },
];
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;
const BTC_RE = /^(bc1[02-9ac-hj-np-z]{39,59}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/i;
const BURN_RE = /^0x(0{40}|0{36}dead)$/i;

function kindOf(addr) {
  if (EVM_RE.test(addr)) return "evm";
  if (BTC_RE.test(addr)) return "btc";
  return null;
}

async function rpc(url, method, params, timeout) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeout),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

// Returns { address, kind, chains: [...], exposed }.
// EVM: an address that has sent a transaction (nonce > 0) has revealed its public key.
// Bitcoin: an address that has spent an output, or any Taproot (bc1p) address, shows its key.
async function scan(addr, opts = {}) {
  const env = opts.env || process.env, timeout = opts.timeout || 10000;
  const kind = kindOf(addr);
  if (!kind) throw new Error("Not an EVM or Bitcoin address");
  if (kind === "evm") {
    const chains = await Promise.all(EVM.map(async (c) => {
      const url = env[c.env] || c.rpc;
      try {
        const [nc, code] = await Promise.all([
          rpc(url, "eth_getTransactionCount", [addr, "latest"], timeout),
          rpc(url, "eth_getCode", [addr, "latest"], timeout),
        ]);
        const n = parseInt(nc, 16);
        const delegated = /^0xef0100/i.test(code || ""); // EIP-7702 delegation: still a key-held account
        const contract = !!code && code !== "0x" && !delegated;
        return { name: c.name, nonce: contract ? 0 : n, contract, exposed: !contract && n > 0 };
      } catch {
        return { name: c.name, error: true };
      }
    }));
    const burn = BURN_RE.test(addr), contract = chains.some((c) => c.contract);
    return { address: addr, kind: burn ? "burn" : contract ? "contract" : "evm", chains, exposed: !burn && !contract && chains.some((c) => c.exposed) };
  }
  let row;
  try {
    const base = env.MEMPOOL_API || "https://mempool.space/api";
    const r = await fetch(base + "/address/" + encodeURIComponent(addr), { signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw new Error("http " + r.status);
    const j = await r.json();
    const spent = (j.chain_stats?.spent_txo_count || 0) + (j.mempool_stats?.spent_txo_count || 0);
    row = { name: "Bitcoin", spent, exposed: spent > 0 || /^bc1p/i.test(addr) };
  } catch {
    row = { name: "Bitcoin", error: true };
  }
  return { address: addr, kind: "btc", chains: [row], exposed: !!row.exposed };
}

module.exports = { scan, kindOf, EVM };
