//! Minimal column-major f64 matrix: rows = trading days, columns = tickers.
//! Column-major because almost every computation is a time series per ticker.

#[derive(Clone, Debug, Default)]
pub struct Mat {
    pub rows: usize,
    pub cols: usize,
    pub data: Vec<f64>,
}

impl Mat {
    pub fn new(rows: usize, cols: usize, fill: f64) -> Self {
        Mat { rows, cols, data: vec![fill; rows * cols] }
    }
    pub fn nan(rows: usize, cols: usize) -> Self {
        Self::new(rows, cols, f64::NAN)
    }
    #[inline]
    pub fn get(&self, r: usize, c: usize) -> f64 {
        self.data[c * self.rows + r]
    }
    #[inline]
    pub fn set(&mut self, r: usize, c: usize, v: f64) {
        self.data[c * self.rows + r] = v;
    }
    #[inline]
    pub fn col(&self, c: usize) -> &[f64] {
        &self.data[c * self.rows..(c + 1) * self.rows]
    }
    #[inline]
    pub fn col_mut(&mut self, c: usize) -> &mut [f64] {
        let r = self.rows;
        &mut self.data[c * r..(c + 1) * r]
    }
    /// Copy of one row (a cross-section across tickers).
    pub fn row(&self, r: usize) -> Vec<f64> {
        (0..self.cols).map(|c| self.get(r, c)).collect()
    }
    /// Apply a per-column transform producing a same-shaped matrix.
    pub fn map_cols<F: Fn(&[f64]) -> Vec<f64> + Sync>(&self, f: F) -> Mat {
        use rayon::prelude::*;
        let cols: Vec<Vec<f64>> = (0..self.cols).into_par_iter().map(|c| f(self.col(c))).collect();
        let mut out = Mat::nan(self.rows, self.cols);
        for (c, v) in cols.into_iter().enumerate() {
            out.col_mut(c).copy_from_slice(&v);
        }
        out
    }
    pub fn zip_map(&self, other: &Mat, f: impl Fn(f64, f64) -> f64) -> Mat {
        assert_eq!((self.rows, self.cols), (other.rows, other.cols));
        Mat { rows: self.rows, cols: self.cols, data: self.data.iter().zip(&other.data).map(|(a, b)| f(*a, *b)).collect() }
    }
    pub fn map(&self, f: impl Fn(f64) -> f64) -> Mat {
        Mat { rows: self.rows, cols: self.cols, data: self.data.iter().map(|a| f(*a)).collect() }
    }
}

// ---- time-series helpers on a single column --------------------------------------

/// x[t] / x[t-k] - 1 (NaN where undefined).
pub fn pct_change(x: &[f64], k: usize) -> Vec<f64> {
    (0..x.len()).map(|t| if t >= k && x[t - k] > 0.0 { x[t] / x[t - k] - 1.0 } else { f64::NAN }).collect()
}

/// Rolling mean over `w` values with at least `minp` finite observations.
pub fn rolling_mean(x: &[f64], w: usize, minp: usize) -> Vec<f64> {
    rolling(x, w, minp, |s| s.iter().sum::<f64>() / s.len() as f64)
}

/// Rolling sample std (ddof = 1).
pub fn rolling_std(x: &[f64], w: usize, minp: usize) -> Vec<f64> {
    let n = x.len();
    let mut out = vec![f64::NAN; n];
    let (mut s, mut s2, mut cnt) = (0.0, 0.0, 0usize);
    for t in 0..n {
        if x[t].is_finite() {
            s += x[t];
            s2 += x[t] * x[t];
            cnt += 1;
        }
        if t >= w && x[t - w].is_finite() {
            s -= x[t - w];
            s2 -= x[t - w] * x[t - w];
            cnt -= 1;
        }
        if cnt >= minp.max(2) {
            let m = s / cnt as f64;
            out[t] = ((s2 - cnt as f64 * m * m) / (cnt as f64 - 1.0)).max(0.0).sqrt();
        }
    }
    out
}

/// Generic rolling window over finite values (O(n*w); use only for small w or rare calls).
pub fn rolling(x: &[f64], w: usize, minp: usize, f: impl Fn(&[f64]) -> f64) -> Vec<f64> {
    let n = x.len();
    let mut out = vec![f64::NAN; n];
    let mut buf = Vec::with_capacity(w);
    for t in 0..n {
        buf.clear();
        let lo = (t + 1).saturating_sub(w);
        buf.extend(x[lo..=t].iter().copied().filter(|v| v.is_finite()));
        if buf.len() >= minp.max(1) {
            out[t] = f(&buf);
        }
    }
    out
}

