//! Backtest validation: Sharpe inference, overfitting tests, bootstrap
//! confidence intervals and multiple-testing haircuts.
//!
//! Formulas follow `research/03-validation-sizing-risk.md`, section A.
//! Conventions: daily data (252/yr); `SR` without qualifier is the
//! **per-period (daily), non-annualised** Sharpe ratio; drawdowns are
//! non-positive fractions. All randomness uses `ChaCha8Rng::seed_from_u64(seed)`
//! so results are reproducible. Nothing panics on empty/constant/NaN input;
//! undefined results are `f64::NAN`.

use std::ops::Range;

use rand::Rng;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

pub use crate::util::{norm_cdf, norm_ppf, norm_sf};
use crate::util::{
    excess, finite, finite_vec, mean, quantile, quantile_sorted, skew_kurt, std_dev,
    t_two_sided_inv, t_two_sided_p, EULER_GAMMA, PERIODS_PER_YEAR,
};

/// Floor for the mean block length used for drawdown / CAGR resampling
/// (heuristic, research file A5): drawdowns depend on longer-range clustering
/// than the Sharpe ratio does.
pub const DD_BLOCK_FLOOR: f64 = 20.0;

/// Default number of CSCV blocks `S` for [`pbo_cscv`] (Bailey et al. 2017).
pub const PBO_DEFAULT_S: usize = 16;

/// Largest `S` accepted by [`pbo_cscv`] (C(24,12) ≈ 2.7 M combinations).
pub const PBO_MAX_S: usize = 24;

// ---------------------------------------------------------------------------
// Sharpe ratio and its inference
// ---------------------------------------------------------------------------

/// Sharpe of an already-excess series; `NaN` if < 2 points or (numerically)
/// zero dispersion.
fn sharpe_raw(x: &[f64]) -> f64 {
    let m = mean(x);
    let s = std_dev(x);
    if !(s.is_finite() && m.is_finite()) || s <= 1e-10 * m.abs() || s == 0.0 {
        return f64::NAN;
    }
    m / s
}

/// Per-period (daily) Sharpe ratio `mean(x)/std(x, ddof=1)`, `x = r − rf`.
///
/// `rf` (daily risk-free returns) is aligned to `returns` by its end; missing
/// or `NaN` entries count as 0. Non-finite returns are skipped. `NaN` with
/// fewer than two observations or zero dispersion (a constant series).
/// Source: Sharpe (1966, 1994); research file C4.
pub fn sharpe_daily(returns: &[f64], rf: Option<&[f64]>) -> f64 {
    sharpe_raw(&excess(returns, rf))
}

/// Annualised Sharpe ratio `sharpe_daily · √252` (research file C4).
pub fn sharpe_annual(returns: &[f64], rf: Option<&[f64]>) -> f64 {
    sharpe_annual_ppy(returns, rf, PERIODS_PER_YEAR)
}

/// Annualised Sharpe ratio `sharpe_daily · √ppy` for `ppy` periods per year.
pub fn sharpe_annual_ppy(returns: &[f64], rf: Option<&[f64]>, ppy: f64) -> f64 {
    sharpe_daily(returns, rf) * ppy.sqrt()
}

/// Standard error of the per-period Sharpe ratio under non-normal iid
/// returns, `√((1 − γ3·SR + (γ4−1)/4·SR²)/T)` (Lo 2002; Mertens 2002), with
/// raw kurtosis γ4.
pub fn sharpe_standard_error(returns: &[f64]) -> f64 {
    let t = finite(returns).count();
    let sr = sharpe_daily(returns, None);
    let (g3, g4) = skew_kurt(returns);
    let v = 1.0 - g3 * sr + (g4 - 1.0) / 4.0 * sr * sr;
    if t < 3 || !(v > 0.0) {
        return f64::NAN;
    }
    (v / t as f64).sqrt()
}

/// Probabilistic Sharpe Ratio (Bailey & López de Prado 2012):
/// ```text
/// PSR(SR*) = Φ( (SR̂ − SR*)·√(T − 1) / √(1 − γ̂3·SR̂ + ((γ̂4 − 1)/4)·SR̂²) )
/// ```
/// `SR̂` is the daily Sharpe of `returns` (no rf), `T` the number of finite
/// returns, `γ̂3` the skewness and `γ̂4` the **raw** kurtosis (normal = 3).
/// `sr_benchmark_daily` is SR* in daily units. `NaN` if T < 3, the series is
/// constant, or the variance term is not positive.
pub fn psr(returns: &[f64], sr_benchmark_daily: f64) -> f64 {
    let t = finite(returns).count();
    if t < 3 || !sr_benchmark_daily.is_finite() {
        return f64::NAN;
    }
    let sr = sharpe_daily(returns, None);
    let (g3, g4) = skew_kurt(returns);
    let v = 1.0 - g3 * sr + (g4 - 1.0) / 4.0 * sr * sr;
    if !(sr.is_finite() && v > 0.0) {
        return f64::NAN;
    }
    norm_cdf((sr - sr_benchmark_daily) * ((t - 1) as f64).sqrt() / v.sqrt())
}

/// Minimum track record length, in periods, for `PSR(SR*) ≥ 1 − alpha`
/// (Bailey & López de Prado 2012):
/// ```text
/// MinTRL = 1 + (1 − γ̂3·SR̂ + ((γ̂4 − 1)/4)·SR̂²) · ( Z_{1−α} / (SR̂ − SR*) )²
/// ```
/// Returns `f64::INFINITY` when `SR̂ ≤ SR*` (no track record is long enough)
/// and `NaN` for invalid input (`alpha ∉ (0,1)`, < 3 points, constant series).
pub fn min_trl(returns: &[f64], sr_benchmark_daily: f64, alpha: f64) -> f64 {
    if !(alpha > 0.0 && alpha < 1.0) || !sr_benchmark_daily.is_finite() {
        return f64::NAN;
    }
    if finite(returns).count() < 3 {
        return f64::NAN;
    }
    let sr = sharpe_daily(returns, None);
    let (g3, g4) = skew_kurt(returns);
    let v = 1.0 - g3 * sr + (g4 - 1.0) / 4.0 * sr * sr;
    if !(sr.is_finite() && v > 0.0) {
        return f64::NAN;
    }
    if sr <= sr_benchmark_daily {
        return f64::INFINITY;
    }
    let z = norm_ppf(1.0 - alpha);
    1.0 + v * (z / (sr - sr_benchmark_daily)).powi(2)
}

/// Expected maximum Sharpe ratio of `n_trials` independent trials under the
/// null of zero skill (Bailey & López de Prado 2014, DSR paper eq. 1 & code):
/// ```text
/// SR0 = √V · ( (1 − γ_E)·Φ⁻¹(1 − 1/N) + γ_E·Φ⁻¹(1 − 1/(N·e)) ),  γ_E = 0.5772…
/// ```
/// `var_trial_sharpes` is the variance of the trials' Sharpe ratios in the
/// same (per-period) units. Returns 0 for `N < 2` and `NaN` for a negative or
/// non-finite variance.
pub fn expected_max_sharpe(n_trials: usize, var_trial_sharpes: f64) -> f64 {
    if n_trials < 2 {
        return 0.0;
    }
    if !(var_trial_sharpes.is_finite() && var_trial_sharpes >= 0.0) {
        return f64::NAN;
    }
    let n = n_trials as f64;
    let e = std::f64::consts::E;
    var_trial_sharpes.sqrt()
        * ((1.0 - EULER_GAMMA) * norm_ppf(1.0 - 1.0 / n)
            + EULER_GAMMA * norm_ppf(1.0 - 1.0 / (n * e)))
}

/// Minimum backtest length in **years** (Bailey, Borwein, López de Prado &
/// Zhu 2014): `MinBTL ≈ ((1−γ_E)Φ⁻¹(1−1/N) + γ_E Φ⁻¹(1−1/(Ne)))² / SR²`,
/// with `SR` the in-sample **annualised** Sharpe. Necessary, not sufficient.
/// `NaN` if `N < 2` or `sr_annual ≤ 0`.
pub fn min_backtest_length_years(n_trials: usize, sr_annual: f64) -> f64 {
    if n_trials < 2 || !(sr_annual > 0.0 && sr_annual.is_finite()) {
        return f64::NAN;
    }
    let em = expected_max_sharpe(n_trials, 1.0);
    em * em / (sr_annual * sr_annual)
}

