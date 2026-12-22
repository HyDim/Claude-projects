//! SQLite journal for live paper sessions: sessions, the targets computed after each close,
//! intraday marks, runner messages and a small key/value store. State is rebuilt from this
//! file, so the server can restart at any time without losing a session.
use anyhow::Result;
use chrono::{DateTime, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

use crate::report::BacktestRequest;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Session {
    pub id: String,
    pub name: String,
    pub capital: f64,
    pub broker: String,
    pub config: BacktestRequest,
    /// When the user created it (UTC).
    pub created: DateTime<Utc>,
    /// First close whose signal this session may trade on (orders execute the next session).
    pub first_signal: NaiveDate,
    pub status: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Message {
    pub ts: DateTime<Utc>,
    pub level: String,
    pub text: String,
}

const SCHEMA: &str = "
    CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, capital REAL NOT NULL, broker TEXT NOT NULL,
        config TEXT NOT NULL, created TEXT NOT NULL, first_signal TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS targets (
        session_id TEXT NOT NULL, signal_date TEXT NOT NULL, weights TEXT NOT NULL, computed_at TEXT NOT NULL,
        PRIMARY KEY (session_id, signal_date));
    CREATE TABLE IF NOT EXISTS marks (
        session_id TEXT NOT NULL, ts TEXT NOT NULL, equity REAL NOT NULL, PRIMARY KEY (session_id, ts));
    CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, level TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);";

pub struct Journal {
    conn: Connection,
}

impl Journal {
    pub fn open(path: &Path) -> Result<Self> {
        if let Some(dir) = path.parent() { std::fs::create_dir_all(dir)?; }
        let conn = Connection::open(path)?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;")?;
        conn.execute_batch(SCHEMA)?;
        Ok(Journal { conn })
    }

    #[cfg(test)]
    pub fn in_memory() -> Result<Self> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch(SCHEMA)?;
        Ok(Journal { conn })
    }

    // ---- sessions -------------------------------------------------------------------
    pub fn insert_session(&self, s: &Session) -> Result<()> {
        self.conn.execute(
            "INSERT INTO sessions (id, name, capital, broker, config, created, first_signal, status) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![s.id, s.name, s.capital, s.broker, serde_json::to_string(&s.config)?, s.created.to_rfc3339(),
                    s.first_signal.to_string(), s.status],
        )?;
        Ok(())
    }

    pub fn sessions(&self) -> Result<Vec<Session>> {
        let mut st = self.conn.prepare("SELECT id, name, capital, broker, config, created, first_signal, status FROM sessions ORDER BY created")?;
        let rows = st.query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?, r.get::<_, String>(3)?,
                r.get::<_, String>(4)?, r.get::<_, String>(5)?, r.get::<_, String>(6)?, r.get::<_, String>(7)?))
        })?;
        let mut out = Vec::new();
        for row in rows {
            let (id, name, capital, broker, config, created, first_signal, status) = row?;
            // A config that can't be read must not turn into the default (US) session: that could
            // be sent to a broker. Status "error" stops the runner and the broker gate.
            let (config, status) = match serde_json::from_str(&config) {
                Ok(c) => (c, status),
                Err(_) => (BacktestRequest::default(), "error".to_string()),
            };
            out.push(Session {
                id, name, capital, broker, config,
                created: DateTime::parse_from_rfc3339(&created).map(|d| d.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                first_signal: first_signal.parse().unwrap_or_else(|_| Utc::now().date_naive()),
                status,
            });
        }
        Ok(out)
    }

    pub fn session(&self, id: &str) -> Result<Option<Session>> {
        Ok(self.sessions()?.into_iter().find(|s| s.id == id))
    }

    pub fn delete_session(&self, id: &str) -> Result<bool> {
        let tx = self.conn.unchecked_transaction()?;
        tx.execute("DELETE FROM targets WHERE session_id=?1", params![id])?;
        tx.execute("DELETE FROM marks WHERE session_id=?1", params![id])?;
        let n = tx.execute("DELETE FROM sessions WHERE id=?1", params![id])?;
        tx.commit()?;
        Ok(n > 0)
    }

    // ---- targets ----------------------------------------------------------------------
    /// Record the target weights computed at the close of `signal_date` (ticker -> weight).
    /// Never overwrites: the first record for a day is what the bot "sent".
    pub fn record_targets(&self, session: &str, signal_date: NaiveDate, weights: &BTreeMap<String, f64>) -> Result<bool> {
        let n = self.conn.execute(
            "INSERT OR IGNORE INTO targets (session_id, signal_date, weights, computed_at) VALUES (?1,?2,?3,?4)",
            params![session, signal_date.to_string(), serde_json::to_string(weights)?, Utc::now().to_rfc3339()],
        )?;
        Ok(n > 0)
    }

    pub fn targets(&self, session: &str) -> Result<Vec<(NaiveDate, BTreeMap<String, f64>)>> {
        let mut st = self.conn.prepare("SELECT signal_date, weights FROM targets WHERE session_id=?1 ORDER BY signal_date")?;
        let rows = st.query_map(params![session], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
        let mut out = Vec::new();
        for row in rows {
            let (d, w) = row?;
            if let (Ok(d), Ok(w)) = (d.parse(), serde_json::from_str(&w)) { out.push((d, w)); }
        }
        Ok(out)
    }

    pub fn last_signal(&self, session: &str) -> Result<Option<NaiveDate>> {
        let v: Option<String> = self.conn.query_row(
            "SELECT MAX(signal_date) FROM targets WHERE session_id=?1", params![session], |r| r.get(0)).optional()?.flatten();
        Ok(v.and_then(|s| s.parse().ok()))
    }

    // ---- intraday marks -----------------------------------------------------------------
    pub fn add_mark(&self, session: &str, ts: DateTime<Utc>, equity: f64) -> Result<()> {
        self.conn.execute("INSERT OR REPLACE INTO marks (session_id, ts, equity) VALUES (?1,?2,?3)",
                          params![session, ts.to_rfc3339(), equity])?;
        Ok(())
    }

    pub fn marks_since(&self, session: &str, since: DateTime<Utc>) -> Result<Vec<(DateTime<Utc>, f64)>> {
        let mut st = self.conn.prepare("SELECT ts, equity FROM marks WHERE session_id=?1 AND ts >= ?2 ORDER BY ts")?;
        let rows = st.query_map(params![session, since.to_rfc3339()], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))?;
        let mut out = Vec::new();
        for row in rows {
            let (t, e) = row?;
            if let Ok(t) = DateTime::parse_from_rfc3339(&t) { out.push((t.with_timezone(&Utc), e)); }
        }
        Ok(out)
    }

    pub fn prune_marks(&self, before: DateTime<Utc>) -> Result<()> {
        self.conn.execute("DELETE FROM marks WHERE ts < ?1", params![before.to_rfc3339()])?;
        Ok(())
    }

    // ---- messages and kv ----------------------------------------------------------------
    pub fn message(&self, level: &str, text: &str) -> Result<()> {
        self.conn.execute("INSERT INTO messages (ts, level, text) VALUES (?1,?2,?3)", params![Utc::now().to_rfc3339(), level, text])?;
        self.conn.execute("DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 500)", [])?;
        Ok(())
    }

    pub fn recent_messages(&self, n: usize) -> Result<Vec<Message>> {
        let mut st = self.conn.prepare("SELECT ts, level, text FROM messages ORDER BY id DESC LIMIT ?1")?;
        let rows = st.query_map(params![n as i64], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))?;
        let mut out = Vec::new();
        for row in rows {
            let (ts, level, text) = row?;
            if let Ok(ts) = DateTime::parse_from_rfc3339(&ts) { out.push(Message { ts: ts.with_timezone(&Utc), level, text }); }
        }
        Ok(out)
    }

    pub fn set(&self, key: &str, value: &str) -> Result<()> {
        self.conn.execute("INSERT OR REPLACE INTO kv (key, value) VALUES (?1,?2)", params![key, value])?;
        Ok(())
    }

    pub fn get(&self, key: &str) -> Result<Option<String>> {
        Ok(self.conn.query_row("SELECT value FROM kv WHERE key=?1", params![key], |r| r.get(0)).optional()?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip() {
        let j = Journal::in_memory().unwrap();
        let s = Session { id: "a1".into(), name: "Test".into(), capital: 1000.0, broker: "alpaca".into(), config: BacktestRequest::default(),
                          created: Utc::now(), first_signal: NaiveDate::from_ymd_opt(2026, 12, 18).unwrap(), status: "active".into() };
        j.insert_session(&s).unwrap();
        assert_eq!(j.sessions().unwrap().len(), 1);
        let d = NaiveDate::from_ymd_opt(2026, 12, 18).unwrap();
        let w: BTreeMap<String, f64> = [("SPY".to_string(), 0.5)].into();
        assert!(j.record_targets("a1", d, &w).unwrap());
        // second write for the same day is ignored: the journal is append-only per day
        let w2: BTreeMap<String, f64> = [("SPY".to_string(), 0.9)].into();
        assert!(!j.record_targets("a1", d, &w2).unwrap());
        assert_eq!(j.targets("a1").unwrap()[0].1["SPY"], 0.5);
        assert_eq!(j.last_signal("a1").unwrap(), Some(d));
        j.add_mark("a1", Utc::now(), 1001.0).unwrap();
        assert_eq!(j.marks_since("a1", Utc::now() - chrono::Duration::hours(1)).unwrap().len(), 1);
        j.message("info", "hello").unwrap();
        assert_eq!(j.recent_messages(5).unwrap()[0].text, "hello");
        j.set("k", "v").unwrap();
        assert_eq!(j.get("k").unwrap().as_deref(), Some("v"));
        // settings this version can't read: kept, but marked and never treated as a US session
        j.conn.execute("UPDATE sessions SET config='{\"market\":\"moon\"}'", []).unwrap();
        assert_eq!(j.session("a1").unwrap().unwrap().status, "error");
        assert!(j.delete_session("a1").unwrap());
        assert!(j.targets("a1").unwrap().is_empty());
    }
}
