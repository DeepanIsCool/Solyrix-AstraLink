import { REPOSITORY } from '@/lib/deployment'

const TOKEN = 'contracts/rwa-token/src'
const RULES = [
  ['A transfer runs eleven checks, always in the same order', `${TOKEN}/compliance.rs`, 'checks_run_in_the_order_the_page_shows'],
  ['A fraction over 10% counts as over', `${TOKEN}/compliance.rs`, 'ownership_limit_does_not_round_down'],
  ['One governor alone changes nothing', `${TOKEN}/governance.rs`, 'one_governor_changes_nothing_alone'],
  ['An action that fails leaves its proposal open', `${TOKEN}/governance.rs`, 'failed_action_leaves_proposal_pending'],
  ['Amounts are more than zero, also through an allowance', `${TOKEN}/lib.rs`, 'transfer_from_rejects_zero_and_negative'],
  ['Yield belongs to whoever held the tokens at the deposit', `${TOKEN}/yields.rs`, 'yield_is_not_claimable_twice_after_transfer'],
  ['One person has one wallet', 'contracts/identity-sbt/src/lib.rs', 'one_nullifier_one_wallet'],
  ['A revoked wallet cannot come back', 'contracts/identity-sbt/src/lib.rs', 'revoked_wallet_cannot_reissue_itself'],
  ['A proof only works for the wallet it names', 'frontend/lib/identity/binding.ts', 'a proof made for another wallet is refused'],
] as const

const LIMITS = [
  'Anon Aadhaar runs in test mode, where test identities are free to make. One wallet per person is only as good as that.',
  'The identity contract trusts the relayer. It cannot check a proof itself, so whoever holds the relayer’s key can record any wallet.',
  'The person’s number comes from the photo in the Aadhaar document. A new photo counts as a new person.',
  'A lost wallet cannot be replaced, and a revocation cannot be undone.',
  'The three governors cannot be changed after the token is deployed.',
  'The holding period is set to 0, and would count from the first purchase only.',
  'The 10% limit applies to the issuer too, so tokens cannot be sent back to it.',
  'Freezing an account stops transfers. The holder can still claim yield.',
  'New tokens go to any address two governors agree on. Creating them does not run the transfer checks.',
  'Accreditation and jurisdiction are labels the governors write. Comparing labels is not legal compliance anywhere.',
  'A full proof, from QR code to identity token, has not been run since the relayer was rewritten.',
]

export function Rules() {
  return (
    <div className="grid items-start gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <h3 className="text-title">Each rule, its source and its test</h3>
        <ul className="mt-4 border-t border-control">
          {RULES.map(([rule, file, check]) => (
            <li key={check} className="border-b border-line py-3">
              <p>{rule}</p>
              <p className="mt-0.5 text-small text-quiet [overflow-wrap:anywhere]">
                <a className="link" href={`${REPOSITORY}/blob/main/${file}`}>
                  {file.replace('contracts/', '')}
                </a>
                , tested by <span className="text-ink">{check}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-title">What it does not do</h3>
        <ul className="mt-4 list-disc space-y-2.5 pl-5 marker:text-control">
          {LIMITS.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
