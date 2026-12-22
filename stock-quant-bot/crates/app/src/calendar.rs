//! NYSE trading calendar (regular sessions, holidays, 1 p.m. early closes) in New York time.
//!
//! Rules: New Year's Day, MLK Day, Presidents' Day, Good Friday, Memorial Day, Juneteenth
//! (from 2022), Independence Day, Labor Day, Thanksgiving, Christmas; Saturday holidays are
//! observed on Friday and Sunday holidays on Monday (except New Year's Day on a Saturday,
//! which is not observed). Early closes at 13:00 on July 3, the day after Thanksgiving and
//! Christmas Eve when those are trading days. Unscheduled closures are listed explicitly.
//!
//! The `m_*` functions at the end extend this to every [`Market`] for the live runner:
//! - **eu** (Xetra, Europe/Berlin): sessions 09:00-17:30 on weekdays except New Year's Day,
//!   Good Friday, Easter Monday, May 1, Dec 24, 25, 26 and 31; the last one of the year ends at
//!   14:00 ([`xetra_early_close`]). EU strategies read US signals
//!   (SPY) known before the next Xetra open, so a Xetra bar d is *settled* 20 minutes after the
//!   last NYSE close before the next Xetra session (normally the same day's 16:00 New York
//!   close, 22:20 CET; on Dec 23, 2026 it is the Dec 24 half-day close), exactly what the
//!   backtest's look-ahead-free alignment shows row d. Orders fill at the next Xetra open.
//! - **crypto** (UTC): one bar per calendar day, 00:00-24:00 UTC; bar d is settled at 00:05 UTC
//!   on d+1 and its orders fill at the open of bar d+1 (00:00 UTC; the runner books them at
//!   that bar's open, a few minutes before the signal is computed - a deliberate
//!   approximation, as the daily open is the only intraday price in the data).
//! - **us**: the NYSE functions above (settled = close + 20 minutes).
use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, TimeZone, Utc, Weekday};
use chrono_tz::America::New_York;
use chrono_tz::Europe::Berlin;
use chrono_tz::Tz;
use qbot_core::market::Market;

/// One-off closures (national days of mourning etc.).
const SPECIAL_CLOSURES: &[(i32, u32, u32)] = &[(2012, 10, 29), (2012, 10, 30), (2018, 12, 5), (2025, 1, 9)];

fn nth_weekday(y: i32, m: u32, wd: Weekday, n: u32) -> NaiveDate {
    let first = NaiveDate::from_ymd_opt(y, m, 1).unwrap();
    let offset = (7 + wd.num_days_from_monday() as i64 - first.weekday().num_days_from_monday() as i64) % 7;
    first + Duration::days(offset + 7 * (n as i64 - 1))
}

fn last_weekday(y: i32, m: u32, wd: Weekday) -> NaiveDate {
    let next = if m == 12 { NaiveDate::from_ymd_opt(y + 1, 1, 1) } else { NaiveDate::from_ymd_opt(y, m + 1, 1) }.unwrap();
    let mut d = next - Duration::days(1);
    while d.weekday() != wd { d -= Duration::days(1); }
    d
}

/// Easter Sunday (anonymous Gregorian algorithm).
fn easter(y: i32) -> NaiveDate {
    let a = y % 19;
    let b = y / 100;
    let c = y % 100;
    let d = b / 4;
    let e = b % 4;
    let f = (b + 8) / 25;
    let g = (b - f + 1) / 3;
    let h = (19 * a + b - d - g + 15) % 30;
    let i = c / 4;
    let k = c % 4;
    let l = (32 + 2 * e + 2 * i - h - k) % 7;
    let m = (a + 11 * h + 22 * l) / 451;
    let month = (h + l - 7 * m + 114) / 31;
    let day = (h + l - 7 * m + 114) % 31 + 1;
    NaiveDate::from_ymd_opt(y, month as u32, day as u32).unwrap()
}

