# Running qbot with real money

This guide takes you from the backtest to a live account in three stages: paper sessions on your own PC, then a broker's paper account, then a small live account. Spend at least a few months on the first two. Nothing here is financial, tax or legal advice; fees, rules and broker features change, so check each one on the broker's own site before you rely on it (the research behind this guide is dated 20 December 2026, in `research/04-costs-brokers-deployment.md`).

## 1. Decide whether to do it at all

Read `REPORT.md` first. In short, over 2010 to 2026 the strategy made about half of the S&P 500's return with about half its losses, and a realistic live expectation is lower than the backtest. Two decisions follow from that:

- **Account type.** The strategy rebalances weekly and realizes gains every year. In a US taxable account, taxes cut the backtest's 7.0% a year to 5.3%. Run it in an IRA or Roth IRA (US), a Stocks and Shares ISA (UK), a TFSA (Canada, but frequent trading there can be treated as a business), or a country where share gains are taxed at a flat rate.
- **Money.** Start with an amount you'd be fine losing a fifth of. The backtest's worst loss was 14.6%, and the 1-in-100 Monte Carlo year was about 17%. Live results can be worse.

The EU funds and crypto markets have their own strategies and caveats; read [docs/STRATEGIES.md](docs/STRATEGIES.md) before using them, and section 9 below before trading them with real money.

Trading your own money with your own algorithm needs no registration in the US, UK or EU. Managing anyone else's money, or selling the signals, can.

## 2. Pick a broker

| Where you live | Broker | Why | Watch out for |
|---|---|---|---|
| US, under about $100k | **Alpaca** | $0 commission, free unlimited paper trading, fractional shares from $1, market-on-open orders, a clean REST API. `qbot alpaca` targets it. | Paper fills are optimistic. Margin costs about 6.5%, though the bot doesn't use margin. |
| US, larger accounts | **Interactive Brokers Pro** (tiered) | Cheapest margin and solid order handling. | No fractional shares through the API, a $0.35 minimum per order (bad under about $10k; see the report), and IB Gateway restarts daily and needs regular re-login. qbot has no IBKR adapter yet. |
| UK | **IBKR UK**, or **Trading 212** for an ISA | Trading 212's API works inside a tax-free ISA. | UK retail investors can't buy US-listed ETFs (SPY, TLT, GLD and so on). Single US stocks are fine. See section 8. |
| EU | **IBKR** (Ireland or Luxembourg) | Broad access, low costs. | Same US-ETF restriction as the UK (PRIIPs). |
| Canada, Australia | **IBKR** | | Hold US dollars to avoid paying FX on every trade. |

Avoid Schwab as the bot's broker: its API needs a manual login every 7 days, it has no paper account, and its margin rate is about 12%. Robinhood has no stock-trading API.

## 3. Pick the machine

A once-a-day bot doesn't need a server. Any PC that stays on works:

| | Needs |
|---|---|
| CPU | Any 64-bit CPU from the last decade. The nightly signal run takes seconds. |
| Memory | 4 GB or more. The server uses about 700 MB and briefly about 1.4 GB while it swaps in fresh data each evening. |
| Disk | 1 GB (450 MB of price history plus the program). |
| Network | Ordinary home broadband. |

**Home PC.** Fine if you set it up to survive the usual interruptions: disable sleep and hibernation, set the BIOS to power on after a power cut, make the bot start on boot (below), and put it on a UPS if power cuts are common where you live. Schedule Windows Update restarts outside 4 pm to 8 pm New York time.

**Small cloud server** ($5 to $20 a month, any US-East region). Removes power and broadband risk. Choose Linux with at least 2 GB of RAM plus swap, or 4 GB without.

The bot is built to miss a day safely. If the PC is off at the close, that day's signal is simply skipped, and the next run picks up the latest targets. It never trades late on stale data.

## 4. Install and first run

