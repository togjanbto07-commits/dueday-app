# DueDay — Student 2 backend handoff

Latest ERD, SQLite migration, JavaScript models and database tests retained unchanged; SQLite/Node files are legacy references and are not used by FastAPI. Latest Student 3/4 frontend and Fetch integration retained; sample HTML rows removed, password validation aligned and same-origin API support added. Python backend replaces the empty JS placeholders (which are retained for reference). Student 2 owns `app/routers`, `app/services`, subscription/payment schemas in `app/schemas.py`, and `tests/test_api.py`. Models, auth, database and initial migration are provisional integration scaffolding, not a claim of other students' contribution. Coordinate before merging. API remains at port 3000 with `/api` prefix per original contract.

## Run locally (macOS, Python 3.10+, Docker Desktop)
From repository root:
```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
docker compose up -d
# Wait for database readiness, then create the separate test DB once:
docker compose exec db createdb -U dueday dueday_test
cp .env.example .env
```
Edit `.env`: replace both `CHANGE_ME` database passwords with `localdev` for this local Docker instance only; replace JWT_SECRET with output of `python -c 'import secrets; print(secrets.token_hex(32))'`.
```sh
alembic upgrade head
uvicorn app.main:app --reload --port 3000
```
Open http://localhost:3000/ for the website (no Live Server needed), or http://localhost:3000/docs for Swagger. Register, login, copy token into Authorize (without Bearer prefix), then create subscription and record payment. Run `python -m pytest -v` from backend. Tests use a dedicated PostgreSQL database ending `_test`; without TEST_DATABASE_URL the integration tests skip. See the verification note below for this archive. Do not claim they passed until running locally.

## Decisions
Dates advance from current due date, clamped to month end (Jan 31 → Feb 28 → Mar 28). Payments copy current cost; payment insertion and date update are committed together, with row locking on PostgreSQL. Repeated payment requests each record a payment (no idempotency contract). Deleting a subscription deletes its payments as specified. Summary sums monthly costs, not payment history. Money is stored as Numeric and returned as JSON numbers. Upcoming includes overdue subscriptions. Ownership uses verified JWT user ID, never client-supplied ID. Foreign records return 404. Frontend dev server CORS allows localhost/127.0.0.1:5500.

## Git handoff
Use a feature branch in the actual GitLab clone, copy the changed files, review with Student 1 and 4, run tests and commit only reviewed files. Never commit `.env`. AI assistance: backend implementation and test drafts generated with ChatGPT; team must review, run and understand code before submission.

## Verification
6 date tests passed; 8 PostgreSQL API tests skipped because no test database was available. JavaScript syntax checked with Node. Browser end-to-end and PostgreSQL integration remain to be verified locally.

## Contribution table (review with team)
| Student | Scope |
|---|---|
| 1 | Original database models, SQL migration, ERD, DB tests; review Python migration |
| 2 | FastAPI CRUD, payment workflow, ownership, API tests |
| 3 | HTML/CSS pages |
| 4 | Fetch integration, authentication UI and UI states |

Quick setup on Mac with Docker Desktop running: from repository root run `bash backend/setup_local.sh`. It installs dependencies, starts PostgreSQL, creates the test database, initializes local configuration if absent, runs migrations and tests, then starts the website at http://localhost:3000/.
