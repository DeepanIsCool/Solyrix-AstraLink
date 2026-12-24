#![no_std]

//! AstraLink: a token that checks both sides before it moves.
//!
//! A prototype for Stellar testnet. It has not been audited.
//!
//! - Every transfer runs the checks in `compliance.rs`, in a fixed order.
//! - Minting, burning, freezing, records, the identity contract, the trading halt
//!   and the yield token need two of three governors. See `governance.rs`.
//! - The token functions are modelled on SEP-41. There is no `burn`, `burn_from`
//!   or memo support for holders.
//! - Jurisdictions are labels the governors write. Comparing them is not legal
//!   compliance with any country's rules.

mod actions;
mod compliance;
mod errors;
mod events;
mod governance;
mod storage;
mod types;
mod yields;

pub use errors::*;
pub use types::*;

use soroban_sdk::{contract, contractimpl, vec, Address, Env, String, Vec};

/// Bumped when the interface or a rule changes. The first version had no such view.
const VERSION: u32 = 2;

#[contract]
pub struct RWAToken;

#[contractimpl]
impl RWAToken {
    /// Runs once, inside the deploy transaction, so nobody can get there first.
    ///
    /// * `governors` - three different addresses. The first is the issuer: it gets
    ///   the initial supply and a compliance record.
    /// * `initial_supply` - in the smallest unit
    pub fn __constructor(
        env: Env,
        governors: Vec<Address>,
        name: String,
        symbol: String,
        decimals: u32,
        asset_type: String,
        initial_supply: i128,
    ) -> Result<(), RWAError> {
        if decimals > 18 {
            return Err(RWAError::InvalidDecimals);
        }
        if initial_supply <= 0 {
            return Err(RWAError::InvalidSupply);
        }
        governance::initialize_governance(&env, governors.clone())?;

        let store = env.storage().persistent();
        store.set(&storage::TOKEN_NAME, &name);
        store.set(&storage::TOKEN_SYMBOL, &symbol);
        store.set(&storage::TOKEN_DECIMALS, &decimals);
        store.set(&storage::ASSET_TYPE, &asset_type);
        storage::set_total_supply(&env, initial_supply);

        compliance::set_transfer_restrictions(
            &env,
            &TransferRestrictions {
                min_holding_period: 0,
                max_ownership_percent: 1_000, // 10%
                allowed_jurisdictions: vec![
                    &env,
                    Jurisdiction::US,
                    Jurisdiction::SG,
                    Jurisdiction::EU,
                ],
                require_accreditation: true,
                daily_transfer_limit: 100_000_000_000, // 100,000 tokens with 6 decimals
                identity_contract: None,
            },
        );

        let issuer = governors.get_unchecked(0);
        storage::set_balance(&env, &issuer, initial_supply);
        storage::set_first_acquisition(&env, &issuer, env.ledger().timestamp());
        compliance::set_compliance_record(
            &env,
            &issuer,
            &ComplianceRecord {
                kyc_verified: true,
                investor_status: InvestorStatus::Institutional,
                jurisdictions: vec![&env, Jurisdiction::US],
                accreditation_expiry: 0,
            },
        );

        events::emit_initialized(&env, name, symbol, initial_supply);
        events::emit_mint(&env, issuer, initial_supply);
        Ok(())
    }

    // ============ HOLDERS ============

    /// Move tokens, if every check passes
    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Result<(), RWAError> {
        from.require_auth();
        if amount <= 0 {
            return Err(RWAError::InvalidAmount);
        }
        Self::move_tokens(&env, from, to, amount)
    }