/// Rolling max (monotonic deque, O(n)).
pub fn rolling_max(x: &[f64], w: usize, minp: usize) -> Vec<f64> {
    use std::collections::VecDeque;
    let n = x.len();
    let mut out = vec![f64::NAN; n];
    let mut dq: VecDeque<usize> = VecDeque::new();
    let mut cnt = 0usize;
    for t in 0..n {
        if x[t].is_finite() {
            while let Some(&b) = dq.back() {
                if x[b] <= x[t] { dq.pop_back(); } else { break; }
            }
            dq.push_back(t);
            cnt += 1;
        }
        if t >= w && x[t - w].is_finite() {
            cnt -= 1;
        }
        while let Some(&f) = dq.front() {
            if f + w <= t { dq.pop_front(); } else { break; }
        }
        if cnt >= minp.max(1) {
            if let Some(&f) = dq.front() { out[t] = x[f]; }
        }
    }
    out
}

/// Exponentially weighted std (pandas `ewm(alpha).std()` with bias correction, adjust=True).
pub fn ewm_std(x: &[f64], alpha: f64, minp: usize) -> Vec<f64> {
    let n = x.len();
    let mut out = vec![f64::NAN; n];
    let (mut sw, mut sw2, mut swx, mut swx2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let decay = 1.0 - alpha;
    let mut cnt = 0usize;
    for t in 0..n {
        sw *= decay; sw2 *= decay * decay; swx *= decay; swx2 *= decay;
        if x[t].is_finite() {
            sw += 1.0; sw2 += 1.0; swx += x[t]; swx2 += x[t] * x[t];
            cnt += 1;
        }
        if cnt >= minp.max(2) && sw > 0.0 {
            let mean = swx / sw;
            let var_b = swx2 / sw - mean * mean;
            let denom = 1.0 - sw2 / (sw * sw);
            if denom > 0.0 { out[t] = (var_b.max(0.0) / denom).sqrt(); }
        }
    }
    out
}

/// Forward fill NaNs.
pub fn ffill(x: &[f64]) -> Vec<f64> {
    let mut last = f64::NAN;
    x.iter().map(|v| { if v.is_finite() { last = *v; } last }).collect()
}

/// Mean and sample std of the finite values.
pub fn mean_std(x: &[f64]) -> (f64, f64, usize) {
    let v: Vec<f64> = x.iter().copied().filter(|a| a.is_finite()).collect();
    let n = v.len();
    if n < 2 { return (f64::NAN, f64::NAN, n); }
    let m = v.iter().sum::<f64>() / n as f64;
    let s = (v.iter().map(|a| (a - m) * (a - m)).sum::<f64>() / (n as f64 - 1.0)).sqrt();
    (m, s, n)
}

/// Percentile ranks of finite values in (0, 1] with average ties (pandas rank(pct=True)).
pub fn rank_pct(x: &[f64]) -> Vec<f64> {
    let mut idx: Vec<usize> = (0..x.len()).filter(|&i| x[i].is_finite()).collect();
    let n = idx.len();
    let mut out = vec![f64::NAN; x.len()];
    if n == 0 { return out; }
    idx.sort_by(|&a, &b| x[a].partial_cmp(&x[b]).unwrap());
    let mut i = 0;
    while i < n {
        let mut j = i;
        while j + 1 < n && x[idx[j + 1]] == x[idx[i]] { j += 1; }
        let r = (i + j) as f64 / 2.0 + 1.0;
        for k in i..=j { out[idx[k]] = r / n as f64; }
        i = j + 1;
    }
    out
}

/// Cross-sectional z-score clipped at +-clip (NaN stays NaN).
pub fn zscore(x: &[f64], clip: f64) -> Vec<f64> {
    let (m, s, n) = mean_std(x);
    if n < 2 || !(s > 0.0) { return vec![f64::NAN; x.len()]; }
    x.iter().map(|v| if v.is_finite() { ((v - m) / s).clamp(-clip, clip) } else { f64::NAN }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rolling_std_matches_naive() {
        let x: Vec<f64> = (0..50).map(|i| ((i * 7919) % 13) as f64 - 6.0).collect();
        let a = rolling_std(&x, 10, 5);
        let b = rolling(&x, 10, 5, |s| { let (_, sd, _) = mean_std(s); sd });
        for t in 9..50 { assert!((a[t] - b[t]).abs() < 1e-9, "t={t}"); }
    }
    #[test]
    fn rolling_max_works() {
        let x = [1.0, 3.0, 2.0, f64::NAN, 0.5, 0.1];
        let m = rolling_max(&x, 3, 1);
        assert_eq!(m[2], 3.0);
        assert_eq!(m[4], 2.0);
        assert_eq!(m[5], 0.5);
    }
    #[test]
    fn rank_pct_ties() {
        let r = rank_pct(&[1.0, 2.0, 2.0, f64::NAN, 4.0]);
        assert_eq!(r[0], 0.25);
        assert_eq!(r[1], 0.625);
        assert!(r[3].is_nan());
        assert_eq!(r[4], 1.0);
    }
}
