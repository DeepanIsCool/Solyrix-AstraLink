/**
 * What is deployed on testnet, and which version of the contracts it is.
 *
 * The contracts in this repository are version 2. The ones on testnet are the first
 * version, with other rules and other functions. While that is so, this site only
 * reads from them: nothing is signed, and the relayer answers 503.
 *
 * After deploying version 2 (docs/REDEPLOY.md), put the new IDs here and set
 * CONTRACT_VERSION to 2. That is the only switch.
 */
export const CONTRACT_VERSION: 1 | 2 = 1

export const TOKEN_CONTRACT_ID = 'CBEHEOVOYODO7D62TFMNMI6EVK6NOLH7MLLUHNKWRGDZATP356YSHQL3'
export const IDENTITY_CONTRACT_ID = 'CD5ZWBKB4H3HV63Z5TVDOMRNBIQNCUWONHXP5AEDUN52MAPXEIRJNJYH'

export const NETWORK_PASSPHRASE = 'Test SDF Network ; September 2015'
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const EXPLORER = 'https://stellar.expert/explorer/testnet'
export const REPOSITORY = 'https://github.com/DeepanIsCool/Solyrix-AstraLink'

/** Decimals of the token, set when it was deployed */
export const DECIMALS = 6

export const signingEnabled = (CONTRACT_VERSION as number) >= 2

export interface TestnetState {
  name: string
  symbol: string
  supply: string
  governors: string[]
  proposals: number
  identityContract: string | null
}

/** Read from testnet on the date below. Shown when testnet does not answer. */
export const RECORDED: { date: string; state: TestnetState } = {
  date: '24 December 2026',
  state: {
    name: 'Astralink RWA Token',
    symbol: 'MTT',
    supply: '1,000,000',
    governors: Array(3).fill('GBJO4WXY566TGGZJ7FSFQ4JGOGPHX62EX66HUY244FR232E6W7SYATK2'),
    proposals: 0,
    identityContract: null,
  },
}
