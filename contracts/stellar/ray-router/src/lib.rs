//! RayRouter, Ray's Stellar contract. It turns an Owner's approval into one Circle CCTP message
//! per Leg, and each message names the Owner by its ed25519 key (docs/ray.md).
#![no_std]

mod owner;

pub use owner::owner_key;
