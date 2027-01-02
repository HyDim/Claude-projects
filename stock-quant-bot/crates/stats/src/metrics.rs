//! Performance metrics for a daily equity curve.
//!
//! Definitions follow `research/03-validation-sizing-risk.md`, section C4.
//! Conventions:
//! * daily data, 252 periods per year ([`PERIODS_PER_YEAR`]) unless a `*_ppy` variant is
//!   given the market's own count (365 for 7-day crypto bars);
//! * returns are simple returns `r_t = V_t / V_{t−1} − 1`;
//! * drawdowns are **non-positive fractions** (−0.25 = 25 % below the peak);
//! * every function skips non-finite values and returns `f64::NAN` when a
//!   quantity is undefined. Nothing panics on empty or constant input.

use crate::util::{self, align_end, excess, finite, mean, returns_from_equity, std_dev};
pub use crate::util::PERIODS_PER_YEAR;

/// Drawdown series `DD_t = V_t / max_{s≤t} V_s − 1` (≤ 0).
///
/// Non-finite equity points give `NaN` at that index and do not update the
/// running peak. Points before the first positive finite value are `NaN`.
/// Source: standard definition (research file C4, "Max DD").
pub fn drawdown_series(equity: &[f64]) -> Vec<f64> {
    let mut peak = f64::NAN;
    equity
        .iter()
        .map(|&v| {
            if !v.is_finite() {
                return f64::NAN;
            }
            if !(peak >= v) {
                // first valid value or a new high (`!(>=)` also catches NaN peak)
                peak = v;
            }
            if peak > 0.0 {
                (v / peak - 1.0).min(0.0)
            } else {
                f64::NAN
            }
        })
        .collect()
}

/// Longest run of consecutive observations that are under water
/// (`DD_t < 0`), counting an ongoing run at the end of the sample.
///
/// The unit is periods (trading days). A dip that lasts `k` days and
/// recovers on day `k+1` has duration `k`. Non-finite points are skipped
/// (they neither extend nor break a run). A relative tolerance of 1e-12
/// avoids counting floating-point noise at a recovered high as a drawdown.
/// Source: research file C4, "DD duration".
pub fn max_drawdown_duration(equity: &[f64]) -> usize {
    let (mut best, mut cur) = (0usize, 0usize);
    for dd in drawdown_series(equity) {
        if dd.is_nan() {
            continue;
        }
        if dd < -1e-12 {
            cur += 1;
            best = best.max(cur);
        } else {
            cur = 0;
        }
    }
    best
}

/// Calendar-year returns.
///
/// `dates_year[i]` is the year of `equity[i]` (only the common prefix of the
/// two slices is used; years are expected in chronological order — every run
/// of equal consecutive years is one group). The return of a year is
/// `V_last(year) / V_last(previous year) − 1`; the first year is measured from
/// its first finite value. Years with no finite equity are skipped.
pub fn annual_returns(dates_year: &[i32], equity: &[f64]) -> Vec<(i32, f64)> {
    let n = dates_year.len().min(equity.len());
    let mut out = Vec::new();
    let mut base = f64::NAN; // last value of the previous year
    let mut i = 0;
    while i < n {
        let y = dates_year[i];
        let mut j = i;
        let (mut first, mut last) = (f64::NAN, f64::NAN);
        while j < n && dates_year[j] == y {
            let v = equity[j];
            if v.is_finite() {
                if first.is_nan() {
                    first = v;
                }
                last = v;
            }
            j += 1;
        }
        if last.is_finite() {
            let b = if base.is_finite() { base } else { first };
            let r = if b > 0.0 { last / b - 1.0 } else { f64::NAN };
            out.push((y, r));
            base = last;
        }
        i = j;
    }
    out
}

/// Summary statistics of one backtest / live equity curve.
///
/// All fields are `f64`; undefined values are `NaN`. See [`perf_metrics`]
/// for the exact definition of each field.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PerfMetrics {
    pub final_equity: f64,
    pub total_return: f64,
    pub cagr: f64,
    pub vol: f64,
    pub sharpe: f64,
    pub sortino: f64,
    /// Maximum drawdown as a non-positive fraction (−0.25 = −25 %).
    pub max_drawdown: f64,
    /// Longest under-water run in trading days (see [`max_drawdown_duration`]).
    pub max_dd_days: f64,
    pub calmar: f64,
    /// Ulcer index in percent units (Martin 1987).
    pub ulcer: f64,
    pub turnover_annual: f64,
    pub cost_drag_annual: f64,
    pub hit_rate: f64,
    pub beta: f64,
    pub alpha_annual: f64,
    pub alpha_t: f64,
    pub best_year: f64,
    pub worst_year: f64,
}

