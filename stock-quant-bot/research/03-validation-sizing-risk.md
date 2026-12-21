# 03 — Validation, Position Sizing, Portfolio Construction & Risk Management

Scope: US stocks/ETFs, daily bars, 252 trading days/year. Every formula below is written so it can be coded directly in numpy/scipy. Unless stated otherwise, `r_t` means **net-of-cost daily simple returns**. `SR` without a qualifier means the **per-period (daily), non-annualised** Sharpe ratio. "Recommended default" values that are my engineering judgement rather than a paper's result are marked **(heuristic)**.

---

## A. Validation and overfitting

### A1. Walk-forward analysis (WFA)

**Rolling:** for k = 0,1,…: train on `[s_k, s_k + W_train)`, test on `[s_k + W_train, s_k + W_train + W_test)`, then `s_{k+1} = s_k + W_test`.
**Anchored (expanding):** train on `[0, s_k + W_train)`, same test blocks.
Re-fit parameters only on the train block. Concatenate the test blocks into **one OOS equity curve**, which is the only curve you report.

Defaults **(heuristic)**: `W_train = 1260` days (5y), `W_test = 252` (1y), step 252. Use anchored for slow, low-parameter rules such as trend, value or momentum ranks, and rolling when you suspect regime drift. Keep at least 5 test folds. Set aside the **last 2 years as an untouched lockbox**, run once at the very end.

Caveat: WFA tests a single historical path, so its result has high variance and is easy to overfit by re-running it (López de Prado 2018, ch. 11–12). Use it together with CPCV, DSR and PBO below, not instead of them. Classic reference: Pardo (2008).

### A2. Purged/embargoed k-fold CV and Combinatorial Purged CV (López de Prado 2018, ch. 7 & 12)

Each observation i has a label interval `[t0_i, t1_i]`. For example, a signal at close t that is judged on the forward h-day return has `t1_i = t + h`.

- **Purging:** drop training observation i if `[t0_i, t1_i]` overlaps any test observation's interval.
- **Embargo:** also drop training observations with `t0_i ∈ (T_test_end, T_test_end + h_emb]`. Default `h_emb = ceil(0.01·T)`. This is the common implementation default (e.g. 1% of the sample), and the book uses a small fraction of T.
- **CPCV:** split T into N contiguous groups. Every combination of k groups is one test set, so there are `C(N,k)` splits. Each group appears in `C(N−1,k−1)` test sets, which yields **φ(N,k) = k·C(N,k)/N full OOS backtest paths**. Stitch the OOS pieces into φ paths and report the distribution of the path Sharpe ratios (mean, std, 5th percentile).
- Defaults: `N=6, k=2` gives 15 splits and 5 paths. Use `N=10, k=2` (45 splits, 9 paths) if compute allows. Purge window = max label horizon. If the strategy has no fitted model, use purge = holding period.

### A3. Probabilistic & Deflated Sharpe Ratio (Bailey & López de Prado 2012, 2014)

Inputs: `SR̂` = per-period Sharpe of the selected strategy, `T` = number of returns, `γ̂3` = skewness, `γ̂4` = **raw (non-excess) kurtosis** (Normal = 3), and Φ = standard normal CDF.

**PSR** (probability that the true SR exceeds benchmark SR*):
```
PSR(SR*) = Φ( (SR̂ − SR*)·sqrt(T − 1) / sqrt(1 − γ̂3·SR̂ + ((γ̂4 − 1)/4)·SR̂²) )
```
**Minimum track record length** (periods needed for PSR ≥ 1−α):
```
MinTRL = 1 + (1 − γ̂3·SR̂ + ((γ̂4 − 1)/4)·SR̂²) · ( Z_{1−α} / (SR̂ − SR*) )²
```
**Expected max Sharpe of N independent trials under the null of zero skill** (DSR paper, eq. 1 & appendix code):
```
SR0 = sqrt(V[{SR̂_n}]) · ( (1 − γ_E)·Φ⁻¹(1 − 1/N) + γ_E·Φ⁻¹(1 − 1/(N·e)) ),  γ_E = 0.5772156649
```
Here `V[{SR̂_n}]` is the variance of the Sharpe ratios across all trials, in the same per-period units, and e is Euler's number.
**DSR = PSR(SR0)** evaluated with the selected strategy's T, γ̂3 and γ̂4.

Implementation rules:
- **Log every backtest configuration** (`trials.parquet`: parameters plus the daily return series). N and V come from this log.
- N should be the number of *effectively independent* trials. A practical estimate is the number of clusters after hierarchically clustering the trial return correlations **(heuristic)**. The raw trial count is a conservative upper bound.
- **Promotion gate:** DSR ≥ 0.95.
- Paper's example: an annualised SR of 2.5 on 5 years of daily data, after many trials and with negatively skewed, fat-tailed returns, gave DSR ≈ 0.90. The strategy was rejected at 95%.

