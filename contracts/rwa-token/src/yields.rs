//! Yield: one running total per token, and what each holder is owed from it.
//!
//! `settle` runs before every balance change. It moves what the holder has earned so
//! far into storage, so yield stays with whoever held the tokens at the deposit.

use crate::{events, storage, RWAError};
use soroban_sdk::{token, Address, Env};

/// Scale of the running total: yield units per token unit, times 1e12.
const PRECISION: i128 = 1_000_000_000_000;

/// Everything `user` could claim now
pub fn pending(env: &Env, user: &Address) -> i128 {
    let since_last = storage::get_yield_index(env) - storage::get_user_yield_index(env, user);
    storage::get_accrued_yield(env, user) + storage::get_balance(env, user) * since_last / PRECISION
}

/// Store what `user` has earned so far. Call this before their balance changes.
pub fn settle(env: &Env, user: &Address) {
    let owed = pending(env, user);
    storage::set_accrued_yield(env, user, owed);
    storage::set_user_yield_index(env, user, storage::get_yield_index(env));
}

/// Choose the token yield is paid in. Refused once something has been deposited,
/// because the running total would then mix two tokens.
pub fn set_token(env: &Env, token: &Address) -> Result<(), RWAError> {
    if storage::get_yield_index(env) > 0 {
        return Err(RWAError::YieldTokenLocked);
    }
    storage::set_yield_token(env, token);
    events::emit_yield_token_set(env, token.clone());
    Ok(())
}

pub fn deposit(env: &Env, from: &Address, amount: i128) -> Result<(), RWAError> {
    if amount <= 0 {
        return Err(RWAError::InvalidAmount);
    }
    let yield_token = storage::get_yield_token(env).ok_or(RWAError::YieldTokenNotSet)?;
    let supply = storage::get_total_supply(env);
    if supply == 0 {
        return Err(RWAError::InvalidSupply);
    }
    let per_token = amount * PRECISION / supply;
    if per_token == 0 {
        return Err(RWAError::InvalidAmount); // too small to share out
    }
    storage::set_yield_index(env, storage::get_yield_index(env) + per_token);
    token::TokenClient::new(env, &yield_token).transfer(
        from,
        env.current_contract_address(),
        &amount,
    );
    events::emit_yield_deposited(env, from.clone(), amount);
    Ok(())
}

pub fn claim(env: &Env, user: &Address) -> Result<i128, RWAError> {
    let yield_token = storage::get_yield_token(env).ok_or(RWAError::YieldTokenNotSet)?;
    settle(env, user);
    let owed = storage::get_accrued_yield(env, user);
    if owed == 0 {
        return Ok(0);
    }
    storage::set_accrued_yield(env, user, 0);
    token::TokenClient::new(env, &yield_token).transfer(
        &env.current_contract_address(),
        user,
        &owed,
    );
    events::emit_yield_claimed(env, user.clone(), owed);
    Ok(owed)
}
