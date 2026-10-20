# Sports Predictor

A simple sports prediction application with a Flask backend and a React frontend.

## Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
flask --app backend.app init-db
flask --app backend.app import-games
flask --app backend.app run --debug
```

The backend runs at `http://127.0.0.1:5000`. Check it with `GET /api/health`.

To refresh the NFL schedule, results, and available odds:

```bash
curl -L https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv \
  -o nfl/games/games.csv
flask --app backend.app import-games
```

## Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://127.0.0.1:5173` and proxies API requests to Flask.

## Tests

```bash
python -m pytest backend/tests
```
