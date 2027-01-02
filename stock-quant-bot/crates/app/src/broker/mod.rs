//! Optional bridge from a paper session's journaled targets to a real Alpaca account.
//!
//!   qbot alpaca --session <id>             dry run: print the orders it would send
//!   qbot alpaca --session <id> --submit    send them to the Alpaca *paper* account
//!   ... --live --submit                    real money (also needs QBOT_ALLOW_LIVE=yes)
//!
//! Keys come from APCA_API_KEY_ID / APCA_API_SECRET_KEY (never from files in this repo).
//! Safety rails: a kill-switch file (data/KILL), a per-order size cap, a total-turnover cap,
//! a refusal when the account is blocked, idempotent client order ids (Alpaca rejects
//! duplicates, so running twice can't double-trade), and whole-share market-on-open orders
//! unless --fractional is given (fractional amounts go as plain day orders).
pub mod alpaca;

pub use alpaca::run;