impl Default for PerfMetrics {
    /// Every field `NaN`.
    fn default() -> Self {
        let n = f64::NAN;
        PerfMetrics {
            final_equity: n,
            total_return: n,
            cagr: n,
            vol: n,
            sharpe: n,
            sortino: n,
            max_drawdown: n,
            max_dd_days: n,
            calmar: n,
            ulcer: n,
            turnover_annual: n,
            cost_drag_annual: n,
            hit_rate: n,
            beta: n,
            alpha_annual: n,
            alpha_t: n,
            best_year: n,
            worst_year: n,
        }
    }
}

/// Compound annual growth rate `(V_end / V_start)^{252/n} − 1` between the
/// first positive finite value and the last finite value, `n` periods apart.
/// Returns −1 if the curve ends at or below zero.
pub fn cagr(equity: &[f64]) -> f64 {
    cagr_ppy(equity, PERIODS_PER_YEAR)
}

/// [`cagr`] with `ppy` periods per year (`(V_end / V_start)^{ppy/n} − 1`).
pub fn cagr_ppy(equity: &[f64], ppy: f64) -> f64 {
    let i0 = equity.iter().position(|v| v.is_finite() && *v > 0.0);
    let i1 = equity.iter().rposition(|v| v.is_finite());
    match (i0, i1) {
        (Some(i0), Some(i1)) if i1 > i0 => {
            let (v0, v1) = (equity[i0], equity[i1]);
            if v1 <= 0.0 {
                return -1.0;
            }
            let n = (i1 - i0) as f64;
            (v1 / v0).powf(ppy / n) - 1.0
        }
        _ => f64::NAN,
    }
}

/// Compute all [`PerfMetrics`] for a daily equity curve.
///
/// Inputs (all optional slices are aligned to `equity` **by their end**, so
/// they may have length `equity.len()` (per point) or `equity.len() − 1`
/// (per return); a shorter slice is padded with `NaN` at the front):
/// * `rf` — daily risk-free simple returns `rf_t = (1+RF_annual)^{1/252} − 1`;
///   missing/`NaN` counts as 0.
/// * `benchmark_equity` — benchmark price/NAV curve (e.g. SPY total return).
/// * `traded` — dollar notional traded per day (buys + sells, both counted).
/// * `costs` — dollar costs per day (commissions, fees, spread, impact, …).
/// * `years` — calendar year of each equity point (for best/worst year).
///
/// Formulas (research file C4):
/// * `total_return = V_end/V_start − 1`; `cagr` see [`cagr`].
/// * `vol = std(r, ddof=1)·√252`.
/// * `sharpe = mean(x)/std(x, ddof=1)·√252`, `x = r − rf`.
/// * `sortino = mean(r − rf)·252 / (√mean(min(0, r − rf)²)·√252)`, averaging
///   over **all** days (Sortino & van der Meer 1991).
/// * `max_drawdown = min_t DD_t` (≤ 0); `max_dd_days` = longest under-water run.
/// * `calmar = cagr / |max_drawdown|`.
/// * `ulcer = √mean((100·DD_t)²)` (Martin 1987; Martin & McCann 1989).
/// * `turnover_annual = Σ traded / 2 / mean(V) / years` (one-way).
/// * `cost_drag_annual = Σ costs / mean(V) / years`.
/// * `hit_rate` = fraction of positive days among days with a non-zero return
///   (zero-return days — fully flat, no cash yield — are excluded).
/// * `beta`, `alpha_annual = 252·α`, `alpha_t`: OLS `x_t = α + β·(r_B,t − rf_t)`
///   with Newey–West (1987) HAC t-statistic, see [`newey_west_ols`].
/// * `best_year` / `worst_year` from [`annual_returns`].
///
/// `years` in the denominators is `n_returns / 252`.
///
/// This is [`perf_metrics_ppy`] with 252 periods per year (US/EU sessions).
pub fn perf_metrics(
    equity: &[f64],
    rf: Option<&[f64]>,
    benchmark_equity: Option<&[f64]>,
    traded: Option<&[f64]>,
    costs: Option<&[f64]>,
    years: Option<&[i32]>,
) -> PerfMetrics {
    perf_metrics_ppy(equity, rf, benchmark_equity, traded, costs, years, PERIODS_PER_YEAR)
}

