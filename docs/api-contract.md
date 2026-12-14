# API Contract: Personal Subscription Tracker

Agreed by the whole team **before** coding. Change this file (via pull request) if an endpoint changes.

## General rules

- Base URL: `http://localhost:3000/api`
- All requests and responses use JSON (`Content-Type: application/json`).
- Dates use the format `YYYY-MM-DD`. Money is a number with up to 2 decimals (e.g. `9.99`).
- Every endpoint except register and login requires the header `Authorization: Bearer <token>`.
- A user can only see and change **their own** data. If a subscription belongs to someone else, the API answers `404` (as if it does not exist).
- The **backend** calculates due dates. The frontend only displays what the API returns.

## Error format

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Cost must be greater than 0",
    "fields": { "cost": "Must be greater than 0" }
  }
}
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing or invalid input |
| 401 | `UNAUTHORIZED` | No token, bad token, wrong password |
| 404 | `NOT_FOUND` | Item does not exist or belongs to another user |
| 409 | `EMAIL_TAKEN` | Registering with an email that already exists |

## Data shapes

**User**
```json
{ "id": 1, "email": "student@example.com" }
```

**Subscription**
```json
{
  "id": 12,
  "name": "Netflix",
  "category": "Entertainment",
  "cost": 9.99,
  "due_date": "2026-12-31",
  "created_at": "2026-12-14"
}
```

**Payment**
```json
{ "id": 40, "subscription_id": 12, "amount": 9.99, "paid_on": "2026-12-14" }
```

Allowed categories (team can change this list): `Entertainment`, `Music`, `Software`, `Education`, `Health`, `Utilities`, `Other`.

## Auth

### POST `/auth/register`
Request:
```json
{ "email": "student@example.com", "password": "secret123" }
```
Response `201`: a **User**. Errors: `400`, `409`.

### POST `/auth/login`
Request:
```json
{ "email": "student@example.com", "password": "secret123" }
```
Response `200`:
```json
{ "token": "eyJhbGciOi...", "user": { "id": 1, "email": "student@example.com" } }
```
Errors: `401`.

### GET `/auth/me`
Response `200`: a **User**. Errors: `401`. (Frontend uses this to check if the user is still logged in.)

## Subscriptions

### GET `/subscriptions`
Optional query: `?category=Music&sort=due_date` (`sort` can be `due_date`, `cost` or `name`; default `due_date`).

Response `200`:
```json
[ { "id": 12, "name": "Netflix", "category": "Entertainment", "cost": 9.99, "due_date": "2026-12-31", "created_at": "2026-12-14" } ]
```
Empty list returns `[]`.

### POST `/subscriptions`
Request:
```json
{ "name": "Netflix", "category": "Entertainment", "cost": 9.99, "due_date": "2026-12-31" }
```
Validation: `name` required (max 100 chars), `category` from the allowed list, `cost` > 0, `due_date` a valid date.
Response `201`: a **Subscription**. Errors: `400`.

### GET `/subscriptions/:id`
Response `200`: a **Subscription**. Errors: `404`.

### PUT `/subscriptions/:id`
Request: same fields as POST. Response `200`: the updated **Subscription**. Errors: `400`, `404`.

### DELETE `/subscriptions/:id`
Response `204` (no body). The subscription's payments are deleted with it. Errors: `404`.

### GET `/subscriptions/upcoming?days=7`
Subscriptions due within the next `days` days (default 7), **including overdue ones**, ordered by `due_date`. Each item is a **Subscription** plus:
```json
{ "...": "...", "status": "overdue" }
```
`status` is `"overdue"` (due date before today), `"due_today"` or `"upcoming"`.

## Payments

### POST `/subscriptions/:id/payments`
Records a payment and moves the due date forward by **one month**.

Request (body can be empty; `paid_on` defaults to today):
```json
{ "paid_on": "2026-12-14" }
```
Response `201`:
```json
{
  "payment": { "id": 40, "subscription_id": 12, "amount": 9.99, "paid_on": "2026-12-14" },
  "subscription": { "id": 12, "name": "Netflix", "category": "Entertainment", "cost": 9.99, "due_date": "2027-01-31", "created_at": "2026-12-14" }
}
```
The amount is copied from the subscription's current `cost`. Errors: `404`.

### GET `/subscriptions/:id/payments`
Response `200`: list of **Payment**, newest first. Errors: `404`.

## Summary

### GET `/summary`
Response `200`:
```json
{
  "monthly_total": 34.97,
  "subscription_count": 3,
  "by_category": [
    { "category": "Entertainment", "total": 9.99 },
    { "category": "Music", "total": 24.98 }
  ]
}
```
`monthly_total` is the sum of the `cost` of all the user's subscriptions (all subscriptions are monthly).

## Due-date rule (team decision, confirm before coding)

When a payment is recorded, the new due date is the **same day next month**. If next month is shorter, use the **last day of that month**.

| Old due date | New due date |
|---|---|
| 2026-12-15 | 2027-01-15 |
| 2026-12-31 | 2027-01-31 |
| 2027-01-31 | 2027-02-28 |
| 2028-01-31 | 2028-02-29 (leap year) |
| 2027-01-30 | 2027-02-28 |

Test cases for the backend: the five rows above, plus a year change (Dec to Jan).

> Open question for the team: after Jan 31 → Feb 28, does the next one become Mar 28 or Mar 31? The simplest rule is "advance from the **current due date** by one month, clamped to the month's last day", which gives Mar 28. If the team wants Mar 31, the database must also store the original billing day. Pick one and write it here.
