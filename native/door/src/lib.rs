// invariant: the door holds no rule of the product: each verb is one call of the system, answered by its value or by
// the system's own number for why not. What a held folder is and what is refused in it is decided by the brick that
// loads the door, `core/engine/system`.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

#[cfg(not(test))]
mod napi;
#[cfg(not(test))]
mod runtime;
mod verbs;

#[cfg(test)]
mod verbs_test;
