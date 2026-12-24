#![no_std]

//! AstraLink identity token: a flag a wallet holds and cannot pass on.
//!
//! A prototype for Stellar testnet. It has not been audited.
//!
//! The admin (the relayer's key) records a wallet together with a nullifier: a
//! number the Anon Aadhaar proof derives from the person, the same for every proof
//! that person makes for this app, which does not reveal who they are. The contract
//! does not check the proof. The relayer does, before it calls `verify_user`.
//!
//! What this contract guarantees:
//! - one person has at most one wallet, and one wallet at most one person;
//! - a revoked wallet, or its person with another wallet, cannot be verified again.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, BytesN, Env, Symbol,
};

const ADMIN: Symbol = symbol_short!("ADMIN");

/// Bumped when the interface or a rule changes. The first version had no such view.
const VERSION: u32 = 2;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum IdentityError {
    PersonHasWallet = 5001, // This nullifier belongs to another wallet
    WalletHasPerson = 5002, // This wallet belongs to another nullifier
    WalletRevoked = 5003,   // This wallet was revoked
    NotVerified = 5004,     // Nothing to revoke
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Wallet to its identity
    Wallet(Address),
    /// Nullifier to the wallet it belongs to
    Nullifier(BytesN<32>),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Identity {
    pub nullifier: BytesN<32>,
    pub revoked: bool,
}

#[contract]
pub struct IdentitySBT;

#[contractimpl]
impl IdentitySBT {
    /// Runs once, inside the deploy transaction. `admin` is the relayer's address.
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&ADMIN, &admin);
    }

    /// Record that `user` proved the identity behind `nullifier`. Admin only.
    ///
    /// Repeating the same pair is accepted and extends how long it is stored.
    pub fn verify_user(
        env: Env,
        user: Address,
        nullifier: BytesN<32>,
    ) -> Result<(), IdentityError> {
        Self::get_admin(env.clone()).require_auth();

        let wallet_key = DataKey::Wallet(user.clone());
        let nullifier_key = DataKey::Nullifier(nullifier.clone());
        let store = env.storage().persistent();

        if let Some(identity) = store.get::<_, Identity>(&wallet_key) {
            if identity.revoked {
                return Err(IdentityError::WalletRevoked);
            }
            if identity.nullifier != nullifier {
                return Err(IdentityError::WalletHasPerson);
            }
        }
        if let Some(wallet) = store.get::<_, Address>(&nullifier_key) {
            if wallet != user {
                return Err(IdentityError::PersonHasWallet);
            }
        }

        store.set(
            &wallet_key,
            &Identity {
                nullifier,
                revoked: false,
            },
        );
        store.set(&nullifier_key, &user);
        let ttl = env.storage().max_ttl();
        store.extend_ttl(&wallet_key, ttl, ttl);
        store.extend_ttl(&nullifier_key, ttl, ttl);

        env.events()
            .publish((symbol_short!("verified"), user), true);
        Ok(())
    }

    /// Revoke a wallet's identity token for good. Admin only.
    ///
    /// The nullifier stays recorded, so the person cannot move to another wallet.
    pub fn revoke_user(env: Env, user: Address) -> Result<(), IdentityError> {
        Self::get_admin(env.clone()).require_auth();

        let key = DataKey::Wallet(user.clone());
        let mut identity: Identity = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(IdentityError::NotVerified)?;
        identity.revoked = true;
        env.storage().persistent().set(&key, &identity);

        env.events().publish((symbol_short!("revoked"), user), true);
        Ok(())
    }

    /// Does this wallet hold an identity token that has not been revoked?
    ///
    /// The signature must match `IdentityTrait` in the token contract.
    pub fn has_sbt(env: Env, user: Address) -> bool {
        env.storage()
            .persistent()
            .get::<_, Identity>(&DataKey::Wallet(user))
            .is_some_and(|identity| !identity.revoked)
    }

    pub fn get_admin(env: Env) -> Address {
        env.storage().instance().get(&ADMIN).unwrap()
    }

    pub fn version(_env: Env) -> u32 {
        VERSION
    }
}

#[cfg(test)]
mod test;
