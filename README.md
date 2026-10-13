# Sports Predictor

A simple sports prediction application with a Flask backend and a React frontend.

## Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m pip install tzdata
flask --app backend.app init-db
flask --app backend.app import-games
flask --app backend.app run --debug
```

The backend runs at `http://127.0.0.1:5000`. Check it with `GET /api/health`.

## Shared Backend
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
export DATABASE_PATH=~/instance/sports_predictor.sqlite3
flask --app backend.app init-db
flask --app backend.app import-games
python -m flask --app backend.app run --host=0.0.0.0 --port=5000
```

## Frontend

In a second terminal:

```bash
cd frontend
export API_TARGET=http://127.0.0.1:5000
npm install
npm run dev -- --host 0.0.0.0 --port 5173 --strictPort
```

If running on a shared backend, replace the API_TARGET IP with the backend IP. The frontend runs at `http://127.0.0.1:5173` and proxies API requests to Flask.

## Tests

```bash
python -m pytest backend/tests
```
