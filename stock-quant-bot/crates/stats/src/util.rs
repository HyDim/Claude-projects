//! Small NaN-robust numeric helpers shared by `metrics` and `validation`.
//!
//! Everything here skips non-finite values and returns `f64::NAN` when a
//! quantity is undefined (too few points, zero variance, ...). Nothing panics.

use statrs::distribution::{ContinuousCDF, Normal, StudentsT};

/// Trading periods per year for daily data.
pub const PERIODS_PER_YEAR: f64 = 252.0;

/// Iterator over the finite values of a slice.
#[inline]
pub(crate) fn finite(x: &[f64]) -> impl Iterator<Item = f64> + '_ {
    x.iter().copied().filter(|v| v.is_finite())
}

/// Collect the finite values of a slice.
pub(crate) fn finite_vec(x: &[f64]) -> Vec<f64> {
    finite(x).collect()
}

/// Mean of the finite values (`NaN` if there are none).
pub fn mean(x: &[f64]) -> f64 {
    let (mut s, mut n) = (0.0, 0usize);
    for v in finite(x) {
        s += v;
        n += 1;
    }
    if n == 0 {
        f64::NAN
    } else {
        s / n as f64
    }
}

/// Sample standard deviation (ddof = 1) of the finite values.
/// `NaN` with fewer than two finite values.
pub fn std_dev(x: &[f64]) -> f64 {
    let m = mean(x);
    let (mut ss, mut n) = (0.0, 0usize);
    for v in finite(x) {
        ss += (v - m) * (v - m);
        n += 1;
    }
    if n < 2 {
        f64::NAN
    } else {
        (ss / (n - 1) as f64).sqrt()
    }
}

/// Population skewness `m3 / m2^1.5` and **raw** (non-excess) kurtosis
/// `m4 / m2^2` of the finite values (biased moment estimators, as in
/// `scipy.stats.skew/kurtosis(fisher=False)`). `(NaN, NaN)` when fewer than
/// three finite values or zero variance.
pub fn skew_kurt(x: &[f64]) -> (f64, f64) {
    let m = mean(x);
    let (mut m2, mut m3, mut m4, mut n) = (0.0, 0.0, 0.0, 0usize);
    for v in finite(x) {
        let d = v - m;
        let d2 = d * d;
        m2 += d2;
        m3 += d2 * d;
        m4 += d2 * d2;
        n += 1;
    }
    if n < 3 {
        return (f64::NAN, f64::NAN);
    }
    let nf = n as f64;
    m2 /= nf;
    m3 /= nf;
    m4 /= nf;
    if m2 <= 0.0 || !m2.is_finite() || m2 < 1e-300 {
        return (f64::NAN, f64::NAN);
    }
    (m3 / m2.powf(1.5), m4 / (m2 * m2))
}

/// Percentile with linear interpolation between order statistics (numpy's
/// default, "type 7"). `q` in \[0, 1\]. Non-finite inputs are ignored.
pub fn quantile(x: &[f64], q: f64) -> f64 {
    let mut v = finite_vec(x);
    if v.is_empty() || !q.is_finite() {
        return f64::NAN;
    }
    v.sort_by(|a, b| a.total_cmp(b));
    quantile_sorted(&v, q)
}

/// [`quantile`] on an already sorted, all-finite slice.
pub(crate) fn quantile_sorted(v: &[f64], q: f64) -> f64 {
    if v.is_empty() || !q.is_finite() {
        return f64::NAN;
    }
    let q = q.clamp(0.0, 1.0);
    let pos = q * (v.len() - 1) as f64;
    let lo = pos.floor() as usize;
    let hi = pos.ceil() as usize;
    let frac = pos - lo as f64;
    v[lo] + (v[hi] - v[lo]) * frac
}

/// Align `x` to length `n` by its **end** (the last element of `x` maps to
/// index `n-1`). Missing leading values become `NaN`; extra leading values of
/// `x` are dropped.
pub(crate) fn align_end(x: &[f64], n: usize) -> Vec<f64> {
    if x.len() >= n {
        x[x.len() - n..].to_vec()
    } else {
        let mut out = vec![f64::NAN; n - x.len()];
        out.extend_from_slice(x);
        out
    }
}

