// db.test.js — database tests (Student 1)
// Run from the backend folder:  node --test tests/db.test.js

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const models = require('../src/models');

let alice;
let bob;

const netflix = { name: 'Netflix', category: 'Entertainment', cost: 9.99, due_date: '2026-12-31' };

beforeEach(() => {
  models.initDb(':memory:'); // fresh empty database for every test
  alice = models.createUser({ email: 'alice@example.com', passwordHash: 'hash-a' });
  bob = models.createUser({ email: 'bob@example.com', passwordHash: 'hash-b' });
});

afterEach(() => models.closeDb());

const count = (table) => models.getDb().prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

// ---------- schema & constraints ----------

test('migration creates users, subscriptions and payments', () => {
  const tables = models
    .getDb()
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((r) => r.name);
  assert.deepEqual(tables, ['payments', 'subscriptions', 'users']);
});

test('email must be unique, ignoring upper/lower case', () => {
  assert.throws(() => models.createUser({ email: 'ALICE@example.com', passwordHash: 'x' }), /UNIQUE/);
});

test('subscription needs an existing user (foreign key)', () => {
  assert.throws(() => models.createSubscription(999, netflix), /FOREIGN KEY/);
});

test('cost must be greater than 0', () => {
  assert.throws(() => models.createSubscription(alice.id, { ...netflix, cost: 0 }), /CHECK/);
  assert.throws(() => models.createSubscription(alice.id, { ...netflix, cost: -5 }), /CHECK/);
});

test('category must be from the allowed list', () => {
  assert.throws(() => models.createSubscription(alice.id, { ...netflix, category: 'Games' }), /CHECK/);
  for (const category of models.CATEGORIES) {
    assert.ok(models.createSubscription(alice.id, { ...netflix, category }));
  }
});

test('name must be 1 to 100 characters', () => {
  assert.throws(() => models.createSubscription(alice.id, { ...netflix, name: '  ' }), /CHECK/);
  assert.throws(() => models.createSubscription(alice.id, { ...netflix, name: 'x'.repeat(101) }), /CHECK/);
  assert.ok(models.createSubscription(alice.id, { ...netflix, name: 'x'.repeat(100) }));
});

test('due_date must be a real YYYY-MM-DD date', () => {
  for (const bad of ['2026-02-30', '31.12.2026', '2026-1-5', 'tomorrow']) {
    assert.throws(() => models.createSubscription(alice.id, { ...netflix, due_date: bad }), /CHECK/, bad);
  }
});

// ---------- users ----------

test('user objects match the contract; only findUserByEmail exposes the hash', () => {
  assert.deepEqual(models.findUserById(alice.id), { id: alice.id, email: 'alice@example.com' });
  assert.equal(models.findUserByEmail('alice@example.com').password_hash, 'hash-a');
  assert.equal(models.findUserByEmail('nobody@example.com'), null);
});

// ---------- subscriptions ----------

