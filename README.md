# AstraLink

A token for a real-world asset that checks who is sending and who is receiving before it moves. A prototype on Stellar testnet: two Soroban contracts in Rust, and a Next.js site where anyone can try the rules on sample identities without a wallet.

Live: https://astralink.deepansadhukhan.com

[![CI](https://github.com/DeepanIsCool/Solyrix-AstraLink/actions/workflows/ci.yml/badge.svg)](https://github.com/DeepanIsCool/Solyrix-AstraLink/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-MIT-purple)](LICENSE)

![A sample transfer slip, returned at check 7 of 11](frontend/public/og.png)

## What is deployed, and what is here

The contracts in this repository are version 2. Testnet still holds the first version:

| Contract | Contract ID | Deploy transaction |
|----------|-------------|--------------------|
| RWA token | [`CBEHEOVOYODO7D62TFMNMI6EVK6NOLH7MLLUHNKWRGDZATP356YSHQL3`](https://stellar.expert/explorer/testnet/contract/CBEHEOVOYODO7D62TFMNMI6EVK6NOLH7MLLUHNKWRGDZATP356YSHQL3) | `6480c219464198a120f6b979c607cf89861291a473fa90e2a543d473a560c6a0` |
| Identity SBT | [`CD5ZWBKB4H3HV63Z5TVDOMRNBIQNCUWONHXP5AEDUN52MAPXEIRJNJYH`](https://stellar.expert/explorer/testnet/contract/CD5ZWBKB4H3HV63Z5TVDOMRNBIQNCUWONHXP5AEDUN52MAPXEIRJNJYH) | `5c76936c34d565e175144980e9362c4b14270226034b11fb95f5fb7286fbd740` |

| Rule | First version, on testnet | Version 2, in this repository |
|------|---------------------------|-------------------------------|
| Two of three governors | One governor could act alone. A second approval only marked the proposal as done | The second approval runs the action. There is no other way to run it |
| Governors | The same address could fill all three places, and does on testnet | Three different addresses, or the deployment fails |
| Identity proof | The relayer could not check a proof, and nothing tied a proof to a wallet | A proof names one wallet, and one person gets one wallet |
| Allowances | A negative amount moved tokens out of an account that had not signed | Amounts are above zero, and an allowance ends at the ledger it was given |
| Yield | Could be claimed twice by moving tokens after a deposit | Belongs to whoever held the tokens at the deposit |
| Setting up | Anyone could call `initialize` first on a new deployment | A constructor runs inside the deploy transaction |

Until version 2 is deployed, the site only reads from testnet: it signs nothing, and the relayer answers 503. The steps are in [docs/REDEPLOY.md](docs/REDEPLOY.md).

Stellar testnet is reset from time to time, which removes deployed contracts.

## The checks on a transfer

`transfer` and `transfer_from` run these in order and stop at the first that fails.

| | Check | Error |
|-|-------|-------|
| 1 | Trading is open | 1001 |
| 2 | Neither account is frozen | 1002 |
| 3 | Both have a compliance record | 1003 |
| 4 | Both hold a token in the identity contract, or a flag on their record if no contract is set | 1011 |
| 5 | No accreditation has expired | 1009 |
| 6 | The buyer is accredited | 1004 |
| 7 | The buyer's jurisdiction is on the list: US, SG, EU | 1008 |
| 8 | The sender has held long enough (set to 0 in this build) | 1005 |
| 9 | The buyer stays within 10% of all tokens | 1006 |
| 10 | The sender stays within 100,000 tokens a day | 1007 |
| 11 | The sender has the tokens | 3001 |

The home page lets a visitor try 96 combinations of buyer, amount, earlier transfers and trading halt. `cargo test` runs all of them through both contracts and compares the answers with `frontend/lib/walkthrough/cases.json`. The page only looks answers up in that file, so it cannot disagree with the contract.

## How a wallet gets an identity token

```mermaid
sequenceDiagram
    participant Person
    participant Page as Identity page
    participant Relayer as Relayer (Next.js route)
    participant SBT as Identity contract

    Person->>Page: Connect a wallet, load a test QR code
    Page->>Page: Make an Anon Aadhaar proof over the wallet's key
    Page->>Relayer: Proof and wallet address
    Relayer->>Relayer: Is the proof for this wallet and this app?
    Relayer->>Relayer: Does the proof verify against the test key?
    Relayer->>SBT: verify_user(wallet, nullifier)
    SBT->>SBT: Is this person or this wallet already recorded, or revoked?
    SBT-->>Page: Recorded, or refused with a reason
```

The nullifier is a number derived from the person's document. It is the same in every proof they make for this app, and does not say who they are.

## How the governors act

```mermaid
stateDiagram-v2
    [*] --> Pending: A governor proposes (first approval)
    Pending --> Executed: A second governor approves, and the action runs in the same call
    Pending --> Pending: The action fails, and everything is rolled back
    Pending --> Expired: The last ledger has passed
    Executed --> [*]
    Expired --> [*]
```

A proposal can create or destroy tokens, freeze an account, write a compliance record, choose the identity contract or the yield token, and halt or reopen trading. Paying in yield needs only one governor, because it spends that governor's own tokens.

## Limits

- Not audited.
- Anon Aadhaar runs in test mode, where test identities are free to make. One wallet per person is only as good as that.
- A full proof, from QR code to identity token, has not been run since the relayer was rewritten. Its decisions are tested with made-up proofs, and the real verifier has only been seen to refuse.
- The identity contract trusts the relayer. It cannot check a proof itself, so whoever holds the relayer's key can record any wallet.
- The person's number comes from the photo in the Aadhaar document. A new photo counts as a new person.
- A lost wallet cannot be replaced, a revocation cannot be undone, and the three governors cannot be changed.
- The holding period would count from the first purchase only.
- The 10% limit applies to the issuer too, so tokens cannot be sent back to it.
- Creating tokens does not run the transfer checks.
- Freezing an account stops transfers. The holder can still claim yield.
- Accreditation and jurisdiction are labels the governors write. Comparing labels is not legal compliance.

## What is where

| Path | What it holds |
|------|---------------|
| `contracts/rwa-token/src/lib.rs` | The token's functions, modelled on SEP-41. Holders cannot burn, and there is no `burn_from` |
| `contracts/rwa-token/src/compliance.rs` | Checks 1 to 10 |
| `contracts/rwa-token/src/governance.rs`, `actions.rs` | Proposals, approvals, and what an approved proposal does |
| `contracts/rwa-token/src/yields.rs` | Yield deposits and claims |
| `contracts/rwa-token/src/walkthrough.rs` | Records the walk-through's answers (test only) |
| `contracts/identity-sbt/src/lib.rs` | One person, one wallet, for good |
| `frontend/lib/deployment.ts` | Contract IDs, and the switch between the two versions |
| `frontend/lib/identity/` | Tying a proof to a wallet, the relayer's decisions, the verifying key |
| `frontend/app/api/verify-aadhaar/route.ts` | The relayer's network and key |

## Run it

The site needs Node.js 24, as in CI, and no settings:

```bash
git clone https://github.com/DeepanIsCool/Solyrix-AstraLink.git
cd Solyrix-AstraLink/frontend
npm ci --legacy-peer-deps
npm run dev         # http://localhost:3000
npm test
npm run typecheck
```

The contracts need Rust 1.91 or later:

```bash
cargo test --workspace --locked
```

If you change a rule on purpose, the recorded answers have to follow:

```bash
UPDATE_CASES=1 cargo test -p astralink-rwa-token walkthrough
```

To deploy your own copy, see [docs/REDEPLOY.md](docs/REDEPLOY.md).

## License

MIT, see [LICENSE](LICENSE).
