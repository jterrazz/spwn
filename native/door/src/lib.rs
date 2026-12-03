// invariant: the door holds no rule of the product: each verb is one call of the system, answered by its value or by
// the system's own number for why not. What a held folder is and what is refused in it is decided by the brick that
// loads the door, `core/engine/system`. The keychain's acts alone hold one: they reach spwn's own service and nothing
// else, so no program that loads the door can read, write or delete another program's item (PLAN-TS amendment 84).
#![cfg_attr(not(test), no_std)]

extern crate alloc;

mod keychain;
#[cfg(not(test))]
mod napi;
#[cfg(not(test))]
mod runtime;
mod verbs;

#[cfg(test)]
mod keychain_test;
#[cfg(test)]
mod verbs_test;