fn observed(d: NaiveDate) -> Option<NaiveDate> {
    match d.weekday() {
        Weekday::Sat => Some(d - Duration::days(1)),
        Weekday::Sun => Some(d + Duration::days(1)),
        _ => Some(d),
    }
}

pub fn holidays(y: i32) -> Vec<NaiveDate> {
    let ymd = |m, d| NaiveDate::from_ymd_opt(y, m, d).unwrap();
    let mut h = Vec::new();
    let ny = ymd(1, 1);
    match ny.weekday() {
        Weekday::Sun => h.push(ny + Duration::days(1)),
        Weekday::Sat => {}
        _ => h.push(ny),
    }
    h.push(nth_weekday(y, 1, Weekday::Mon, 3));
    h.push(nth_weekday(y, 2, Weekday::Mon, 3));
    h.push(easter(y) - Duration::days(2));
    h.push(last_weekday(y, 5, Weekday::Mon));
    if y >= 2022 { h.extend(observed(ymd(6, 19))); }
    h.extend(observed(ymd(7, 4)));
    h.push(nth_weekday(y, 9, Weekday::Mon, 1));
    h.push(nth_weekday(y, 11, Weekday::Thu, 4));
    h.extend(observed(ymd(12, 25)));
    for (yy, m, d) in SPECIAL_CLOSURES { if *yy == y { h.push(ymd(*m, *d)); } }
    h
}

pub fn is_trading_day(d: NaiveDate) -> bool {
    !matches!(d.weekday(), Weekday::Sat | Weekday::Sun) && !holidays(d.year()).contains(&d)
}

pub fn close_time(d: NaiveDate) -> NaiveTime {
    let y = d.year();
    let early = [
        NaiveDate::from_ymd_opt(y, 7, 3).unwrap(),
        nth_weekday(y, 11, Weekday::Thu, 4) + Duration::days(1),
        NaiveDate::from_ymd_opt(y, 12, 24).unwrap(),
    ];
    if early.contains(&d) { NaiveTime::from_hms_opt(13, 0, 0).unwrap() } else { NaiveTime::from_hms_opt(16, 0, 0).unwrap() }
}

pub fn now_ny() -> DateTime<Tz> { Utc::now().with_timezone(&New_York) }

pub fn at_ny(d: NaiveDate, t: NaiveTime) -> DateTime<Tz> {
    New_York.from_local_datetime(&d.and_time(t)).earliest().expect("valid NY time")
}

pub fn open_dt(d: NaiveDate) -> DateTime<Tz> { at_ny(d, NaiveTime::from_hms_opt(9, 30, 0).unwrap()) }
pub fn close_dt(d: NaiveDate) -> DateTime<Tz> { at_ny(d, close_time(d)) }

pub fn is_open(now: DateTime<Tz>) -> bool {
    let d = now.date_naive();
    is_trading_day(d) && now >= open_dt(d) && now < close_dt(d)
}

pub fn next_trading_day(d: NaiveDate) -> NaiveDate {
    let mut x = d + Duration::days(1);
    while !is_trading_day(x) { x += Duration::days(1); }
    x
}

pub fn prev_trading_day(d: NaiveDate) -> NaiveDate {
    let mut x = d - Duration::days(1);
    while !is_trading_day(x) { x -= Duration::days(1); }
    x
}

/// Next regular open strictly after `now`.
pub fn next_open(now: DateTime<Tz>) -> DateTime<Tz> {
    let d = now.date_naive();
    if is_trading_day(d) && now < open_dt(d) { open_dt(d) } else { open_dt(next_trading_day(d)) }
}

/// Next close at or after `now` (today's if the market hasn't closed yet).
pub fn next_close(now: DateTime<Tz>) -> DateTime<Tz> {
    let d = now.date_naive();
    if is_trading_day(d) && now < close_dt(d) { close_dt(d) } else { close_dt(next_trading_day(d)) }
}

/// The most recent session whose close has passed (the last complete daily bar).
pub fn last_completed_session(now: DateTime<Tz>) -> NaiveDate {
    let d = now.date_naive();
    if is_trading_day(d) && now >= close_dt(d) { d } else { prev_trading_day(d) }
}