**Minimum backtest length** (Bailey, Borwein, López de Prado & Zhu 2014): to avoid selecting a strategy with in-sample annualised SR `E[max_N]` when the true SR is 0, the number of years must exceed roughly
`MinBTL ≈ ((1−γ_E)Φ⁻¹(1−1/N) + γ_E Φ⁻¹(1−1/(Ne)))² / E[max_N]² < 2·ln(N) / E[max_N]²`.
Example: 50 trials and an in-sample SR of 1.0 need ≈ 5.2 years (the looser 2·ln N bound gives 7.8 years). This is a necessary condition, not a sufficient one.

### A4. Probability of Backtest Overfitting via CSCV (Bailey, Borwein, López de Prado & Zhu 2017)

1. Build matrix `M` (T × N): column n holds the daily returns of trial/configuration n, all over the same dates.
2. Split the rows into S contiguous, equal-size blocks. Default **S = 16**, which gives C(16,8) = 12,870 combinations.
3. For each combination c of S/2 blocks: J = rows in those blocks (in-sample), J̄ = the remaining rows (OOS).
   - Compute the performance vector `R_c` on J and `R̄_c` on J̄. Sharpe is the usual choice.
   - `n* = argmax_n R_c[n]`.
   - `ω̄_c = rank(R̄_c[n*] among R̄_c) / (N + 1)`, with rank 1 = worst.
   - `λ_c = ln(ω̄_c / (1 − ω̄_c))`.
4. **PBO = (1/|C|)·Σ_c 1{λ_c ≤ 0}**: the fraction of splits in which the in-sample winner ends up at or below the OOS median.
5. Diagnostics: regress `R̄_c[n*]` on `R_c[n*]`. A negative slope means performance degrades out of sample. Prob(loss) = the fraction of splits with `R̄_c[n*] < 0`.

Gate **(heuristic)**: PBO ≤ 0.20 to promote. PBO ≥ 0.5 means the selection procedure is no better than chance.

### A5. Reality Check, SPA, stationary bootstrap, block length

**Stationary bootstrap** (Politis & Romano 1994), mean block length b, p = 1/b, series length n:
```
idx[0] = randint(n)
for t in 1..n-1:  idx[t] = randint(n) if rand() < p else (idx[t-1] + 1) % n
```
**Block length** (Politis & White 2004, corrected by Patton, Politis & White 2009):
`b_opt = (2·Ĝ² / D̂_SB)^{1/3} · n^{1/3}`, with `Ĝ = Σ_{|k|≤M} λ(k/M)·|k|·R̂(k)`, `D̂_SB = 2·ĝ(0)²` and `ĝ(0) = Σ_{|k|≤M} λ(k/M)·R̂(k)`.
- R̂(k) is the sample autocovariance.
- The flat-top window is λ(s) = 1 for |s| ≤ ½, 2(1−|s|) for ½ < |s| ≤ 1, and 0 otherwise.
- M = 2·m̂, where m̂ is the smallest lag after which `K_n = max(5, sqrt(log10 n))` consecutive autocorrelations are all below `2·sqrt(log10(n)/n)`.
- Use `arch.bootstrap.optimal_block_length` (implements the corrected version).
- For drawdown and CAGR CIs, also apply a floor of b ≥ 20 days **(heuristic)**, because drawdowns depend on longer-range clustering than the Sharpe ratio does.

**Confidence intervals:** draw B = 5000 resamples, recompute Sharpe, CAGR and max DD on each, and report percentile intervals (2.5%, 97.5%).

**White's Reality Check** (White 2000). For a benchmark (SPY buy-and-hold, or cash) and K candidate strategies:
- `d_{k,t} = r_{k,t} − r_{bench,t}`, `d̄_k = mean_t d_{k,t}`, and `V = max_k sqrt(n)·d̄_k`.
- For each bootstrap b, using the same index set for all k: `V*_b = max_k sqrt(n)·(d̄*_{k,b} − d̄_k)`.
- p = mean(V*_b ≥ V).

**Hansen SPA** (Hansen 2005) studentises and stops poor models from diluting the test:
- `T_SPA = max(0, max_k sqrt(n)·d̄_k/ω̂_k)`, where ω̂_k² is the bootstrap variance of sqrt(n)·d̄_k.
- Recentring: `μ̂_k = d̄_k·1{ sqrt(n)·d̄_k/ω̂_k ≥ −sqrt(2·ln ln n) }`.
- `T*_b = max(0, max_k sqrt(n)·(d̄*_{k,b} − μ̂_k)/ω̂_k)`, and p = mean(T*_b ≥ T_SPA).
- `arch.bootstrap.SPA` implements this; its "consistent" p-value is Hansen's, and "upper" is the RC-style p-value.
- Defaults: B = 2000. Run it across **every logged trial**. Gate: p < 0.05.