You need Rust (from <https://rustup.rs>) and git. On Windows, rustup offers to install the Microsoft C++ build tools; accept.

```sh
git clone <this repository>
cd Claude-projects/stock-quant-bot
cargo build --release
./target/release/qbot download     # about 2 minutes the first time
./target/release/qbot research     # about a minute; fills the Research tab
./target/release/qbot serve        # dashboard at http://127.0.0.1:8787
```

For the EU funds and crypto markets, download their data once as well; `qbot serve` refreshes it from then on:

```sh
./target/release/qbot download --market eu
./target/release/qbot download --market crypto
```

On Windows the program is `target\release\qbot.exe`.

The bot reads `data/`, `reports/` and `dashboard/` relative to the folder it starts in, so always start it from `stock-quant-bot`, or set `QBOT_DATA` and `QBOT_DASHBOARD` to absolute paths.

If you use the strategy lab's company filings, set `QBOT_SEC_USER_AGENT` (for example `qbot your-name@example.com`) wherever the bot runs, including the systemd unit or Windows task below, and run `qbot download --fundamentals` once. `qbot serve` then refreshes the filings weekly. [docs/STRATEGY_LAB.md](docs/STRATEGY_LAB.md) has the details.

## 5. Keep it running

`qbot serve` does everything on a schedule: it downloads prices 20 minutes after each close, records each paper session's new targets, and marks sessions to market every five minutes while the market is open. It works in New York time and knows the NYSE holidays and early closes, so you never adjust for daylight saving. If you've downloaded EU or crypto data, it also refreshes those markets on their own schedules: EU funds after the last US close before the next Xetra session (normally 22:20 CET), with orders at the 09:00 Xetra open, and crypto every day at 00:05 UTC.

### Linux (systemd)

Save this as `/etc/systemd/system/qbot.service`, replacing the user name and path:

```ini
[Unit]
Description=qbot dashboard and paper-trading runner
After=network-online.target
Wants=network-online.target

[Service]
User=yourname
WorkingDirectory=/home/yourname/Claude-projects/stock-quant-bot
ExecStart=/home/yourname/Claude-projects/stock-quant-bot/target/release/qbot serve
Restart=on-failure
RestartSec=30

[Install]
WantedBy=multi-user.target
```

Then:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now qbot
journalctl -u qbot -f        # watch the log
```

### Windows

Use NSSM (<https://nssm.cc>) to run it as a service:

```bat
nssm install qbot "C:\path\to\stock-quant-bot\target\release\qbot.exe" serve
nssm set qbot AppDirectory "C:\path\to\stock-quant-bot"
nssm set qbot AppExit Default Restart
nssm start qbot
```

Or use Task Scheduler with a task that runs at startup, "whether the user is logged on or not", with the start folder set to `stock-quant-bot`.

### macOS

Create a LaunchAgent (`~/Library/LaunchAgents/com.qbot.plist`) with `ProgramArguments` set to the qbot path and `serve`, `WorkingDirectory` set to the project folder, and `KeepAlive` true, then `launchctl load` it. Turn off sleep in System Settings.

### Looking at the dashboard from another device

The dashboard has no login, so it only listens on the PC itself (`127.0.0.1`). To check it from a laptop, open an SSH tunnel to the bot's PC (`ssh -L 8787:127.0.0.1:8787 you@bot-pc`, then browse to `http://127.0.0.1:8787`). A private network such as Tailscale lets you do that from anywhere without opening ports. Don't start it with `--host 0.0.0.0` on a network you don't fully trust, and never forward the port on your router.

## 6. Stage one: paper sessions in the dashboard

Open the **Paper trading** tab and start a session with the sum you plan to trade, using the preset of the broker you plan to use. Starting several, say $1,000, $10,000 and $100,000, shows how the starting sum plays out.

Each session trades from the next market open. After every close it records the new targets; the next morning it "fills" them at the real opening prices with the same cost model as the backtest. The journal lives in `data/live.sqlite`, so the PC can restart at any time.

Run this for at least a month, preferably three, and check:

- that the runner shows **Running** and "Prices refreshed" updates each evening;
- that the session's daily moves look sensible next to SPY;
- that the queued orders match what you'd expect from the Research tab's "What it would hold" table.

Expect it to trail SPY in rising markets. A few weeks says almost nothing about the strategy; this stage tests the plumbing.

## 7. Stages two and three: an Alpaca account

### Get API keys

1. Open an Alpaca account at <https://alpaca.markets>. The paper account is free and opens immediately.
2. In the dashboard, make sure you're on **Paper**, then generate an API key. Alpaca API keys can trade but can't withdraw money.
3. Store the key ID and secret as environment variables on the bot's PC. Never put them in a file inside the repository.

Linux or macOS, in `~/.profile` or in the systemd unit (`Environment=` lines, with the unit file readable only by root):

```sh
export APCA_API_KEY_ID=PK...
export APCA_API_SECRET_KEY=...
```

Windows (PowerShell, current user):

```powershell
[Environment]::SetEnvironmentVariable("APCA_API_KEY_ID", "PK...", "User")
[Environment]::SetEnvironmentVariable("APCA_API_SECRET_KEY", "...", "User")
```

### Mirror a session to the account

`qbot alpaca` sends a paper session's latest targets to your Alpaca account. Find the session's ID in its header on the Paper trading tab (it looks like `s1a2972e16f6f2a3`).

```sh
./target/release/qbot alpaca --session s1a2972e16f6f2a3            # dry run: prints the orders
./target/release/qbot alpaca --session s1a2972e16f6f2a3 --submit   # sends them to the paper account
```

What it does:

- It acts only when the session has a new signal from the latest close. The strategy issues new targets about once a week; on other days the command prints "No new signal" and exits.
- It sizes orders from the Alpaca account's own equity and current positions, using the same no-trade band as the simulator, sells first, then buys.
- By default it sends whole-share **market-on-open** orders (`opg`). Alpaca only accepts these **before 9:28 am or after 7 pm New York time**, so run it in the evening. `--fractional` sends fractional amounts as plain day orders instead; they fill at the next open, in the continuous market rather than the auction.
- Every order has an ID built from the session, the signal date and the ticker. Alpaca rejects a duplicate ID, so running the command twice can't double-trade.

It refuses to send when:

- the file `data/KILL` exists (your kill switch);
- the account is blocked or not active;
- any single buy exceeds 35% of equity (`--max-order-frac` changes this);
- total trading exceeds twice the account's equity;
- the signal is older than the latest close, unless you pass `--force`.

### Schedule it

Run it once each trading evening after 7 pm New York time. On Linux, a systemd timer can use New York time directly, whatever the PC's own time zone. Save the keys in a file only root can read, `/etc/qbot.env`:

```sh
APCA_API_KEY_ID=PK...
APCA_API_SECRET_KEY=...
```

Then `/etc/systemd/system/qbot-alpaca.service`:

```ini
[Unit]
Description=Send qbot targets to Alpaca

[Service]
Type=oneshot
User=yourname
WorkingDirectory=/home/yourname/Claude-projects/stock-quant-bot
EnvironmentFile=/etc/qbot.env
ExecStart=/home/yourname/Claude-projects/stock-quant-bot/target/release/qbot alpaca --session s1a2972e16f6f2a3 --submit
```

and `/etc/systemd/system/qbot-alpaca.timer`:

```ini
[Unit]
Description=Run qbot-alpaca after 7 pm New York time on weekdays

[Timer]
OnCalendar=Mon..Fri 19:05 America/New_York
Persistent=false

[Install]
WantedBy=timers.target
```

Enable it with `sudo systemctl enable --now qbot-alpaca.timer`, and read its output with `journalctl -u qbot-alpaca`. On Windows, create a Task Scheduler task for 7:05 pm New York time on weekdays (convert to your local time, and adjust it when the clocks change). Holidays are harmless: there's no new signal, so nothing is sent.

### Reconcile

The next morning, compare the positions in Alpaca's dashboard with the session's holdings. They won't match exactly, because Alpaca fills at real auction prices and its paper simulator has its own quirks (it fills at the bid or ask with no market impact and randomly partially fills about one order in ten). Small differences are normal. If a position is badly off, touch `data/KILL` and investigate before the next signal.

Run on the paper account for at least a month of weekly rebalances.

### Going live

1. Fund a live Alpaca account. Use a **margin account at 1× leverage** rather than a cash account. Settlement is T+1, and a cash account that sells and rebuys before cash settles risks "good-faith violations" and a 90-day restriction. The bot never borrows; the margin account just removes that trap.
2. Create **live** API keys (separate from the paper ones) and set them in the environment.
3. Start with a small part of what you plan to invest.
4. Add `--live`, and set `QBOT_ALLOW_LIVE=yes` in the same environment. The command refuses to touch the live account without both.

```sh
QBOT_ALLOW_LIVE=yes ./target/release/qbot alpaca --session s1a2972e16f6f2a3 --live          # dry run first
QBOT_ALLOW_LIVE=yes ./target/release/qbot alpaca --session s1a2972e16f6f2a3 --live --submit
```

## 8. Outside the US

UK and EU retail investors can't buy US-listed ETFs, and the trend sleeve trades eleven of them. Two options:

- **Stocks only.** Turn off the asset-class trend sleeve and run momentum and low volatility on US single stocks, which UK and EU investors can buy. The research table "Without trend" shows that configuration: 9.1% a year with a 20.5% worst loss over 2010 to 2026.
- **UCITS substitutes.** Swap each US ETF for a UCITS ETF on the same index (for example an S&P 500 UCITS ETF for SPY, or a physical gold ETC for GLD). qbot doesn't do this mapping for the US portfolio; you'd need to edit `crates/core/src/data/universe.rs` and accept that the substitutes trade at different times and in other currencies.
- **The EU market.** qbot's EU market trades UCITS funds on Xetra in euros (`--market eu`). Its strategies are simpler than the US portfolio: an S&P 500 fund held with monthly top-ups, and a paper-only leveraged trend rule. Section 9 covers brokers for it.

Non-US residents usually pay no US capital-gains tax, but US dividends are withheld at 30%, or 15% with a W-8BEN under most tax treaties. Set the dashboard's dividend withholding to match.

## 9. EU funds and crypto

### What exists today

EU and crypto strategies run as **paper sessions only**. Start one on the Paper trading tab by picking the market in the New session form. The runner records each session's targets and fills them at the next real open, exactly as it does for US sessions.

There is no live broker connection for these markets. `qbot alpaca` is the only bridge to a real account. It sends orders for US-listed symbols to Alpaca, uses the NYSE calendar, and doesn't check which market a session belongs to, so only ever point it at a US session. To trade an EU or crypto strategy with real money today, you'd place the orders yourself in the broker's app, using the session's queued orders as your list.

`lrs2x` is a paper test by design (see [docs/STRATEGIES.md](docs/STRATEGIES.md)). Don't trade it with real money until the paper record supports it.

### Crypto: Bitvavo

The research (`research/07-crypto.md`, fees checked 21 December 2026) picked Bitvavo, and the `bitvavo` preset uses its costs:

- It's authorised under MiCA, the EU's crypto rules, by the Dutch regulator (AFM) since June 2025. MiCA requires an exchange to keep client coins separate from its own. That helps if the exchange fails, but it isn't deposit insurance.
- Entry-tier fees are 0.15% for maker orders and 0.25% for taker orders. The backtest assumes every order is a taker order.
- The minimum order is €5. SEPA deposits and withdrawals in euros are free.
- Kraken Pro is the alternative (MiCA through the Central Bank of Ireland; `kraken_pro_entry` preset), but its entry-tier fees are 0.40% and 0.80%. Don't use Binance as a trading venue in the EU: it has no MiCA authorisation.

When you create an API key, give it **trade permission only, never withdrawal permission**, and limit it to your PC's IP address if the exchange allows it. Then a stolen key can trade your coins but can't move them out.

### EU funds: Trading 212 or IBKR

- **Trading 212** is zero commission, sells fractional shares, and lists SXR8 in euros, so there's no currency fee. That makes it the only broker the research found that suits €100 (`trading212_eur` preset). Its API is still in beta, and its order endpoints are not idempotent: sending the same request twice can create two orders. Any bridge to it has to check positions and pending orders before every order and must never blindly retry a market order. Orders can only be placed in the account's main currency.
- **Interactive Brokers** (Ireland) is the more robust choice for larger accounts (`ibkr_eu` preset): 0.05% per Xetra trade with a €1.25 minimum. It has no fractional shares through the API, and the €1.25 minimum is heavy on small orders. IB Gateway restarts daily and needs regular re-login.

### Taxes

This is a sketch, not tax advice, and the rules change. Check your own country's rules, ideally with an adviser, before trading.

- **Germany, funds.** Gains and dividends are taxed at a flat 26.375% (25% plus solidarity surcharge, plus church tax if you pay it), with a €1,000 yearly allowance. Equity ETFs get a partial exemption, and accumulating ETFs pay a yearly advance tax (Vorabpauschale). A flat tax means trading more doesn't raise the rate, but realising gains every year gives up the benefit of deferral. The research found that for a rule like `lrs2x`, which realises gains about once a year, that alone can wipe out a 2-point pre-tax edge.
- **Germany, crypto.** Coins held more than a year are tax-free. Gains within a year are taxed at your personal income rate, and the €1,000 allowance is a cliff: above it, the whole amount is taxable. `crypto_trend_v1` trades often enough that it gives up the one-year exemption that buy-and-hold keeps. The research's rough illustration: at a 44% rate, a 30% pre-tax return falls to about 17%. In a German taxable account it makes sense mainly as risk control.
- **Elsewhere.** Belgium charges a transaction tax of 0.12% or more on each ETF trade. Other countries tax crypto in different ways. qbot has no tax model for any EU country, so EU and crypto backtests are before tax.

### Keys

Whatever broker or exchange you use, keep API keys in environment variables (or a file only root can read, as in section 7), never in a file inside the repository. Use separate keys for paper and live trading.

## 10. Security checklist

- API keys can trade but not withdraw. Alpaca's keys work that way already; at a crypto exchange, switch withdrawal permission off yourself. Turn on two-factor login at the broker.
- Keys live in environment variables or a root-only file, never in the repository, and paper and live keys are separate. Rotate them every few months.
- The dashboard stays on `127.0.0.1`. Use Tailscale or an SSH tunnel to see it remotely.
- Run the bot as an ordinary user, not root or Administrator.
- Back up `data/live.sqlite` now and then; it's the paper sessions' full history.

## 11. Monitoring and when things break

**Health check.** `http://127.0.0.1:8787/api/status` reports whether the runner is alive (`runner_alive`), when prices were last refreshed, and recent messages. A cron job can alert you when it fails:

```sh
curl -sf http://127.0.0.1:8787/api/status | grep -q '"runner_alive":true' || echo "qbot runner is down" | mail -s qbot you@example.com
```

A free Telegram bot or Discord webhook works too. Check that you receive an alert when you stop the service on purpose, so silence means healthy.

**Kill switch.** `touch data/KILL` (or create an empty file named `KILL` in `data`) stops `qbot alpaca` from sending anything. It doesn't close positions. To get out entirely, sell everything in the broker's own app or website.

**Common problems.**

| Symptom | Likely cause | What to do |
|---|---|---|
| "Yahoo hasn't published the bars yet" | Yahoo is late, or rate-limiting | The runner retries every 10 minutes. If it lasts all evening, no signal is recorded that day, which is safe. |
| Runner shows Stopped | The process crashed or the PC slept | The service manager restarts it. Check the log (`journalctl -u qbot`). |
| `qbot alpaca` says the order window is closed | It ran between 9:28 am and 7 pm New York time | Reschedule it after 7 pm. |
| An order was rejected | Not tradable at Alpaca, halted, or not enough buying power | The command reports each failure and carries on with the others. The next signal tries again. |
| Positions drift from the session | Partial fills, rejected orders, or deposits and withdrawals | Expected. The next rebalance moves the account back toward the targets. |

## 12. Before the first live trade

- [ ] The report's numbers make sense to you, including the years it trails the index.
- [ ] The account is tax-advantaged, or you've accepted the tax drag.
- [ ] A dashboard paper session has run for at least a month without the runner stopping.
- [ ] `qbot alpaca` has run against the Alpaca paper account for at least four weekly signals, and the positions matched.
- [ ] The service restarts on its own after a reboot (test it).
- [ ] You get an alert when the runner is down (test it).
- [ ] You know where `data/KILL` is and how to sell everything in the broker's app.
- [ ] Live keys are set, `QBOT_ALLOW_LIVE=yes` is only in the live job, and the first live amount is small.
