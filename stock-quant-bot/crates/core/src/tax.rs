//! Tax as a cost: FIFO lots, short/long-term split, a 30-day wash-sale rule, US-style
//! netting with loss carryforward and the $3,000 ordinary-income offset. Not tax advice:
//! rates are user inputs and the rules are simplified (see REPORT.md).

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct TaxModel {
    pub enabled: bool,
    /// Ordinary income bracket incl. 3.8% NIIT (holding <= 1 year).
    pub short_term_rate: f64,
    pub long_term_rate: f64,
    pub dividend_rate: f64,
    pub wash_sale: bool,
    /// Net capital loss deductible against ordinary income per year (US: $3,000).
    pub ordinary_offset: f64,
}

impl Default for TaxModel {
    fn default() -> Self {
        TaxModel { enabled: false, short_term_rate: 0.358, long_term_rate: 0.15, dividend_rate: 0.15, wash_sale: true, ordinary_offset: 3000.0 }
    }
}

#[derive(Clone, Debug)]
struct Lot { shares: f64, basis: f64, date: NaiveDate }

#[derive(Clone, Debug)]
struct LossSale { date: NaiveDate, shares: f64, loss_per_share: f64, long_term: bool }

#[derive(Default, Clone, Debug)]
pub struct TaxLedger {
    pub model: TaxModel,
    lots: HashMap<usize, VecDeque<Lot>>,
    recent_losses: HashMap<usize, Vec<LossSale>>,
    pub year_st: f64,
    pub year_lt: f64,
    pub year_div: f64,
    pub carry: f64,
    pub total_realized: f64,
    pub wash_disallowed: f64,
}

impl TaxLedger {
    pub fn new(model: TaxModel) -> Self { TaxLedger { model, ..Default::default() } }

    pub fn split(&mut self, idx: usize, ratio: f64) {
        if let Some(l) = self.lots.get_mut(&idx) {
            for lot in l.iter_mut() { lot.shares *= ratio; lot.basis /= ratio; }
        }
        if let Some(l) = self.recent_losses.get_mut(&idx) {
            for x in l.iter_mut() { x.shares *= ratio; x.loss_per_share /= ratio; }
        }
    }

    fn realize(&mut self, gain: f64, open: NaiveDate, date: NaiveDate, short: bool) -> bool {
        self.total_realized += gain;
        let lt = !short && (date - open).num_days() > 365;
        if lt { self.year_lt += gain } else { self.year_st += gain }
        lt
    }

    /// Buy `shares` (> 0): covers shorts first, then opens a long lot.
    pub fn buy(&mut self, idx: usize, shares: f64, cost_per_share: f64, date: NaiveDate) {
        let mut rem = shares;
        let mut realized = Vec::new();
        {
            let lots = self.lots.entry(idx).or_default();
            while rem > 1e-12 {
                let Some(front) = lots.front_mut() else { break };
                if front.shares >= 0.0 { break; }
                let q = rem.min(-front.shares);
                realized.push(((front.basis - cost_per_share) * q, front.date));
                front.shares += q;
                rem -= q;
                if front.shares.abs() < 1e-12 { lots.pop_front(); }
            }
        }
        for (g, d0) in realized { self.realize(g, d0, date, true); }
        if rem > 1e-12 {
            let mut basis = cost_per_share;
            if self.model.wash_sale { basis += self.wash_adjust(idx, rem, date); }
            self.lots.entry(idx).or_default().push_back(Lot { shares: rem, basis, date });
        }
    }

    /// Sell `shares` (> 0): closes long lots FIFO, then opens a short lot.
    pub fn sell(&mut self, idx: usize, shares: f64, proceeds_per_share: f64, date: NaiveDate) {
        let mut rem = shares;
        let mut realized = Vec::new();
        {
            let lots = self.lots.entry(idx).or_default();
            while rem > 1e-12 {
                let Some(front) = lots.front_mut() else { break };
                if front.shares <= 0.0 { break; }
                let q = rem.min(front.shares);
                realized.push(((proceeds_per_share - front.basis) * q, front.date, q));
                front.shares -= q;
                rem -= q;
                if front.shares < 1e-12 { lots.pop_front(); }
            }
        }
        for (g, d0, q) in realized {
            let lt = self.realize(g, d0, date, false);
            if g < 0.0 && self.model.wash_sale {
                self.recent_losses.entry(idx).or_default().push(LossSale { date, shares: q, loss_per_share: -g / q, long_term: lt });
            }
        }
        if rem > 1e-12 {
            self.lots.entry(idx).or_default().push_back(Lot { shares: -rem, basis: proceeds_per_share, date });
        }
    }

