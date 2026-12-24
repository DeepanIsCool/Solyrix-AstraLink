//! The checks a transfer must pass, in order

use crate::{storage, ComplianceRecord, InvestorStatus, RWAError, TransferRestrictions};
use soroban_sdk::{symbol_short, Address, Env};

/// Run checks 1 to 10. The first one that fails is the error the caller gets.
/// Check 11 (the sender has the tokens) is in `lib.rs`, where the balance moves.
///
/// `walkthrough.rs` tests this order, because the public walk-through prints it.
pub fn verify_transfer(
    env: &Env,
    from: &Address,
    to: &Address,
    amount: i128,
) -> Result<(), RWAError> {
    // 1. Trading is open
    if storage::is_trading_halted(env) {
        return Err(RWAError::TradingSuspended);
    }

    // 2. Neither account is frozen
    if storage::is_frozen(env, from) || storage::is_frozen(env, to) {
        return Err(RWAError::AccountFrozen);
    }

    // 3. Both have a compliance record
    let from_record = get_compliance_record(env, from)?;
    let to_record = get_compliance_record(env, to)?;
    let restrictions = get_transfer_restrictions(env);

    // 4. Both have a verified identity: a token in the identity contract, or the
    //    flag on the record when no identity contract is set
    let identified = match &restrictions.identity_contract {
        Some(contract) => {
            let identity = crate::IdentityClient::new(env, contract);
            identity.has_sbt(from) && identity.has_sbt(to)
        }
        None => from_record.kyc_verified && to_record.kyc_verified,
    };
    if !identified {
        return Err(RWAError::IdentityRequired);
    }

    // 5. Neither accreditation has expired
    let now = env.ledger().timestamp();
    if has_expired(&from_record, now) || has_expired(&to_record, now) {
        return Err(RWAError::KYCExpired);
    }

    // 6. The recipient is accredited
    if restrictions.require_accreditation && !is_accredited(&to_record) {
        return Err(RWAError::AccreditationRequired);
    }

    // 7. The recipient's jurisdiction is on the list
    if !is_jurisdiction_allowed(&to_record, &restrictions) {
        return Err(RWAError::JurisdictionRestricted);
    }

    // 8. The sender has held for the minimum period
    if get_holding_period(env, from) < restrictions.min_holding_period {
        return Err(RWAError::HoldingPeriodNotMet);
    }

    // 9. The recipient stays within the ownership limit. Compared as products, so
    //    a fraction over the limit is not rounded away.
    let new_balance = storage::get_balance(env, to) + amount;
    if new_balance * 10_000 > restrictions.max_ownership_percent * storage::get_total_supply(env) {
        return Err(RWAError::OwnershipLimitExceeded);
    }

    // 10. The sender stays within the daily limit
    if get_daily_transfer_amount(env, from) + amount > restrictions.daily_transfer_limit {
        return Err(RWAError::DailyLimitExceeded);
    }

    Ok(())
}

fn has_expired(record: &ComplianceRecord, now: u64) -> bool {
    record.accreditation_expiry > 0 && record.accreditation_expiry < now
}

fn is_accredited(record: &ComplianceRecord) -> bool {
    matches!(
        record.investor_status,
        InvestorStatus::Accredited | InvestorStatus::Institutional | InvestorStatus::Qualified
    )
}

/// An empty list allows every jurisdiction
fn is_jurisdiction_allowed(record: &ComplianceRecord, restrictions: &TransferRestrictions) -> bool {
    restrictions.allowed_jurisdictions.is_empty()
        || record
            .jurisdictions
            .iter()
            .any(|j| restrictions.allowed_jurisdictions.contains(&j))
}

pub fn get_compliance_record(env: &Env, address: &Address) -> Result<ComplianceRecord, RWAError> {
    let key = (symbol_short!("kyc"), address);
    env.storage()
        .persistent()
        .get(&key)
        .ok_or(RWAError::KYCRequired)
}

pub fn set_compliance_record(env: &Env, address: &Address, record: &ComplianceRecord) {
    let key = (symbol_short!("kyc"), address);
    env.storage().persistent().set(&key, record);
}

/// Written by the constructor, so always present
pub fn get_transfer_restrictions(env: &Env) -> TransferRestrictions {
    env.storage()
        .persistent()
        .get(&storage::RESTRICTIONS)
        .unwrap()
}

pub fn set_transfer_restrictions(env: &Env, restrictions: &TransferRestrictions) {
    env.storage()
        .persistent()
        .set(&storage::RESTRICTIONS, restrictions);
}

/// Seconds since the address first received tokens
fn get_holding_period(env: &Env, address: &Address) -> u64 {
    match storage::get_first_acquisition(env, address) {
        0 => 0,
        first => env.ledger().timestamp().saturating_sub(first),
    }
}

/// Tokens the address has already sent this UTC day
fn get_daily_transfer_amount(env: &Env, address: &Address) -> i128 {
    let key = (symbol_short!("daily"), address);
    let today = env.ledger().timestamp() / 86_400;
    let (day, amount): (u64, i128) = env.storage().temporary().get(&key).unwrap_or((0, 0));
    if today > day {
        0
    } else {
        amount
    }
}

pub fn update_daily_transfer_amount(env: &Env, address: &Address, additional: i128) {
    let key = (symbol_short!("daily"), address);
    let today = env.ledger().timestamp() / 86_400;
    let total = get_daily_transfer_amount(env, address) + additional;
    env.storage().temporary().set(&key, &(today, total));
    // 86,400 ledgers is about five days, so the entry outlives the day it counts.
    env.storage().temporary().extend_ttl(&key, 86_400, 86_400);
}
