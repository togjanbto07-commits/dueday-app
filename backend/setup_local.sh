#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
docker compose up -d
for i in {1..60}; do
  if docker compose exec -T db pg_isready -U dueday -d dueday >/dev/null 2>&1; then break; fi
  sleep 1
done
docker compose exec -T db pg_isready -U dueday -d dueday
if ! docker compose exec -T db psql -U dueday -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='dueday_test'" | grep -qx 1; then
  docker compose exec -T db createdb -U dueday dueday_test
fi
if [ ! -f .env ]; then
  python - <<'PY'
from pathlib import Path
import secrets
s=Path('.env.example').read_text().replace('CHANGE_ME_TO_A_RANDOM_SECRET',secrets.token_hex(32)).replace('CHANGE_ME','localdev')
Path('.env').write_text(s)
PY
fi
alembic upgrade head
python -m pytest -v
exec uvicorn app.main:app --port 3000