### A6. Monte Carlo drawdown distribution

Draw M = 5000 stationary-bootstrap resamples of the strategy's daily net returns, each of length H (252 for a 1-year horizon, or the full sample). On each, compute `MDD = max_t (1 − V_t / max_{s≤t} V_s)`.

Report:
- the median and the 95th and 99th percentiles of MDD;
- P(MDD > kill-switch level);
- the 5th percentile of 1-year return.

Use these, not the single historical MDD, to set the kill switch and to show the dashboard user what "normal pain" looks like. Trade-order shuffling (permuting closed-trade P&L) is a cheaper alternative, but it destroys volatility clustering and so understates drawdowns.

### A7. Haircut Sharpe / multiple testing (Harvey & Liu 2015; Harvey, Liu & Zhu 2016)

- `t = SR̂·sqrt(T)` (per-period SR). The single-test p-value is `p_S = 2·(1 − F_{t,T−1}(|t|))`.
- If N tests are independent: `p_M = 1 − (1 − p_S)^N`.
- Otherwise:
  - **Bonferroni:** `p = min(M·p_(i), 1)`.
  - **Holm:** `p_(i) = min(max_{j≤i} (M−j+1)·p_(j), 1)`.
  - **BHY:** `p_(M) = p_(M)`, and `p_(i) = min(p_(i+1), M·c(M)·p_(i)/i)` with `c(M) = Σ_{j=1}^{M} 1/j`.
- Convert the adjusted p back: `t_adj = F⁻¹_{T−1}(1 − p_M/2)`, `HSR = t_adj / sqrt(T)`, and `haircut = 1 − HSR/SR̂`.
- Paper example: 20 years of monthly data, annual SR 0.75, N = 200 gives p_M = 0.15, an adjusted SR of 0.32, and a ~60% haircut. The haircut is **nonlinear**: marginal strategies get cut hard, strong ones only a little, so the flat 50% rule of thumb is wrong in both directions.
- HLZ 2016: a new factor needs **t > 3.0**, not 2.0.

### A8. Expected live underperformance vs backtest

- **Wiecki et al. (2016):** 888 Quantopian US-equity algorithms. In-sample Sharpe had R² ≈ 0.01–0.02 for OOS Sharpe, and the more backtests an author ran, the larger the IS–OOS gap. Volatility (R² ≈ 0.67) and max drawdown (≈ 0.34) carried over far better than returns.
- **McLean & Pontiff (2016):** 97 anomalies. Returns were 26% lower out-of-sample and **58% lower post-publication**.
- **Suhonen, Lennkh & Perez (2017):** 215 bank "alternative beta" strategies. Median Sharpe fell from 1.20 in the backtest to 0.31 live, a **~73% haircut**. More complex strategies took a >30% larger haircut, and only 8.4% matched their backtest Sharpe live.

Dashboard rule: show three forward expectations next to every backtest. These are (a) the raw backtest figure, (b) the DSR- or Harvey–Liu-haircut figure, and (c) a "realistic" figure of **0.5 × backtest Sharpe** for published-anomaly strategies, with **0.27×** as the pessimistic case from Suhonen et al. Trust the projected volatility and drawdown more than the projected return.

### A9. Backtest-bias checklist (enforce in code and tests)

1. **Look-ahead:** a signal computed from the close of day t trades at the **open of t+1** (default), or at the close of t+1. Never at the close of t. Add a unit test that shifts the data by one day and asserts the P&L changes.
2. **Survivorship:** use a point-in-time universe that includes delisted names. If that is unavailable, restrict to liquid ETFs or a current large-cap list, and **label the results as survivorship-biased**.
3. **Corporate actions:** compute returns on split- *and* dividend-adjusted prices. Compute signals on adjusted prices, and size and cost trades on raw (unadjusted) prices.
4. **Data snooping:** log every trial (feeds DSR, PBO and SPA). Fix the lockbox before research starts.
5. **Point-in-time fundamentals:** use the filing date, not the period end, plus a lag of ≥ 1 day.
6. **Costs:** commissions, half-spread, square-root impact, SEC/FINRA TAF fees on sells, and borrow costs for shorts (see file 02/costs).
7. **Liquidity:** cap trades at ≤ 1% of 20-day average dollar volume and exclude stocks under $5.
8. **Cash:** earn T-bill yield on cash, so the comparison against SPY is fair.
9. **Warm-up:** discard the indicator warm-up period, and never backfill with future data.

---

## B. Position sizing and portfolio construction

### B1. Kelly and fractional Kelly (Kelly 1956; MacLean, Thorp & Ziemba 2010)

