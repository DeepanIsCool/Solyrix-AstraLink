/** One sentence for every error the two contracts can return */
const SENTENCES: Record<number, string> = {
  1001: 'The governors have halted every transfer.',
  1002: 'The governors have frozen one of these accounts.',
  1003: 'The governors have not written a compliance record for one of these accounts.',
  1004: 'The buyer’s record does not say accredited, institutional or qualified.',
  1005: 'The sender has not held the tokens long enough.',
  1006: 'The buyer would hold more than 10% of all tokens.',
  1007: 'The sender would pass 100,000 tokens sent in one day.',
  1008: 'The buyer’s jurisdiction is not on the list, which is US, SG and EU.',
  1009: 'An accreditation on one of the records has expired.',
  1011: 'One of the accounts has no token in the identity contract.',
  2002: 'Only the three governors can do this.',
  2004: 'The proposal has expired, so no more approvals count.',
  2005: 'There is no proposal with this number.',
  2006: 'The proposal has already run. It cannot run twice.',
  2007: 'This governor has already approved. The same governor cannot count twice.',
  2008: 'There must be exactly three governors.',
  2009: 'The three governors must be different addresses.',
  3001: 'The sender does not have that many tokens.',
  3002: 'The amount must be more than zero.',
  3004: 'The allowance is smaller than the amount.',
  3008: 'The allowance would already have expired.',
  3009: 'The governors have not chosen a yield token yet.',
  3010: 'The yield token cannot change after the first deposit.',
  4003: 'A token can have at most 18 decimals.',
  4004: 'The supply must be more than zero.',
  5001: 'This person already has a wallet recorded, and one person gets one wallet.',
  5002: 'This wallet is already recorded for another person.',
  5003: 'This wallet was revoked, which is permanent.',
  5004: 'This wallet has no identity token to revoke.',
}

export function explain(code: number): string | null {
  return SENTENCES[code] ?? null
}

/** The code inside a host error such as "HostError: Error(Contract, #1008)" */
export function contractErrorCode(message: string): number | null {
  const match = /Error\(Contract, #(\d+)\)/.exec(message)
  return match ? Number(match[1]) : null
}