    /// Buying within 30 days after a loss sale disallows the loss; it moves into the new basis.
    fn wash_adjust(&mut self, idx: usize, shares: f64, date: NaiveDate) -> f64 {
        let Some(rl) = self.recent_losses.get_mut(&idx) else { return 0.0 };
        rl.retain(|x| (date - x.date).num_days() <= 30);
        let (mut add, mut need) = (0.0, shares);
        let mut undo_st = 0.0;
        let mut undo_lt = 0.0;
        while need > 1e-12 && !rl.is_empty() {
            let x = &mut rl[0];
            let q = need.min(x.shares);
            let dis = q * x.loss_per_share;
            add += dis;
            if x.long_term { undo_lt += dis } else { undo_st += dis }
            x.shares -= q;
            need -= q;
            if x.shares < 1e-12 { rl.remove(0); }
        }
        self.year_st += undo_st;
        self.year_lt += undo_lt;
        self.wash_disallowed += undo_st + undo_lt;
        add / shares
    }

    pub fn dividend(&mut self, amount: f64) { self.year_div += amount; }

    /// Tax due for the year (negative = refund from the ordinary-income offset); resets the year.
    pub fn year_end_tax(&mut self) -> f64 {
        let m = self.model.clone();
        let (mut st, mut lt, div) = (self.year_st, self.year_lt, self.year_div);
        self.year_st = 0.0; self.year_lt = 0.0; self.year_div = 0.0;
        if !m.enabled { return 0.0; }
        // carryforward offsets short-term gains first, then long-term
        let use_st = self.carry.min(st.max(0.0)); st -= use_st; self.carry -= use_st;
        let use_lt = self.carry.min(lt.max(0.0)); lt -= use_lt; self.carry -= use_lt;
        // net the buckets
        if st < 0.0 && lt > 0.0 { lt += st; st = 0.0; }
        if lt < 0.0 && st > 0.0 { st += lt; lt = 0.0; }
        let mut tax = 0.0;
        let net_loss = -(st.min(0.0) + lt.min(0.0));
        if net_loss > 0.0 {
            let offset = net_loss.min(m.ordinary_offset);
            tax -= offset * m.short_term_rate;
            self.carry += net_loss - offset;
        }
        tax += st.max(0.0) * m.short_term_rate + lt.max(0.0) * m.long_term_rate + div.max(0.0) * m.dividend_rate;
        tax
    }

    pub fn unrealized(&self, prices: &[f64]) -> f64 {
        let mut u = 0.0;
        for (idx, lots) in &self.lots {
            let p = prices[*idx];
            if !p.is_finite() { continue; }
            for l in lots { u += (p - l.basis) * l.shares; }
        }
        u
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn d(y: i32, m: u32, dd: u32) -> NaiveDate { NaiveDate::from_ymd_opt(y, m, dd).unwrap() }
    fn ledger() -> TaxLedger { TaxLedger::new(TaxModel { enabled: true, ..Default::default() }) }

    #[test]
    fn short_vs_long_term() {
        let mut l = ledger();
        l.buy(0, 10.0, 100.0, d(2020, 1, 2));
        l.sell(0, 5.0, 120.0, d(2020, 6, 1));   // ST +100
        l.sell(0, 5.0, 130.0, d(2021, 6, 1));   // LT +150
        assert!((l.year_st - 100.0).abs() < 1e-9);
        assert!((l.year_lt - 150.0).abs() < 1e-9);
    }
    #[test]
    fn wash_sale_moves_loss_into_basis() {
        let mut l = ledger();
        l.buy(0, 10.0, 100.0, d(2020, 1, 2));
        l.sell(0, 10.0, 90.0, d(2020, 3, 2));   // -100 loss
        assert!((l.year_st + 100.0).abs() < 1e-9);
        l.buy(0, 10.0, 91.0, d(2020, 3, 20));   // within 30 days
        assert!(l.year_st.abs() < 1e-9, "loss disallowed");
        assert!((l.wash_disallowed - 100.0).abs() < 1e-9);
        l.sell(0, 10.0, 91.0, d(2020, 6, 1));   // basis 101 -> -100 now
        assert!((l.year_st + 100.0).abs() < 1e-9);
    }
    #[test]
    fn netting_and_carryforward() {
        let mut l = ledger();
        l.year_st = -10_000.0;
        l.year_lt = 2_000.0;
        let tax = l.year_end_tax();                // net -8000: 3000 offset, 5000 carried
        assert!((tax + 3000.0 * 0.358).abs() < 1e-6, "{tax}");
        assert!((l.carry - 5000.0).abs() < 1e-9);
        l.year_st = 6000.0;
        let tax = l.year_end_tax();                // 1000 taxable ST
        assert!((tax - 1000.0 * 0.358).abs() < 1e-6, "{tax}");
        assert!(l.carry.abs() < 1e-9);
    }
    #[test]
    fn shorts_realize_short_term() {
        let mut l = ledger();
        l.sell(1, 10.0, 50.0, d(2020, 1, 2));
        l.buy(1, 10.0, 40.0, d(2022, 1, 2));
        assert!((l.year_st - 100.0).abs() < 1e-9);
    }
}