Continuous-time growth of a constant fraction f in a risky asset:
`g(f) = r + f(μ − r) − f²σ²/2`, which is maximised at **f\* = (μ − r)/σ²**. For several assets: **f\* = Σ⁻¹(μ − r·1)**.
At f = c·f\*, `g − r = c(2 − c)·(μ − r)²/(2σ²)`. **Half-Kelly therefore keeps 75% of the excess growth at half the volatility.**

Errors in μ dominate. Over-betting (c > 1) cuts growth quickly, and c > 2 gives negative excess growth. MacLean et al. stress that full Kelly makes very large bets and has large drawdown probabilities.

Default: use Kelly **only as a cap**, with c ≤ 0.25–0.5 applied to *haircut* μ estimates. The primary sizing engine is volatility targeting (B2), and **gross leverage stays ≤ 1.0** (cash account) by default.

### B2. Volatility targeting, inverse vol, ERC, HRP, and the 1/N lesson

**Volatility forecast:** EWMA with `σ̂²_t = λ·σ̂²_{t−1} + (1−λ)·r²_{t−1}`, λ = 0.94 (RiskMetrics daily), annualised by ×sqrt(252). Alternative: 63-day realised volatility. Use data up to t−1 only.

**Portfolio volatility target:**
`scale_t = min(L_max, σ_target / σ̂_p,t)`, where `σ̂_p = sqrt(wᵀ Σ̂ w)·sqrt(252)`.
- Defaults: σ_target = 12% (long-only stocks), L_max = 1.0 (no margin).
- Only change scale when it moves more than 10% relative to its current value **(heuristic)**.

Evidence:
- Moreira & Muir (2017): scaling by 1/σ² of the prior month raised Sharpe ratios.
- Harvey et al. (2018): for US equities, Sharpe went from 0.40 to about 0.48–0.51, and left tails and vol-of-vol fell. There was no Sharpe benefit for bonds, FX or commodities.
- Barroso & Santa-Clara (2015): constant-volatility momentum (6-month realised variance, 12% target) nearly doubled the Sharpe ratio and largely removed crashes.
- Counter-evidence: Cederburg et al. (2020) found that across 103 equity strategies, *out-of-sample* volatility management often does not beat the unmanaged portfolio. Treat volatility targeting as a **risk-control tool** that reliably cuts tails, not as a guaranteed source of alpha.

**Inverse volatility:** `w_i = (1/σ̂_i) / Σ_j (1/σ̂_j)`.

**Equal risk contribution** (Maillard, Roncalli & Teiletche 2010):
- Risk contribution: `RC_i = w_i·(Σw)_i / sqrt(wᵀΣw)`. Target: RC_i = σ_p/n.
- Solve the convex problem `y* = argmin_{y>0} ½ yᵀΣy − Σ_i b_i·ln y_i` with b_i = 1/n, then `w = y*/Σy*`. Use scipy L-BFGS-B with bounds (1e-8, None).
- Verify with `max_i |RC_i/σ_p − b_i| < 1e-6`.
- ERC portfolio volatility lies between minimum-variance and 1/N.

**Hierarchical Risk Parity** (López de Prado 2016):
1. Correlation distance: `d_ij = sqrt(½(1 − ρ_ij))`. Then `d̃_ij = sqrt(Σ_k (d_ki − d_kj)²)`.
2. Single-linkage clustering on d̃ (`scipy.cluster.hierarchy.linkage(squareform(d̃), 'single')`).
3. Quasi-diagonalise: order the assets by the dendrogram leaves (`leaves_list`).
4. Recursive bisection:
   - Start with w = 1 for all assets and the list L = [ordered assets].
   - While any cluster has more than one asset, split each cluster into halves L1 and L2.
   - For each half, compute the inverse-variance weights `ŵ = diag(Σ_L)⁻¹ / tr(diag(Σ_L)⁻¹)` and `V_L = ŵᵀ Σ_L ŵ`.
   - `α = 1 − V_L1/(V_L1 + V_L2)`. Multiply the weights in L1 by α and those in L2 by (1 − α).
5. HRP needs no matrix inversion and works when the covariance matrix is singular.

**DeMiguel, Garlappi & Uppal (2009):** of 14 optimised models across 7 datasets, none consistently beat 1/N out of sample on Sharpe, CEQ or turnover. Sample mean-variance would need roughly 3000 months of data to beat 1/N with 25 assets.
→ **Never feed sample means into an optimiser.** Default allocator: ERC or HRP on shrunk covariance, with 1/N as a mandatory benchmark.

### B3. Ledoit–Wolf shrinkage, constant-correlation target (Ledoit & Wolf 2004, "Honey…")

Notation: Y is T × N returns, `ȳ_i` is the mean of asset i, S is the sample covariance (divisor T), and `r_ij = s_ij / sqrt(s_ii·s_jj)`.

