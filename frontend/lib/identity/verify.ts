import { ArtifactsOrigin, init, testPublicKeyHash, verify } from '@anon-aadhaar/core'
import type { Proof } from './relay.ts'
import vkey from './vkey.json' with { type: 'json' }

/**
 * Check a proof against the Anon Aadhaar test key.
 *
 * `vkey.json` is the verifying key of Anon Aadhaar v2.0.0, kept in this repository so
 * that nobody who can change a file on another server decides which proofs pass. The
 * library fetches its key from a URL, so it gets one that holds the file itself.
 */
export async function verifyTestProof(proof: Proof): Promise<boolean> {
  if (proof.pubkeyHash !== testPublicKeyHash) return false
  await init({
    vkeyURL: `data:application/json,${encodeURIComponent(JSON.stringify(vkey))}`,
    wasmURL: '',
    zkeyURL: '',
    artifactsOrigin: ArtifactsOrigin.server,
  })
  try {
    return await verify({ proof } as unknown as Parameters<typeof verify>[0], true)
  } catch {
    return false // points that are not on the curve, for example
  }
}