    /// Let `spender` move up to `amount`, up to and including `expiration_ledger`
    pub fn approve(
        env: Env,
        from: Address,
        spender: Address,
        amount: i128,
        expiration_ledger: u32,
    ) -> Result<(), RWAError> {
        from.require_auth();
        storage::set_allowance(&env, &from, &spender, amount, expiration_ledger)?;
        events::emit_approve(&env, from, spender, amount, expiration_ledger);
        Ok(())
    }

    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        storage::get_allowance(&env, &from, &spender).amount
    }

    /// Move tokens from an allowance, if every check passes
    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), RWAError> {
        spender.require_auth();
        if amount <= 0 {
            return Err(RWAError::InvalidAmount);
        }
        let allowance = storage::get_allowance(&env, &from, &spender);
        if allowance.amount < amount {
            return Err(RWAError::AllowanceExceeded);
        }
        storage::set_allowance(
            &env,
            &from,
            &spender,
            allowance.amount - amount,
            allowance.expiration_ledger,
        )?;
        Self::move_tokens(&env, from, to, amount)
    }

    /// Claim the yield earned so far. Returns the amount paid.
    pub fn claim_yield(env: Env, user: Address) -> Result<i128, RWAError> {
        user.require_auth();
        yields::claim(&env, &user)
    }

    // ============ GOVERNORS ============

    /// Propose an action. Proposing counts as the first of two approvals.
    ///
    /// `expiry_ledgers` is how many ledgers the proposal stays open. A ledger is
    /// about five seconds.
    pub fn propose(
        env: Env,
        proposer: Address,
        action: GovAction,
        expiry_ledgers: u32,
    ) -> Result<u32, RWAError> {
        proposer.require_auth();
        governance::create_proposal(&env, &proposer, action, expiry_ledgers)
    }

    /// Approve a proposal. The second different governor's approval runs the
    /// action in this same call, and the return value is then true.
    pub fn approve_proposal(
        env: Env,
        governor: Address,
        proposal_id: u32,
    ) -> Result<bool, RWAError> {
        governor.require_auth();
        governance::approve_proposal(&env, &governor, proposal_id)
    }

    /// Pay yield to current holders, in proportion to what they hold.
    ///
    /// One governor is enough, because it only spends the caller's own tokens.
    /// Two governors chose the yield token beforehand.
    pub fn deposit_yield(env: Env, governor: Address, amount: i128) -> Result<(), RWAError> {
        governor.require_auth();
        governance::require_governor(&env, &governor)?;
        yields::deposit(&env, &governor, amount)
    }

    // ============ VIEWS ============

    pub fn version(_env: Env) -> u32 {
        VERSION
    }

    pub fn name(env: Env) -> String {
        env.storage()
            .persistent()
            .get(&storage::TOKEN_NAME)
            .unwrap()
    }

    pub fn symbol(env: Env) -> String {
        env.storage()
            .persistent()
            .get(&storage::TOKEN_SYMBOL)
            .unwrap()
    }

    pub fn decimals(env: Env) -> u32 {
        env.storage()
            .persistent()
            .get(&storage::TOKEN_DECIMALS)
            .unwrap()
    }

    pub fn total_supply(env: Env) -> i128 {
        storage::get_total_supply(&env)
    }

    pub fn balance(env: Env, address: Address) -> i128 {
        storage::get_balance(&env, &address)
    }

    pub fn get_kyc_status(env: Env, address: Address) -> Result<ComplianceRecord, RWAError> {
        compliance::get_compliance_record(&env, &address)
    }

    pub fn is_frozen(env: Env, address: Address) -> bool {
        storage::is_frozen(&env, &address)
    }

    pub fn is_trading_halted(env: Env) -> bool {
        storage::is_trading_halted(&env)
    }

    pub fn restrictions(env: Env) -> TransferRestrictions {
        compliance::get_transfer_restrictions(&env)
    }

    pub fn governors(env: Env) -> Vec<Address> {
        governance::get_governors(&env).addresses
    }

    pub fn is_governor(env: Env, address: Address) -> bool {
        governance::is_governor(&env, &address)
    }

    pub fn proposal_count(env: Env) -> u32 {
        governance::proposal_count(&env)
    }

    pub fn get_proposal(env: Env, proposal_id: u32) -> Result<Proposal, RWAError> {
        storage::get_proposal(&env, proposal_id).ok_or(RWAError::ProposalNotFound)
    }

    /// The token yield is paid in, if the governors have chosen one
    pub fn yield_token(env: Env) -> Option<Address> {
        storage::get_yield_token(&env)
    }

    pub fn pending_yield(env: Env, user: Address) -> i128 {
        yields::pending(&env, &user)
    }
}

impl RWAToken {
    /// The one path every transfer takes. The caller has checked the signature.
    fn move_tokens(env: &Env, from: Address, to: Address, amount: i128) -> Result<(), RWAError> {
        // Checks 1 to 10
        compliance::verify_transfer(env, &from, &to, amount)?;

        // 11. The sender has the tokens
        let from_balance = storage::get_balance(env, &from);
        if from_balance < amount {
            return Err(RWAError::InsufficientBalance);
        }

        yields::settle(env, &from);
        yields::settle(env, &to);
        storage::set_balance(env, &from, from_balance - amount);
        storage::set_balance(env, &to, storage::get_balance(env, &to) + amount);
        storage::set_first_acquisition(env, &to, env.ledger().timestamp());
        compliance::update_daily_transfer_amount(env, &from, amount);
        events::emit_transfer(env, from, to, amount);
        Ok(())
    }
}

#[cfg(test)]
mod test;
#[cfg(test)]
mod walkthrough;