```
r̄ = 2/((N−1)N) · Σ_{i<j} r_ij
F: f_ii = s_ii ,  f_ij = r̄·sqrt(s_ii·s_jj)
π̂_ij = (1/T) Σ_t [ (y_it−ȳ_i)(y_jt−ȳ_j) − s_ij ]² ;            π̂ = Σ_ij π̂_ij
θ̂_ii,ij = (1/T) Σ_t [ (y_it−ȳ_i)² − s_ii ]·[ (y_it−ȳ_i)(y_jt−ȳ_j) − s_ij ]
ρ̂ = Σ_i π̂_ii + Σ_{i≠j} (r̄/2)·( sqrt(s_jj/s_ii)·θ̂_ii,ij + sqrt(s_ii/s_jj)·θ̂_jj,ij )
γ̂ = Σ_ij (f_ij − s_ij)² ;   κ̂ = (π̂ − ρ̂)/γ̂ ;   δ* = max(0, min(κ̂/T, 1))
Σ̂ = δ*·F + (1 − δ*)·S
```

Defaults: 252-day window (504 days for N > 100). `sklearn.covariance.LedoitWolf` implements a *different* target (a scaled identity), which is acceptable as a fallback.

### B4. Combining strategy sleeves

1. Each sleeve s (trend, momentum, mean reversion, …) produces target weights `w_s` at unit capital and a daily return series `R_s` (net of its own costs, before netting).
2. Estimate the sleeve covariance Σ_S on 504 days with LW shrinkage.
3. Compute ERC weights `W_s` across sleeves, clipped to [0.10, 0.50] and renormalised **(heuristic)**.
4. Portfolio weights: `w = scale_t · Σ_s W_s·w_s`, where scale_t comes from the volatility target in B2.
5. **Net the orders across sleeves before trading**, so opposite trades cancel and costs are saved.
6. Re-estimate the sleeve weights monthly.

### B5. Rebalancing bands / no-trade zones

**Gârleanu & Pedersen (2013), Prop. 2:** with quadratic costs Λ = λΣ, the optimal portfolio is
`x_t = (1 − a/λ)·x_{t−1} + (a/λ)·aim_t`, where
`a = [ −(γ(1−ρ)+λρ) + sqrt((γ(1−ρ)+λρ)² + 4γλ(1−ρ)²) ] / (2(1−ρ))`.
The trading rate a/λ falls as costs rise and rises with risk aversion. The aim portfolio over-weights signals with slower alpha decay ("aim in front of the target").

Practical implementation:
- Partial trading: `w_t = w_{t−1} + τ·(w*_t − w_{t−1})`, with τ = 0.3–0.5 for daily-updated, fast signals and τ = 1 at monthly rebalances **(heuristic)**.
- **No-trade band:** trade name i only if `|w*_i − w_i| > max(0.25·w*_i, 0.5 percentage points)`. When a trade happens, trade to the target.
- Skip any order below a minimum notional, e.g. $100, or below 10 × the per-order fixed fee.
- Vanguard (Jaconetti, Kinniry & Zilbering 2010): no single frequency or threshold is optimal. Their illustrations use a 5-percentage-point band on asset-class weights.

---

## C. Risk management

### C1. Stop-losses

- **Kaminski & Lo (2014):** if returns follow a random walk, a 0/1 stop-loss rule *always lowers* expected return. Stops add value only when returns have momentum or regime persistence. On US equities (monthly, 1950–2004), switching from stocks to bonds after cumulative losses added **50–100 bp/month during stop-out periods**.
- **Lo & Remorov (2017):** on individual US stocks, **tight stops underperform buy-and-hold, mainly because of trading costs**. Wider stops do better but still trail on raw return. Stops help only for stocks with high serial correlation.
- **Han, Zhou & Zhu (2016):** a 10% stock-level stop on momentum legs cut the worst monthly loss from −49.8% to −11.4% (equal-weighted) and roughly doubled the Sharpe ratio, gross of costs.

Default: **no tight per-stock stops.** Control risk at the portfolio level (volatility target plus the drawdown scaler in C2). Optional wide trailing stop for momentum and trend sleeves only:
- `TR_t = max(H_t − L_t, |H_t − C_{t−1}|, |L_t − C_{t−1}|)`.
- Wilder ATR (n = 14): `ATR_t = ATR_{t−1} + (TR_t − ATR_{t−1})/n`.
- Stop level: `max_{since entry}(C) − 3·ATR_t`. Check it on the close and execute at the next open.

Peer-reviewed evidence specifically for ATR stops on equities is thin, so expose this as a toggle and validate it with DSR, not by assumption.

### C2. Drawdown control (Grossman & Zhou 1993)