// ---- Xetra ---------------------------------------------------------------------------
pub fn xetra_holidays(y: i32) -> Vec<NaiveDate> {
    let ymd = |m, d| NaiveDate::from_ymd_opt(y, m, d).unwrap();
    let e = easter(y);
    vec![ymd(1, 1), e - Duration::days(2), e + Duration::days(1), ymd(5, 1), ymd(12, 24), ymd(12, 25), ymd(12, 26), ymd(12, 31)]
}

pub fn xetra_is_trading_day(d: NaiveDate) -> bool {
    !matches!(d.weekday(), Weekday::Sat | Weekday::Sun) && !xetra_holidays(d.year()).contains(&d)
}

/// Xetra closes at 14:00 on its last trading day of the year (normally 30 December).
/// 2026: <https://live.deutsche-boerse.com/en/handeln/trading-calendar> ("December 30: Shortened
/// trading hours until 2:00 p.m."). The exchange's 2025 notice gives the phases: closing auction
/// call from 14:00, first price from 14:05 (on other days the call starts at 17:30)
/// <https://www.xetra.com/resource/blob/4580822/30fbe90c6edd9e19d5d260d05f80e18e/data/Bekanntmachung%20zur%20Jahresschlussb%C3%B6rse%202025.pdf>
pub fn xetra_early_close(d: NaiveDate) -> bool {
    xetra_is_trading_day(d) && m_next_session(Market::Eu, d).year() != d.year()
}

fn at_berlin(d: NaiveDate, h: u32, m: u32) -> DateTime<Tz> {
    Berlin.from_local_datetime(&d.and_time(NaiveTime::from_hms_opt(h, m, 0).unwrap())).earliest().expect("valid Berlin time")
}

// ---- any market -----------------------------------------------------------------------
/// The market's local time zone (used for display and for "today").
pub fn tz(m: Market) -> Tz {
    match m { Market::Us => New_York, Market::Eu | Market::Mixed => Berlin, Market::Crypto => chrono_tz::UTC }
}

/// The market's calendar date at `now`.
pub fn m_today(m: Market, now: DateTime<Utc>) -> NaiveDate { now.with_timezone(&tz(m)).date_naive() }

pub fn m_is_session(m: Market, d: NaiveDate) -> bool {
    match m { Market::Us => is_trading_day(d), Market::Eu | Market::Mixed => xetra_is_trading_day(d), Market::Crypto => true }
}

pub fn m_next_session(m: Market, d: NaiveDate) -> NaiveDate {
    let mut x = d + Duration::days(1);
    while !m_is_session(m, x) { x += Duration::days(1); }
    x
}

pub fn m_prev_session(m: Market, d: NaiveDate) -> NaiveDate {
    let mut x = d - Duration::days(1);
    while !m_is_session(m, x) { x -= Duration::days(1); }
    x
}

/// Opening time of session `d` (orders queued from the previous bar fill here).
pub fn m_open(m: Market, d: NaiveDate) -> DateTime<Utc> {
    match m {
        Market::Us => open_dt(d).with_timezone(&Utc),
        Market::Eu | Market::Mixed => at_berlin(d, 9, 0).with_timezone(&Utc),
        Market::Crypto => Utc.from_utc_datetime(&d.and_time(NaiveTime::MIN)),
    }
}

/// Closing time of session `d`.
pub fn m_close(m: Market, d: NaiveDate) -> DateTime<Utc> {
    match m {
        Market::Us => close_dt(d).with_timezone(&Utc),
        Market::Eu | Market::Mixed => {
            let (h, min) = if xetra_early_close(d) { (14, 0) } else { (17, 30) };
            at_berlin(d, h, min).with_timezone(&Utc)
        }
        Market::Crypto => m_open(m, d + Duration::days(1)),
    }
}

/// When the orders for session `d` fill: its open, or its close in the mixed account.
pub fn m_trade_time(m: Market, d: NaiveDate) -> DateTime<Utc> {
    if m == Market::Mixed { m_close(m, d) } else { m_open(m, d) }
}

