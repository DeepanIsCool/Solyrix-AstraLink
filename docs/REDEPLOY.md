# Deploying version 2

The contracts in this repository are version 2. Testnet holds the first version, with other rules and other functions. It has
no upgrade function, so it cannot be changed in place. These steps put version 2 on testnet and switch the site to it.

Not run yet: the Stellar CLI commands below follow its documentation, but nobody has deployed version 2 so far.

## Before you start

- The [Stellar CLI](https://developers.stellar.org/docs/tools/cli) and Rust with the `wasm32v1-none` target.
- Three different testnet accounts in Freighter, one for each governor. The contract refuses the same address twice.
  Governor 1 is the issuer: it receives the whole supply.
- A new testnet account for the relayer. Its key is used by the server, so do not reuse a governor's.
- Fund all four with [Friendbot](https://developers.stellar.org/docs/learn/fundamentals/networks#friendbot).

## 1. Test and build

```bash
cargo test --workspace --locked
stellar contract build
```

## 2. Deploy the identity contract, then the token

Constructor arguments go after `--`. Both contracts are set up inside the deploy transaction.

```bash
stellar contract deploy --network testnet --source <your key name> \
  --wasm target/wasm32v1-none/release/identity_sbt.wasm \
  -- --admin <relayer address>

stellar contract deploy --network testnet --source <your key name> \
  --wasm target/wasm32v1-none/release/astralink_rwa_token.wasm \
  -- --governors '["<governor 1>", "<governor 2>", "<governor 3>"]' \
     --name "Astralink RWA Token" --symbol MTT --decimals 6 \
     --asset_type REAL_ESTATE --initial_supply 1000000000000
```

Keep the decimals at 6. The daily limit in the contract and `DECIMALS` in the site both assume it.

## 3. Point the site at them

In `frontend/lib/deployment.ts`:

1. Set `TOKEN_CONTRACT_ID` and `IDENTITY_CONTRACT_ID`.
2. Set `CONTRACT_VERSION` to `2`. This switches on signing and the relayer.
3. Update `RECORDED` with the date and the new governors. The site shows it when testnet does not answer.

Also replace the IDs in the README. Then put the relayer's secret key in `frontend/.env.local` as `RELAYER_SECRET_KEY`, and
run the site locally:

```bash
cd frontend
npm ci --legacy-peer-deps
npm test
npm run dev
```

## 4. Link the two contracts

On `/dashboard/governors`:

1. As governor 1, propose "Choose the identity contract". The form fills in its address.
2. Switch Freighter to governor 2, connect again, and approve. The action runs with that signature.

From now on both sides of a transfer need an identity token. That includes the issuer.

## 5. Try one proof from start to end

On `/dashboard/identity`, with a wallet connected, load a test Aadhaar QR code from the
[Anon Aadhaar documentation](https://documentation.anon-aadhaar.pse.dev/). The first proof downloads a large proving key
and uses a lot of memory, so use a desktop browser.

- The person's number comes from the photo in the QR code. If two test codes share a photo, they count as one person, and
  the second wallet is refused with error 5001.
- To record a wallet without a proof, for the issuer for example, call the contract with the relayer's key. The nullifier
  is any 64 hexadecimal digits that are not in use:

  ```bash
  stellar contract invoke --network testnet --source <relayer key name> --id <identity contract> \
    -- verify_user --user <wallet> --nullifier <64 hex digits>
  ```

## 6. Add records and make a transfer

1. For each buyer, propose and approve "Write a compliance record". The issuer already has one.
2. On `/dashboard/transfer`, ask the contract first, then sign and send.

## 7. Publish

1. In Vercel, set `RELAYER_SECRET_KEY` for production. The older `NEXT_PUBLIC_IDENTITY_CONTRACT_ID` and
   `NEXT_PUBLIC_STELLAR_RPC_URL` are no longer read and can go.
2. Merge. Vercel deploys `main`.
3. In the README and on the home page (`components/walkthrough/Rules.tsx`), remove the sentence that a full proof has not
   been run, once step 5 has worked.