/// Result of [`dsr`].
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DsrResult {
    /// Deflated Sharpe Ratio = PSR(SR0). Promotion gate: ≥ 0.95.
    pub dsr: f64,
    /// SR0, the expected max Sharpe under the null (daily units).
    pub sr0_daily: f64,
    /// Number of finite trial Sharpes used for N.
    pub n_trials: usize,
}

/// Deflated Sharpe Ratio (Bailey & López de Prado 2014): `DSR = PSR(SR0)`
/// evaluated with the selected strategy's T, skew and raw kurtosis, where
/// `SR0 = expected_max_sharpe(N, V)`; `N` = number of finite entries of
/// `trial_daily_sharpes` (every logged configuration, including the selected
/// one) and `V` their sample variance (ddof = 1). With fewer than two trials
/// SR0 = 0 and DSR = PSR(0).
pub fn dsr(returns: &[f64], trial_daily_sharpes: &[f64]) -> DsrResult {
    let tr = finite_vec(trial_daily_sharpes);
    let n = tr.len();
    let sr0 = if n < 2 {
        0.0
    } else {
        let v = std_dev(&tr).powi(2);
        expected_max_sharpe(n, v)
    };
    DsrResult {
        dsr: psr(returns, sr0),
        sr0_daily: sr0,
        n_trials: n,
    }
}

// ---------------------------------------------------------------------------
// Stationary bootstrap
// ---------------------------------------------------------------------------

/// Optimal mean block length for the **stationary** bootstrap (Politis &
/// White 2004, corrected by Patton, Politis & White 2009):
/// ```text
/// b_opt = (2·Ĝ² / D̂_SB)^{1/3} · n^{1/3}
/// Ĝ = Σ_{|k|≤M} λ(k/M)·|k|·R̂(k),  D̂_SB = 2·ĝ(0)²,  ĝ(0) = Σ_{|k|≤M} λ(k/M)·R̂(k)
/// λ(s) = 1 (|s| ≤ ½), 2(1−|s|) (½ < |s| ≤ 1), 0 otherwise
/// ```
/// `R̂(k)` is the sample autocovariance (divisor n). `M = 2·m̂` where `m̂` is
/// the first lag of the first run of `K_n = max(5, √log10 n)` consecutive
/// autocorrelations that are all below `2·√(log10(n)/n)` (the convention of
/// Patton's reference Matlab code and `arch.bootstrap.optimal_block_length`);
/// lags are searched up to `m_max = ⌈√n⌉ + K_n`, and M is capped there
/// (M = m_max if no such run exists). Non-finite values are dropped.
/// The result is clamped to `[1, min(3√n, n/3)]` (the `b_max` of Politis &
/// White 2004); degenerate input (n < 4, constant series) returns 1.
pub fn optimal_block_length(x: &[f64]) -> f64 {
    let v = finite_vec(x);
    let n = v.len();
    if n < 4 {
        return 1.0;
    }
    let nf = n as f64;
    let m = v.iter().sum::<f64>() / nf;
    let e: Vec<f64> = v.iter().map(|a| a - m).collect();
    let acv = |k: usize| -> f64 { (k..n).map(|t| e[t] * e[t - k]).sum::<f64>() / nf };
    let r0 = acv(0);
    if !(r0 > 0.0 && r0.is_finite()) {
        return 1.0;
    }
    let kn = 5usize.max(nf.log10().sqrt() as usize);
    let m_max = ((nf.sqrt().ceil() as usize) + kn).min(n - 1);
    let cv = 2.0 * (nf.log10() / nf).sqrt();
    let acvs: Vec<f64> = (0..=m_max).map(acv).collect();
    let rho_small = |k: usize| (acvs[k] / r0).abs() < cv;

    let mut m_hat: Option<usize> = None;
    let mut mm = 0usize;
    while mm + kn <= m_max {
        if (mm + 1..=mm + kn).all(rho_small) {
            // first lag of the insignificant run (Patton's reference code / arch)
            m_hat = Some(mm + 1);
            break;
        }
        mm += 1;
    }
    let big_m = match m_hat {
        Some(mh) => (2 * mh).min(m_max),
        None => m_max,
    };
    if big_m == 0 {
        return 1.0;
    }
    let lam = |s: f64| -> f64 {
        let a = s.abs();
        if a <= 0.5 {
            1.0
        } else if a <= 1.0 {
            2.0 * (1.0 - a)
        } else {
            0.0
        }
    };
    let (mut g, mut g0) = (0.0, r0);
    for (k, &rk) in acvs.iter().enumerate().take(big_m + 1).skip(1) {
        let w = lam(k as f64 / big_m as f64);
        g += 2.0 * w * k as f64 * rk;
        g0 += 2.0 * w * rk;
    }
    let d_sb = 2.0 * g0 * g0;
    let b_max = (3.0 * nf.sqrt()).min(nf / 3.0).ceil().max(1.0);
    if !(d_sb > 0.0) {
        return 1.0;
    }
    let b = (2.0 * g * g / d_sb).cbrt() * nf.cbrt();
    if !b.is_finite() {
        return 1.0;
    }
    b.clamp(1.0, b_max)
}

/// One step of the stationary bootstrap index chain.
#[inline]
fn next_index(prev: usize, n: usize, p: f64, rng: &mut impl Rng) -> usize {
    if rng.gen::<f64>() < p {
        rng.gen_range(0..n)
    } else {
        let j = prev + 1;
        if j == n {
            0
        } else {
            j
        }
    }
}

#[inline]
fn restart_prob(mean_block: f64) -> f64 {
    if mean_block.is_finite() && mean_block >= 1.0 {
        1.0 / mean_block
    } else {
        1.0
    }
}

/// Stationary-bootstrap resample indices of length `len` drawn from `0..n`
/// (Politis & Romano 1994): `idx[0] ~ U{0..n}`, then with probability
/// `p = 1/mean_block` start a new block at a uniform index, otherwise
/// continue `(idx[t−1] + 1) mod n` (circular wrap). Block lengths are
/// geometric with mean `mean_block` (values < 1 or `NaN` are treated as 1,
/// i.e. the iid bootstrap).
pub fn stationary_bootstrap_indices_len(
    n: usize,
    len: usize,
    mean_block: f64,
    rng: &mut impl Rng,
) -> Vec<usize> {
    if n == 0 || len == 0 {
        return Vec::new();
    }
    let p = restart_prob(mean_block);
    let mut out = Vec::with_capacity(len);
    let mut i = rng.gen_range(0..n);
    out.push(i);
    for _ in 1..len {
        i = next_index(i, n, p, rng);
        out.push(i);
    }
    out
}

/// Stationary-bootstrap resample indices of length `n` drawn from `0..n`.
/// See [`stationary_bootstrap_indices_len`].
pub fn stationary_bootstrap_indices(n: usize, mean_block: f64, rng: &mut impl Rng) -> Vec<usize> {
    stationary_bootstrap_indices_len(n, n, mean_block, rng)
}

/// Fill `out` with a stationary-bootstrap resample of `x` (no allocation).
fn fill_resample(x: &[f64], p: f64, rng: &mut impl Rng, out: &mut [f64]) {
    let n = x.len();
    if n == 0 || out.is_empty() {
        return;
    }
    let mut i = rng.gen_range(0..n);
    out[0] = x[i];
    for o in out.iter_mut().skip(1) {
        i = next_index(i, n, p, rng);
        *o = x[i];
    }
}

