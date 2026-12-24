//! Storage keys and helpers for RWA token state

use crate::{Proposal, RWAError};
use soroban_sdk::{contracttype, symbol_short, Address, Env, Symbol};

// ============ STORAGE KEYS ============

pub const TOKEN_NAME: Symbol = symbol_short!("name");
pub const TOKEN_SYMBOL: Symbol = symbol_short!("symbol");
pub const TOKEN_DECIMALS: Symbol = symbol_short!("decimals");
pub const TOTAL_SUPPLY: Symbol = symbol_short!("supply");
pub const ASSET_TYPE: Symbol = symbol_short!("asset");

pub const GOVERNORS: Symbol = symbol_short!("govs");
pub const PROPOSAL_COUNT: Symbol = symbol_short!("prop_cnt");
const PROPOSAL: Symbol = symbol_short!("prop");
const TRADING_HALTED: Symbol = symbol_short!("halted");

pub const RESTRICTIONS: Symbol = symbol_short!("restrict");

const YIELD_TOKEN: Symbol = symbol_short!("yld_tkn");
const YIELD_INDEX: Symbol = symbol_short!("yld_idx");

// ============ BALANCES ============

pub fn get_balance(env: &Env, address: &Address) -> i128 {
    let key = (symbol_short!("balance"), address);
    env.storage().persistent().get(&key).unwrap_or(0)
}

pub fn set_balance(env: &Env, address: &Address, amount: i128) {
    let key = (symbol_short!("balance"), address);
    env.storage().persistent().set(&key, &amount);
}

pub fn get_total_supply(env: &Env) -> i128 {
    env.storage().persistent().get(&TOTAL_SUPPLY).unwrap_or(0)
}

pub fn set_total_supply(env: &Env, amount: i128) {
    env.storage().persistent().set(&TOTAL_SUPPLY, &amount);
}

// ============ ALLOWANCES ============

#[contracttype]
#[derive(Clone)]
pub struct Allowance {
    pub amount: i128,
    /// Last ledger on which the allowance can be used
    pub expiration_ledger: u32,
}

/// The allowance, or zero once it has expired
pub fn get_allowance(env: &Env, from: &Address, spender: &Address) -> Allowance {
    let key = (symbol_short!("allow"), from, spender);
    env.storage()
        .temporary()
        .get(&key)
        .filter(|a: &Allowance| a.expiration_ledger >= env.ledger().sequence())
        .unwrap_or(Allowance {
            amount: 0,
            expiration_ledger: 0,
        })
}

/// `expiration_ledger` is a ledger number, as in SEP-41, not a duration.
pub fn set_allowance(
    env: &Env,
    from: &Address,
    spender: &Address,
    amount: i128,
    expiration_ledger: u32,
) -> Result<(), RWAError> {
    if amount < 0 {
        return Err(RWAError::InvalidAmount);
    }
    let key = (symbol_short!("allow"), from, spender);
    let now = env.ledger().sequence();
    if amount > 0 && expiration_ledger < now {
        return Err(RWAError::InvalidExpiry);
    }
    let allowance = Allowance {
        amount,
        expiration_ledger,
    };
    env.storage().temporary().set(&key, &allowance);
    if amount > 0 {
        let live_for = expiration_ledger - now;
        env.storage()
            .temporary()
            .extend_ttl(&key, live_for, live_for);
    }
    Ok(())
}

// ============ ACCOUNT STATE ============

pub fn is_frozen(env: &Env, address: &Address) -> bool {
    let key = (symbol_short!("frozen"), address);
    env.storage().persistent().get(&key).unwrap_or(false)
}

pub fn set_frozen(env: &Env, address: &Address, frozen: bool) {
    let key = (symbol_short!("frozen"), address);
    env.storage().persistent().set(&key, &frozen);
}

pub fn is_trading_halted(env: &Env) -> bool {
    env.storage()
        .persistent()
        .get(&TRADING_HALTED)
        .unwrap_or(false)
}

pub fn set_trading_halted(env: &Env, halted: bool) {
    env.storage().persistent().set(&TRADING_HALTED, &halted);
}

/// When an address first received tokens, for the holding period
pub fn get_first_acquisition(env: &Env, address: &Address) -> u64 {
    let key = (symbol_short!("first"), address);
    env.storage().persistent().get(&key).unwrap_or(0)
}

/// Kept from the first receipt only. Later purchases do not restart the period.
pub fn set_first_acquisition(env: &Env, address: &Address, timestamp: u64) {
    let key = (symbol_short!("first"), address);
    if get_first_acquisition(env, address) == 0 {
        env.storage().persistent().set(&key, &timestamp);
    }
}

// ============ PROPOSALS ============

pub fn get_proposal(env: &Env, id: u32) -> Option<Proposal> {
    env.storage().persistent().get(&(PROPOSAL, id))
}

pub fn set_proposal(env: &Env, proposal: &Proposal) {
    env.storage()
        .persistent()
        .set(&(PROPOSAL, proposal.id), proposal);
}

// ============ YIELD ============

/// Running total of yield per token unit, scaled by 1e12
pub fn get_yield_index(env: &Env) -> i128 {
    env.storage().persistent().get(&YIELD_INDEX).unwrap_or(0)
}

pub fn set_yield_index(env: &Env, index: i128) {
    env.storage().persistent().set(&YIELD_INDEX, &index);
}

/// The running total when this holder was last settled
pub fn get_user_yield_index(env: &Env, user: &Address) -> i128 {
    let key = (symbol_short!("usr_yld"), user);
    env.storage().persistent().get(&key).unwrap_or(0)
}

pub fn set_user_yield_index(env: &Env, user: &Address, index: i128) {
    let key = (symbol_short!("usr_yld"), user);
    env.storage().persistent().set(&key, &index);
}

/// Yield earned up to the last settlement and not yet claimed
pub fn get_accrued_yield(env: &Env, user: &Address) -> i128 {
    let key = (symbol_short!("accrued"), user);
    env.storage().persistent().get(&key).unwrap_or(0)
}

pub fn set_accrued_yield(env: &Env, user: &Address, amount: i128) {
    let key = (symbol_short!("accrued"), user);
    env.storage().persistent().set(&key, &amount);
}

pub fn get_yield_token(env: &Env) -> Option<Address> {
    env.storage().persistent().get(&YIELD_TOKEN)
}

pub fn set_yield_token(env: &Env, token: &Address) {
    env.storage().persistent().set(&YIELD_TOKEN, token);
}
