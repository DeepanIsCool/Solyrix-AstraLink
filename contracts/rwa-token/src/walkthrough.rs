//! Records what the contracts answer for every choice on the public walk-through.
//!
//! `cargo test` runs each case through both contracts and compares the answers with
//! `frontend/lib/walkthrough/cases.json`. The page only looks answers up in that
//! file, so it cannot disagree with the contract.
//!
//! After changing a rule on purpose, write the file again:
//!
//! ```bash
//! UPDATE_CASES=1 cargo test -p astralink-rwa-token walkthrough
//! ```

extern crate std;

use super::test::{nullifier, Token, T};
use super::*;
use identity_sbt::{IdentityError, IdentitySBT, IdentitySBTClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    xdr::ToXdr,
    Address, Env,
};
use std::{format, string::String as Text, vec::Vec as List};

const CASES: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../frontend/lib/walkthrough/cases.json"
);

/// The checks, in the order the page prints them, with the error each one gives
const CHECKS: [(&str, RWAError); 11] = [
    ("open", RWAError::TradingSuspended),
    ("frozen", RWAError::AccountFrozen),
    ("record", RWAError::KYCRequired),
    ("identity", RWAError::IdentityRequired),
    ("expiry", RWAError::KYCExpired),
    ("accredited", RWAError::AccreditationRequired),
    ("place", RWAError::JurisdictionRestricted),
    ("holding", RWAError::HoldingPeriodNotMet),
    ("ownership", RWAError::OwnershipLimitExceeded),
    ("daily", RWAError::DailyLimitExceeded),
    ("balance", RWAError::InsufficientBalance),
];

/// Start with a transfer that fails all eleven checks, then repair them one at a
/// time from the top. Each repair must reveal the next check.
#[test]
fn checks_run_in_the_order_the_page_shows() {
    let t = Token::new();
    let (seller, buyer) = (t.buyer(), Address::generate(&t.env));
    let identity = t.link_identity();
    let now = t.env.ledger().timestamp();
    // The seller has sent 100,000 today, holds nothing, and first received a minute ago.
    t.env.as_contract(&t.client.address, || {
        compliance::update_daily_transfer_amount(&t.env, &seller, 100_000 * T);
        storage::set_first_acquisition(&t.env, &seller, now - 60);
    });
    t.with_restrictions(|r| r.min_holding_period = 3_600);
    t.run(GovAction::SetTradingHalted(true));
    t.run(GovAction::SetFrozen(buyer.clone(), true));

    let mut record = ComplianceRecord {
        kyc_verified: false,
        investor_status: InvestorStatus::Unverified,
        jurisdictions: vec![&t.env, Jurisdiction::UAE],
        accreditation_expiry: now - 1,
    };
    let mut seen: List<Option<RWAError>> = List::new();
    let mut present = |t: &Token| seen.push(t.try_transfer(&seller, &buyer, 150_000 * T).err());

    present(&t);
    t.run(GovAction::SetTradingHalted(false));
    present(&t);
    t.run(GovAction::SetFrozen(buyer.clone(), false));
    present(&t);
    t.set_record(&buyer, record.clone());
    present(&t);
    identity.verify_user(&seller, &nullifier(&t.env, 1));
    identity.verify_user(&buyer, &nullifier(&t.env, 2));
    present(&t);
    record.accreditation_expiry = 0;
    t.set_record(&buyer, record.clone());
    present(&t);
    record.investor_status = InvestorStatus::Accredited;
    t.set_record(&buyer, record.clone());
    present(&t);
    record.jurisdictions = vec![&t.env, Jurisdiction::US];
    t.set_record(&buyer, record);
    present(&t);
    t.with_restrictions(|r| r.min_holding_period = 0);
    present(&t);
    t.with_restrictions(|r| r.max_ownership_percent = 10_000);
    present(&t);
    t.with_restrictions(|r| r.daily_transfer_limit = 1_000_000 * T);
    present(&t);
    t.run(GovAction::Mint(seller.clone(), 150_000 * T));
    present(&t);

    let mut expected: List<Option<RWAError>> = CHECKS.iter().map(|(_, e)| Some(*e)).collect();
    expected.push(None);
    assert_eq!(seen, expected);
}

