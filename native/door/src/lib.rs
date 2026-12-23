// invariant: the door holds no rule of the product: each verb is one call of the system, answered by its value or by
// the system's own number for why not. What a held folder is and what is refused in it is decided by the brick that
// loads the door, `core/engine/system`. The keychain's acts alone hold one: they reach spwn's own service and nothing
// else, so no program that loads the door can read, write or delete another program's item (PLAN-TS amendment 84).
// The enclave's acts make, restore and use a key of this Mac's Secure Enclave and ask its owner by its sheet (PLAN-TS
// amendment 69): no act hands a private key out, and none keeps anything.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

#[cfg(target_os = "macos")]
mod cf;
#[cfg(target_os = "macos")]
mod field;
mod enclave;
mod keychain;
#[cfg(not(test))]
mod napi;
#[cfg(not(test))]
mod runtime;
mod verbs;

#[cfg(test)]
mod enclave_test;
#[cfg(test)]
mod keychain_test;
#[cfg(all(test, target_os = "macos"))]
mod unseen_test;
#[cfg(test)]
mod verbs_test;
