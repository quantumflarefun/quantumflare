# Quantum Flare

[![test](https://github.com/quantumflarefun/quantumflare/actions/workflows/test.yml/badge.svg)](https://github.com/quantumflarefun/quantumflare/actions/workflows/test.yml) [![npm](https://img.shields.io/npm/v/quantumflare)](https://www.npmjs.com/package/quantumflare) [![license](https://img.shields.io/badge/license-MIT-black)](LICENSE)

**Is your wallet in the light?** Quantum Flare checks whether an address has already revealed its public key on chain, the key a future quantum computer would need.

- Site: https://quantumflare.fun
- CLI: `npx quantumflare <address>` ([npm](https://www.npmjs.com/package/quantumflare))
- X: [@quantumflarefun](https://x.com/quantumflarefun)

About 6.9 million BTC sit at addresses whose public keys are already public (Project Eleven estimate). Quantum Flare is a meme on Robinhood Chain about that risk, with a scanner that works today.

## Status

Every line can be checked right now. The same checks run live on [quantumflare.fun/proof](https://quantumflare.fun/proof) ([JSON](https://quantumflare.fun/proof.json)).

| What | Status | Check it |
|---|---|---|
| Exposure scanner: Robinhood Chain, Ethereum, Base, Arbitrum, Bitcoin, ENS names | Live | [`/api/exposure?address=vitalik.eth`](https://quantumflare.fun/api/exposure?address=vitalik.eth) |
| CLI on npm, zero dependencies | Live | `npx quantumflare <address>` · [npm](https://www.npmjs.com/package/quantumflare) |
| Live server runs this repository | Live | [`/api/health`](https://quantumflare.fun/api/health) shows the deployed commit |
| Tests (CLI + server, no network) | Live | [Actions](https://github.com/quantumflarefun/quantumflare/actions) |
| Scanned addresses are not stored | Live | [`web/server.mjs`](web/server.mjs): in-memory 5-minute cache, only a count on disk |
| Owner panel never holds a key | Live | [`web/owner/`](web/owner): unsigned transactions only, signed in the owner's own wallet |
| $QFLARE contract address | At launch | posted only on the site, then shown on /proof |
| Flare burns (creator fees buy back and burn) | At launch | each burn is checked on chain before it is listed on /proof |

## What is here

| Folder | What |
|---|---|
| `cli/` | The `quantumflare` npm package: zero-dependency scanner for Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin |
| `web/` | The site: `server.mjs` (static files, `/api/exposure`, `/api/stats`, `/proof`, `/llms.txt`), `public/` (WebGL refraction scene, page), `owner/` (token panel) |

## Run the site

```
cd web
npm ci
node server.mjs        # http://localhost:5660
```

Environment: `PORT`, `HOST`, `DATA_DIR`, `RPC_ROBINHOOD`, `RPC_ETHEREUM`, `RPC_BASE`, `RPC_ARBITRUM`, `QFLARE_OWNER_WALLETS`.

## How the scan decides

- **EVM:** an address with nonce > 0 has signed a transaction, so its public key is recoverable from chain data. Contracts (code present, not an EIP-7702 delegation) have no private key.
- **Bitcoin:** an address that has spent an output has shown its public key in the spending input. Taproot (`bc1p`) outputs carry the key directly.

The scanner is read-only. The site caches each answer for five minutes in memory and counts scans, not addresses.

## $QFLARE

A meme token on Robinhood Chain (launches on Pons). No promise of price or return. Creator fees go to buyback burns, each listed with its transaction on https://quantumflare.fun/proof. The contract address is posted only on the site.

## Tests

```
cd cli && npm test               # scanner logic against a fake node
cd web && npm ci && npm test    # server, API, panel sign-in, headers (no network)
```

MIT licensed.
