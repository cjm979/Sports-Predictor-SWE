# Sports Predictor

A Flask backend and React frontend with one shared SQLite database.

Install Git, Python 3.11+, and Node.js 24.15+ (24.x, including npm).
Clone this repository and run the commands below from its root folder.

## Same-Wi-Fi setup

Choose one computer as the host. Other devices use its browser link and share
the host's database; they do not need to install or run the project.
Keep the host awake and connected to the same Wi-Fi network.

## Windows host

In PowerShell at the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
$env:SECRET_KEY = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
.\.venv\Scripts\python.exe -m flask --app backend.app init-db
.\.venv\Scripts\python.exe -m flask --app backend.app import-games
.\.venv\Scripts\python.exe -m flask --app backend.app run --host 127.0.0.1 --port 5050 --no-debugger --no-reload
```

In a second PowerShell terminal at the project root:

```powershell
cd frontend
npm ci
$env:API_TARGET = "http://127.0.0.1:5050"
npm run dev:lan
```

## Mac host

In Terminal at the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
python -m flask --app backend.app init-db
python -m flask --app backend.app import-games
python -m flask --app backend.app run --host 127.0.0.1 --port 5050 --no-debugger --no-reload
```

In a second Terminal window at the project root:

```bash
cd frontend
npm ci
export API_TARGET=http://127.0.0.1:5050
npm run dev:lan
```

## Open the app

On the host, open `http://localhost:5173`. On other devices, open the `Network`
URL printed by Vite, such as `http://192.168.1.20:5173`. Allow the frontend through
the host's firewall on the private network if another device cannot connect.
The backend stays on the host at `http://127.0.0.1:5050`; check `/api/health`
there if the app reports that it cannot connect. Keep both terminals running.

The setup stores the database in `instance/sports_predictor.sqlite3`.
On later starts, reuse the existing virtual environment and database and run the
two server commands with their environment variables. On Mac, activate `.venv`
first. Keep `SECRET_KEY` private and reuse it across backend restarts to preserve
login sessions; generating a new key signs users out. Both setup flows generate
a random session key.

## Grant administrator access

Create an account in the app first. In another terminal at the project root,
open the Flask shell using the host's virtual environment:

Windows:

```powershell
.\.venv\Scripts\python.exe -m flask --app backend.app shell
```

Mac:

```bash
.venv/bin/python -m flask --app backend.app shell
```

Replace `YOUR_USERNAME` below with the registered username, then paste this
into the shell. If you use `DATABASE_PATH`, use the same value as the backend.

```python
from backend.db import get_db
db = get_db()
result = db.execute("UPDATE users SET is_admin = 1 WHERE username = ?", ("YOUR_USERNAME",))
db.commit()
print(f"Updated {result.rowcount} account(s).")
exit()
```

The output should say `Updated 1 account(s).` If it says `0`, check the username.
Refresh the browser after promotion to see the Admin page. Only someone with
access to the host should run this command; registration creates regular users.

## To refresh the NFL schedule, results, and available odds:

After updating an existing installation, run the database upgrade before
downloading a new CSV or importing games. The upgrade protects existing
complete scores and game fields that differ from the local CSV. Games absent from
that CSV have all editable fields protected. Later imports preserve admin-edited
fields and results while refreshing the other fields. Run these commands from
the project root, with the virtual environment active on Mac.

Mac:

```bash
python -m flask --app backend.app init-db
curl -L https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv \
  -o nfl/games/games.csv
python -m flask --app backend.app import-games
```

Windows:

```powershell
.\.venv\Scripts\python.exe -m flask --app backend.app init-db
curl.exe -L https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv -o nfl/games/games.csv
.\.venv\Scripts\python.exe -m flask --app backend.app import-games
```

## Tests

Windows, from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests
cd frontend
npm test
npm run build
```

Mac, from the project root:

```bash
.venv/bin/python -m pytest backend/tests
cd frontend
npm test
npm run build
```

Frontend tests use Vitest and React Testing Library. They mock the API, so the
backend does not need to be running. Test files sit next to the components
(`src/*.test.jsx`).