#[test]
fn recorded_cases_match_the_contracts() {
    let fresh = format!(
        "{{\n  \"note\": \"Written by contracts/rwa-token/src/walkthrough.rs. Do not edit.\",\n  \
         \"contractVersion\": {},\n  \"checks\": {},\n  \"slips\": {},\n  \"governors\": {},\n  \
         \"identity\": {},\n  \"actions\": {}\n}}\n",
        Token::new().client.version(),
        checks(),
        slips(),
        governors(),
        identity(),
        actions(),
    );
    if std::env::var_os("UPDATE_CASES").is_some() {
        std::fs::write(CASES, &fresh).unwrap();
    }
    let saved = std::fs::read_to_string(CASES).unwrap_or_default();
    assert!(
        saved == fresh,
        "cases.json is out of date. If the rules changed on purpose, run:\n  \
         UPDATE_CASES=1 cargo test -p astralink-rwa-token walkthrough"
    );
}

/// A JSON list with one entry per line
fn list(entries: List<Text>) -> Text {
    format!("[\n    {}\n  ]", entries.join(",\n    "))
}

fn code<E: Into<soroban_sdk::Error>>(result: Result<(), E>) -> u32 {
    result.map_or_else(|e| e.into().get_code(), |()| 0)
}

fn checks() -> Text {
    list(
        CHECKS
            .iter()
            .map(|(id, e)| format!("{{\"id\": \"{id}\", \"code\": {}}}", *e as u32))
            .collect(),
    )
}

/// 8 buyers x 3 amounts x sent earlier today x trading open or halted
fn slips() -> Text {
    let buyers = [
        "us",
        "sg",
        "uae",
        "noIdentity",
        "noRecord",
        "expired",
        "notAccredited",
        "frozen",
    ];
    let mut out = List::new();
    for buyer in buyers {
        for amount in [1_000, 60_000, 150_000] {
            for earlier in [0, 60_000] {
                for halted in [false, true] {
                    let (code, sender, receiver) = slip(buyer, amount, earlier, halted);
                    out.push(format!(
                        "{{\"to\": \"{buyer}\", \"amount\": {amount}, \"earlier\": {earlier}, \
                         \"halted\": {halted}, \"code\": {code}, \"senderHolds\": {sender}, \
                         \"buyerHolds\": {receiver}}}"
                    ));
                }
            }
        }
    }
    list(out)
}

/// One slip on a fresh deployment. Returns the code and both balances afterwards.
fn slip(kind: &str, amount: i128, earlier: i128, halted: bool) -> (u32, i128, i128) {
    let t = Token::new();
    let other = t.buyer();
    let identity = t.link_identity();
    identity.verify_user(&t.gov1, &nullifier(&t.env, 1));
    identity.verify_user(&other, &nullifier(&t.env, 2));

    let buyer = Address::generate(&t.env);
    if kind != "noIdentity" {
        identity.verify_user(&buyer, &nullifier(&t.env, 3));
    }
    let mut record = t.record(InvestorStatus::Accredited, Jurisdiction::US);
    match kind {
        "sg" => record = t.record(InvestorStatus::Qualified, Jurisdiction::SG),
        "uae" => record = t.record(InvestorStatus::Accredited, Jurisdiction::UAE),
        "expired" => record.accreditation_expiry = t.env.ledger().timestamp() - 1,
        "notAccredited" => record.investor_status = InvestorStatus::Unverified,
        _ => {}
    }
    if kind != "noRecord" {
        t.set_record(&buyer, record);
    }
    if kind == "frozen" {
        t.run(GovAction::SetFrozen(buyer.clone(), true));
    }
    if earlier > 0 {
        t.client.transfer(&t.gov1, &other, &(earlier * T));
    }
    if halted {
        t.run(GovAction::SetTradingHalted(true));
    }

    let result = t.try_transfer(&t.gov1, &buyer, amount * T);
    (
        code(result),
        t.client.balance(&t.gov1) / T,
        t.client.balance(&buyer) / T,
    )
}

