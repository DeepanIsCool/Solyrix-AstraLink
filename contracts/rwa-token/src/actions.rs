//! What a proposal does once two governors have approved it.
//!
//! These functions are not exported. `governance::approve_proposal` is the only caller.

use crate::{compliance, events, storage, yields, GovAction, RWAError};
use soroban_sdk::{Address, Env};

pub fn run(env: &Env, action: &GovAction) -> Result<(), RWAError> {
    match action {
        GovAction::Mint(to, amount) => mint(env, to, *amount),
        GovAction::Burn(from, amount) => burn(env, from, *amount),
        GovAction::SetFrozen(address, frozen) => {
            storage::set_frozen(env, address, *frozen);
            events::emit_frozen(env, address.clone(), *frozen);
            Ok(())
        }
        GovAction::SetRecord(address, record) => {
            compliance::set_compliance_record(env, address, record);
            events::emit_record_updated(env, address.clone(), record.investor_status.clone());
            Ok(())
        }
        GovAction::SetIdentityContract(contract) => {
            let mut restrictions = compliance::get_transfer_restrictions(env);
            restrictions.identity_contract = Some(contract.clone());
            compliance::set_transfer_restrictions(env, &restrictions);
            events::emit_identity_contract_set(env, contract.clone());
            Ok(())
        }
        GovAction::SetTradingHalted(halted) => {
            storage::set_trading_halted(env, *halted);
            events::emit_trading_halted(env, *halted);
            Ok(())
        }
        GovAction::SetYieldToken(token) => yields::set_token(env, token),
    }
}

/// Minting does not run the transfer checks. Two governors decide who receives it.
fn mint(env: &Env, to: &Address, amount: i128) -> Result<(), RWAError> {
    if amount <= 0 {
        return Err(RWAError::InvalidAmount);
    }
    yields::settle(env, to);
    storage::set_total_supply(env, storage::get_total_supply(env) + amount);
    storage::set_balance(env, to, storage::get_balance(env, to) + amount);
    storage::set_first_acquisition(env, to, env.ledger().timestamp());
    events::emit_mint(env, to.clone(), amount);
    Ok(())
}

fn burn(env: &Env, from: &Address, amount: i128) -> Result<(), RWAError> {
    if amount <= 0 {
        return Err(RWAError::InvalidAmount);
    }
    let balance = storage::get_balance(env, from);
    if balance < amount {
        return Err(RWAError::InsufficientBalance);
    }
    yields::settle(env, from);
    storage::set_balance(env, from, balance - amount);
    storage::set_total_supply(env, storage::get_total_supply(env) - amount);
    events::emit_burn(env, from.clone(), amount);
    Ok(())
}
