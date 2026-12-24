extern crate std;

use super::*;
use identity_sbt::{IdentitySBT, IdentitySBTClient};
use soroban_sdk::{
    testutils::{Address as _, Events, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    vec, Address, BytesN, Env, IntoVal,
};

/// One token, as an integer with 6 decimals
pub const T: i128 = 1_000000;
const SUPPLY: i128 = 1_000_000 * T;
const DAY: u64 = 86_400;

// ============ HELPERS ============

/// A deployed token with three governors. `gov1` is the issuer and holds the supply.
pub struct Token<'a> {
    pub env: Env,
    pub gov1: Address,
    pub gov2: Address,
    pub gov3: Address,
    pub client: RWATokenClient<'a>,
}

impl Token<'_> {
    pub fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        // Proposals and allowances count ledgers; timestamps decide days and expiry.
        env.ledger().with_mut(|l| {
            l.sequence_number = 1_000;
            l.timestamp = 1_000 * DAY;
        });
        let gov1 = Address::generate(&env);
        let gov2 = Address::generate(&env);
        let gov3 = Address::generate(&env);
        let id = env.register(
            RWAToken,
            (
                vec![&env, gov1.clone(), gov2.clone(), gov3.clone()],
                String::from_str(&env, "Test RWA Token"),
                String::from_str(&env, "TRWA"),
                6u32,
                String::from_str(&env, "REAL_ESTATE"),
                SUPPLY,
            ),
        );
        let client = RWATokenClient::new(&env, &id);
        Token {
            env,
            gov1,
            gov2,
            gov3,
            client,
        }
    }

    /// Propose as governor 1, approve as governor 2
    pub fn run(&self, action: GovAction) {
        let id = self.client.propose(&self.gov1, &action, &100);
        assert!(self.client.approve_proposal(&self.gov2, &id));
    }

    pub fn record(&self, status: InvestorStatus, jurisdiction: Jurisdiction) -> ComplianceRecord {
        ComplianceRecord {
            kyc_verified: true,
            investor_status: status,
            jurisdictions: vec![&self.env, jurisdiction],
            accreditation_expiry: 0,
        }
    }

    pub fn set_record(&self, address: &Address, record: ComplianceRecord) {
        self.run(GovAction::SetRecord(address.clone(), record));
    }

    /// An address that passes every check
    pub fn buyer(&self) -> Address {
        let address = Address::generate(&self.env);
        self.set_record(
            &address,
            self.record(InvestorStatus::Accredited, Jurisdiction::US),
        );
        address
    }

    /// Deploy the real identity contract and point the token at it
    pub fn link_identity(&self) -> IdentitySBTClient<'_> {
        let admin = Address::generate(&self.env);
        let id = self.env.register(IdentitySBT, (&admin,));
        self.run(GovAction::SetIdentityContract(id.clone()));
        IdentitySBTClient::new(&self.env, &id)
    }

    /// Change a rule directly in storage. The contract has no call for this, so
    /// rules that are off in this build can still be tested.
    pub fn with_restrictions(&self, change: impl FnOnce(&mut TransferRestrictions)) {
        self.env.as_contract(&self.client.address, || {
            let mut r = compliance::get_transfer_restrictions(&self.env);
            change(&mut r);
            compliance::set_transfer_restrictions(&self.env, &r);
        });
    }

    pub fn try_transfer(&self, from: &Address, to: &Address, amount: i128) -> Result<(), RWAError> {
        match self.client.try_transfer(from, to, &amount) {
            Ok(Ok(())) => Ok(()),
            Err(Ok(e)) => Err(e),
            other => panic!("not a contract error: {other:?}"),
        }
    }

    fn later(&self, ledgers: u32, seconds: u64) {
        self.env.ledger().with_mut(|l| {
            l.sequence_number += ledgers;
            l.timestamp += seconds;
        });
    }
}

