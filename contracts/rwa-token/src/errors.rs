//! Error codes for RWA token operations

use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RWAError {
    // ============ COMPLIANCE (1000-1099) ============
    TradingSuspended = 1001,       // Every transfer is halted
    AccountFrozen = 1002,          // Sender or recipient is frozen
    KYCRequired = 1003,            // No compliance record for this address
    AccreditationRequired = 1004,  // Recipient is not an accredited investor
    HoldingPeriodNotMet = 1005,    // Sender has not held long enough
    OwnershipLimitExceeded = 1006, // Recipient would hold more than the limit
    DailyLimitExceeded = 1007,     // Sender is over the daily limit
    JurisdictionRestricted = 1008, // Recipient's jurisdiction is not on the list
    KYCExpired = 1009,             // Accreditation has expired
    IdentityRequired = 1011,       // Record exists, but identity is not verified

    // ============ GOVERNANCE (2000-2099) ============
    NotGovernor = 2002,             // Caller is not a governor
    ProposalExpired = 2004,         // Past the proposal's last ledger
    ProposalNotFound = 2005,        // No proposal with this number
    ProposalAlreadyExecuted = 2006, // The action has already run
    AlreadyApproved = 2007,         // This governor has already approved
    InvalidGovernorCount = 2008,    // There must be exactly three governors
    DuplicateGovernor = 2009,       // The three governors must be different

    // ============ TOKEN (3000-3099) ============
    InsufficientBalance = 3001, // Not enough tokens
    InvalidAmount = 3002,       // Amount must be positive
    AllowanceExceeded = 3004,   // More than the allowance
    InvalidExpiry = 3008,       // The allowance would already have expired
    YieldTokenNotSet = 3009,    // Governors have not chosen a yield token
    YieldTokenLocked = 3010,    // The yield token is fixed after the first deposit

    // ============ CONSTRUCTOR (4000-4099) ============
    InvalidDecimals = 4003, // Decimals must be 18 or fewer
    InvalidSupply = 4004,   // Supply must be positive
}
