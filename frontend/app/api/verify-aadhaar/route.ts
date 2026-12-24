import * as StellarSDK from '@stellar/stellar-sdk'
import { NextRequest, NextResponse } from 'next/server'
import { CONTRACT_VERSION, IDENTITY_CONTRACT_ID, NETWORK_PASSPHRASE, RPC_URL } from '@/lib/deployment'
import { contractErrorCode } from '@/lib/errors'
import { relay, type Issued } from '@/lib/identity/relay'
import { verifyTestProof } from '@/lib/identity/verify'
import { signAndSend } from '@/lib/submit'

const { Api, Server, assembleTransaction } = StellarSDK.rpc

/** Record the wallet in the identity contract, signed and paid for by the relayer */
async function issue(wallet: string, nullifier: Uint8Array): Promise<Issued> {
  try {
    const secret = process.env.RELAYER_SECRET_KEY
    if (!secret) throw new Error('RELAYER_SECRET_KEY is not set')
    const relayer = StellarSDK.Keypair.fromSecret(secret)
    const server = new Server(RPC_URL)

    const tx = new StellarSDK.TransactionBuilder(await server.getAccount(relayer.publicKey()), {
      fee: StellarSDK.BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(
        new StellarSDK.Contract(IDENTITY_CONTRACT_ID).call(
          'verify_user',
          new StellarSDK.Address(wallet).toScVal(),
          StellarSDK.xdr.ScVal.scvBytes(Buffer.from(nullifier))
        )
      )
      .setTimeout(30)
      .build()

    // The simulation runs the contract, so a refusal costs the relayer nothing
    const simulated = await server.simulateTransaction(tx)
    if (Api.isSimulationError(simulated)) {
      const code = contractErrorCode(simulated.error)
      if (code === null) throw new Error(simulated.error)
      return { ok: false, code }
    }

    const { hash } = await signAndSend(assembleTransaction(tx, simulated).build().toXDR(), {
      signingEnabled: true,
      sign: async (xdr) => {
        const ready = StellarSDK.TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE)
        ready.sign(relayer)
        return ready.toXDR()
      },
      send: (xdr) => server.sendTransaction(StellarSDK.TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE)),
      get: (hash) => server.getTransaction(hash),
      wait: () => new Promise((resolve) => setTimeout(resolve, 2000)),
    })
    return { ok: true, hash }
  } catch (error) {
    console.error('The relayer could not record a proof:', error)
    throw error
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const answer = await relay(body, { contractVersion: CONTRACT_VERSION, verifyProof: verifyTestProof, issue })
  return NextResponse.json(answer.body, { status: answer.status })
}