test('created subscription has exactly the contract fields', () => {
  const sub = models.createSubscription(alice.id, netflix);
  assert.deepEqual(Object.keys(sub).sort(), ['category', 'cost', 'created_at', 'due_date', 'id', 'name']);
  assert.equal(sub.cost, 9.99);
  assert.match(sub.created_at, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(models.getSubscription(alice.id, sub.id), sub);
});

test('list is sorted by due_date by default, and by cost or name on request', () => {
  models.createSubscription(alice.id, { name: 'spotify', category: 'Music', cost: 5, due_date: '2027-01-20' });
  models.createSubscription(alice.id, { name: 'Adobe', category: 'Software', cost: 20, due_date: '2027-01-05' });
  models.createSubscription(alice.id, { name: 'Netflix', category: 'Entertainment', cost: 9.99, due_date: '2027-01-10' });
  const names = (opts) => models.listSubscriptions(alice.id, opts).map((s) => s.name);
  assert.deepEqual(names(), ['Adobe', 'Netflix', 'spotify']);
  assert.deepEqual(names({ sort: 'cost' }), ['spotify', 'Netflix', 'Adobe']);
  assert.deepEqual(names({ sort: 'name' }), ['Adobe', 'Netflix', 'spotify']);
  assert.deepEqual(names({ sort: 'DROP TABLE users' }), ['Adobe', 'Netflix', 'spotify']); // unknown sort -> default
});

test('list can be filtered by category; empty list is []', () => {
  models.createSubscription(alice.id, netflix);
  models.createSubscription(alice.id, { ...netflix, name: 'Spotify', category: 'Music' });
  assert.deepEqual(models.listSubscriptions(alice.id, { category: 'Music' }).map((s) => s.name), ['Spotify']);
  assert.deepEqual(models.listSubscriptions(bob.id), []);
});

test('update changes the given fields and keeps the rest', () => {
  const sub = models.createSubscription(alice.id, netflix);
  const updated = models.updateSubscription(alice.id, sub.id, { cost: 12.5, category: 'Other' });
  assert.equal(updated.cost, 12.5);
  assert.equal(updated.category, 'Other');
  assert.equal(updated.name, 'Netflix');
  assert.equal(updated.due_date, '2026-12-31');
});

test('getSubscriptionsDueBy includes overdue ones and stops at the given date', () => {
  models.createSubscription(alice.id, { ...netflix, name: 'Overdue', due_date: '2026-12-01' });
  models.createSubscription(alice.id, { ...netflix, name: 'Soon', due_date: '2026-12-18' });
  models.createSubscription(alice.id, { ...netflix, name: 'Later', due_date: '2027-02-01' });
  const names = models.getSubscriptionsDueBy(alice.id, '2026-12-21').map((s) => s.name);
  assert.deepEqual(names, ['Overdue', 'Soon']);
});

// ---------- ownership ----------

test("another user's subscription looks like it does not exist", () => {
  const sub = models.createSubscription(alice.id, netflix);
  assert.equal(models.getSubscription(bob.id, sub.id), null);
  assert.equal(models.updateSubscription(bob.id, sub.id, { cost: 1 }), null);
  assert.equal(models.deleteSubscription(bob.id, sub.id), false);
  assert.equal(models.recordPayment(bob.id, sub.id, { paid_on: '2026-12-14', new_due_date: '2027-01-31' }), null);
  assert.equal(models.listPayments(bob.id, sub.id), null);
  assert.deepEqual(models.getSubscriptionsDueBy(bob.id, '2030-01-01'), []);
  // Alice's data is untouched
  assert.equal(models.getSubscription(alice.id, sub.id).cost, 9.99);
  assert.equal(count('payments'), 0);
});

// ---------- payments ----------

test('recordPayment copies the cost and moves the due date', () => {
  const sub = models.createSubscription(alice.id, netflix);
  const result = models.recordPayment(alice.id, sub.id, { paid_on: '2026-12-14', new_due_date: '2027-01-31' });
  assert.deepEqual(result.payment, { id: result.payment.id, subscription_id: sub.id, amount: 9.99, paid_on: '2026-12-14' });
  assert.equal(result.subscription.due_date, '2027-01-31');
  assert.equal(models.getSubscription(alice.id, sub.id).due_date, '2027-01-31');
});

test('recordPayment is all-or-nothing: a bad new date saves no payment', () => {
  const sub = models.createSubscription(alice.id, netflix);
  assert.throws(() => models.recordPayment(alice.id, sub.id, { paid_on: '2026-12-14', new_due_date: 'oops' }), /CHECK/);
  assert.equal(count('payments'), 0);
  assert.equal(models.getSubscription(alice.id, sub.id).due_date, '2026-12-31');
});

test('listPayments returns newest first', () => {
  const sub = models.createSubscription(alice.id, netflix);
  models.recordPayment(alice.id, sub.id, { paid_on: '2026-11-30', new_due_date: '2026-12-31' });
  models.recordPayment(alice.id, sub.id, { paid_on: '2026-12-14', new_due_date: '2027-01-31' });
  assert.deepEqual(models.listPayments(alice.id, sub.id).map((p) => p.paid_on), ['2026-12-14', '2026-11-30']);
});

// ---------- relationships (CASCADE) ----------

test('deleting a subscription deletes its payments', () => {
  const sub = models.createSubscription(alice.id, netflix);
  models.recordPayment(alice.id, sub.id, { paid_on: '2026-12-14', new_due_date: '2027-01-31' });
  assert.equal(models.deleteSubscription(alice.id, sub.id), true);
  assert.equal(count('payments'), 0);
});

test("deleting a user deletes their subscriptions and payments, not other users'", () => {
  const sub = models.createSubscription(alice.id, netflix);
  models.recordPayment(alice.id, sub.id, { paid_on: '2026-12-14', new_due_date: '2027-01-31' });
  models.createSubscription(bob.id, netflix);
  models.getDb().prepare('DELETE FROM users WHERE id = ?').run(alice.id);
  assert.equal(count('subscriptions'), 1);
  assert.equal(count('payments'), 0);
});

// ---------- summary ----------

test('getSummary matches the contract example', () => {
  models.createSubscription(alice.id, { name: 'Netflix', category: 'Entertainment', cost: 9.99, due_date: '2026-12-31' });
  models.createSubscription(alice.id, { name: 'Spotify', category: 'Music', cost: 12.49, due_date: '2026-12-20' });
  models.createSubscription(alice.id, { name: 'Apple Music', category: 'Music', cost: 12.49, due_date: '2026-12-25' });
  assert.deepEqual(models.getSummary(alice.id), {
    monthly_total: 34.97,
    subscription_count: 3,
    by_category: [
      { category: 'Entertainment', total: 9.99 },
      { category: 'Music', total: 24.98 },
    ],
  });
  assert.deepEqual(models.getSummary(bob.id), { monthly_total: 0, subscription_count: 0, by_category: [] });
});