/// Percentile confidence interval `(lo, hi)` at level `1 − alpha` for
/// `stat(returns)` via the stationary bootstrap (Politis & Romano 1994),
/// `n_boot` resamples of the full length. `block = None` uses
/// [`optimal_block_length`]; pass e.g. `Some(DD_BLOCK_FLOOR.max(b))` for
/// drawdown / CAGR statistics (research file A5 recommends a 20-day floor).
/// Non-finite returns are dropped first; resamples whose statistic is
/// non-finite are ignored. Percentiles use linear interpolation. Returns
/// `(NaN, NaN)` with fewer than 2 returns, `n_boot == 0`, or no finite
/// statistic. An invalid `alpha` (not in (0,1)) falls back to 0.05.
pub fn bootstrap_ci(
    returns: &[f64],
    stat: &dyn Fn(&[f64]) -> f64,
    n_boot: usize,
    alpha: f64,
    block: Option<f64>,
    seed: u64,
) -> (f64, f64) {
    let x = finite_vec(returns);
    if x.len() < 2 || n_boot == 0 {
        return (f64::NAN, f64::NAN);
    }
    let alpha = if alpha > 0.0 && alpha < 1.0 { alpha } else { 0.05 };
    let b = block.unwrap_or_else(|| optimal_block_length(&x));
    let p = restart_prob(b);
    let mut rng = ChaCha8Rng::seed_from_u64(seed);
    let mut buf = vec![0.0; x.len()];
    let mut stats = Vec::with_capacity(n_boot);
    for _ in 0..n_boot {
        fill_resample(&x, p, &mut rng, &mut buf);
        let s = stat(&buf);
        if s.is_finite() {
            stats.push(s);
        }
    }
    if stats.is_empty() {
        return (f64::NAN, f64::NAN);
    }
    stats.sort_by(|a, b| a.total_cmp(b));
    (
        quantile_sorted(&stats, alpha / 2.0),
        quantile_sorted(&stats, 1.0 - alpha / 2.0),
    )
}

/// Bootstrap statistic: annualised Sharpe of a daily return slice.
pub fn stat_sharpe_annual(r: &[f64]) -> f64 {
    sharpe_annual(r, None)
}

/// [`stat_sharpe_annual`] with `ppy` periods per year (wrap it in a closure for the bootstrap).
pub fn stat_sharpe_annual_ppy(r: &[f64], ppy: f64) -> f64 {
    sharpe_annual_ppy(r, None, ppy)
}

/// Bootstrap statistic: CAGR `Π(1+r)^{252/n} − 1` of a daily return slice
/// (computed in logs; −1 if wealth is wiped out).
pub fn stat_cagr(r: &[f64]) -> f64 {
    stat_cagr_ppy(r, PERIODS_PER_YEAR)
}

/// [`stat_cagr`] with `ppy` periods per year.
pub fn stat_cagr_ppy(r: &[f64], ppy: f64) -> f64 {
    let (mut lg, mut n) = (0.0, 0usize);
    for v in finite(r) {
        if 1.0 + v <= 0.0 {
            return -1.0;
        }
        lg += v.ln_1p();
        n += 1;
    }
    if n == 0 {
        return f64::NAN;
    }
    (lg * ppy / n as f64).exp_m1()
}

/// Bootstrap statistic: total compounded return `Π(1+r) − 1`.
pub fn stat_total_return(r: &[f64]) -> f64 {
    let mut w = 1.0;
    let mut any = false;
    for v in finite(r) {
        w *= 1.0 + v;
        any = true;
        if w <= 0.0 {
            return -1.0;
        }
    }
    if any {
        w - 1.0
    } else {
        f64::NAN
    }
}

/// Bootstrap statistic: maximum drawdown `min_t (V_t / max_{s≤t} V_s − 1)`
/// (≤ 0) of the wealth path `V_0 = 1, V_t = V_{t−1}(1 + r_t)`.
pub fn stat_max_drawdown(r: &[f64]) -> f64 {
    let (mut v, mut peak, mut mdd) = (1.0f64, 1.0f64, 0.0f64);
    let mut any = false;
    for x in finite(r) {
        any = true;
        v *= 1.0 + x;
        if v <= 0.0 {
            return -1.0;
        }
        if v > peak {
            peak = v;
        }
        mdd = mdd.min(v / peak - 1.0);
    }
    if any {
        mdd
    } else {
        f64::NAN
    }
}

/// Monte Carlo distribution of `stat` over `n_paths` stationary-bootstrap
/// paths of length `horizon` (default: the full sample) drawn from the finite
/// values of `returns` (research file A6). `block = None` uses
/// `max(optimal_block_length, DD_BLOCK_FLOOR)` capped at n. Returns the
/// finite statistics (unsorted, one per path).
pub fn monte_carlo_stat(
    returns: &[f64],
    stat: &dyn Fn(&[f64]) -> f64,
    n_paths: usize,
    horizon: Option<usize>,
    block: Option<f64>,
    seed: u64,
) -> Vec<f64> {
    let x = finite_vec(returns);
    let n = x.len();
    let h = horizon.unwrap_or(n);
    if n < 2 || h == 0 || n_paths == 0 {
        return Vec::new();
    }
    let b = block.unwrap_or_else(|| optimal_block_length(&x).max(DD_BLOCK_FLOOR).min(n as f64));
    let p = restart_prob(b);
    let mut rng = ChaCha8Rng::seed_from_u64(seed);
    let mut buf = vec![0.0; h];
    let mut out = Vec::with_capacity(n_paths);
    for _ in 0..n_paths {
        fill_resample(&x, p, &mut rng, &mut buf);
        let s = stat(&buf);
        if s.is_finite() {
            out.push(s);
        }
    }
    out
}

/// Monte Carlo maximum drawdowns (≤ 0), one per path; see [`monte_carlo_stat`].
/// Use with [`prob_below`] for `P(MDD worse than a kill-switch level)`.
pub fn monte_carlo_drawdown_samples(
    returns: &[f64],
    n_paths: usize,
    horizon: Option<usize>,
    block: Option<f64>,
    seed: u64,
) -> Vec<f64> {
    monte_carlo_stat(returns, &stat_max_drawdown, n_paths, horizon, block, seed)
}

/// Fraction of finite `samples` strictly below `level` (e.g.
/// `prob_below(&mdds, -0.25)` = P(MDD worse than −25 %)).
pub fn prob_below(samples: &[f64], level: f64) -> f64 {
    let (mut k, mut n) = (0usize, 0usize);
    for v in finite(samples) {
        n += 1;
        if v < level {
            k += 1;
        }
    }
    if n == 0 {
        f64::NAN
    } else {
        k as f64 / n as f64
    }
}

/// Monte Carlo drawdown quantiles. Drawdowns are **non-positive fractions**
/// (same sign as `metrics::drawdown_series`): `p95` is the 95th percentile of
/// drawdown *severity*, i.e. only 5 % of paths have a drawdown worse (more
/// negative) than `p95`. Hence `p99 ≤ p95 ≤ p50 ≤ 0`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct McDrawdown {
    pub p50: f64,
    pub p95: f64,
    pub p99: f64,
}

/// Monte Carlo max-drawdown distribution (research file A6): `n_paths`
/// stationary-bootstrap resamples (Politis & Romano 1994) of the daily
/// returns, each of length `horizon` (default full sample; 252 = 1 year),
/// `MDD = min_t(V_t/max_{s≤t}V_s − 1)` per path. `block = None` uses
/// `max(optimal_block_length, 20)`. All fields `NaN` if there are fewer than
/// two finite returns.
pub fn monte_carlo_drawdowns(
    returns: &[f64],
    n_paths: usize,
    horizon: Option<usize>,
    block: Option<f64>,
    seed: u64,
) -> McDrawdown {
    let mut s = monte_carlo_drawdown_samples(returns, n_paths, horizon, block, seed);
    s.sort_by(|a, b| a.total_cmp(b));
    McDrawdown {
        p50: quantile_sorted(&s, 0.5),
        p95: quantile_sorted(&s, 0.05),
        p99: quantile_sorted(&s, 0.01),
    }
}

// ---------------------------------------------------------------------------
// Probability of Backtest Overfitting (CSCV)
// ---------------------------------------------------------------------------