The investor requires `W_t ≥ α·M_t`, where `M_t = max_{s≤t} W_s` and α = 1 − D_max. Under CRRA utility, the optimal risky exposure is proportional to the **surplus** `W_t − α·M_t`.

Discrete implementation, with drawdown `DD_t = 1 − W_t/M_t`:
```
e_t = e_base,t · clip( (D_max − DD_t) / (D_max·(1 − DD_t)), 0, 1 )
```
This gives e = e_base at a new high and 0 at the floor. Defaults: **D_max = 0.25**; optional floor `e_t ≥ 0.2·e_base` while DD < 0.8·D_max **(heuristic)**, to limit whipsaw and avoid locking in losses.

Caveats: the floor ratchets up with the high-water mark. In discrete time the strategy is not growth-optimal (Klass & Nowicki 2005). It can whipsaw, so it must be backtested both on and off.

### C3. Leverage, concentration, kill switches, operational risk

Defaults **(heuristic)**:
- Gross exposure ≤ 1.0 and net exposure in [0, 1]. No shorting in v1.
- Single name ≤ 10% of NAV (≤ 25% for a broad index ETF such as SPY).
- GICS sector ≤ 30%.
- Each order ≤ 1% of 20-day average dollar volume.
- Price ≥ $5.

**Kill switches:**
1. Intraday or daily loss > 3% of NAV, or loss > 3σ of the expected daily P&L: halt new orders and alert.
2. DD > MC-99th-percentile MDD from A6: flatten to cash and require manual restart.
3. Reconciliation mismatch between broker positions and the internal book: halt.
4. Stale data (last bar older than one session) or a price move > 25% versus the prior close without a corporate action: skip that symbol.
5. Per-run order count or notional exceeds 2× expected: block, as a "fat finger" control.
6. Use idempotent client order IDs, so a retry can never duplicate an order.

**Knight Capital (1 Aug 2012):** a deployment that left obsolete code live on one server sent >4 million orders in 45 minutes while trying to fill 212 customer orders, and lost >$460 million. The SEC fined Knight under the Market Access Rule (15c3-5) for missing pre-trade controls.

Lessons:
- Deploy to all hosts in a single atomic step, and remove dead code and flags.
- Put hard pre-trade limits *outside* the strategy code.
- Have a one-click kill switch.
- Alert on abnormal order rates.
- Paper-trade every release before it trades live.

### C4. Metrics (exact definitions)

`V_t` is NAV, n is the number of daily returns, `rf_t = (1 + RF_annual,t)^{1/252} − 1` (3-month T-bill), and `x_t = r_t − rf_t`.

| Metric | Formula |
|---|---|
| CAGR | `(V_n/V_0)^{252/n} − 1` |
| Ann. vol | `std(r, ddof=1)·sqrt(252)` |
| Sharpe | `mean(x)/std(x, ddof=1)·sqrt(252)`; also report SE `≈ sqrt((1 − γ3·SR + (γ4−1)/4·SR²)/T)` per period (Lo 2002), PSR(0) and bootstrap CI |
| Sortino | `mean(r − MAR)·252 / ( sqrt(mean(min(0, r − MAR)²))·sqrt(252) )`, MAR = rf_t, averaging over **all** days (Sortino & van der Meer 1991) |
| Max DD | `DD_t = 1 − V_t/max_{s≤t}V_s`; `MDD = max_t DD_t` |
| DD duration | longest run of consecutive days with DD_t > 0 (include an ongoing run); also report time-to-recover |
| Calmar | `CAGR / MDD` (also on a trailing 36-month basis) |
| Ulcer index | `UI = sqrt(mean_t (100·DD_t)²)` (Martin 1987/89); Martin ratio = `(CAGR − rf)/UI` |
| Turnover (one-way, annual) | `(252/n)·Σ_t ½·Σ_i |w_i,t^target − w_i,t^drifted|` |
| Cost drag | `CAGR_gross − CAGR_net`; also `Σ costs / mean(V) / years` |
| Hit rate | closed winning trades / closed trades (also the fraction of positive days) |
| Profit factor | `Σ trade P&L⁺ / |Σ trade P&L⁻|` |
| Exposure | `mean_t Σ_i |w_i,t|` and the % of days with gross > 0 |
| Beta/alpha vs SPY | OLS `x_t = α + β·(r_SPY,t − rf_t) + ε_t`; alpha_ann = 252·α; Newey–West HAC t-stat (below) |
| Information ratio | `mean(r − r_SPY)/std(r − r_SPY)·sqrt(252)` |

