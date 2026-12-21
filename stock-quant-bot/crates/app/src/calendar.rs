//! NYSE trading calendar (regular sessions, holidays, 1 p.m. early closes) in New York time.
//!
//! Rules: New Year's Day, MLK Day, Presidents' Day, Good Friday, Memorial Day, Juneteenth
//! (from 2022), Independence Day, Labor Day, Thanksgiving, Christmas; Saturday holidays are
//! observed on Friday and Sunday holidays on Monday (except New Year's Day on a Saturday,
//! which is not observed). Early closes at 13:00 on July 3, the day after Thanksgiving and
//! Christmas Eve when those are trading days. Unscheduled closures are listed explicitly.
use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, TimeZone, Utc, Weekday};
use chrono_tz::America::New_York;
use chrono_tz::Tz;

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
