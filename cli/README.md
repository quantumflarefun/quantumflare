# quantumflare

Is your wallet already in the light?

Every address that has signed a transaction has put its public key on chain. A large enough quantum computer could work back from that key to the private key. `quantumflare` tells you whether an address has already revealed its key.

```
npx quantumflare 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
```

```
  0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
  Exposed. Its key is in the light.

    Robinhood Chain   key out · 14 tx
    Ethereum          key out · 5,975 tx
    Base              key out · 70 tx
    Arbitrum          key out · 14 tx
```

## What it checks

| Address | Exposed when |
|---|---|
| EVM (`0x…`) on Robinhood Chain, Ethereum, Base, Arbitrum | the address has sent at least one transaction (nonce > 0) |
| Bitcoin | the address has spent an output, or it is a Taproot (`bc1p…`) address |

Contracts have no private key and burn addresses have no owner, so both are reported as such.

## Usage

```
npx quantumflare <address> [more addresses]
npx quantumflare --json <address>
```

Options: `--json`, `--no-color`, `--help`, `--version`.

Use your own endpoints with `RPC_ROBINHOOD`, `RPC_ETHEREUM`, `RPC_BASE`, `RPC_ARBITRUM` and `MEMPOOL_API`.

## In code

```js
const { scan } = require("quantumflare");
const r = await scan("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
console.log(r.exposed, r.chains);
```

## Privacy

Read-only. It sends the address to the public RPC endpoints above and to mempool.space, nothing else. Nothing is signed and nothing is stored. No dependencies.

## Limits

Being exposed is not the same as being at risk today: no known quantum computer can break a real Bitcoin or Ethereum key yet. An address with no outgoing transactions keeps its public key hidden until it spends.

Web version: https://quantumflare.fun · Source: https://github.com/quantumflarefun/quantumflare · MIT
