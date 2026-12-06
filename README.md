# Quantum Flare

**Is your wallet in the light?** Quantum Flare checks whether an address has already revealed its public key on chain, the key a future quantum computer would need.

- Site: https://quantumflare.fun
- CLI: `npx quantumflare <address>` ([npm](https://www.npmjs.com/package/quantumflare))

About 6.9 million BTC sit at addresses whose public keys are already public (Project Eleven estimate). Quantum Flare is a meme on Robinhood Chain about that risk, with a scanner that works today.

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
cd cli && npm test
```

MIT licensed.
