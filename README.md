# Sports Predictor

A Flask backend and React frontend with one shared SQLite database.

## Same-Wi-Fi setup

Choose ONE computer as the host. Phones and
other computers only need a browser; they must 
not run separate backends or frontends or
copy the database. Keep the host awake and connected to the same LAN.

## Windows host
In a PowerShell terminal at the project root:

```
python -m flask --app backend.app run --host 127.0.0.1 --port 5050 --no-debugger --no-reload
```

In a second PowerShell terminal at the project root:

```
cd frontend
$env:API_TARGET = "http://127.0.0.1:5050"
npm run dev:lan
```

Use the generated network link to join on other devices on the same WiFi network

## Mac host

Run both servers in the same Linux environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
flask --app backend.app init-db
flask --app backend.app import-games
flask --app backend.app run --host 127.0.0.1 --port 5000 --no-debugger --no-reload
```

Second terminal:
The backend runs at `http://127.0.0.1:5000`. Check it with `GET /api/health`.


## Frontend

In a second terminal:

```bash
cd frontend
npm ci
export API_TARGET=http://127.0.0.1:5000
npm run dev:lan
```

Use the generated network link to join on other devices on the same WiFi network

## To refresh the NFL schedule, results, and available odds:

After updating an existing installation, run `flask --app backend.app init-db`
before downloading a new CSV or importing games. The upgrade protects existing
complete scores and game fields that differ from the local CSV. Games absent from
that CSV have all editable fields protected. Later imports preserve admin-edited
fields and results while refreshing the other fields.

```bash
curl -L https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv \
  -o nfl/games/games.csv
flask --app backend.app import-games
```

## Tests

## Windows
```shell
.\.venv\Scripts\python.exe -m pytest backend/tests
cd frontend
npm test
npm run build
```

## Mac
```bash
python -m pytest backend/tests
cd frontend
npm test
npm run build
```

Frontend tests use Vitest and React Testing Library. They mock the API, so the
backend does not need to be running. Test files sit next to the components
(`src/*.test.jsx`).