/// When bar `d` is final for signals (see the module doc).
pub fn m_settled_at(m: Market, d: NaiveDate) -> DateTime<Utc> {
    match m {
        Market::Us => (close_dt(d) + Duration::minutes(20)).with_timezone(&Utc),
        Market::Eu => {
            let us_close = eu_signal_day(d).map(|u| close_dt(u).with_timezone(&Utc)).unwrap_or(DateTime::<Utc>::MIN_UTC);
            m_close(m, d).max(us_close) + Duration::minutes(20)
        }
        Market::Crypto => m_close(m, d) + Duration::minutes(5),
        // the crypto half of bar `d` closes last, at 00:00 UTC that night
        Market::Mixed => m_settled_at(Market::Crypto, d),
    }
}

/// The NYSE session whose close an EU signal at Xetra session `d` reads last: the latest US
/// trading day u with d <= u < the next Xetra session (None if the US is closed throughout).
pub fn eu_signal_day(d: NaiveDate) -> Option<NaiveDate> {
    let next = m_next_session(Market::Eu, d);
    let mut u = next - Duration::days(1);
    while u >= d {
        if is_trading_day(u) { return Some(u); }
        u -= Duration::days(1);
    }
    None
}

/// The latest session whose bar is settled at `now`.
pub fn m_last_settled(m: Market, now: DateTime<Utc>) -> NaiveDate {
    let mut d = m_today(m, now) + Duration::days(1);
    while !(m_is_session(m, d) && m_settled_at(m, d) <= now) { d -= Duration::days(1); }
    d
}

pub fn m_is_open(m: Market, now: DateTime<Utc>) -> bool {
    let d = m_today(m, now);
    m_is_session(m, d) && now >= m_open(m, d) && now < m_close(m, d)
}

/// Next open strictly after `now`.
pub fn m_next_open(m: Market, now: DateTime<Utc>) -> DateTime<Utc> {
    let mut d = m_today(m, now);
    loop {
        if m_is_session(m, d) && m_open(m, d) > now { return m_open(m, d); }
        d += Duration::days(1);
    }
}

/// The next session whose orders can still be placed at `now` (see [`m_trade_time`]).
pub fn m_next_trade_day(m: Market, now: DateTime<Utc>) -> NaiveDate {
    let mut d = m_today(m, now);
    while !(m_is_session(m, d) && m_trade_time(m, d) > now) { d += Duration::days(1); }
    d
}