/// Governor 1 has proposed freezing the US buyer. Every signer, in every state the
/// proposal can be in. A refused signature must leave the proposal as it was, so
/// the page can chain these.
fn governors() -> Text {
    let mut out = List::new();
    for state in ["pending", "executed", "expired"] {
        for signer in ["one", "two", "three", "stranger"] {
            let t = Token::new();
            let buyer = t.buyer();
            let id = t
                .client
                .propose(&t.gov1, &GovAction::SetFrozen(buyer.clone(), true), &100);
            match state {
                "executed" => assert!(t.client.approve_proposal(&t.gov2, &id)),
                "expired" => t.env.ledger().with_mut(|l| l.sequence_number += 101),
                _ => {}
            }
            let before = t.client.get_proposal(&id);
            let who = match signer {
                "one" => t.gov1.clone(),
                "two" => t.gov2.clone(),
                "three" => t.gov3.clone(),
                _ => Address::generate(&t.env),
            };
            let result = match t.client.try_approve_proposal(&who, &id) {
                Ok(Ok(_)) => Ok(()),
                Err(Ok(e)) => Err(e),
                other => panic!("not a contract error: {other:?}"),
            };
            if result.is_err() {
                assert_eq!(t.client.get_proposal(&id), before);
            }
            let transfer = code(t.try_transfer(&t.gov1, &buyer, 1_000 * T));
            out.push(format!(
                "{{\"state\": \"{state}\", \"signer\": \"{signer}\", \"code\": {}, \
                 \"frozen\": {}, \"transferCode\": {transfer}}}",
                code(result),
                t.client.is_frozen(&buyer),
            ));
        }
    }
    list(out)
}

/// Wallet A was verified by person 1. What the identity contract says to each next call.
fn identity() -> Text {
    let mut out = List::new();
    for revoked in [false, true] {
        for (call, wallet, person) in [
            ("sameAgain", "a", 1),
            ("samePersonNewWallet", "b", 1),
            ("newPersonSameWallet", "a", 2),
            ("newPersonNewWallet", "b", 2),
        ] {
            let env = Env::default();
            env.mock_all_auths();
            let id = env.register(IdentitySBT, (Address::generate(&env),));
            let client = IdentitySBTClient::new(&env, &id);
            let (a, b) = (Address::generate(&env), Address::generate(&env));
            client.verify_user(&a, &nullifier(&env, 1));
            if revoked {
                client.revoke_user(&a);
            }
            let to = if wallet == "a" { &a } else { &b };
            let result: Result<(), IdentityError> =
                match client.try_verify_user(to, &nullifier(&env, person)) {
                    Ok(Ok(())) => Ok(()),
                    Err(Ok(e)) => Err(e),
                    other => panic!("not a contract error: {other:?}"),
                };
            out.push(format!(
                "{{\"revoked\": {revoked}, \"call\": \"{call}\", \"code\": {}, \
                 \"aHolds\": {}, \"bHolds\": {}}}",
                code(result),
                client.has_sbt(&a),
                client.has_sbt(&b),
            ));
        }
    }
    list(out)
}

/// How each governor action is encoded, so the web app's encoder can be tested
/// against the contract's own bytes
fn actions() -> Text {
    let t = Token::new();
    let who = Address::generate(&t.env);
    let record = ComplianceRecord {
        kyc_verified: false,
        investor_status: InvestorStatus::Qualified,
        jurisdictions: vec![&t.env, Jurisdiction::SG, Jurisdiction::EU],
        accreditation_expiry: 1_900_000_000,
    };
    let address = who.to_string();
    let entries = [
        ("Mint", GovAction::Mint(who.clone(), 5 * T)),
        ("Burn", GovAction::Burn(who.clone(), 7 * T)),
        ("SetFrozen", GovAction::SetFrozen(who.clone(), true)),
        ("SetRecord", GovAction::SetRecord(who.clone(), record)),
        (
            "SetIdentityContract",
            GovAction::SetIdentityContract(who.clone()),
        ),
        ("SetTradingHalted", GovAction::SetTradingHalted(true)),
        ("SetYieldToken", GovAction::SetYieldToken(who)),
    ];
    let lines = entries
        .into_iter()
        .map(|(name, action)| {
            let hex: Text = action
                .to_xdr(&t.env)
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect();
            format!("{{\"action\": \"{name}\", \"address\": \"{address}\", \"xdr\": \"{hex}\"}}")
        })
        .collect();
    list(lines)
}