/// Excess returns `r_t − rf_t`. `rf` is aligned to `r` by its end; a missing
/// or non-finite `rf_t` counts as 0.
pub(crate) fn excess(r: &[f64], rf: Option<&[f64]>) -> Vec<f64> {
    match rf {
        None => r.to_vec(),
        Some(rf) => {
            let rf = align_end(rf, r.len());
            r.iter()
                .zip(rf)
                .map(|(&a, b)| a - if b.is_finite() { b } else { 0.0 })
                .collect()
        }
    }
}

/// Simple returns from an equity/price curve: `r_t = V_t / V_{t−1} − 1`,
/// length `len − 1`. A return is `NaN` when either endpoint is non-finite or
/// `V_{t−1} <= 0`.
pub fn returns_from_equity(equity: &[f64]) -> Vec<f64> {
    if equity.len() < 2 {
        return Vec::new();
    }
    equity
        .windows(2)
        .map(|w| {
            let (a, b) = (w[0], w[1]);
            if a.is_finite() && b.is_finite() && a > 0.0 {
                b / a - 1.0
            } else {
                f64::NAN
            }
        })
        .collect()
}

fn std_normal() -> Normal {
    // Parameters are valid constants, so this cannot fail.
    Normal::new(0.0, 1.0).expect("standard normal")
}

/// Standard normal CDF Φ(x) (statrs). `NaN` in → `NaN` out.
pub fn norm_cdf(x: f64) -> f64 {
    if x.is_nan() {
        return f64::NAN;
    }
    std_normal().cdf(x)
}

/// Standard normal survival function 1 − Φ(x), accurate in the far tail.
pub fn norm_sf(x: f64) -> f64 {
    if x.is_nan() {
        return f64::NAN;
    }
    std_normal().sf(x)
}

/// Standard normal quantile Φ⁻¹(p). Returns ±∞ at p = 1/0 and `NaN` outside
/// \[0, 1\] (statrs would panic there).
pub fn norm_ppf(p: f64) -> f64 {
    if !(0.0..=1.0).contains(&p) {
        return f64::NAN;
    }
    if p == 0.0 {
        return f64::NEG_INFINITY;
    }
    if p == 1.0 {
        return f64::INFINITY;
    }
    std_normal().inverse_cdf(p)
}

/// Two-sided upper tail of Student-t with `df` degrees of freedom:
/// `P(|T| > |t|) = 2·(1 − F_df(|t|))`, computed with the survival function so
/// that tiny p-values do not round to 0. Falls back to the normal for
/// `df > 1e5` or invalid `df`.
pub(crate) fn t_two_sided_p(t: f64, df: f64) -> f64 {
    if t.is_nan() {
        return f64::NAN;
    }
    let a = t.abs();
    let p = match StudentsT::new(0.0, 1.0, df) {
        Ok(d) if df.is_finite() && df <= 1e5 => 2.0 * d.sf(a),
        _ => 2.0 * norm_sf(a),
    };
    p.clamp(0.0, 1.0)
}

/// Inverse of [`t_two_sided_p`]: the `|t|` whose two-sided p-value is `p`,
/// i.e. `F⁻¹_df(1 − p/2)`. Solved by bracketing + bisection on the survival
/// function (statrs' `inv_beta_reg` can panic for extreme arguments, so it is
/// not used). Returns `+∞` for `p ≤ 0` and `0` for `p ≥ 1`.
pub(crate) fn t_two_sided_inv(p: f64, df: f64) -> f64 {
    if p.is_nan() {
        return f64::NAN;
    }
    if p <= 0.0 {
        return f64::INFINITY;
    }
    if p >= 1.0 {
        return 0.0;
    }
    let f = |t: f64| t_two_sided_p(t, df);
    let (mut lo, mut hi) = (0.0f64, 1.0f64);
    while f(hi) > p {
        lo = hi;
        hi *= 2.0;
        if hi > 1e8 {
            return hi;
        }
    }
    for _ in 0..200 {
        let mid = 0.5 * (lo + hi);
        if f(mid) > p {
            lo = mid;
        } else {
            hi = mid;
        }
        if hi - lo <= 1e-12 * hi.max(1.0) {
            break;
        }
    }
    0.5 * (lo + hi)
}

/// Euler–Mascheroni constant γ_E.
pub const EULER_GAMMA: f64 = 0.577_215_664_901_532_9;
