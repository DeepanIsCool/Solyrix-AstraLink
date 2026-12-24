/** Sign a prepared transaction, send it, and wait until the ledger has a result. */
export interface SubmitDeps {
  signingEnabled: boolean
  /** The signed transaction, or null if the person declined */
  sign(xdr: string): Promise<string | null>
  send(signedXdr: string): Promise<{ status: string; hash: string }>
  get(hash: string): Promise<{ status: string }>
  wait(): Promise<void>
}

/** About 40 seconds at two seconds a try. A testnet ledger closes about every five. */
const TRIES = 20

export async function signAndSend(xdr: string, deps: SubmitDeps): Promise<{ hash: string }> {
  if (!deps.signingEnabled) throw new Error('Signing is switched off.')

  const signed = await deps.sign(xdr)
  if (!signed) throw new Error('The transaction was not signed, so nothing was sent.')

  const sent = await deps.send(signed)
  if (sent.status !== 'PENDING') {
    throw new Error('Testnet did not accept the transaction. Nothing has changed. Try again.')
  }

  for (let i = 0; i < TRIES; i++) {
    await deps.wait()
    const { status } = await deps.get(sent.hash)
    if (status === 'SUCCESS') return { hash: sent.hash }
    if (status === 'FAILED') throw new Error('The transaction failed on the ledger. Nothing has changed.')
  }
  throw new Error(`Testnet has not answered yet. The transaction may still go through: ${sent.hash}`)
}
