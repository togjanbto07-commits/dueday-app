# Dueday

**Never miss a renewal.**  
Dueday is a subscription tracking web application that helps you monitor upcoming renewals, record payments, and see your monthly spending at a glance.

🌐 **Live Demo:** [https://dueday-app.onrender.com](https://dueday-app.onrender.com)

---

## Features

- **User Authentication:** Secure registration and login using JWT-based authentication.
- **Dashboard Overview:** View total monthly spending, active subscription count, upcoming renewals (within 7 days), overdue alerts, and spending breakdown by category.
- **Subscription Management:** Create, edit, filter, sort, and delete subscriptions with cost, category, and due date tracking.
- **Payment Recording & History:** Record payments with a single click and inspect complete payment histories per subscription.

---

## Tech Stack

- **Backend:** Python 3.12, FastAPI, SQLAlchemy, Alembic, PostgreSQL (`psycopg` v3), JWT
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+)
- **Deployment:** Render (Web Service + Managed PostgreSQL)

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── routers/        # API route handlers (auth, subscriptions, summary)
│   │   ├── services/       # Business logic
│   │   ├── auth.py         # JWT & password hashing utilities
│   │   ├── database.py     # Database engine & session setup
│   │   ├── main.py         # FastAPI app & static frontend mounting
│   │   ├── models.py       # SQLAlchemy ORM models
│   │   └── schemas.py      # Pydantic request/response schemas
│   ├── migrations/         # Alembic database migrations
│   └── requirements.txt    # Python dependencies
├── frontend/
│   ├── css/                # Stylesheets
│   ├── js/
│   │   ├── api.js          # Fetch wrapper & API base configuration
│   │   ├── auth.js         # UI logic for auth, dashboard, subscriptions & history
│   │   └── ui.js           # DOM helpers & formatters
│   ├── dashboard.html
│   ├── history.html
│   ├── login.html
│   └── subscriptions.html
└── README.md
```

---

## Local Development Setup

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd <repository-folder>
```

### 2. Set up the backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file inside `backend/` (do not commit it):

```env
DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/dueday
JWT_SECRET=your-secret-key
```

### 4. Run database migrations and start the server

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 3000
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Deployment (Render)

1. Create a **PostgreSQL** instance on Render and copy its *Internal Database URL*.
2. Create a **Web Service** connected to this repository (`main` branch, empty Root Directory):
   - **Build Command:** `pip install -r backend/requirements.txt`
   - **Start Command:** `cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Add the required environment variables:
   - `DATABASE_URL` (using the `postgresql+psycopg://` scheme)
   - `JWT_SECRET`
   - `PYTHON_VERSION` (`3.12.8`)