/// [`perf_metrics`] with `ppy` periods per year: every 252 in the formulas above becomes
/// `ppy` (e.g. 365 for daily crypto bars, which trade every calendar day).
pub fn perf_metrics_ppy(
    equity: &[f64],
    rf: Option<&[f64]>,
    benchmark_equity: Option<&[f64]>,
    traded: Option<&[f64]>,
    costs: Option<&[f64]>,
    years: Option<&[i32]>,
    ppy: f64,
) -> PerfMetrics {
    let mut m = PerfMetrics::default();
    if equity.is_empty() {
        return m;
    }
    let r = returns_from_equity(equity);
    let n_ret = r.len();
    let n_years = if n_ret > 0 {
        n_ret as f64 / ppy
    } else {
        f64::NAN
    };

    m.final_equity = equity
        .iter()
        .rev()
        .copied()
        .find(|v| v.is_finite())
        .unwrap_or(f64::NAN);
    let first = equity
        .iter()
        .copied()
        .find(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(f64::NAN);
    m.total_return = m.final_equity / first - 1.0;
    m.cagr = cagr_ppy(equity, ppy);
    m.vol = std_dev(&r) * ppy.sqrt();

    let x = excess(&r, rf);
    m.sharpe = crate::validation::sharpe_annual_ppy(&x, None, ppy);
    m.sortino = sortino_ppy(&x, ppy);

    let dd = drawdown_series(equity);
    let mdd = finite(&dd).fold(f64::NAN, f64::min);
    m.max_drawdown = mdd;
    m.max_dd_days = if dd.iter().any(|v| v.is_finite()) {
        max_drawdown_duration(equity) as f64
    } else {
        f64::NAN
    };
    m.calmar = if mdd.is_finite() && mdd < 0.0 {
        m.cagr / mdd.abs()
    } else {
        f64::NAN
    };
    let (mut s2, mut k) = (0.0, 0usize);
    for d in finite(&dd) {
        s2 += (100.0 * d) * (100.0 * d);
        k += 1;
    }
    m.ulcer = if k > 0 { (s2 / k as f64).sqrt() } else { f64::NAN };

    let mean_eq = mean(equity);
    let denom = mean_eq * n_years;
    if let Some(t) = traded {
        let s: f64 = finite(t).sum();
        m.turnover_annual = if denom > 0.0 { s / 2.0 / denom } else { f64::NAN };
    }
    if let Some(c) = costs {
        let s: f64 = finite(c).sum();
        m.cost_drag_annual = if denom > 0.0 { s / denom } else { f64::NAN };
    }

    let (mut pos, mut nz) = (0usize, 0usize);
    for v in finite(&r) {
        if v != 0.0 {
            nz += 1;
            if v > 0.0 {
                pos += 1;
            }
        }
    }
    m.hit_rate = if nz > 0 { pos as f64 / nz as f64 } else { f64::NAN };

    if let Some(b) = benchmark_equity {
        let b = align_end(b, equity.len());
        let rb = returns_from_equity(&b);
        let xb = excess(&rb, rf);
        let (a, beta, ta, _) = newey_west_ols(&x, &xb, None);
        m.beta = beta;
        m.alpha_annual = a * ppy;
        m.alpha_t = ta;
    }

    if let Some(y) = years {
        if y.len() == equity.len() {
            let ar = annual_returns(y, equity);
            let vals: Vec<f64> = ar.iter().map(|p| p.1).filter(|v| v.is_finite()).collect();
            if !vals.is_empty() {
                m.best_year = vals.iter().copied().fold(f64::NEG_INFINITY, f64::max);
                m.worst_year = vals.iter().copied().fold(f64::INFINITY, f64::min);
            }
        }
    }
    m
}

/// Annualised Sortino ratio of excess returns `x_t = r_t − MAR_t`:
/// `mean(x)·252 / (√mean(min(0, x)²)·√252)`, the downside deviation averaged
/// over **all** finite days (Sortino & van der Meer 1991). `NaN` if there is
/// no downside or fewer than two observations.
pub fn sortino(excess_returns: &[f64]) -> f64 {
    sortino_ppy(excess_returns, PERIODS_PER_YEAR)
}

/// [`sortino`] with `ppy` periods per year.
pub fn sortino_ppy(excess_returns: &[f64], ppy: f64) -> f64 {
    let (mut s, mut d2, mut n) = (0.0, 0.0, 0usize);
    for v in finite(excess_returns) {
        s += v;
        let m = v.min(0.0);
        d2 += m * m;
        n += 1;
    }
    if n < 2 || d2 <= 0.0 {
        return f64::NAN;
    }
    let nf = n as f64;
    let dd = (d2 / nf).sqrt() * ppy.sqrt();
    (s / nf) * ppy / dd
}

/// Default Newey–West lag `L = floor(4·(T/100)^{2/9})` (Newey & West 1994
/// rule of thumb, as used by statsmodels).
pub fn newey_west_default_lag(t: usize) -> usize {
    (4.0 * (t as f64 / 100.0).powf(2.0 / 9.0)).floor() as usize
}

/// OLS of `y_t = α + β·x_t + ε_t` with Newey–West (1987) HAC standard errors.
///
/// Returns `(alpha, beta, t_alpha, t_beta)` (per-period α, not annualised).
/// With `X = [1, x]`, residuals `u` and Bartlett weights `w_l = 1 − l/(L+1)`:
/// ```text
/// Ŝ = Σ_t u_t² x_tᵀx_t + Σ_{l=1}^{L} w_l Σ_{t=l+1}^{T} u_t u_{t−l} (x_tᵀx_{t−l} + x_{t−l}ᵀx_t)
/// V̂ = (XᵀX)⁻¹ Ŝ (XᵀX)⁻¹ ,  t_α = α̂/√V̂₀₀ ,  t_β = β̂/√V̂₁₁
/// ```
/// No small-sample degrees-of-freedom correction is applied (statsmodels
/// `cov_type='HAC'` default). `lag = None` uses [`newey_west_default_lag`];
/// the lag is capped at `T − 1`. Pairs where either value is non-finite are
/// dropped. If `x` has (numerically) zero variance the regression falls back
/// to intercept-only: `alpha = mean(y)`, `beta = t_beta = NaN`, and `t_alpha`
/// is the HAC t-stat of the mean. Fewer than 3 valid pairs → all `NaN`.
pub fn newey_west_ols(y: &[f64], x: &[f64], lag: Option<usize>) -> (f64, f64, f64, f64) {
    let nan = (f64::NAN, f64::NAN, f64::NAN, f64::NAN);
    let (yy, xx): (Vec<f64>, Vec<f64>) = y
        .iter()
        .zip(x.iter())
        .filter(|(a, b)| a.is_finite() && b.is_finite())
        .map(|(a, b)| (*a, *b))
        .unzip();
    let t = yy.len();
    if t < 3 {
        return nan;
    }
    let lag = lag.unwrap_or_else(|| newey_west_default_lag(t)).min(t - 1);
    let tf = t as f64;
    let ybar = yy.iter().sum::<f64>() / tf;
    let xbar = xx.iter().sum::<f64>() / tf;
    let sxx: f64 = xx.iter().map(|v| (v - xbar) * (v - xbar)).sum();
    let sxy: f64 = xx
        .iter()
        .zip(&yy)
        .map(|(a, b)| (a - xbar) * (b - ybar))
        .sum();
    let x_scale = xx.iter().map(|v| v * v).sum::<f64>() / tf;

    if !(sxx > 1e-14 * tf * x_scale.max(1e-300)) || sxx <= 0.0 {
        // Intercept-only fallback.
        let u: Vec<f64> = yy.iter().map(|v| v - ybar).collect();
        let mut s = u.iter().map(|v| v * v).sum::<f64>();
        for l in 1..=lag {
            let w = 1.0 - l as f64 / (lag as f64 + 1.0);
            let c: f64 = (l..t).map(|i| u[i] * u[i - l]).sum();
            s += 2.0 * w * c;
        }
        let var = s / (tf * tf);
        let ta = if var > 0.0 { ybar / var.sqrt() } else { f64::NAN };
        return (ybar, f64::NAN, ta, f64::NAN);
    }

    let beta = sxy / sxx;
    let alpha = ybar - beta * xbar;
    let u: Vec<f64> = yy
        .iter()
        .zip(&xx)
        .map(|(yv, xv)| yv - alpha - beta * xv)
        .collect();

    // Ŝ as a symmetric 2×2: [s00 s01; s01 s11]
    let (mut s00, mut s01, mut s11) = (0.0, 0.0, 0.0);
    for i in 0..t {
        let u2 = u[i] * u[i];
        s00 += u2;
        s01 += u2 * xx[i];
        s11 += u2 * xx[i] * xx[i];
    }
    for l in 1..=lag {
        let w = 1.0 - l as f64 / (lag as f64 + 1.0);
        let (mut a00, mut a01, mut a11) = (0.0, 0.0, 0.0);
        for i in l..t {
            let uu = u[i] * u[i - l];
            a00 += 2.0 * uu;
            a01 += uu * (xx[i] + xx[i - l]);
            a11 += 2.0 * uu * xx[i] * xx[i - l];
        }
        s00 += w * a00;
        s01 += w * a01;
        s11 += w * a11;
    }

    // (XᵀX)⁻¹
    let sx: f64 = xx.iter().sum();
    let sx2: f64 = xx.iter().map(|v| v * v).sum();
    let det = tf * sx2 - sx * sx;
    if !(det.is_finite() && det > 0.0) {
        return (alpha, beta, f64::NAN, f64::NAN);
    }
    let (i00, i01, i11) = (sx2 / det, -sx / det, tf / det);
    // V = A S A with A symmetric
    let as00 = i00 * s00 + i01 * s01;
    let as01 = i00 * s01 + i01 * s11;
    let as10 = i01 * s00 + i11 * s01;
    let as11 = i01 * s01 + i11 * s11;
    let v00 = as00 * i00 + as01 * i01;
    let v11 = as10 * i01 + as11 * i11;
    let ta = if v00 > 0.0 { alpha / v00.sqrt() } else { f64::NAN };
    let tb = if v11 > 0.0 { beta / v11.sqrt() } else { f64::NAN };
    (alpha, beta, ta, tb)
}

/// Annualised information ratio `mean(r − r_B)/std(r − r_B)·√252`.
pub fn information_ratio(returns: &[f64], benchmark_returns: &[f64]) -> f64 {
    information_ratio_ppy(returns, benchmark_returns, PERIODS_PER_YEAR)
}

/// [`information_ratio`] with `ppy` periods per year.
pub fn information_ratio_ppy(returns: &[f64], benchmark_returns: &[f64], ppy: f64) -> f64 {
    let b = align_end(benchmark_returns, returns.len());
    let d: Vec<f64> = returns.iter().zip(b).map(|(a, b)| a - b).collect();
    let s = util::std_dev(&d);
    if !(s > 0.0) {
        return f64::NAN;
    }
    util::mean(&d) / s * ppy.sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::SeedableRng;
    use rand_chacha::ChaCha8Rng;
    use rand_distr::{Distribution, Normal};

    fn close(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol
    }

    #[test]
    fn drawdown_known_path() {
        let eq = [100.0, 110.0, 99.0, 88.0, 110.0, 121.0, 108.9];
        let dd = drawdown_series(&eq);
        let expect = [0.0, 0.0, -0.1, -0.2, 0.0, 0.0, -0.1];
        for (a, b) in dd.iter().zip(expect) {
            assert!(close(*a, b, 1e-12), "{dd:?}");
        }
        // under water at idx 2,3 (2 days) and ongoing at idx 6 (1 day)
        assert_eq!(max_drawdown_duration(&eq), 2);
        let eq2 = [100.0, 90.0, 95.0, 97.0, 99.0];
        assert_eq!(max_drawdown_duration(&eq2), 4); // ongoing run counts
    }

    #[test]
    fn drawdown_nan_robust() {
        let eq = [f64::NAN, 100.0, f64::NAN, 50.0, 100.0];
        let dd = drawdown_series(&eq);
        assert!(dd[0].is_nan() && dd[2].is_nan());
        assert!(close(dd[3], -0.5, 1e-12));
        assert!(close(dd[4], 0.0, 1e-12));
        assert_eq!(max_drawdown_duration(&eq), 1);
    }

    #[test]
    fn cagr_constant_growth() {
        // 10% per year compounded daily over 3 years
        let g = 1.10f64.powf(1.0 / 252.0);
        let eq: Vec<f64> = (0..=756).map(|i| 100.0 * g.powi(i)).collect();
        assert!(close(cagr(&eq), 0.10, 1e-9));
        let m = perf_metrics(&eq, None, None, None, None, None);
        assert!(close(m.cagr, 0.10, 1e-9));
        assert!(close(m.total_return, 1.1f64.powi(3) - 1.0, 1e-9));
        assert!(close(m.max_drawdown, 0.0, 1e-12));
        assert_eq!(m.max_dd_days, 0.0);
        assert!(m.calmar.is_nan());
        assert!(close(m.hit_rate, 1.0, 1e-12));
        // constant returns ⇒ zero vol ⇒ Sharpe undefined
        assert!(m.vol.abs() < 1e-9);
        assert!(m.sharpe.is_nan() || m.sharpe.abs() > 1e3);
    }

    #[test]
    fn annual_returns_groups() {
        let years = [2020, 2020, 2020, 2021, 2021, 2022];
        let eq = [100.0, 105.0, 110.0, 99.0, 121.0, 133.1];
        let ar = annual_returns(&years, &eq);
        assert_eq!(ar.len(), 3);
        assert!(close(ar[0].1, 0.10, 1e-12));
        assert!(close(ar[1].1, 0.10, 1e-12));
        assert!(close(ar[2].1, 0.10, 1e-12));
        let m = perf_metrics(&eq, None, None, None, None, Some(&years));
        assert!(close(m.best_year, 0.10, 1e-12) && close(m.worst_year, 0.10, 1e-12));
    }

    #[test]
    fn turnover_and_cost_drag() {
        // 253 points = 252 returns = exactly one year, flat equity 100
        let eq = vec![100.0; 253];
        let traded = vec![1.0; 253]; // 253 dollars traded in total
        let costs = vec![0.01; 253];
        let m = perf_metrics(&eq, None, None, Some(&traded), Some(&costs), None);
        assert!(close(m.turnover_annual, 253.0 / 2.0 / 100.0, 1e-12));
        assert!(close(m.cost_drag_annual, 2.53 / 100.0, 1e-12));
        assert!(m.hit_rate.is_nan());
        assert!(m.sharpe.is_nan());
    }

    #[test]
    fn newey_west_recovers_alpha_and_beta() {
        let mut rng = ChaCha8Rng::seed_from_u64(7);
        let nx = Normal::new(0.0, 0.01).unwrap();
        let ne = Normal::new(0.0, 0.005).unwrap();
        let t = 3000;
        let x: Vec<f64> = (0..t).map(|_| nx.sample(&mut rng)).collect();
        let true_alpha = 0.0008; // ~20%/yr, strongly significant
        let y: Vec<f64> = x
            .iter()
            .map(|v| true_alpha + 0.7 * v + ne.sample(&mut rng))
            .collect();
        let (a, b, ta, tb) = newey_west_ols(&y, &x, None);
        assert!(close(b, 0.7, 0.03), "beta {b}");
        assert!(close(a, true_alpha, 0.0003), "alpha {a}");
        assert!(ta > 3.0, "t_alpha {ta}");
        assert!(tb > 20.0);
        // negative alpha ⇒ negative t
        let y2: Vec<f64> = y.iter().map(|v| v - 2.0 * true_alpha).collect();
        let (a2, _, ta2, _) = newey_west_ols(&y2, &x, Some(5));
        assert!(a2 < 0.0 && ta2 < -3.0);

        // via perf_metrics: strategy equity built from y, benchmark from x
        let mut eq = vec![100.0];
        let mut be = vec![100.0];
        for i in 0..t {
            eq.push(eq[i] * (1.0 + y[i]));
            be.push(be[i] * (1.0 + x[i]));
        }
        let m = perf_metrics(&eq, None, Some(&be), None, None, None);
        assert!(close(m.beta, 0.7, 0.03));
        assert!(close(m.alpha_annual, 252.0 * true_alpha, 0.08));
        assert!(m.alpha_t > 3.0);
    }

    #[test]
    fn newey_west_constant_x_falls_back() {
        let y = [0.01, 0.02, 0.0, 0.01, 0.015];
        let x = [0.0; 5];
        let (a, b, ta, tb) = newey_west_ols(&y, &x, None);
        assert!(close(a, 0.011, 1e-12));
        assert!(b.is_nan() && tb.is_nan() && ta > 0.0);
    }

    #[test]
    fn sortino_and_sharpe_signs() {
        let mut rng = ChaCha8Rng::seed_from_u64(1);
        let n = Normal::new(0.0005, 0.01).unwrap();
        let mut eq = vec![100.0];
        for i in 0..2000 {
            let r: f64 = n.sample(&mut rng);
            eq.push(eq[i] * (1.0 + r));
        }
        let rf = vec![0.0001; 2000];
        let m = perf_metrics(&eq, Some(&rf), None, None, None, None);
        assert!(m.sharpe > 0.0 && m.sortino > m.sharpe);
        assert!(m.max_drawdown < 0.0 && m.ulcer > 0.0 && m.calmar > 0.0);
        assert!(m.vol > 0.13 && m.vol < 0.19);
        let m0 = perf_metrics(&eq, None, None, None, None, None);
        assert!(m0.sharpe > m.sharpe); // rf lowers Sharpe
    }

    #[test]
    fn no_panic_on_edge_cases() {
        let empty: [f64; 0] = [];
        let one = [100.0];
        let nan = [f64::NAN, f64::NAN, f64::NAN];
        let flat = [100.0; 50];
        let zero = [0.0; 10];
        for eq in [&empty[..], &one, &nan, &flat, &zero] {
            let m = perf_metrics(eq, Some(&[]), Some(&[1.0]), Some(&[]), Some(&[]), Some(&[]));
            let _ = format!("{m:?}");
            let _ = drawdown_series(eq);
            let _ = max_drawdown_duration(eq);
            let _ = annual_returns(&[2020], eq);
            let _ = cagr(eq);
        }
        assert!(newey_west_ols(&empty, &empty, None).0.is_nan());
        assert!(newey_west_ols(&[1.0; 10], &[1.0; 10], Some(100)).1.is_nan());
        let m = perf_metrics(&flat, None, Some(&flat), None, None, None);
        assert_eq!(m.max_drawdown, 0.0);
        assert!(m.beta.is_nan());
        assert!(information_ratio(&empty, &empty).is_nan());
    }

    #[test]
    fn annualisation_365_vs_252() {
        // one calendar year of a 7-day market: 365 daily returns compounding to +20%
        let g = 1.20f64.powf(1.0 / 365.0);
        let mut eq = vec![100.0];
        for k in 0..365 {
            let wiggle = if k % 2 == 0 { 1.004 } else { 1.0 / 1.004 };
            eq.push(eq.last().unwrap() * g * wiggle);
        }
        let m365 = perf_metrics_ppy(&eq, None, None, None, None, None, 365.0);
        let m252 = perf_metrics(&eq, None, None, None, None, None);
        assert!(close(m365.cagr, eq[365] / 100.0 - 1.0, 1e-12), "one year at 365/yr: {}", m365.cagr);
        // the same 365 bars read as 252/yr are 1.45 years, so the CAGR is lower
        assert!(close(m252.cagr, (eq[365] / 100.0).powf(252.0 / 365.0) - 1.0, 1e-12));
        // vol and Sharpe scale with sqrt(ppy); alpha-like rates with ppy
        assert!(close(m365.vol / m252.vol, (365.0f64 / 252.0).sqrt(), 1e-12));
        assert!(close(m365.sharpe / m252.sharpe, (365.0f64 / 252.0).sqrt(), 1e-12));
        assert!(close(m365.sortino / m252.sortino, (365.0f64 / 252.0).sqrt(), 1e-12));
        // the 252 wrappers are exactly the _ppy versions at 252
        let m = perf_metrics_ppy(&eq, None, None, None, None, None, PERIODS_PER_YEAR);
        assert_eq!(m.sharpe.to_bits(), m252.sharpe.to_bits());
        assert_eq!(m.cagr.to_bits(), m252.cagr.to_bits());
        let r: Vec<f64> = eq.windows(2).map(|w| w[1] / w[0] - 1.0).collect();
        assert!(close(crate::validation::stat_cagr_ppy(&r, 365.0), eq[365] / 100.0 - 1.0, 1e-12));
        assert_eq!(crate::validation::stat_cagr(&r).to_bits(), crate::validation::stat_cagr_ppy(&r, 252.0).to_bits());
    }
}
