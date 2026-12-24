//! Two of three governors, enforced.
//!
//! A proposal holds a typed action. The second distinct approval runs that action
//! in the same call. If the action fails, the whole call is rolled back, so the
//! proposal stays pending with one approval.

use crate::{actions, events, storage, GovAction, Governors, Proposal, RWAError};
use soroban_sdk::{Address, Env, Vec};

const GOVERNOR_COUNT: u32 = 3;
const REQUIRED_APPROVALS: u32 = 2;

/// Store three different governors
pub fn initialize_governance(env: &Env, governors: Vec<Address>) -> Result<(), RWAError> {
    if governors.len() != GOVERNOR_COUNT {
        return Err(RWAError::InvalidGovernorCount);
    }
    for i in 0..governors.len() {
        for j in (i + 1)..governors.len() {
            if governors.get(i) == governors.get(j) {
                return Err(RWAError::DuplicateGovernor);
            }
        }
    }

    env.storage().persistent().set(
        &storage::GOVERNORS,
        &Governors {
            addresses: governors,
            required_sigs: REQUIRED_APPROVALS,
        },
    );
    env.storage()
        .persistent()
        .set(&storage::PROPOSAL_COUNT, &0u32);
    Ok(())
}

pub fn get_governors(env: &Env) -> Governors {
    env.storage().persistent().get(&storage::GOVERNORS).unwrap()
}

pub fn is_governor(env: &Env, address: &Address) -> bool {
    get_governors(env).addresses.contains(address)
}

pub fn require_governor(env: &Env, caller: &Address) -> Result<(), RWAError> {
    if !is_governor(env, caller) {
        return Err(RWAError::NotGovernor);
    }
    Ok(())
}

pub fn proposal_count(env: &Env) -> u32 {
    env.storage()
        .persistent()
        .get(&storage::PROPOSAL_COUNT)
        .unwrap_or(0)
}

/// Create a proposal. Proposing counts as the first approval.
pub fn create_proposal(
    env: &Env,
    proposer: &Address,
    action: GovAction,
    expiry_ledgers: u32,
) -> Result<u32, RWAError> {
    require_governor(env, proposer)?;

    let id = proposal_count(env);
    env.storage()
        .persistent()
        .set(&storage::PROPOSAL_COUNT, &(id + 1));

    let mut approvals = Vec::new(env);
    approvals.push_back(proposer.clone());
    let proposal = Proposal {
        id,
        proposer: proposer.clone(),
        action: action.clone(),
        approvals,
        expiry: u64::from(env.ledger().sequence()) + u64::from(expiry_ledgers),
        executed: false,
    };
    storage::set_proposal(env, &proposal);

    events::emit_proposal_created(env, id, proposer.clone(), action);
    Ok(id)
}

/// Approve a proposal. Returns true when this approval ran the action.
pub fn approve_proposal(env: &Env, governor: &Address, proposal_id: u32) -> Result<bool, RWAError> {
    require_governor(env, governor)?;

    let mut proposal = storage::get_proposal(env, proposal_id).ok_or(RWAError::ProposalNotFound)?;
    if proposal.executed {
        return Err(RWAError::ProposalAlreadyExecuted);
    }
    if u64::from(env.ledger().sequence()) > proposal.expiry {
        return Err(RWAError::ProposalExpired);
    }
    if proposal.approvals.contains(governor) {
        return Err(RWAError::AlreadyApproved);
    }

    proposal.approvals.push_back(governor.clone());
    events::emit_proposal_approved(env, proposal_id, governor.clone());

    let enough = proposal.approvals.len() >= get_governors(env).required_sigs;
    if enough {
        // Marked before it runs, so nothing the action calls can run it again.
        proposal.executed = true;
    }
    storage::set_proposal(env, &proposal);
    if enough {
        actions::run(env, &proposal.action)?;
        events::emit_proposal_executed(env, proposal_id);
    }
    Ok(enough)
}
