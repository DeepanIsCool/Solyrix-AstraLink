//! Event emissions for RWA token operations
//!
//! A call that returns an error is rolled back with its events, so a refused
//! transfer leaves no event. The error code is the record.

use crate::{GovAction, InvestorStatus};
use soroban_sdk::{symbol_short, Address, Env, String};

// ============ TOKEN ============

pub fn emit_transfer(env: &Env, from: Address, to: Address, amount: i128) {
    env.events()
        .publish((symbol_short!("transfer"),), (from, to, amount));
}

pub fn emit_mint(env: &Env, to: Address, amount: i128) {
    env.events().publish((symbol_short!("mint"),), (to, amount));
}

pub fn emit_burn(env: &Env, from: Address, amount: i128) {
    env.events()
        .publish((symbol_short!("burn"),), (from, amount));
}

pub fn emit_approve(env: &Env, from: Address, spender: Address, amount: i128, expiration: u32) {
    env.events().publish(
        (symbol_short!("approve"),),
        (from, spender, amount, expiration),
    );
}

// ============ GOVERNOR ACTIONS ============

pub fn emit_record_updated(env: &Env, address: Address, status: InvestorStatus) {
    env.events()
        .publish((symbol_short!("kyc_upd"),), (address, status));
}

pub fn emit_frozen(env: &Env, address: Address, frozen: bool) {
    let topic = if frozen {
        symbol_short!("frozen")
    } else {
        symbol_short!("unfrozen")
    };
    env.events().publish((topic,), (address,));
}

pub fn emit_trading_halted(env: &Env, halted: bool) {
    env.events().publish((symbol_short!("halted"),), (halted,));
}

pub fn emit_identity_contract_set(env: &Env, contract: Address) {
    env.events()
        .publish((symbol_short!("identity"),), (contract,));
}

// ============ PROPOSALS ============

pub fn emit_proposal_created(env: &Env, id: u32, proposer: Address, action: GovAction) {
    env.events()
        .publish((symbol_short!("proposal"),), (id, proposer, action));
}

pub fn emit_proposal_approved(env: &Env, id: u32, governor: Address) {
    env.events()
        .publish((symbol_short!("approved"),), (id, governor));
}

pub fn emit_proposal_executed(env: &Env, id: u32) {
    env.events().publish((symbol_short!("executed"),), (id,));
}

// ============ YIELD ============

pub fn emit_yield_token_set(env: &Env, token: Address) {
    env.events()
        .publish((symbol_short!("yld_token"),), (token,));
}

pub fn emit_yield_deposited(env: &Env, from: Address, amount: i128) {
    env.events()
        .publish((symbol_short!("yld_in"),), (from, amount));
}

pub fn emit_yield_claimed(env: &Env, user: Address, amount: i128) {
    env.events()
        .publish((symbol_short!("yld_out"),), (user, amount));
}

// ============ CONSTRUCTOR ============

pub fn emit_initialized(env: &Env, name: String, symbol: String, total_supply: i128) {
    env.events()
        .publish((symbol_short!("init"),), (name, symbol, total_supply));
}