/// Result of [`pbo_cscv`].
#[derive(Debug, Clone, PartialEq)]
pub struct PboResult {
    /// PBO = fraction of combinations with logit λ_c ≤ 0. Gate: ≤ 0.20.
    pub pbo: f64,
    /// Logits `λ_c = ln(ω̄_c / (1 − ω̄_c))`, one per evaluated combination.
    pub logits: Vec<f64>,
    /// Number of evaluated combinations (C(S, S/2) unless some were degenerate).
    pub n_combinations: usize,
    /// Diagnostic: fraction of combinations where the IS winner has a negative
    /// OOS Sharpe ("probability of loss").
    pub prob_oos_loss: f64,
    /// Diagnostic: OLS slope of OOS Sharpe on IS Sharpe of the IS winner
    /// across combinations (negative ⇒ performance degradation).
    pub degradation_slope: f64,
}

impl PboResult {
    fn empty() -> Self {
        PboResult {
            pbo: f64::NAN,
            logits: Vec::new(),
            n_combinations: 0,
            prob_oos_loss: f64::NAN,
            degradation_slope: f64::NAN,
        }
    }
}

/// Per-block accumulators for one trial.
#[derive(Clone, Copy, Default)]
struct Acc {
    s: f64,
    s2: f64,
    n: f64,
}

#[inline]
fn acc_sharpe(a: Acc) -> f64 {
    if a.n < 2.0 {
        return f64::NAN;
    }
    let m = a.s / a.n;
    let var = (a.s2 - a.n * m * m) / (a.n - 1.0);
    if var > 1e-30 {
        m / var.sqrt()
    } else {
        f64::NAN
    }
}

/// Probability of Backtest Overfitting via Combinatorially Symmetric
/// Cross-Validation (Bailey, Borwein, López de Prado & Zhu 2017).
///
/// `matrix[n]` is the daily return series of trial/configuration `n` (all on
/// the same dates; only the common prefix `T = min len` is used). The rows
/// are split into `s` contiguous, near-equal blocks (boundaries
/// `⌊i·T/s⌋`). For every combination `c` of `s/2` blocks (J = in-sample,
/// complement J̄ = out-of-sample): compute the per-trial Sharpe on J and J̄,
/// take `n* = argmax_n R_c[n]`, its OOS relative rank
/// `ω̄_c = rank(R̄_c[n*]) / (N + 1)` (rank 1 = worst, ties get the average
/// rank, `NaN` Sharpe ranks lowest) and `λ_c = ln(ω̄_c/(1 − ω̄_c))`.
/// `PBO = (1/|C|)·Σ_c 1{λ_c ≤ 0}`.
///
/// `s == 0` means [`PBO_DEFAULT_S`] (16 → 12,870 combinations); an odd `s` is
/// reduced by one, and `s` is capped at [`PBO_MAX_S`] and at `T/2` (each
/// block needs ≥ 2 rows). Non-finite returns are skipped inside a block.
/// Returns `pbo = NaN` with fewer than 2 trials or `s < 2` after capping.
pub fn pbo_cscv(matrix: &[Vec<f64>], s: usize) -> PboResult {
    let n_tr = matrix.len();
    if n_tr < 2 {
        return PboResult::empty();
    }
    let t = matrix.iter().map(|v| v.len()).min().unwrap_or(0);
    let mut s = if s == 0 { PBO_DEFAULT_S } else { s };
    s = s.min(PBO_MAX_S).min(t / 2);
    if s % 2 == 1 {
        s -= 1;
    }
    if s < 2 {
        return PboResult::empty();
    }
    let half = s / 2;
    let bounds: Vec<usize> = (0..=s).map(|i| i * t / s).collect();

    // acc[trial][block]
    let acc: Vec<Vec<Acc>> = matrix
        .iter()
        .map(|col| {
            (0..s)
                .map(|b| {
                    let mut a = Acc::default();
                    for &v in &col[bounds[b]..bounds[b + 1]] {
                        if v.is_finite() {
                            a.s += v;
                            a.s2 += v * v;
                            a.n += 1.0;
                        }
                    }
                    a
                })
                .collect()
        })
        .collect();
    let totals: Vec<Acc> = acc
        .iter()
        .map(|blocks| {
            blocks.iter().fold(Acc::default(), |x, y| Acc {
                s: x.s + y.s,
                s2: x.s2 + y.s2,
                n: x.n + y.n,
            })
        })
        .collect();

    let mut logits = Vec::new();
    let (mut is_w, mut oos_w) = (Vec::new(), Vec::new());
    let mut oos_sr = vec![0.0; n_tr];
    let full: u32 = (1u32 << s) - 1; // s ≤ PBO_MAX_S < 32
    let mut mask: u32 = (1u32 << half) - 1;
    loop {
        // IS / OOS Sharpe per trial
        let mut best = (f64::NEG_INFINITY, usize::MAX);
        let mut best_is = f64::NAN;
        for (k, blocks) in acc.iter().enumerate() {
            let mut a = Acc::default();
            for (b, blk) in blocks.iter().enumerate() {
                if mask >> b & 1 == 1 {
                    a.s += blk.s;
                    a.s2 += blk.s2;
                    a.n += blk.n;
                }
            }
            let is_sr = acc_sharpe(a);
            let tot = totals[k];
            let oos = Acc {
                s: tot.s - a.s,
                s2: tot.s2 - a.s2,
                n: tot.n - a.n,
            };
            oos_sr[k] = acc_sharpe(oos);
            if is_sr.is_finite() && is_sr > best.0 {
                best = (is_sr, k);
                best_is = is_sr;
            }
        }
        if best.1 != usize::MAX {
            let v = oos_sr[best.1];
            let key = |x: f64| if x.is_finite() { x } else { f64::NEG_INFINITY };
            let kv = key(v);
            let (mut less, mut eq) = (0usize, 0usize);
            for &o in &oos_sr {
                let ko = key(o);
                if ko < kv {
                    less += 1;
                } else if ko == kv {
                    eq += 1;
                }
            }
            let rank = less as f64 + (eq as f64 + 1.0) / 2.0;
            let w = rank / (n_tr as f64 + 1.0);
            logits.push((w / (1.0 - w)).ln());
            is_w.push(best_is);
            oos_w.push(v);
        }
        // Gosper's hack: next mask with the same popcount
        let c = mask & mask.wrapping_neg();
        let r = mask.wrapping_add(c);
        if r == 0 || r > full {
            break;
        }
        let next = (((r ^ mask) >> 2) / c) | r;
        if next > full {
            break;
        }
        mask = next;
    }

    let nc = logits.len();
    if nc == 0 {
        return PboResult::empty();
    }
    let pbo = logits.iter().filter(|l| **l <= 0.0).count() as f64 / nc as f64;
    let fin: Vec<(f64, f64)> = is_w
        .iter()
        .zip(&oos_w)
        .filter(|(a, b)| a.is_finite() && b.is_finite())
        .map(|(a, b)| (*a, *b))
        .collect();
    let prob_oos_loss = if fin.is_empty() {
        f64::NAN
    } else {
        fin.iter().filter(|p| p.1 < 0.0).count() as f64 / fin.len() as f64
    };
    let degradation_slope = if fin.len() >= 2 {
        let mx = fin.iter().map(|p| p.0).sum::<f64>() / fin.len() as f64;
        let my = fin.iter().map(|p| p.1).sum::<f64>() / fin.len() as f64;
        let sxx: f64 = fin.iter().map(|p| (p.0 - mx).powi(2)).sum();
        let sxy: f64 = fin.iter().map(|p| (p.0 - mx) * (p.1 - my)).sum();
        if sxx > 0.0 {
            sxy / sxx
        } else {
            f64::NAN
        }
    } else {
        f64::NAN
    };
    PboResult {
        pbo,
        logits,
        n_combinations: nc,
        prob_oos_loss,
        degradation_slope,
    }
}

// ---------------------------------------------------------------------------
// Walk-forward
// ---------------------------------------------------------------------------