**Newey–West (1987)** standard errors, with X = [1, x_SPY], residuals u, and Bartlett weights `w_l = 1 − l/(L+1)`:
```
Ŝ = Σ_t u_t² x_tᵀx_t + Σ_{l=1}^{L} w_l Σ_{t=l+1}^{T} u_t u_{t−l} (x_tᵀx_{t−l} + x_{t−l}ᵀx_t)
V̂(b) = (XᵀX)⁻¹ Ŝ (XᵀX)⁻¹ ,  t_α = α̂ / sqrt(V̂_00)
```
`L = floor(4·(T/100)^{2/9})` is a common rule of thumb. statsmodels: `OLS(y, X).fit(cov_type='HAC', cov_kwds={'maxlags': L})`.

---

## Recommended promotion pipeline (what the tester agent should enforce)

1. Run the bias unit tests (A9).
2. Walk-forward OOS curve plus CPCV path distribution.
3. Log every trial. Then:
   - **DSR ≥ 0.95**
   - **PBO ≤ 0.2**
   - **SPA p < 0.05** vs SPY or cash
   - Harvey–Liu haircut SR > 0
4. Stationary-bootstrap CIs for SR, CAGR and MDD. Monte Carlo MDD percentiles set the kill switch.
5. Lockbox run, once.
6. Paper trading for ≥ 3 months. Compare live against the haircut expectation (A8).

---

## References

