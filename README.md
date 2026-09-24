# Sports Predictor

A simple sports prediction application with a Flask backend and a React frontend.

## Backend setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
flask --app backend.app run --debug
```

The backend runs at `http://127.0.0.1:5000`. Check it with `GET /api/health`.

## Tests

```bash
pytest
```