#[cfg(test)]
mod tests {
    use super::*;
    fn d(y: i32, m: u32, dd: u32) -> NaiveDate { NaiveDate::from_ymd_opt(y, m, dd).unwrap() }
    #[test]
    fn known_holidays() {
        assert!(!is_trading_day(d(2026, 4, 3)));   // Good Friday 2026
        assert!(!is_trading_day(d(2026, 7, 3)));   // July 4 2026 is a Saturday -> observed Fri
        assert!(!is_trading_day(d(2026, 11, 26))); // Thanksgiving
        assert!(!is_trading_day(d(2026, 12, 25)));
        assert!(!is_trading_day(d(2027, 6, 18)));  // Juneteenth 2027 (Sat) -> Fri
        assert!(!is_trading_day(d(2022, 1, 17)));  // MLK
        assert!(is_trading_day(d(2022, 12, 30)));  // NY 2023 on Sunday -> Mon Jan 2
        assert!(!is_trading_day(d(2023, 1, 2)));
        assert!(is_trading_day(d(2021, 12, 31)));  // NY 2022 on Saturday: not observed
        assert!(is_trading_day(d(2026, 12, 21)));
    }
    #[test]
    fn early_closes() {
        assert_eq!(close_time(d(2026, 11, 27)), NaiveTime::from_hms_opt(13, 0, 0).unwrap());
        assert_eq!(close_time(d(2026, 12, 24)), NaiveTime::from_hms_opt(13, 0, 0).unwrap());
        assert_eq!(close_time(d(2026, 12, 23)), NaiveTime::from_hms_opt(16, 0, 0).unwrap());
    }
    #[test]
    fn next_open_skips_weekend() {
        let fri_eve = at_ny(d(2026, 12, 18), NaiveTime::from_hms_opt(17, 0, 0).unwrap());
        assert_eq!(next_open(fri_eve).date_naive(), d(2026, 12, 21));
        assert_eq!(last_completed_session(fri_eve), d(2026, 12, 18));
        let sun = at_ny(d(2026, 12, 20), NaiveTime::from_hms_opt(12, 0, 0).unwrap());
        assert_eq!(last_completed_session(sun), d(2026, 12, 18));
        assert!(!is_open(sun));
    }
    #[test]
    fn other_markets() {
        let t = |y, mo, dd, h, mi| Utc.with_ymd_and_hms(y, mo, dd, h, mi, 0).unwrap();
        // Xetra: Christmas week 2026 (Thu 24, Fri 25 closed; Mon 28 open; Thu 31 closed)
        assert!(!xetra_is_trading_day(d(2026, 12, 24)) && !xetra_is_trading_day(d(2026, 12, 25)));
        assert!(xetra_is_trading_day(d(2026, 12, 28)) && !xetra_is_trading_day(d(2026, 12, 31)));
        assert!(!xetra_is_trading_day(d(2026, 4, 6))); // Easter Monday
        assert_eq!(m_next_session(Market::Eu, d(2026, 12, 23)), d(2026, 12, 28));
        // the Xetra bar of Mon 21 Dec settles after the US close (22:00 CET), not at 17:30
        assert_eq!(m_last_settled(Market::Eu, t(2026, 12, 21, 18, 0)), d(2026, 12, 18));
        assert_eq!(m_last_settled(Market::Eu, t(2026, 12, 21, 21, 21)), d(2026, 12, 21));
        // Dec 23: the next Xetra session is Dec 28, so the signal waits for the US Dec 24 close
        assert_eq!(eu_signal_day(d(2026, 12, 23)), Some(d(2026, 12, 24)));
        assert_eq!(m_last_settled(Market::Eu, t(2026, 12, 23, 23, 0)), d(2026, 12, 22));
        assert_eq!(m_last_settled(Market::Eu, t(2026, 12, 24, 18, 21)), d(2026, 12, 23));
        // Easter 2026: Xetra closed Fri 3 and Mon 6, NYSE only Fri 3 -> the Apr 2 bar waits for Apr 6
        assert_eq!(eu_signal_day(d(2026, 4, 2)), Some(d(2026, 4, 6)));
        assert!(m_is_open(Market::Eu, t(2026, 12, 21, 8, 30)) && !m_is_open(Market::Eu, t(2026, 12, 21, 16, 31)));
        assert_eq!(m_next_open(Market::Eu, t(2026, 12, 23, 17, 0)), t(2026, 12, 28, 8, 0));
        // crypto: every day; yesterday's bar settles at 00:05 UTC
        assert_eq!(m_last_settled(Market::Crypto, t(2026, 12, 21, 0, 4)), d(2026, 12, 19));
        assert_eq!(m_last_settled(Market::Crypto, t(2026, 12, 21, 0, 6)), d(2026, 12, 20));
        assert_eq!(m_next_open(Market::Crypto, t(2026, 12, 21, 0, 6)), t(2026, 12, 22, 0, 0));
        assert!(m_is_open(Market::Crypto, t(2026, 12, 26, 12, 0)));
        // mixed: Xetra days, filled at the 17:30 Berlin close, each bar settled at 00:05 UTC
        assert_eq!(m_trade_time(Market::Mixed, d(2026, 12, 21)), t(2026, 12, 21, 16, 30));
        assert_eq!(m_trade_time(Market::Mixed, d(2026, 7, 1)), t(2026, 7, 1, 15, 30));
        assert_eq!(m_last_settled(Market::Mixed, t(2026, 12, 22, 0, 4)), d(2026, 12, 18));
        assert_eq!(m_last_settled(Market::Mixed, t(2026, 12, 22, 0, 5)), d(2026, 12, 21));
        assert_eq!(m_last_settled(Market::Mixed, t(2026, 12, 20, 12, 0)), d(2026, 12, 18));
        assert_eq!(m_next_trade_day(Market::Mixed, t(2026, 12, 21, 16, 29)), d(2026, 12, 21));
        assert_eq!(m_next_trade_day(Market::Mixed, t(2026, 12, 21, 16, 30)), d(2026, 12, 22));
        assert_eq!(m_next_trade_day(Market::Mixed, t(2026, 12, 23, 17, 0)), d(2026, 12, 28));
        assert_eq!(m_next_trade_day(Market::Crypto, t(2026, 12, 21, 0, 6)), d(2026, 12, 22));
        // the last Xetra day of the year closes at 14:00: 30 December, or the Friday before it
        for (last, before) in [(d(2026, 12, 30), d(2026, 12, 29)), (d(2028, 12, 29), d(2028, 12, 28))] {
            assert!(xetra_early_close(last) && !xetra_early_close(before) && !xetra_early_close(last + Duration::days(1)));
            for m in [Market::Eu, Market::Mixed] {
                assert_eq!(m_close(m, last), t(last.year(), 12, last.day(), 13, 0));
                assert_eq!(m_close(m, before), t(last.year(), 12, before.day(), 16, 30));
            }
        }
        assert!(m_is_open(Market::Eu, t(2026, 12, 30, 12, 59)) && !m_is_open(Market::Eu, t(2026, 12, 30, 13, 0)));
        assert_eq!(m_trade_time(Market::Mixed, d(2026, 12, 30)), t(2026, 12, 30, 13, 0));
        assert_eq!(m_next_trade_day(Market::Mixed, t(2026, 12, 30, 12, 59)), d(2026, 12, 30));
        assert_eq!(m_next_trade_day(Market::Mixed, t(2026, 12, 30, 13, 0)), d(2027, 1, 4));
        // the EU signal still waits for the last US close before the next Xetra open
        assert_eq!(m_settled_at(Market::Eu, d(2026, 12, 30)), t(2026, 12, 31, 21, 20));
        // US through the generic functions equals the NYSE ones
        let now = t(2026, 12, 21, 21, 30);
        assert_eq!(m_last_settled(Market::Us, now), last_completed_session(now.with_timezone(&New_York)));
        assert_eq!(m_next_open(Market::Us, now), next_open(now.with_timezone(&New_York)).with_timezone(&Utc));
    }
    #[test]
    fn xetra_matches_history() {
        // the calendar must match the traded XEON.DE bars from 2022 on (Whit Monday and Oct 3
        // are sessions; Yahoo has no Xetra bars on those days before 2022, and one zero-volume
        // quote on 2015-12-25, so earlier years aren't compared)
        let path = std::path::Path::new("../../data/eu/prices/XEON.DE.csv");
        let Ok(bars) = qbot_core::data::yahoo::read_csv(path) else { return };
        let days: std::collections::BTreeSet<NaiveDate> = bars.iter().map(|b| b.date).filter(|x| (2022..=2025).contains(&x.year())).collect();
        let mut x = d(2022, 1, 1);
        while x <= d(2025, 12, 31) {
            assert_eq!(xetra_is_trading_day(x), days.contains(&x), "{x}");
            x += Duration::days(1);
        }
    }
    #[test]
    fn matches_spy_history() {
        // every SPY trading day in a sample year must be a trading day here, and vice versa
        let path = std::path::Path::new("../../data/prices/SPY.csv");
        let Ok(bars) = qbot_core::data::yahoo::read_csv(path) else { return };
        let days: std::collections::BTreeSet<NaiveDate> = bars.iter().map(|b| b.date).filter(|x| x.year() >= 2010 && x.year() <= 2025).collect();
        let mut x = d(2010, 1, 1);
        while x <= d(2025, 12, 31) {
            assert_eq!(is_trading_day(x), days.contains(&x), "{x}");
            x += Duration::days(1);
        }
    }
}
