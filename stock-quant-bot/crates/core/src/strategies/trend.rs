//! Multi-lookback time-series momentum (trend following) on asset-class ETFs.
//!
//! Evidence: Moskowitz, Ooi & Pedersen (2012); Hurst, Ooi & Pedersen (2017); Faber (2007).
//! Construction per research/01 section 1:
//!   score = mean of five votes in {-1,+1}: sign(excess return over 21/63/126/252 days)
//!           and sign(close - SMA200).
//!   weight = max(score, 0) x inverse volatility (EWMA, centre of mass 60 days),
//!   normalised so a fully bullish book is the inverse-vol portfolio, then scaled to a
//!   10% volatility target (EWMA covariance, halflife 63 days), never above 1.0 gross.
//! Rebalanced weekly; the engine's band suppresses small changes.
use super::common::{excess_return, period_ends, Freq};
use crate::data::panel::Panel;
use crate::data::universe::TREND_ETFS;
use crate::engine::Targets;
use crate::mat::{ewm_std, rolling_mean};

pub fn trend_scores(p: &Panel, cols: &[usize], t: usize, sma: &[Vec<f64>]) -> Vec<f64> {
    cols.iter().enumerate().map(|(k, &c)| {
        if t < 252 || !p.tr.get(t - 252, c).is_finite() || !sma[k][t].is_finite() { return f64::NAN; }
        let mut s = 0.0;
        for lb in [21, 63, 126, 252] {
            let e = excess_return(p, c, t, lb, 0);
            if e.is_finite() { s += e.signum(); }
        }
        s += (p.close.get(t, c) - sma[k][t]).signum();
        s / 5.0
    }).collect()
}

pub fn trend_etf(p: &Panel, target_vol: f64) -> Targets {
    let cols: Vec<usize> = TREND_ETFS.iter().filter_map(|t| p.col(t)).collect();
    let rets = p.returns();
    let alpha = 1.0 / (1.0 + 60.0);
    let vols: Vec<Vec<f64>> = cols.iter().map(|&c| ewm_std(rets.col(c), alpha, 60).iter().map(|v| v * 252f64.sqrt()).collect()).collect();
    let sma: Vec<Vec<f64>> = cols.iter().map(|&c| rolling_mean(p.close.col(c), 200, 200)).collect();
    let lam = 0.5f64.powf(1.0 / 63.0);
    let mut out = Targets::new(p.n());
    for t in period_ends(p, Freq::Week) {
        let score = trend_scores(p, &cols, t, &sma);
        let ok: Vec<usize> = (0..cols.len()).filter(|&k| score[k].is_finite() && vols[k][t] > 0.0).collect();
        if ok.len() < 3 { continue; }
        let inv_sum: f64 = ok.iter().map(|&k| 1.0 / vols[k][t]).sum();
        let mut w = vec![0.0; cols.len()];
        for &k in &ok { w[k] = score[k].max(0.0) / vols[k][t] / inv_sum; }
        let gross: f64 = w.iter().sum();
        let mut row = vec![0.0; p.n()];
        if gross > 0.0 {
            // EWMA covariance over the last 252 days of the held assets
            let held: Vec<usize> = (0..cols.len()).filter(|&k| w[k] > 0.0).collect();
            let lo = t.saturating_sub(251);
            let len = t + 1 - lo;
            let wts: Vec<f64> = (0..len).map(|j| lam.powi((len - 1 - j) as i32)).collect();
            let wsum: f64 = wts.iter().sum();
            let x: Vec<Vec<f64>> = held.iter().map(|&k| (lo..=t).map(|r| { let v = rets.get(r, cols[k]); if v.is_finite() { v } else { 0.0 } }).collect()).collect();
            let means: Vec<f64> = x.iter().map(|s| s.iter().zip(&wts).map(|(a, b)| a * b).sum::<f64>() / wsum).collect();
            let mut var = 0.0;
            for (a, &ka) in held.iter().enumerate() {
                for (b, &kb) in held.iter().enumerate() {
                    let cov: f64 = (0..len).map(|j| wts[j] * (x[a][j] - means[a]) * (x[b][j] - means[b])).sum::<f64>() / wsum * 252.0;
                    var += w[ka] * w[kb] * cov;
                }
            }
            let pvol = var.max(1e-12).sqrt();
            let scale = (target_vol / pvol).min(1.0 / gross);
            for k in 0..cols.len() { row[cols[k]] = w[k] * scale; }
        }
        out.set(t, row);
    }
    out
}
