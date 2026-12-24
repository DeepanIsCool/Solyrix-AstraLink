//! Custom data types for RWA token compliance and governance

use soroban_sdk::{contractclient, contracttype, Address, Env, Vec};

// ============ IDENTITY INTERFACE (CROSS-CONTRACT) ============

/// The one function the token needs from an identity contract.
/// `contracts/identity-sbt` implements it.
#[contractclient(name = "IdentityClient")]
pub trait IdentityTrait {
    /// Does this wallet hold an identity token that has not been revoked?
    fn has_sbt(env: Env, user: Address) -> bool;
}

// ============ JURISDICTION & INVESTOR STATUS ============

/// Labels a governor can put on a record. The contract compares labels; it does
/// not know any country's law.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Jurisdiction {
    US,
    SG,
    EU,
    UAE,
}

/// Investor classification for compliance checks
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum InvestorStatus {
    Unverified,
    KYCPending,
    Accredited,
    Institutional,
    Qualified,
    Restricted,
}

// ============ COMPLIANCE RECORDS ============

/// What the governors have recorded about an address
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ComplianceRecord {
    /// Read only when no identity contract is set.
    pub kyc_verified: bool,
    pub investor_status: InvestorStatus,
    pub jurisdictions: Vec<Jurisdiction>,
    /// Unix timestamp. 0 means no expiry.
    pub accreditation_expiry: u64,
}

/// Transfer rules that apply to every holder
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TransferRestrictions {
    /// Seconds. 0 in this build, so the check always passes.
    pub min_holding_period: u64,
    /// Basis points: 1000 is 10%.
    pub max_ownership_percent: i128,
    pub allowed_jurisdictions: Vec<Jurisdiction>,
    pub require_accreditation: bool,
    /// Tokens (with 6 decimals) one address may send per UTC day.
    pub daily_transfer_limit: i128,
    pub identity_contract: Option<Address>,
}

// ============ GOVERNANCE STRUCTURES ============

/// Three governors, two approvals
#[contracttype]
#[derive(Clone, Debug)]
pub struct Governors {
    pub addresses: Vec<Address>,
    pub required_sigs: u32,
}

/// Everything that needs two governors. The contract has no other way to do these.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum GovAction {
    /// Create tokens for an address
    Mint(Address, i128),
    /// Destroy tokens held by an address
    Burn(Address, i128),
    /// Freeze (true) or unfreeze (false) an address
    SetFrozen(Address, bool),
    /// Write the compliance record of an address
    SetRecord(Address, ComplianceRecord),
    /// Point the token at an identity contract
    SetIdentityContract(Address),
    /// Halt (true) or reopen (false) every transfer
    SetTradingHalted(bool),
    /// Choose the token yield is paid in. Fixed after the first deposit.
    SetYieldToken(Address),
}

/// A proposed action and who has approved it
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Proposal {
    pub id: u32,
    pub proposer: Address,
    pub action: GovAction,
    pub approvals: Vec<Address>,
    /// Last ledger on which a second approval counts
    pub expiry: u64,
    pub executed: bool,
}