- Bailey, D.H. & López de Prado, M. (2012). The Sharpe Ratio Efficient Frontier. *Journal of Risk* 15(2). https://www.risk.net/journal-risk/2223785/sharpe-ratio-efficient-frontier
- Bailey, D.H. & López de Prado, M. (2014). The Deflated Sharpe Ratio. *JPM* 40(5), 94–107. https://papers.ssrn.com/abstract=2460551 (PDF: https://www.davidhbailey.com/dhbpapers/deflated-sharpe.pdf)
- Bailey, Borwein, López de Prado & Zhu (2014). Pseudo-Mathematics and Financial Charlatanism. *Notices of the AMS* 61(5). https://scholarworks.wmich.edu/math_pubs/40/
- Bailey, Borwein, López de Prado & Zhu (2017). The Probability of Backtest Overfitting. *J. Computational Finance* 20(4). https://papers.ssrn.com/abstract=2326253
- Barroso, P. & Santa-Clara, P. (2015). Momentum has its moments. *JFE* 116(1), 111–120. https://econpapers.repec.org/RePEc:eee:jfinec:v:116:y:2015:i:1:p:111-120
- Cederburg, O'Doherty, Wang & Yan (2020). On the performance of volatility-managed portfolios. *JFE* 138(1), 95–117. https://www.lehigh.edu/~xuy219/research/COWY.pdf
- DeMiguel, Garlappi & Uppal (2009). Optimal Versus Naive Diversification. *RFS* 22(5), 1915–1953. https://ideas.repec.org/a/oup/rfinst/v22y2009i5p1915-1953.html
- Gârleanu, N. & Pedersen, L.H. (2013). Dynamic Trading with Predictable Returns and Transaction Costs. *JF* 68(6), 2309–2340. https://www.nber.org/papers/w15205
- Grossman, S. & Zhou, Z. (1993). Optimal Investment Strategies for Controlling Drawdowns. *Math. Finance* 3(3), 241–276. https://ideas.repec.org/a/bla/mathfi/v3y1993i3p241-276.html
- Han, Y., Zhou, G. & Zhu, Y. (2016). Taming Momentum Crashes: A Simple Stop-Loss Strategy. SSRN. https://www.econbiz.de/Record/taming-momentum-crashes-a-simple-stop-loss-strategy-han-yufeng/10013006637
- Hansen, P.R. (2005). A Test for Superior Predictive Ability. *JBES* 23(4). https://doi.org/10.1198/073500105000000063
- Harvey, C.R. & Liu, Y. (2015). Backtesting. *JPM* 42(1). https://people.duke.edu/~charvey/Research/Published_Papers/P120_Backtesting.PDF
- Harvey, C.R., Liu, Y. & Zhu, H. (2016). …and the Cross-Section of Expected Returns. *RFS* 29(1), 5–68. https://papers.ssrn.com/abstract=2513152
- Harvey, Hoyle, Korgaonkar, Rattray, Sargaison & Van Hemert (2018). The Impact of Volatility Targeting. *JPM* 45(1), 14–33. https://people.duke.edu/~charvey/Research/Published_Papers/P135_The_impact_of.pdf
- Jaconetti, Kinniry & Zilbering (2010). Best Practices for Portfolio Rebalancing. Vanguard. https://www.aaii.com/files/journal/pdf/best-practices-for-portfolio-rebalancing.pdf
- Kaminski, K. & Lo, A.W. (2014). When Do Stop-Loss Rules Stop Losses? *J. Financial Markets* 18, 234–254. https://dspace.mit.edu/handle/1721.1/114876
- Kelly, J.L. (1956). A New Interpretation of Information Rate. *Bell System Technical Journal* 35(4).
- Klass, M. & Nowicki, K. (2005). The Grossman and Zhou investment strategy is not always optimal. *Stat. & Prob. Letters* 74(3). https://lup.lub.lu.se/record/223851
- Ledoit, O. & Wolf, M. (2004). Honey, I Shrunk the Sample Covariance Matrix. *JPM* 30(4), 110–119. https://econ-papers.upf.edu/papers/691.pdf
- Lo, A.W. (2002). The Statistics of Sharpe Ratios. *Financial Analysts Journal* 58(4).
- Lo, A.W. & Remorov, A. (2017). Stop-loss strategies with serial correlation, regime switching, and transaction costs. *J. Financial Markets* 34, 1–15. https://dspace.mit.edu/handle/1721.1/107017
- López de Prado, M. (2016). Building Diversified Portfolios that Outperform Out-of-Sample. *JPM* 42(4), 59–69. https://papers.ssrn.com/abstract=2708678
- López de Prado, M. (2018). *Advances in Financial Machine Learning*. Wiley (ch. 7, 11, 12, 14).
- MacLean, L., Thorp, E. & Ziemba, W. (2010). Long-term capital growth: the good and bad properties of the Kelly and fractional Kelly criteria. *Quantitative Finance* 10(7), 681–687. https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf
- Maillard, S., Roncalli, T. & Teiletche, J. (2010). The Properties of Equally Weighted Risk Contribution Portfolios. *JPM* 36(4), 60–70. https://www.econbiz.de/Record/the-properties-of-equally-weighted-risk-contribution-portfolios-maillard-s%C3%A9bastien/10008445483
- Martin, P. & McCann, B. (1989). *The Investor's Guide to Fidelity Funds* (Ulcer Index). https://en.wikipedia.org/wiki/Ulcer_index
- McLean, R.D. & Pontiff, J. (2016). Does Academic Research Destroy Stock Return Predictability? *JF* 71(1), 5–32. https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32
- Moreira, A. & Muir, T. (2017). Volatility-Managed Portfolios. *JF* 72(4), 1611–1644. https://www.nber.org/papers/w22208
- Newey, W. & West, K. (1987). A Simple, Positive Semi-Definite, Heteroskedasticity and Autocorrelation Consistent Covariance Matrix. *Econometrica* 55(3), 703–708.
- Pardo, R. (2008). *The Evaluation and Optimization of Trading Strategies*, 2nd ed. Wiley.
- Patton, A., Politis, D. & White, H. (2009). Correction to "Automatic Block-Length Selection for the Dependent Bootstrap". *Econometric Reviews* 28(4), 372–375. https://public.econ.duke.edu/~ap172/Patton_Politis_White_2009.pdf
- Politis, D. & Romano, J. (1994). The Stationary Bootstrap. *JASA* 89(428), 1303–1313. https://doi.org/10.1080/01621459.1994.10476870
- Politis, D. & White, H. (2004). Automatic Block-Length Selection for the Dependent Bootstrap. *Econometric Reviews* 23(1), 53–70. https://ideas.repec.org/a/taf/emetrv/v23y2004i1p53-70.html
- SEC (2013). Press Release 2013-222: Knight Capital Americas charged with violating market access rule. https://www.sec.gov/news/press-release/2013-222
- Sortino, F. & van der Meer, R. (1991). Downside Risk. *JPM* 17(4), 27–31.
- Suhonen, A., Lennkh, M. & Perez, F. (2017). Quantifying Backtest Overfitting in Alternative Beta Strategies. *JPM* 43(2). Summary: https://alphaarchitect.com/2018/08/20/looking-at-alternatives-avoid-complexity-and-magical-backtests/
- White, H. (2000). A Reality Check for Data Snooping. *Econometrica* 68(5), 1097–1126. https://users.ssc.wisc.edu/~bhansen/718/White2000.pdf
- Wiecki, T., Campbell, A., Lent, J. & Stauth, J. (2016). All that Glitters Is Not Gold: Comparing Backtest and Out-of-Sample Performance on a Large Cohort of Trading Algorithms. SSRN 2745220. https://www.cxoadvisory.com/big-ideas/in-sample-vs-out-of-sample-performance-of-888-trading-strategies

*Verification notes:* the DSR/SR0, Ledoit–Wolf, Harvey–Liu, Gârleanu–Pedersen and Patton–Politis–White formulas were checked against the papers' own text. Suhonen et al., Wiecki et al., Han–Zhou–Zhu and Harvey et al. (2018) figures come from abstracts and reputable summaries. Kelly (1956), Lo (2002), Newey–West (1987), Sortino–van der Meer (1991), Pardo (2008) and López de Prado (2018) are standard references cited from knowledge without a URL check.
