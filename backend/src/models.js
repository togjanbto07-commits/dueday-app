// models.js — database access layer (Student 1)
//
// Only talks to the database. Business rules live elsewhere:
//   - services.js (Student 2): new due date after a payment, "overdue/due_today/upcoming" status
//   - auth.js     (Student 2): password hashing, tokens
//
// Objects returned here already have the exact shape from docs/api-contract.md,
// so routes.js can send them with res.json() as they are.
//
// Ownership: every subscription/payment function takes userId and filters by it in SQL.
// Someone else's subscription behaves exactly like one that does not exist (null / false),
// which routes.js turns into 404.

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

const CATEGORIES = ['Entertainment', 'Music', 'Software', 'Education', 'Health', 'Utilities', 'Other'];
const SORT_COLUMNS = { due_date: 'due_date', cost: 'cost', name: 'name COLLATE NOCASE' };

let db = null;

// ---------- connection ----------

// Call once when the server starts (index.js). Tests use initDb(':memory:').
function initDb(filename = process.env.DB_PATH || 'dueday.db') {
  if (db) db.close();
  db = new Database(filename);
  db.pragma('foreign_keys = ON'); // SQLite ignores FOREIGN KEY / CASCADE unless this is on
  for (const file of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }
  return db;
}

function getDb() {
  if (!db) throw new Error('Database not initialised: call initDb() first');
  return db;
}

function closeDb() {
  if (db) db.close();
  db = null;
}

// ---------- row -> API shape ----------

const toUser = (row) => (row ? { id: row.id, email: row.email } : null);

const toSubscription = (row) =>
  row
    ? {
        id: row.id,
        name: row.name,
        category: row.category,
        cost: row.cost,
        due_date: row.due_date,
        created_at: row.created_at,
      }
    : null;

const toPayment = (row) =>
  row
    ? { id: row.id, subscription_id: row.subscription_id, amount: row.amount, paid_on: row.paid_on }
    : null;

// ---------- users ----------

// passwordHash must already be hashed by auth.js. Throws on duplicate email
// (err.code === 'SQLITE_CONSTRAINT_UNIQUE') -> routes.js answers 409 EMAIL_TAKEN.
function createUser({ email, passwordHash }) {
  const info = getDb()
    .prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
    .run(email, passwordHash);
  return findUserById(info.lastInsertRowid);
}

function findUserById(id) {
  return toUser(getDb().prepare('SELECT * FROM users WHERE id = ?').get(id));
}

// For login only: also returns password_hash. Never send this object to the frontend.
function findUserByEmail(email) {
  const row = getDb().prepare('SELECT * FROM users WHERE email = ?').get(email);
  return row ? { id: row.id, email: row.email, password_hash: row.password_hash } : null;
}

// ---------- subscriptions ----------

// GET /subscriptions?category=Music&sort=cost
function listSubscriptions(userId, { category, sort = 'due_date' } = {}) {
  const orderBy = SORT_COLUMNS[sort] || SORT_COLUMNS.due_date; // whitelist: never put user input into SQL
  const params = [userId];
  let sql = 'SELECT * FROM subscriptions WHERE user_id = ?';
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  sql += ` ORDER BY ${orderBy}, id`;
  return getDb().prepare(sql).all(...params).map(toSubscription);
}

function getSubscription(userId, subscriptionId) {
  return toSubscription(
    getDb()
      .prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?')
      .get(subscriptionId, userId)
  );
}

function createSubscription(userId, { name, category, cost, due_date }) {
  const info = getDb()
    .prepare('INSERT INTO subscriptions (user_id, name, category, cost, due_date) VALUES (?, ?, ?, ?, ?)')
    .run(userId, name, category, cost, due_date);
  return getSubscription(userId, info.lastInsertRowid);
}

// Updates only the fields that are given. Returns the updated subscription, or null.
function updateSubscription(userId, subscriptionId, changes) {
  const sets = [];
  const values = [];
  for (const field of ['name', 'category', 'cost', 'due_date']) {
    if (changes[field] !== undefined) {
      sets.push(`${field} = ?`);
      values.push(changes[field]);
    }
  }
  if (sets.length > 0) {
    const info = getDb()
      .prepare(`UPDATE subscriptions SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`)
      .run(...values, subscriptionId, userId);
    if (info.changes === 0) return null;
  }
  return getSubscription(userId, subscriptionId);
}

// Returns true if deleted. Its payments are deleted too (ON DELETE CASCADE).
function deleteSubscription(userId, subscriptionId) {
  const info = getDb()
    .prepare('DELETE FROM subscriptions WHERE id = ? AND user_id = ?')
    .run(subscriptionId, userId);
  return info.changes > 0;
}

// GET /subscriptions/upcoming: everything due on or before untilDate ('YYYY-MM-DD'),
// overdue ones included. services.js adds the "status" field.
function getSubscriptionsDueBy(userId, untilDate) {
  return getDb()
    .prepare('SELECT * FROM subscriptions WHERE user_id = ? AND due_date <= ? ORDER BY due_date, id')
    .all(userId, untilDate)
    .map(toSubscription);
}

// ---------- payments ----------

// POST /subscriptions/:id/payments
// Saves the payment (amount = current cost) and sets the new due date in ONE transaction,
// so we never end up with a payment but an old due date (or the other way round).
// new_due_date is calculated by services.js (due-date rule).
// Returns { payment, subscription } or null if the subscription is not the user's.
function recordPayment(userId, subscriptionId, { paid_on, new_due_date }) {
  const run = getDb().transaction(() => {
    const sub = getSubscription(userId, subscriptionId);
    if (!sub) return null;
    const info = getDb()
      .prepare('INSERT INTO payments (subscription_id, amount, paid_on) VALUES (?, ?, ?)')
      .run(subscriptionId, sub.cost, paid_on);
    getDb().prepare('UPDATE subscriptions SET due_date = ? WHERE id = ?').run(new_due_date, subscriptionId);
    return {
      payment: toPayment(getDb().prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid)),
      subscription: getSubscription(userId, subscriptionId),
    };
  });
  return run();
}

// GET /subscriptions/:id/payments: newest first. null if the subscription is not the user's.
function listPayments(userId, subscriptionId) {
  if (!getSubscription(userId, subscriptionId)) return null;
  return getDb()
    .prepare('SELECT * FROM payments WHERE subscription_id = ? ORDER BY paid_on DESC, id DESC')
    .all(subscriptionId)
    .map(toPayment);
}

// ---------- summary ----------

// GET /summary: exact shape from the contract.
function getSummary(userId) {
  const d = getDb();
  const totals = d
    .prepare(
      'SELECT ROUND(COALESCE(SUM(cost), 0), 2) AS monthly_total, COUNT(*) AS subscription_count FROM subscriptions WHERE user_id = ?'
    )
    .get(userId);
  const by_category = d
    .prepare(
      'SELECT category, ROUND(SUM(cost), 2) AS total FROM subscriptions WHERE user_id = ? GROUP BY category ORDER BY category'
    )
    .all(userId);
  return { monthly_total: totals.monthly_total, subscription_count: totals.subscription_count, by_category };
}

module.exports = {
  CATEGORIES,
  initDb,
  getDb,
  closeDb,
  createUser,
  findUserById,
  findUserByEmail,
  listSubscriptions,
  getSubscription,
  createSubscription,
  updateSubscription,
  deleteSubscription,
  getSubscriptionsDueBy,
  recordPayment,
  listPayments,
  getSummary,
};
