-- 001_create_tables.sql  (Student 1)
-- Tables: users, subscriptions, payments
-- Relationships: users 1 -> N subscriptions, subscriptions 1 -> N payments
-- Column names match docs/api-contract.md (snake_case, cost, due_date, paid_on).

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (date('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  category   TEXT    NOT NULL CHECK (category IN
               ('Entertainment', 'Music', 'Software', 'Education', 'Health', 'Utilities', 'Other')),
  cost       REAL    NOT NULL CHECK (cost > 0),
  due_date   TEXT    NOT NULL CHECK (date(due_date) IS due_date),   -- valid 'YYYY-MM-DD'
  created_at TEXT    NOT NULL DEFAULT (date('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  amount          REAL    NOT NULL CHECK (amount > 0),
  paid_on         TEXT    NOT NULL CHECK (date(paid_on) IS paid_on)
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id  ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_due_date ON subscriptions(due_date);
CREATE INDEX IF NOT EXISTS idx_payments_subscription  ON payments(subscription_id);