/// Walk-forward (train, test) index ranges over `0..n` (Pardo 2008; research
/// file A1). Fold k starts at `s_k = k·step`:
/// * rolling: train `[s_k, s_k + train)`, test `[s_k + train, s_k + train + test)`;
/// * anchored (expanding): train `[0, s_k + train)`, same test block.
///
/// Only folds whose test block fits entirely inside `0..n` are returned, so
/// the count is `⌊(n − train − test)/step⌋ + 1` when `n ≥ train + test`
/// (else 0). The caller may append the remaining tail as a final short test
/// block. `step == 0` means `step = test`. `train == 0` or `test == 0` → empty.
pub fn walk_forward_splits(
    n: usize,
    train: usize,
    test: usize,
    step: usize,
    anchored: bool,
) -> Vec<(Range<usize>, Range<usize>)> {
    let mut out = Vec::new();
    if train == 0 || test == 0 {
        return out;
    }
    let step = if step == 0 { test } else { step };
    let mut s = 0usize;
    while let (Some(te0), Some(te1)) = (
        s.checked_add(train),
        train.checked_add(test).and_then(|w| s.checked_add(w)),
    ) {
        if te1 > n {
            break;
        }
        let tr = if anchored { 0..te0 } else { s..te0 };
        out.push((tr, te0..te1));
        match s.checked_add(step) {
            Some(v) => s = v,
            None => break,
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Multiple testing: Harvey–Liu haircut
// ---------------------------------------------------------------------------

/// Multiple-testing adjustment used by [`harvey_liu_haircut`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HaircutMethod {
    /// `p_M = min(M·p, 1)` (family-wise error rate).
    Bonferroni,
    /// Holm step-down: `p_(i) = min(max_{j≤i}(M−j+1)·p_(j), 1)`.
    Holm,
    /// Benjamini–Hochberg–Yekutieli step-up (FDR under arbitrary dependence):
    /// `p_(M) = p_(M)`, `p_(i) = min(p_(i+1), M·c(M)·p_(i)/i)`, `c(M) = Σ 1/j`.
    Bhy,
    /// Independent tests (Šidák): `p_M = 1 − (1 − p_S)^M`.
    Independent,
}

/// Result of [`harvey_liu_haircut`].
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Haircut {
    /// Haircut (multiple-testing-adjusted) **annualised** Sharpe ratio.
    pub haircut_sharpe: f64,
    /// `1 − HSR/SR` (0.6 = 60 % haircut).
    pub haircut_pct: f64,
    /// Multiple-testing-adjusted two-sided p-value.
    pub adjusted_p: f64,
}

impl Haircut {
    fn nan() -> Self {
        Haircut {
            haircut_sharpe: f64::NAN,
            haircut_pct: f64::NAN,
            adjusted_p: f64::NAN,
        }
    }
}

/// Adjusted p-value of element `idx` of `p` under `method` (all `p` finite).
fn adjust_p(p: &[f64], idx: usize, method: HaircutMethod) -> f64 {
    let m = p.len();
    let mf = m as f64;
    match method {
        HaircutMethod::Bonferroni => (mf * p[idx]).min(1.0),
        HaircutMethod::Independent => {
            // 1 − (1 − p)^M, computed stably
            -(mf * (-p[idx]).ln_1p()).exp_m1()
        }
        HaircutMethod::Holm | HaircutMethod::Bhy => {
            let mut order: Vec<usize> = (0..m).collect();
            // stable sort; ties keep `idx` first among equals → most favourable rank
            order.sort_by(|&a, &b| {
                p[a].total_cmp(&p[b])
                    .then_with(|| (b == idx).cmp(&(a == idx)))
            });
            let pos = order.iter().position(|&k| k == idx).unwrap_or(0);
            if method == HaircutMethod::Holm {
                let mut run = 0.0f64;
                for (j, &k) in order.iter().enumerate().take(pos + 1) {
                    run = run.max((mf - j as f64) * p[k]);
                }
                run.min(1.0)
            } else {
                let c: f64 = (1..=m).map(|j| 1.0 / j as f64).sum();
                let mut adj = 1.0f64;
                for j in (pos..m).rev() {
                    let i = (j + 1) as f64;
                    // Harvey & Liu (2015): p_(M) is left as is; the others
                    // are min(p_(i+1), M·c(M)·p_(i)/i).
                    let raw = if j == m - 1 {
                        p[order[j]]
                    } else {
                        mf * c * p[order[j]] / i
                    };
                    adj = adj.min(raw);
                }
                adj.min(1.0)
            }
        }
    }
}

fn haircut_from_parts(sr_annual: f64, n_obs: usize, p_all: &[f64], method: HaircutMethod, ppy: f64) -> Haircut {
    let tf = n_obs as f64;
    let df = tf - 1.0;
    let p_adj = adjust_p(p_all, 0, method).clamp(p_all[0], 1.0);
    let t_adj = t_two_sided_inv(p_adj, df);
    let hsr_daily = sr_annual.signum() * t_adj / tf.sqrt();
    let mut hsr = hsr_daily * ppy.sqrt();
    if !hsr.is_finite() || hsr.abs() > sr_annual.abs() {
        hsr = sr_annual;
    }
    let pct = if sr_annual != 0.0 { 1.0 - hsr / sr_annual } else { f64::NAN };
    Haircut {
        haircut_sharpe: hsr,
        haircut_pct: pct,
        adjusted_p: p_adj,
    }
}

fn single_test_p(sr_annual: f64, n_obs: usize, ppy: f64) -> f64 {
    let tf = n_obs as f64;
    let sr_d = sr_annual / ppy.sqrt();
    t_two_sided_p(sr_d * tf.sqrt(), tf - 1.0)
}

/// Harvey–Liu (2015) haircut Sharpe ratio for multiple testing.
///
/// `t = SR̂·√T` (daily SR̂ = `sr_annual/√252`, `T = n_obs_days`), single-test
/// p-value `p_S = 2·(1 − F_{t,T−1}(|t|))`, adjusted to `p_M` for
/// `M = n_trials` tests by `method`, then converted back:
/// `t_adj = F⁻¹_{T−1}(1 − p_M/2)`, `HSR = t_adj/√T` (re-annualised),
/// `haircut = 1 − HSR/SR̂`.
///
/// Only the selected strategy's p-value is known here, so for Holm and BHY
/// the other `M − 1` tests are assumed to be pure noise with p-values at the
/// expected uniform order statistics `j/M` (j = 1..M−1). Under that
/// assumption Holm equals Bonferroni whenever `p_S < 1/M`, and BHY is the
/// most conservative (`≈ M·c(M)·p_S`). If the other trials' Sharpes are
/// logged, prefer [`harvey_liu_haircut_with_trials`], which uses them.
///
/// A negative SR is shrunk towards zero symmetrically. `n_trials == 0` is
/// treated as 1 (no haircut). All fields `NaN` if `T < 3` or `sr_annual` is
/// not finite.
pub fn harvey_liu_haircut(
    sr_annual: f64,
    n_obs_days: usize,
    n_trials: usize,
    method: HaircutMethod,
) -> Haircut {
    harvey_liu_haircut_ppy(sr_annual, n_obs_days, n_trials, method, PERIODS_PER_YEAR)
}

/// [`harvey_liu_haircut`] for a Sharpe ratio annualised with `ppy` periods per year.
pub fn harvey_liu_haircut_ppy(
    sr_annual: f64,
    n_obs_days: usize,
    n_trials: usize,
    method: HaircutMethod,
    ppy: f64,
) -> Haircut {
    if n_obs_days < 3 || !sr_annual.is_finite() {
        return Haircut::nan();
    }
    let m = n_trials.max(1);
    let mut p_all = Vec::with_capacity(m);
    p_all.push(single_test_p(sr_annual, n_obs_days, ppy));
    match method {
        HaircutMethod::Holm | HaircutMethod::Bhy => {
            p_all.extend((1..m).map(|j| j as f64 / m as f64));
        }
        _ => p_all.resize(m, 1.0),
    }
    haircut_from_parts(sr_annual, n_obs_days, &p_all, method, ppy)
}

/// Harvey–Liu (2015) haircut using the **logged** annualised Sharpe ratios
/// of the other `M − 1` trials (same `T`) to build the full p-value vector,
/// so Holm and BHY use the real ranks. `M = 1 + #finite(other_trial_sr_annual)`.
/// See [`harvey_liu_haircut`] for the formulas.
pub fn harvey_liu_haircut_with_trials(
    sr_annual: f64,
    n_obs_days: usize,
    other_trial_sr_annual: &[f64],
    method: HaircutMethod,
) -> Haircut {
    harvey_liu_haircut_with_trials_ppy(sr_annual, n_obs_days, other_trial_sr_annual, method, PERIODS_PER_YEAR)
}

/// [`harvey_liu_haircut_with_trials`] for Sharpe ratios annualised with `ppy` periods per year.
pub fn harvey_liu_haircut_with_trials_ppy(
    sr_annual: f64,
    n_obs_days: usize,
    other_trial_sr_annual: &[f64],
    method: HaircutMethod,
    ppy: f64,
) -> Haircut {
    if n_obs_days < 3 || !sr_annual.is_finite() {
        return Haircut::nan();
    }
    let mut p_all = vec![single_test_p(sr_annual, n_obs_days, ppy)];
    p_all.extend(finite(other_trial_sr_annual).map(|s| single_test_p(s, n_obs_days, ppy)));
    haircut_from_parts(sr_annual, n_obs_days, &p_all, method, ppy)
}

// ---------------------------------------------------------------------------
// White's Reality Check and Hansen's SPA
// ---------------------------------------------------------------------------

/// White's (2000) Reality Check and Hansen's (2005) consistent SPA p-values
/// for `H0: no strategy beats the benchmark`, using the stationary bootstrap
/// (Politis & Romano 1994) with one common index set per replicate.
///
/// `excess_vs_benchmark[k]` is `d_{k,t} = r_{k,t} − r_{bench,t}` for strategy
/// k (N × T; the common prefix is used, and time points where any strategy
/// is non-finite are dropped).
/// ```text
/// RC:  V = max_k √n·d̄_k ;  V*_b = max_k √n·(d̄*_{k,b} − d̄_k) ;  p = mean(V*_b ≥ V)
/// SPA: ω̂_k² = bootstrap variance of √n·d̄*_k ;
///      T = max(0, max_k √n·d̄_k/ω̂_k) ;
///      μ̂_k = d̄_k·1{√n·d̄_k/ω̂_k ≥ −√(2 ln ln n)} ;
///      T*_b = max(0, max_k √n·(d̄*_{k,b} − μ̂_k)/ω̂_k) ;  p = mean(T*_b ≥ T)
/// ```
/// `block = None` uses the mean of [`optimal_block_length`] over strategies.
/// Strategies with ω̂_k = 0 are ignored by SPA. Returns `(white_p, spa_p)`;
/// `(NaN, NaN)` if N = 0, n < 3 or `n_boot == 0`.
pub fn reality_check(
    excess_vs_benchmark: &[Vec<f64>],
    n_boot: usize,
    block: Option<f64>,
    seed: u64,
) -> (f64, f64) {
    let nk = excess_vs_benchmark.len();
    if nk == 0 || n_boot == 0 {
        return (f64::NAN, f64::NAN);
    }
    let t_all = excess_vs_benchmark.iter().map(|v| v.len()).min().unwrap_or(0);
    let keep: Vec<usize> = (0..t_all)
        .filter(|&t| excess_vs_benchmark.iter().all(|v| v[t].is_finite()))
        .collect();
    let n = keep.len();
    if n < 3 {
        return (f64::NAN, f64::NAN);
    }
    let d: Vec<Vec<f64>> = excess_vs_benchmark
        .iter()
        .map(|v| keep.iter().map(|&t| v[t]).collect())
        .collect();
    let nf = n as f64;
    let sq = nf.sqrt();
    let dbar: Vec<f64> = d.iter().map(|v| v.iter().sum::<f64>() / nf).collect();
    let b = block.unwrap_or_else(|| d.iter().map(|v| optimal_block_length(v)).sum::<f64>() / nk as f64);

    let mut rng = ChaCha8Rng::seed_from_u64(seed);
    // boot_means[b * nk + k]
    let mut boot_means = vec![0.0; n_boot * nk];
    for bi in 0..n_boot {
        let idx = stationary_bootstrap_indices(n, b, &mut rng);
        for k in 0..nk {
            let dk = &d[k];
            let s: f64 = idx.iter().map(|&i| dk[i]).sum();
            boot_means[bi * nk + k] = s / nf;
        }
    }

    // White RC
    let v_stat = dbar.iter().fold(f64::NEG_INFINITY, |a, x| a.max(sq * x));
    let mut rc_hits = 0usize;
    for bi in 0..n_boot {
        let row = &boot_means[bi * nk..(bi + 1) * nk];
        let vb = row
            .iter()
            .zip(&dbar)
            .fold(f64::NEG_INFINITY, |a, (m, db)| a.max(sq * (m - db)));
        if vb >= v_stat {
            rc_hits += 1;
        }
    }
    let white_p = rc_hits as f64 / n_boot as f64;

    // Hansen SPA (consistent)
    let omega: Vec<f64> = (0..nk)
        .map(|k| {
            let col: Vec<f64> = (0..n_boot).map(|bi| sq * boot_means[bi * nk + k]).collect();
            let m = col.iter().sum::<f64>() / n_boot as f64;
            let var = col.iter().map(|x| (x - m) * (x - m)).sum::<f64>() / n_boot as f64;
            var.sqrt()
        })
        .collect();
    let thresh = -(2.0 * nf.ln().ln().max(0.0)).sqrt();
    let valid: Vec<usize> = (0..nk).filter(|&k| omega[k] > 0.0 && omega[k].is_finite()).collect();
    if valid.is_empty() {
        return (white_p, f64::NAN);
    }
    let t_spa = valid
        .iter()
        .fold(0.0f64, |a, &k| a.max(sq * dbar[k] / omega[k]));
    let mu: Vec<f64> = (0..nk)
        .map(|k| {
            if omega[k] > 0.0 && sq * dbar[k] / omega[k] >= thresh {
                dbar[k]
            } else {
                0.0
            }
        })
        .collect();
    let mut spa_hits = 0usize;
    for bi in 0..n_boot {
        let tb = valid.iter().fold(0.0f64, |a, &k| {
            a.max(sq * (boot_means[bi * nk + k] - mu[k]) / omega[k])
        });
        if tb >= t_spa {
            spa_hits += 1;
        }
    }
    (white_p, spa_hits as f64 / n_boot as f64)
}

// ---------------------------------------------------------------------------
// Expected live performance
// ---------------------------------------------------------------------------

/// Forward Sharpe expectations shown next to every backtest (research A8).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ExpectedLive {
    /// 0.5 × backtest Sharpe.
    pub realistic: f64,
    /// 0.27 × backtest Sharpe.
    pub pessimistic: f64,
}

/// Rule-of-thumb live Sharpe from a backtest Sharpe:
/// * realistic = **0.5×** — McLean & Pontiff (2016): anomaly returns were
///   26 % lower out of sample and 58 % lower after publication;
/// * pessimistic = **0.27×** — Suhonen, Lennkh & Perez (2017): median Sharpe
///   of 215 bank alternative-beta strategies fell from 1.20 (backtest) to
///   0.31 live, a ~73 % haircut.
///
/// A non-positive backtest Sharpe is returned unchanged (shrinking it towards
/// zero would be optimistic). `NaN` in → `NaN` out.
pub fn expected_live(sharpe: f64) -> ExpectedLive {
    if sharpe.is_nan() || sharpe <= 0.0 {
        return ExpectedLive {
            realistic: sharpe,
            pessimistic: sharpe,
        };
    }
    ExpectedLive {
        realistic: 0.5 * sharpe,
        pessimistic: 0.27 * sharpe,
    }
}

/// Convenience: quantile with linear interpolation of the finite values.
pub fn percentile(x: &[f64], q: f64) -> f64 {
    quantile(x, q)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand_distr::{Distribution, Normal};

    fn iid_normal(n: usize, mu: f64, sd: f64, seed: u64) -> Vec<f64> {
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let d = Normal::new(mu, sd).unwrap();
        (0..n).map(|_| d.sample(&mut rng)).collect()
    }

    #[test]
    fn sharpe_basic() {
        let r = iid_normal(5000, 0.0005, 0.01, 1);
        let sd = sharpe_daily(&r, None);
        assert!((sd - 0.05).abs() < 0.03, "{sd}");
        assert!((sharpe_annual(&r, None) - sd * 252f64.sqrt()).abs() < 1e-12);
        let rf = vec![0.0005; 5000];
        assert!(sharpe_daily(&r, Some(&rf)).abs() < 0.03);
        assert!(sharpe_daily(&[0.01; 10], None).is_nan());
        assert!(sharpe_standard_error(&r) > 0.0);
    }

    #[test]
    fn psr_half_at_benchmark_and_increases_with_t() {
        let r = iid_normal(2000, 0.0004, 0.01, 2);
        let sr = sharpe_daily(&r, None);
        assert!((psr(&r, sr) - 0.5).abs() < 1e-12);
        // same distribution, longer sample ⇒ higher PSR(0)
        let base = iid_normal(500, 0.0, 0.01, 3);
        let shift = |v: &[f64]| -> Vec<f64> {
            let m = mean(v);
            v.iter().map(|x| x - m + 0.0006).collect()
        };
        let short = shift(&base);
        let long: Vec<f64> = short.iter().cycle().take(2000).copied().collect();
        let (p_s, p_l) = (psr(&short, 0.0), psr(&long, 0.0));
        assert!(p_l > p_s, "{p_s} {p_l}");
        assert!(p_s > 0.5);
    }

    #[test]
    fn min_trl_behaviour() {
        let r = iid_normal(2000, 0.0008, 0.01, 4);
        let m = min_trl(&r, 0.0, 0.05);
        assert!(m > 1.0 && m.is_finite());
        // at T = MinTRL, PSR should be ≈ 0.95 (formula identity)
        let sr = sharpe_daily(&r, None);
        assert!(min_trl(&r, sr + 0.01, 0.05).is_infinite());
        assert!(min_trl(&r, 0.0, 1.5).is_nan());
    }

    #[test]
    fn expected_max_sharpe_and_dsr() {
        assert_eq!(expected_max_sharpe(1, 1.0), 0.0);
        // Bailey & LdP 2014 example: N=100 trials, V=1 → E[max] ≈ 2.53
        let e = expected_max_sharpe(100, 1.0);
        assert!((e - 2.5306).abs() < 0.01, "{e}");
        assert!(expected_max_sharpe(1000, 1.0) > e);

        let r = iid_normal(1260, 0.0008, 0.01, 5);
        let p0 = psr(&r, 0.0);
        let few = dsr(&r, &[0.05]);
        assert_eq!(few.sr0_daily, 0.0);
        assert!((few.dsr - p0).abs() < 1e-12);
        let trials: Vec<f64> = iid_normal(200, 0.0, 0.03, 6);
        let many = dsr(&r, &trials);
        assert_eq!(many.n_trials, 200);
        assert!(many.sr0_daily > 0.0);
        assert!(many.dsr < p0, "{} {}", many.dsr, p0);
        // MinBTL example from the research file: N=50, SR=1 → ≈ 5.2 years
        let y = min_backtest_length_years(50, 1.0);
        assert!((y - 5.2).abs() < 0.3, "{y}");
    }

    #[test]
    fn block_length_reasonable() {
        let iid = iid_normal(4000, 0.0, 1.0, 7);
        let b_iid = optimal_block_length(&iid);
        assert!((1.0..5.0).contains(&b_iid), "{b_iid}");
        // AR(1) with phi = 0.8 needs much longer blocks
        let mut ar = vec![0.0; 4000];
        for t in 1..4000 {
            ar[t] = 0.8 * ar[t - 1] + iid[t];
        }
        let b_ar = optimal_block_length(&ar);
        assert!(b_ar > 3.0 * b_iid && b_ar > 10.0, "{b_ar}");
        assert!(b_ar <= (4000f64 / 3.0));
        assert_eq!(optimal_block_length(&[]), 1.0);
        assert_eq!(optimal_block_length(&[1.0; 100]), 1.0);
    }

    #[test]
    fn stationary_indices_valid() {
        let mut rng = ChaCha8Rng::seed_from_u64(9);
        let idx = stationary_bootstrap_indices(100, 10.0, &mut rng);
        assert_eq!(idx.len(), 100);
        assert!(idx.iter().all(|&i| i < 100));
        // mean run length ≈ 10
        let idx = stationary_bootstrap_indices_len(1000, 100_000, 10.0, &mut rng);
        let breaks = idx.windows(2).filter(|w| w[1] != (w[0] + 1) % 1000).count();
        let mean_run = 100_000.0 / (breaks as f64 + 1.0);
        assert!((mean_run - 10.0).abs() < 1.0, "{mean_run}");
        assert!(stationary_bootstrap_indices(0, 5.0, &mut rng).is_empty());
    }

    #[test]
    fn bootstrap_ci_covers_true_sharpe() {
        // true annual Sharpe = 0.0005/0.01*sqrt(252) ≈ 0.794
        let r = iid_normal(4000, 0.0005, 0.01, 11);
        let truth = 0.0005 / 0.01 * 252f64.sqrt();
        let (lo, hi) = bootstrap_ci(&r, &stat_sharpe_annual, 1000, 0.05, None, 42);
        assert!(lo < truth && truth < hi, "{lo} {truth} {hi}");
        assert!(hi - lo < 1.5);
        // reproducible
        assert_eq!(bootstrap_ci(&r, &stat_sharpe_annual, 1000, 0.05, None, 42), (lo, hi));
        let (cl, ch) = bootstrap_ci(&r, &stat_cagr, 500, 0.05, Some(20.0), 1);
        assert!(cl < ch);
        let (dl, dh) = bootstrap_ci(&r, &stat_max_drawdown, 500, 0.05, Some(20.0), 1);
        assert!(dl < dh && dh <= 0.0);
    }

    #[test]
    fn monte_carlo_drawdown_ordering() {
        let r = iid_normal(2520, 0.0003, 0.01, 12);
        let mc = monte_carlo_drawdowns(&r, 1000, Some(252), None, 3);
        assert!(mc.p99 <= mc.p95 && mc.p95 <= mc.p50 && mc.p50 <= 0.0, "{mc:?}");
        assert!(mc.p50 < -0.03 && mc.p99 > -0.6);
        let s = monte_carlo_drawdown_samples(&r, 1000, Some(252), None, 3);
        assert!(prob_below(&s, mc.p95) <= 0.06);
        let rets = monte_carlo_stat(&r, &stat_total_return, 500, Some(252), None, 3);
        assert_eq!(rets.len(), 500);
    }

    #[test]
    fn pbo_noise_vs_skill() {
        let t = 1600;
        let noise: Vec<Vec<f64>> = (0..30).map(|k| iid_normal(t, 0.0, 0.01, 100 + k)).collect();
        let res = pbo_cscv(&noise, 16);
        assert_eq!(res.n_combinations, 12_870);
        assert!(res.pbo > 0.3 && res.pbo < 0.7, "noise pbo {}", res.pbo);

        // trial 0 is better in every block
        let mut skill = noise.clone();
        skill[0] = skill[0].iter().map(|x| x + 0.003).collect();
        let res2 = pbo_cscv(&skill, 16);
        assert!(res2.pbo < 0.1, "skill pbo {}", res2.pbo);
        assert!(res2.prob_oos_loss < 0.1);

        // degenerate inputs
        assert!(pbo_cscv(&[], 16).pbo.is_nan());
        assert!(pbo_cscv(&[vec![0.0; 3], vec![0.0; 3]], 16).pbo.is_nan());
        let c = pbo_cscv(&[vec![0.0; 100], vec![0.0; 100]], 0);
        assert!(c.pbo.is_nan() || (0.0..=1.0).contains(&c.pbo));
        let odd = pbo_cscv(&noise, 7); // reduced to 6 → C(6,3) = 20
        assert_eq!(odd.n_combinations, 20);
    }

    #[test]
    fn walk_forward_counts() {
        let s = walk_forward_splits(2520, 1260, 252, 252, false);
        assert_eq!(s.len(), 5); // (2520-1260-252)/252 + 1
        assert_eq!(s[0], (0..1260, 1260..1512));
        assert_eq!(s[4], (1008..2268, 2268..2520));
        let a = walk_forward_splits(2520, 1260, 252, 0, true);
        assert_eq!(a.len(), 5);
        assert_eq!(a[3].0, 0..(1260 + 3 * 252));
        assert!(walk_forward_splits(100, 80, 30, 10, false).is_empty());
        assert!(walk_forward_splits(100, 0, 30, 10, false).is_empty());
        assert_eq!(walk_forward_splits(100, 50, 10, 5, false).len(), 9);
        // test blocks are contiguous and non-overlapping with step == test
        for w in s.windows(2) {
            assert_eq!(w[0].1.end, w[1].1.start);
        }
    }

    #[test]
    fn haircut_shrinks_with_trials() {
        let sr = 1.0;
        let n = 2520;
        let h1 = harvey_liu_haircut(sr, n, 1, HaircutMethod::Bonferroni);
        assert!((h1.haircut_sharpe - sr).abs() < 1e-6, "{h1:?}");
        let h10 = harvey_liu_haircut(sr, n, 10, HaircutMethod::Bonferroni);
        let h100 = harvey_liu_haircut(sr, n, 100, HaircutMethod::Bonferroni);
        assert!(h10.haircut_sharpe < sr && h100.haircut_sharpe < h10.haircut_sharpe);
        // hand check: t=√10, p≈0.00157, ×10 → 0.0157 → t_adj≈2.415 → HSR≈0.764
        assert!((h10.haircut_sharpe - 0.764).abs() < 0.01, "{h10:?}");
        assert!(h100.haircut_pct > h10.haircut_pct && h100.haircut_pct < 1.0);
        for m in [HaircutMethod::Holm, HaircutMethod::Bhy, HaircutMethod::Independent] {
            let a = harvey_liu_haircut(sr, n, 10, m);
            let b = harvey_liu_haircut(sr, n, 200, m);
            assert!(b.haircut_sharpe < a.haircut_sharpe, "{m:?} {a:?} {b:?}");
            assert!(a.haircut_sharpe <= sr + 1e-12);
        }
        // Šidák ≤ Bonferroni p; Holm == Bonferroni for the best test
        let i10 = harvey_liu_haircut(sr, n, 10, HaircutMethod::Independent);
        assert!(i10.adjusted_p <= h10.adjusted_p);
        let ho = harvey_liu_haircut(sr, n, 10, HaircutMethod::Holm);
        assert!((ho.adjusted_p - h10.adjusted_p).abs() < 1e-12);
        // weak strategies are cut harder (non-linear haircut)
        let weak = harvey_liu_haircut(0.5, n, 50, HaircutMethod::Bonferroni);
        let strong = harvey_liu_haircut(2.0, n, 50, HaircutMethod::Bonferroni);
        assert!(weak.haircut_pct > strong.haircut_pct);
        // with real trials: many equally strong trials make BHY lenient
        let others = vec![1.0; 49];
        let bhy = harvey_liu_haircut_with_trials(1.0, n, &others, HaircutMethod::Bhy);
        let bon = harvey_liu_haircut_with_trials(1.0, n, &others, HaircutMethod::Bonferroni);
        assert!(bhy.haircut_sharpe > bon.haircut_sharpe, "{bhy:?} {bon:?}");
        // huge t: no underflow problems
        let big = harvey_liu_haircut(5.0, 10_000, 1000, HaircutMethod::Bonferroni);
        assert!(big.haircut_sharpe > 4.0 && big.haircut_sharpe <= 5.0, "{big:?}");
        // negative SR shrinks towards zero
        let neg = harvey_liu_haircut(-1.0, n, 10, HaircutMethod::Bonferroni);
        assert!(neg.haircut_sharpe > -1.0 && neg.haircut_sharpe <= 0.0);
        assert!(harvey_liu_haircut(1.0, 2, 10, HaircutMethod::Bhy).haircut_sharpe.is_nan());
    }

    #[test]
    fn reality_check_detects_skill() {
        let n = 1500;
        let noise: Vec<Vec<f64>> = (0..10).map(|k| iid_normal(n, 0.0, 0.01, 200 + k)).collect();
        let (w, s) = reality_check(&noise, 500, None, 1);
        assert!(w > 0.05 && s > 0.05, "{w} {s}");
        let mut skill = noise.clone();
        skill[3] = skill[3].iter().map(|x| x + 0.002).collect();
        let (w2, s2) = reality_check(&skill, 500, None, 1);
        assert!(w2 < 0.05 && s2 < 0.05, "{w2} {s2}");
        // SPA is not diluted by terrible strategies as much as RC
        let mut diluted = skill.clone();
        for k in 0..10 {
            diluted.push(iid_normal(n, -0.003, 0.03, 300 + k));
        }
        let (_, s3) = reality_check(&diluted, 500, None, 1);
        assert!(s3 < 0.05);
        assert!(reality_check(&[], 100, None, 1).0.is_nan());
        let flat = vec![vec![0.0; 50]; 3];
        let (wf, sf) = reality_check(&flat, 100, None, 1);
        assert!(wf.is_finite() || wf.is_nan());
        assert!(sf.is_nan());
    }

    #[test]
    fn expected_live_multipliers() {
        let e = expected_live(1.2);
        assert!((e.realistic - 0.6).abs() < 1e-12 && (e.pessimistic - 0.324).abs() < 1e-12);
        assert_eq!(expected_live(-0.5).realistic, -0.5);
        assert!(expected_live(f64::NAN).realistic.is_nan());
    }

    #[test]
    fn no_panic_on_edge_cases() {
        let inputs: Vec<Vec<f64>> = vec![
            vec![],
            vec![0.01],
            vec![f64::NAN; 10],
            vec![0.0; 100],
            vec![0.01, f64::INFINITY, -0.02, f64::NAN, 0.03],
        ];
        for r in &inputs {
            let _ = sharpe_daily(r, Some(&[0.0001]));
            let _ = psr(r, 0.0);
            let _ = min_trl(r, 0.0, 0.05);
            let _ = dsr(r, r);
            let _ = optimal_block_length(r);
            let _ = bootstrap_ci(r, &stat_sharpe_annual, 50, 0.05, None, 0);
            let _ = bootstrap_ci(r, &stat_cagr, 50, f64::NAN, Some(f64::NAN), 0);
            let _ = monte_carlo_drawdowns(r, 50, None, None, 0);
            let _ = monte_carlo_drawdowns(r, 50, Some(0), None, 0);
            let _ = pbo_cscv(&[r.clone(), r.clone()], 16);
            let _ = reality_check(std::slice::from_ref(r), 50, None, 0);
            let _ = sharpe_standard_error(r);
            let _ = stat_max_drawdown(r);
            let _ = stat_total_return(r);
        }
        let _ = expected_max_sharpe(0, f64::NAN);
        let _ = expected_max_sharpe(10, -1.0);
        let _ = harvey_liu_haircut(f64::NAN, 100, 0, HaircutMethod::Holm);
        let _ = harvey_liu_haircut(0.0, 100, 5, HaircutMethod::Bhy);
        let _ = walk_forward_splits(0, 0, 0, 0, true);
        let _ = walk_forward_splits(usize::MAX, usize::MAX - 1, 1, usize::MAX, false);
        assert!(norm_ppf(2.0).is_nan());
        assert!((norm_cdf(0.0) - 0.5).abs() < 1e-15);
        assert!((norm_ppf(0.975) - 1.959964).abs() < 1e-5);
    }
}