pub fn nullifier(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

// ============ 1. DEPLOYING ============

#[test]
fn the_constructor_sets_metadata_supply_and_governors() {
    let t = Token::new();
    assert_eq!(t.client.name(), String::from_str(&t.env, "Test RWA Token"));
    assert_eq!(t.client.symbol(), String::from_str(&t.env, "TRWA"));
    assert_eq!(t.client.decimals(), 6);
    assert_eq!(t.client.total_supply(), SUPPLY);
    assert_eq!(t.client.balance(&t.gov1), SUPPLY);
    assert_eq!(t.client.balance(&t.gov2), 0);
    assert_eq!(
        t.client.governors(),
        vec![&t.env, t.gov1.clone(), t.gov2.clone(), t.gov3.clone()]
    );
    assert!(t.client.is_governor(&t.gov3));
    assert!(!t.client.is_governor(&Address::generate(&t.env)));
    assert_eq!(t.client.version(), 2);
    assert_eq!(t.client.proposal_count(), 0);

    let r = t.client.restrictions();
    assert_eq!(r.min_holding_period, 0);
    assert_eq!(r.max_ownership_percent, 1_000);
    assert_eq!(r.daily_transfer_limit, 100_000 * T);
    assert_eq!(r.identity_contract, None);
}

fn deploy_with(governors: impl Fn(&Env) -> Vec<Address>, decimals: u32, supply: i128) {
    let env = Env::default();
    env.register(
        RWAToken,
        (
            governors(&env),
            String::from_str(&env, "T"),
            String::from_str(&env, "T"),
            decimals,
            String::from_str(&env, "T"),
            supply,
        ),
    );
}

fn three(env: &Env) -> Vec<Address> {
    let mut v = Vec::new(env);
    for _ in 0..3 {
        v.push_back(Address::generate(env));
    }
    v
}

#[test]
#[should_panic(expected = "Error(Contract, #2009)")]
fn duplicate_governors_are_refused() {
    deploy_with(
        |env| {
            let g = Address::generate(env);
            vec![env, g.clone(), Address::generate(env), g]
        },
        6,
        SUPPLY,
    );
}

#[test]
#[should_panic(expected = "Error(Contract, #2008)")]
fn two_governors_are_refused() {
    deploy_with(
        |env| vec![env, Address::generate(env), Address::generate(env)],
        6,
        SUPPLY,
    );
}

#[test]
#[should_panic(expected = "Error(Contract, #4003)")]
fn nineteen_decimals_are_refused() {
    deploy_with(three, 19, SUPPLY);
}

#[test]
#[should_panic(expected = "Error(Contract, #4004)")]
fn a_zero_supply_is_refused() {
    deploy_with(three, 6, 0);
}

// ============ 2. TRANSFER CHECKS ============

#[test]
fn a_transfer_that_passes_every_check_moves_tokens() {
    let t = Token::new();
    let buyer = t.buyer();
    t.client.transfer(&t.gov1, &buyer, &(100 * T));
    assert_eq!(t.client.balance(&buyer), 100 * T);
    assert_eq!(t.client.balance(&t.gov1), SUPPLY - 100 * T);
    assert_eq!(t.client.total_supply(), SUPPLY);
}

#[test]
fn a_transfer_needs_the_senders_signature() {
    let t = Token::new();
    let buyer = t.buyer();
    let nobody_signed = t.client.mock_auths(&[]);
    assert!(nobody_signed
        .try_transfer(&t.gov1, &buyer, &(100 * T))
        .is_err());

    // A signature for one amount does not cover another
    let call = MockAuthInvoke {
        contract: &t.client.address,
        fn_name: "transfer",
        args: (&t.gov1, &buyer, 100 * T).into_val(&t.env),
        sub_invokes: &[],
    };
    let auth = [MockAuth {
        address: &t.gov1,
        invoke: &call,
    }];
    let signed_for_100 = t.client.mock_auths(&auth);
    assert!(signed_for_100
        .try_transfer(&t.gov1, &buyer, &(101 * T))
        .is_err());
    signed_for_100.transfer(&t.gov1, &buyer, &(100 * T));
}

#[test]
fn zero_and_negative_transfers_are_refused() {
    let t = Token::new();
    let buyer = t.buyer();
    for amount in [0, -1, i128::MIN] {
        assert_eq!(
            t.try_transfer(&t.gov1, &buyer, amount),
            Err(RWAError::InvalidAmount)
        );
    }
}

#[test]
fn halt_stops_transfers() {
    let t = Token::new();
    let buyer = t.buyer();
    t.run(GovAction::SetTradingHalted(true));
    assert!(t.client.is_trading_halted());
    assert_eq!(
        t.try_transfer(&t.gov1, &buyer, T),
        Err(RWAError::TradingSuspended)
    );
    t.run(GovAction::SetTradingHalted(false));
    assert_eq!(t.try_transfer(&t.gov1, &buyer, T), Ok(()));
}

#[test]
fn a_frozen_account_cannot_send_or_receive() {
    let t = Token::new();
    let (a, b) = (t.buyer(), t.buyer());
    t.client.transfer(&t.gov1, &a, &(100 * T));
    t.run(GovAction::SetFrozen(a.clone(), true));
    assert!(t.client.is_frozen(&a));
    assert_eq!(t.try_transfer(&a, &b, T), Err(RWAError::AccountFrozen));
    assert_eq!(t.try_transfer(&t.gov1, &a, T), Err(RWAError::AccountFrozen));
    t.run(GovAction::SetFrozen(a.clone(), false));
    assert_eq!(t.try_transfer(&a, &b, T), Ok(()));
}

#[test]
fn a_recipient_without_a_record_is_refused() {
    let t = Token::new();
    let a = t.buyer();
    t.client.transfer(&t.gov1, &a, &(100 * T));
    let stranger = Address::generate(&t.env);
    assert_eq!(t.try_transfer(&a, &stranger, T), Err(RWAError::KYCRequired));
    assert!(t.client.try_get_kyc_status(&stranger).is_err());
}

#[test]
fn an_expired_accreditation_is_refused() {
    let t = Token::new();
    let buyer = Address::generate(&t.env);
    let mut record = t.record(InvestorStatus::Accredited, Jurisdiction::US);
    record.accreditation_expiry = t.env.ledger().timestamp();
    t.set_record(&buyer, record);
    // The second it expires still counts
    assert_eq!(t.try_transfer(&t.gov1, &buyer, T), Ok(()));
    t.later(0, 1);
    assert_eq!(
        t.try_transfer(&t.gov1, &buyer, T),
        Err(RWAError::KYCExpired)
    );
}

#[test]
fn only_accredited_statuses_can_receive() {
    let t = Token::new();
    for (status, expected) in [
        (InvestorStatus::Accredited, Ok(())),
        (InvestorStatus::Institutional, Ok(())),
        (InvestorStatus::Qualified, Ok(())),
        (
            InvestorStatus::Unverified,
            Err(RWAError::AccreditationRequired),
        ),
        (
            InvestorStatus::KYCPending,
            Err(RWAError::AccreditationRequired),
        ),
        (
            InvestorStatus::Restricted,
            Err(RWAError::AccreditationRequired),
        ),
    ] {
        let buyer = Address::generate(&t.env);
        t.set_record(&buyer, t.record(status.clone(), Jurisdiction::US));
        assert_eq!(t.try_transfer(&t.gov1, &buyer, T), expected, "{status:?}");
    }
}

#[test]
fn only_listed_jurisdictions_can_receive() {
    let t = Token::new();
    for (jurisdiction, expected) in [
        (Jurisdiction::US, Ok(())),
        (Jurisdiction::SG, Ok(())),
        (Jurisdiction::EU, Ok(())),
        (Jurisdiction::UAE, Err(RWAError::JurisdictionRestricted)),
    ] {
        let buyer = Address::generate(&t.env);
        t.set_record(
            &buyer,
            t.record(InvestorStatus::Accredited, jurisdiction.clone()),
        );
        assert_eq!(
            t.try_transfer(&t.gov1, &buyer, T),
            expected,
            "{jurisdiction:?}"
        );
    }
}

#[test]
fn a_holding_period_blocks_an_early_resale() {
    let t = Token::new();
    let (a, b) = (t.buyer(), t.buyer());
    t.client.transfer(&t.gov1, &a, &(100 * T));
    t.with_restrictions(|r| r.min_holding_period = DAY);

    assert_eq!(
        t.try_transfer(&a, &b, T),
        Err(RWAError::HoldingPeriodNotMet)
    );
    t.later(0, DAY - 1);
    assert_eq!(
        t.try_transfer(&a, &b, T),
        Err(RWAError::HoldingPeriodNotMet)
    );
    t.later(0, 1);
    assert_eq!(t.try_transfer(&a, &b, T), Ok(()));
}

#[test]
fn ownership_limit_does_not_round_down() {
    let t = Token::new();
    let buyer = t.buyer();
    // Exactly 10% is allowed
    t.client.transfer(&t.gov1, &buyer, &(100_000 * T));
    t.later(0, DAY);
    // One unit more is not
    assert_eq!(
        t.try_transfer(&t.gov1, &buyer, 1),
        Err(RWAError::OwnershipLimitExceeded)
    );
}

#[test]
fn the_ownership_limit_also_stops_tokens_going_back_to_the_issuer() {
    let t = Token::new();
    let buyer = t.buyer();
    t.client.transfer(&t.gov1, &buyer, &(100 * T));
    // The issuer still holds far more than 10%. Governors would have to burn instead.
    assert_eq!(
        t.try_transfer(&buyer, &t.gov1, T),
        Err(RWAError::OwnershipLimitExceeded)
    );
}

#[test]
fn the_daily_limit_adds_up_and_resets_the_next_day() {
    let t = Token::new();
    let (a, b, c) = (t.buyer(), t.buyer(), t.buyer());
    t.client.transfer(&t.gov1, &a, &(100_000 * T));
    t.client.transfer(&a, &b, &(30_000 * T));
    t.client.transfer(&a, &c, &(40_000 * T));
    assert_eq!(t.client.balance(&b), 30_000 * T);

    // The issuer has used all of its 100,000 today
    assert_eq!(
        t.try_transfer(&t.gov1, &b, 1),
        Err(RWAError::DailyLimitExceeded)
    );
    t.later(17_280, DAY);
    assert_eq!(t.try_transfer(&t.gov1, &b, T), Ok(()));
}

#[test]
fn sending_more_than_the_balance_is_refused() {
    let t = Token::new();
    let (a, b) = (t.buyer(), t.buyer());
    t.client.transfer(&t.gov1, &a, &(10 * T));
    assert_eq!(
        t.try_transfer(&a, &b, 10 * T + 1),
        Err(RWAError::InsufficientBalance)
    );
}

#[test]
fn a_refused_transfer_changes_nothing_and_leaves_no_event() {
    let t = Token::new();
    let stranger = Address::generate(&t.env);
    let _ = t.try_transfer(&t.gov1, &stranger, T);
    assert_eq!(t.env.events().all().events().len(), 0);
    assert_eq!(t.client.balance(&t.gov1), SUPPLY);
    assert_eq!(t.client.balance(&stranger), 0);
}

// ============ 3. ALLOWANCES ============

#[test]
fn an_allowance_is_spent_by_transfer_from() {
    let t = Token::new();
    let (buyer, spender) = (t.buyer(), Address::generate(&t.env));
    t.client.approve(&t.gov1, &spender, &(100 * T), &1_100);
    t.client.transfer_from(&spender, &t.gov1, &buyer, &(60 * T));
    assert_eq!(t.client.allowance(&t.gov1, &spender), 40 * T);
    assert_eq!(t.client.balance(&buyer), 60 * T);
    assert_eq!(
        t.client
            .try_transfer_from(&spender, &t.gov1, &buyer, &(41 * T)),
        Err(Ok(RWAError::AllowanceExceeded))
    );
    // The rest is still usable up to the last ledger
    t.later(100, 0);
    t.client.transfer_from(&spender, &t.gov1, &buyer, &(40 * T));
    assert_eq!(t.client.allowance(&t.gov1, &spender), 0);
}

#[test]
fn approve_expires_at_the_given_ledger() {
    let t = Token::new(); // ledger 1,000
    let (buyer, spender) = (t.buyer(), Address::generate(&t.env));
    t.client.approve(&t.gov1, &spender, &(100 * T), &1_100);
    t.later(100, 0);
    assert_eq!(t.client.allowance(&t.gov1, &spender), 100 * T);
    t.later(1, 0);
    assert_eq!(t.client.allowance(&t.gov1, &spender), 0);
    assert_eq!(
        t.client.try_transfer_from(&spender, &t.gov1, &buyer, &T),
        Err(Ok(RWAError::AllowanceExceeded))
    );
    assert_eq!(
        t.client.try_approve(&t.gov1, &spender, &T, &1_100),
        Err(Ok(RWAError::InvalidExpiry))
    );
    assert_eq!(
        t.client.try_approve(&t.gov1, &spender, &-1, &2_000),
        Err(Ok(RWAError::InvalidAmount))
    );
}

#[test]
fn a_very_short_allowance_still_expires() {
    // Storage keeps an entry for at least 16 ledgers, so the contract has to check itself
    let t = Token::new();
    let spender = Address::generate(&t.env);
    t.client.approve(&t.gov1, &spender, &T, &1_003);
    t.later(4, 0);
    assert_eq!(t.client.allowance(&t.gov1, &spender), 0);
}

#[test]
fn transfer_from_rejects_zero_and_negative() {
    let t = Token::new();
    let victim = t.buyer();
    t.client.transfer(&t.gov1, &victim, &(100 * T));
    // In the first version a negative amount passed the allowance check and pulled
    // tokens out of the recipient, who never signed.
    for amount in [0, -1, -40 * T] {
        assert_eq!(
            t.client
                .try_transfer_from(&t.gov1, &t.gov1, &victim, &amount),
            Err(Ok(RWAError::InvalidAmount))
        );
    }
    assert_eq!(t.client.balance(&victim), 100 * T);
}

// ============ 4. TWO OF THREE GOVERNORS ============

/// Every action, with values that would visibly change something
fn every_action(t: &Token, target: &Address) -> std::vec::Vec<GovAction> {
    std::vec![
        GovAction::Mint(target.clone(), 5 * T),
        GovAction::Burn(t.gov1.clone(), 5 * T),
        GovAction::SetFrozen(target.clone(), true),
        GovAction::SetRecord(
            target.clone(),
            t.record(InvestorStatus::Accredited, Jurisdiction::US)
        ),
        GovAction::SetIdentityContract(target.clone()),
        GovAction::SetTradingHalted(true),
        GovAction::SetYieldToken(target.clone()),
    ]
}

type State = (
    i128,
    i128,
    bool,
    bool,
    bool,
    TransferRestrictions,
    Option<Address>,
);

fn state(t: &Token, target: &Address) -> State {
    (
        t.client.total_supply(),
        t.client.balance(target),
        t.client.is_frozen(target),
        t.client.try_get_kyc_status(target).is_ok(),
        t.client.is_trading_halted(),
        t.client.restrictions(),
        t.client.yield_token(),
    )
}

#[test]
fn one_governor_changes_nothing_alone() {
    let t = Token::new();
    let target = Address::generate(&t.env);
    let before = state(&t, &target);
    for action in every_action(&t, &target) {
        let id = t.client.propose(&t.gov1, &action, &100);
        assert_eq!(
            t.client.try_approve_proposal(&t.gov1, &id),
            Err(Ok(RWAError::AlreadyApproved))
        );
        assert_eq!(state(&t, &target), before, "{action:?}");
        assert!(!t.client.get_proposal(&id).executed);
    }
}

#[test]
fn second_approval_runs_the_action() {
    for i in 0..7 {
        let t = Token::new();
        let target = Address::generate(&t.env);
        let before = state(&t, &target);
        let action = every_action(&t, &target)[i].clone();
        let id = t.client.propose(&t.gov2, &action, &100);
        assert!(t.client.approve_proposal(&t.gov3, &id));
        assert_ne!(state(&t, &target), before, "{action:?}");

        let p = t.client.get_proposal(&id);
        assert!(p.executed);
        assert_eq!(p.approvals, vec![&t.env, t.gov2.clone(), t.gov3.clone()]);
        assert_eq!(p.action, action);
    }
}

#[test]
fn mint_and_burn_move_the_supply() {
    let t = Token::new();
    let user = Address::generate(&t.env);
    t.run(GovAction::Mint(user.clone(), 500 * T));
    assert_eq!(t.client.balance(&user), 500 * T);
    assert_eq!(t.client.total_supply(), SUPPLY + 500 * T);
    t.run(GovAction::Burn(user.clone(), 200 * T));
    assert_eq!(t.client.balance(&user), 300 * T);
    assert_eq!(t.client.total_supply(), SUPPLY + 300 * T);
}

#[test]
fn an_outsider_can_neither_propose_nor_approve() {
    let t = Token::new();
    let outsider = Address::generate(&t.env);
    let action = GovAction::SetTradingHalted(true);
    assert_eq!(
        t.client.try_propose(&outsider, &action, &100),
        Err(Ok(RWAError::NotGovernor))
    );
    let id = t.client.propose(&t.gov1, &action, &100);
    assert_eq!(
        t.client.try_approve_proposal(&outsider, &id),
        Err(Ok(RWAError::NotGovernor))
    );
    assert!(!t.client.is_trading_halted());
}

#[test]
fn an_approval_needs_the_governors_signature() {
    let t = Token::new();
    let id = t
        .client
        .propose(&t.gov1, &GovAction::SetTradingHalted(true), &100);
    // Governor 1 names governor 2, but only signs as itself
    let call = MockAuthInvoke {
        contract: &t.client.address,
        fn_name: "approve_proposal",
        args: (&t.gov2, id).into_val(&t.env),
        sub_invokes: &[],
    };
    let auth = [MockAuth {
        address: &t.gov1,
        invoke: &call,
    }];
    let as_gov1 = t.client.mock_auths(&auth);
    assert!(as_gov1.try_approve_proposal(&t.gov2, &id).is_err());
    assert!(!t.client.is_trading_halted());
}

#[test]
fn failed_action_leaves_proposal_pending() {
    let t = Token::new();
    let user = Address::generate(&t.env);
    let id = t
        .client
        .propose(&t.gov1, &GovAction::Burn(user.clone(), 10 * T), &100);
    assert_eq!(
        t.client.try_approve_proposal(&t.gov2, &id),
        Err(Ok(RWAError::InsufficientBalance))
    );
    let p = t.client.get_proposal(&id);
    assert!(!p.executed);
    assert_eq!(p.approvals.len(), 1);

    // Once it can succeed, the same proposal runs
    t.run(GovAction::Mint(user.clone(), 10 * T));
    assert!(t.client.approve_proposal(&t.gov2, &id));
    assert_eq!(t.client.balance(&user), 0);
}

#[test]
fn governor_amounts_must_be_positive() {
    let t = Token::new();
    for amount in [0, -5 * T] {
        for action in [
            GovAction::Mint(t.gov1.clone(), amount),
            GovAction::Burn(t.gov1.clone(), amount),
        ] {
            let id = t.client.propose(&t.gov1, &action, &100);
            assert_eq!(
                t.client.try_approve_proposal(&t.gov2, &id),
                Err(Ok(RWAError::InvalidAmount))
            );
        }
    }
    assert_eq!(t.client.total_supply(), SUPPLY);
}

#[test]
fn expired_proposal_does_nothing() {
    let t = Token::new();
    let action = GovAction::SetTradingHalted(true);
    let on_time = t.client.propose(&t.gov1, &action, &10);
    let late = t.client.propose(&t.gov1, &action, &9);
    t.later(10, 0);
    assert_eq!(
        t.client.try_approve_proposal(&t.gov2, &late),
        Err(Ok(RWAError::ProposalExpired))
    );
    assert!(!t.client.is_trading_halted());
    assert!(t.client.approve_proposal(&t.gov2, &on_time));
}

#[test]
fn executed_proposal_runs_once() {
    let t = Token::new();
    let user = Address::generate(&t.env);
    let id = t
        .client
        .propose(&t.gov1, &GovAction::Mint(user.clone(), 5 * T), &100);
    t.client.approve_proposal(&t.gov2, &id);
    assert_eq!(
        t.client.try_approve_proposal(&t.gov3, &id),
        Err(Ok(RWAError::ProposalAlreadyExecuted))
    );
    assert_eq!(t.client.balance(&user), 5 * T);
}

#[test]
fn an_unknown_proposal_is_not_found() {
    let t = Token::new();
    assert_eq!(
        t.client.try_approve_proposal(&t.gov1, &7),
        Err(Ok(RWAError::ProposalNotFound))
    );
    let id = t
        .client
        .propose(&t.gov1, &GovAction::SetTradingHalted(true), &1);
    assert_eq!((id, t.client.proposal_count()), (0, 1));
}

// ============ 5. YIELD ============

/// A token with a yield asset chosen and 1,000 units of it in governor 1's hands
fn with_yield(t: &Token) -> Address {
    let asset = t
        .env
        .register_stellar_asset_contract_v2(t.gov3.clone())
        .address();
    StellarAssetClient::new(&t.env, &asset).mint(&t.gov1, &(10_000 * T));
    t.run(GovAction::SetYieldToken(asset.clone()));
    asset
}

#[test]
fn yield_is_shared_by_holding() {
    let t = Token::new();
    let asset = with_yield(&t);
    let buyer = t.buyer();
    t.client.transfer(&t.gov1, &buyer, &(100_000 * T)); // 10%
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    assert_eq!(t.client.pending_yield(&buyer), 100 * T);
    assert_eq!(t.client.claim_yield(&buyer), 100 * T);
    assert_eq!(t.client.claim_yield(&buyer), 0);
    assert_eq!(TokenClient::new(&t.env, &asset).balance(&buyer), 100 * T);
    assert_eq!(t.client.claim_yield(&t.gov1), 900 * T);
}

#[test]
fn yield_is_not_claimable_twice_after_transfer() {
    let t = Token::new();
    let asset = with_yield(&t);
    let buyer = t.buyer();
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    assert_eq!(t.client.claim_yield(&t.gov1), 1_000 * T);
    t.client.transfer(&t.gov1, &buyer, &(100_000 * T));
    // The buyer did not hold the tokens at the deposit
    assert_eq!(t.client.pending_yield(&buyer), 0);
    assert_eq!(t.client.claim_yield(&buyer), 0);
    assert_eq!(
        TokenClient::new(&t.env, &asset).balance(&t.client.address),
        0
    );
}

#[test]
fn yield_stays_with_the_holder_who_sold() {
    let t = Token::new();
    with_yield(&t);
    let (a, b) = (t.buyer(), t.buyer());
    t.client.transfer(&t.gov1, &a, &(100_000 * T));
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    t.client.transfer(&a, &b, &(100_000 * T));
    assert_eq!(t.client.claim_yield(&a), 100 * T);
    assert_eq!(t.client.claim_yield(&b), 0);
}

#[test]
fn a_frozen_account_can_still_claim_yield() {
    let t = Token::new();
    with_yield(&t);
    let a = t.buyer();
    t.client.transfer(&t.gov1, &a, &(100_000 * T));
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    t.run(GovAction::SetFrozen(a.clone(), true));
    assert_eq!(t.client.claim_yield(&a), 100 * T);
}

#[test]
fn mint_and_burn_do_not_change_past_yield() {
    let t = Token::new();
    with_yield(&t);
    let user = Address::generate(&t.env);
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    t.run(GovAction::Mint(user.clone(), 100_000 * T));
    assert_eq!(t.client.pending_yield(&user), 0);
    t.run(GovAction::Burn(t.gov1.clone(), 500_000 * T));
    assert_eq!(t.client.pending_yield(&t.gov1), 1_000 * T);
}

#[test]
fn second_yield_token_is_refused() {
    let t = Token::new();
    with_yield(&t);
    let asset = with_yield(&t); // may still change: nothing deposited yet
    assert_eq!(t.client.yield_token(), Some(asset.clone()));
    t.client.deposit_yield(&t.gov1, &(10 * T));

    let other = Address::generate(&t.env);
    let id = t
        .client
        .propose(&t.gov1, &GovAction::SetYieldToken(other), &100);
    assert_eq!(
        t.client.try_approve_proposal(&t.gov2, &id),
        Err(Ok(RWAError::YieldTokenLocked))
    );
    assert_eq!(t.client.yield_token(), Some(asset));
}

#[test]
fn every_call_made_for_someone_needs_their_signature() {
    let t = Token::new();
    with_yield(&t);
    let (buyer, spender) = (t.buyer(), Address::generate(&t.env));
    let halt = GovAction::SetTradingHalted(true);
    t.client.approve(&t.gov1, &spender, &(100 * T), &1_100);
    t.client.deposit_yield(&t.gov1, &(1_000 * T));
    let id = t.client.propose(&t.gov1, &halt, &100);

    // Err(Err(_)) is the host's refusal. Err(Ok(_)) would be a rule of the contract.
    let c = t.client.mock_auths(&[]);
    let (from, gov2) = (&t.gov1, &t.gov2);
    assert!(matches!(c.try_transfer(from, &buyer, &T), Err(Err(_))));
    assert!(matches!(
        c.try_approve(from, &spender, &T, &1_100),
        Err(Err(_))
    ));
    assert!(matches!(
        c.try_transfer_from(&spender, from, &buyer, &T),
        Err(Err(_))
    ));
    assert!(matches!(c.try_claim_yield(from), Err(Err(_))));
    assert!(matches!(c.try_propose(from, &halt, &100), Err(Err(_))));
    assert!(matches!(c.try_approve_proposal(gov2, &id), Err(Err(_))));
    assert!(matches!(c.try_deposit_yield(from, &T), Err(Err(_))));

    // Signed, the same calls go through, so only the signature was missing.
    t.client.transfer(from, &buyer, &T);
    t.client.approve(from, &spender, &T, &1_100);
    t.client.transfer_from(&spender, from, &buyer, &T);
    assert_eq!(t.client.claim_yield(from), 1_000 * T);
    t.client.propose(from, &halt, &100);
    t.client.deposit_yield(from, &T);
    assert!(t.client.approve_proposal(gov2, &id));
}

#[test]
fn deposits_need_a_governor_a_token_and_an_amount() {
    let t = Token::new();
    assert_eq!(
        t.client.try_deposit_yield(&t.gov1, &T),
        Err(Ok(RWAError::YieldTokenNotSet))
    );
    assert_eq!(
        t.client.try_claim_yield(&t.gov1),
        Err(Ok(RWAError::YieldTokenNotSet))
    );
    with_yield(&t);
    let outsider = Address::generate(&t.env);
    assert_eq!(
        t.client.try_deposit_yield(&outsider, &T),
        Err(Ok(RWAError::NotGovernor))
    );
    for amount in [0, -T] {
        assert_eq!(
            t.client.try_deposit_yield(&t.gov1, &amount),
            Err(Ok(RWAError::InvalidAmount))
        );
    }
}

// ============ 6. WITH THE REAL IDENTITY CONTRACT ============

#[test]
fn both_sides_need_an_identity_token_once_linked() {
    let t = Token::new();
    let (a, b) = (t.buyer(), t.buyer());
    let identity = t.link_identity();
    let try_it = || t.try_transfer(&t.gov1, &a, T);

    assert_eq!(try_it(), Err(RWAError::IdentityRequired)); // neither
    identity.verify_user(&a, &nullifier(&t.env, 1));
    assert_eq!(try_it(), Err(RWAError::IdentityRequired)); // buyer only
    identity.verify_user(&t.gov1, &nullifier(&t.env, 2));
    assert_eq!(try_it(), Ok(()));
    assert_eq!(
        t.try_transfer(&t.gov1, &b, T),
        Err(RWAError::IdentityRequired)
    ); // sender only

    identity.revoke_user(&a);
    assert_eq!(try_it(), Err(RWAError::IdentityRequired));
}

#[test]
fn the_identity_contract_replaces_the_flag_on_the_record() {
    let t = Token::new();
    let buyer = Address::generate(&t.env);
    let mut record = t.record(InvestorStatus::Accredited, Jurisdiction::US);
    record.kyc_verified = false;
    t.set_record(&buyer, record);

    // Not linked: the flag decides
    assert_eq!(
        t.try_transfer(&t.gov1, &buyer, T),
        Err(RWAError::IdentityRequired)
    );
    let identity = t.link_identity();
    identity.verify_user(&t.gov1, &nullifier(&t.env, 1));
    identity.verify_user(&buyer, &nullifier(&t.env, 2));
    assert_eq!(t.try_transfer(&t.gov1, &buyer, T), Ok(()));
}
