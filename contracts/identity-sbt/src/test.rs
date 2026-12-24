extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, MockAuth, MockAuthInvoke};
use soroban_sdk::IntoVal;

fn setup(env: &Env) -> (Address, IdentitySBTClient<'_>) {
    let admin = Address::generate(env);
    let id = env.register(IdentitySBT, (&admin,));
    (admin, IdentitySBTClient::new(env, &id))
}

fn nullifier(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

#[test]
fn the_constructor_sets_the_admin() {
    let env = Env::default();
    let (admin, client) = setup(&env);
    assert_eq!(client.get_admin(), admin);
    assert_eq!(client.version(), 2);
}

#[test]
fn verifying_a_wallet_gives_it_an_identity_token() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, client) = setup(&env);
    let user = Address::generate(&env);

    assert!(!client.has_sbt(&user));
    client.verify_user(&user, &nullifier(&env, 1));
    assert!(client.has_sbt(&user));

    // Sending the same proof again changes nothing and is not an error.
    client.verify_user(&user, &nullifier(&env, 1));
    assert!(client.has_sbt(&user));
}

#[test]
fn only_the_admin_can_verify_or_revoke() {
    let env = Env::default();
    let (admin, client) = setup(&env);
    let user = Address::generate(&env);
    let n = nullifier(&env, 1);

    // Nobody signed
    assert!(client.try_verify_user(&user, &n).is_err());
    // The user signed for itself
    let call = MockAuthInvoke {
        contract: &client.address,
        fn_name: "verify_user",
        args: (&user, &n).into_val(&env),
        sub_invokes: &[],
    };
    let auth = [MockAuth {
        address: &user,
        invoke: &call,
    }];
    let as_user = client.mock_auths(&auth);
    assert!(as_user.try_verify_user(&user, &n).is_err());
    assert!(!client.has_sbt(&user));

    let call = MockAuthInvoke {
        contract: &client.address,
        fn_name: "verify_user",
        args: (&user, &n).into_val(&env),
        sub_invokes: &[],
    };
    let auth = [MockAuth {
        address: &admin,
        invoke: &call,
    }];
    let as_admin = client.mock_auths(&auth);
    as_admin.verify_user(&user, &n);
    assert!(client.has_sbt(&user));
    assert!(client.mock_auths(&[]).try_revoke_user(&user).is_err());
    assert!(client.has_sbt(&user));
}

#[test]
fn one_nullifier_one_wallet() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, client) = setup(&env);
    let (a, b) = (Address::generate(&env), Address::generate(&env));

    client.verify_user(&a, &nullifier(&env, 1));
    assert_eq!(
        client.try_verify_user(&b, &nullifier(&env, 1)),
        Err(Ok(IdentityError::PersonHasWallet))
    );
    assert!(!client.has_sbt(&b));
}

#[test]
fn one_wallet_one_nullifier() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, client) = setup(&env);
    let a = Address::generate(&env);

    client.verify_user(&a, &nullifier(&env, 1));
    assert_eq!(
        client.try_verify_user(&a, &nullifier(&env, 2)),
        Err(Ok(IdentityError::WalletHasPerson))
    );
    // The refused nullifier is still free for its own wallet.
    client.verify_user(&Address::generate(&env), &nullifier(&env, 2));
}

#[test]
fn revoked_wallet_cannot_reissue_itself() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, client) = setup(&env);
    let (a, b) = (Address::generate(&env), Address::generate(&env));

    client.verify_user(&a, &nullifier(&env, 1));
    client.revoke_user(&a);
    assert!(!client.has_sbt(&a));

    for n in [1, 2] {
        assert_eq!(
            client.try_verify_user(&a, &nullifier(&env, n)),
            Err(Ok(IdentityError::WalletRevoked))
        );
    }
    // The same person cannot come back with a new wallet either.
    assert_eq!(
        client.try_verify_user(&b, &nullifier(&env, 1)),
        Err(Ok(IdentityError::PersonHasWallet))
    );
}

#[test]
fn a_wallet_that_was_never_verified_cannot_be_revoked() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, client) = setup(&env);
    assert_eq!(
        client.try_revoke_user(&Address::generate(&env)),
        Err(Ok(IdentityError::NotVerified))
    );
}
