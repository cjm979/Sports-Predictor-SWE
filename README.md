# Sports Predictor

A Flask backend and React frontend with one shared SQLite database.

## Same-Wi-Fi setup (Windows / PyCharm)

Choose ONE Windows computer as the host. Run both servers there. Phones and
other computers only need a browser; they must not run separate backends or
copy the database. Keep the host awake and connected to the same trusted LAN.

In a PowerShell terminal at the project root:

```powershell
# Only create the environment if it does not already exist:
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt

# Generate a private signing key for this server session. Keep it unchanged
# while the server runs. Reusing a securely stored key preserves sessions
# across restarts; generating a new one logs existing browsers out.
$env:SECRET_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"

.\.venv\Scripts\python.exe -m flask --app backend.app init-db
.\.venv\Scripts\python.exe -m flask --app backend.app import-games
.\.venv\Scripts\python.exe -m flask --app backend.app run --host 127.0.0.1 --port 5000 --no-debugger --no-reload
```

The existing database defaults to `instance/sports_predictor.sqlite3`.
Initialization preserves existing tables and accounts; import updates games
from the local CSV, not an online feed. To use another existing database, set
`$env:DATABASE_PATH = "C:\absolute\path\sports_predictor.sqlite3"` BEFORE all
Flask commands. Do not put this file on a shared network drive. Back it up
before migrating between host computers.

In a second PowerShell terminal at the project root:

```powershell
cd frontend
npm ci
$env:API_TARGET = "http://127.0.0.1:5000"
npm run dev:lan
```

Run `ipconfig` on the host and find the IPv4 address of the active Wi-Fi or
Ethernet adapter (not a VPN or WSL adapter). If it is `192.168.1.42`, open
`http://192.168.1.42:5173` on every device. Replace this example with your host's
actual address. Never use `localhost` or `0.0.0.0` as the address on a phone.

Only Vite port 5173 needs LAN access; it forwards `/api` to Flask on the same
host. Browser cookies stay on the frontend origin, so no CORS configuration
is needed. Each device logs in independently with the same account to see
its saved picks. Refresh or reopen My Picks to load changes from another
device; this is shared storage, not live push synchronization. Logging out
on one device leaves other devices logged in.

Allow Node.js through Windows Firewall on the **Private** network profile
when Windows asks. If necessary, an administrator can add a limited rule:

```powershell
New-NetFirewallRule -DisplayName "Sports Predictor LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -Profile Private -RemoteAddress LocalSubnet
```

Use this development setup on a trusted LAN only. It uses HTTP and development
servers; do not port-forward it to the internet. Public hosting requires HTTPS
and a production server setup.

## Connection troubleshooting

- On the host, `http://127.0.0.1:5000/api/health` must return `{"status":"ok"}`.
- On the host, `http://127.0.0.1:5173/api/health` must return the same JSON.
- On another device, open `http://HOST_IP:5173/api/health`.
- If only the third check fails, check the host IP, Private firewall rule,
  VPN, and Wi-Fi guest/client isolation. Some campus or public Wi-Fi networks
  prevent devices from reaching one another.
- If the first works but the second fails, check API_TARGET and restart Vite.
  API_TARGET may be set in the shell or `frontend/.env.local`; shell wins.
- Port 5173 is fixed. If occupied, stop the previous server instead of using
  an unnoticed alternative port.
- Accounts missing on a device usually mean it is reaching another backend
  or another database. Use the same host URL on all devices.

## Linux / Ubuntu host

Run both servers in the same Linux environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
# Optional: export DATABASE_PATH="$HOME/instance/sports_predictor.sqlite3"
flask --app backend.app init-db
flask --app backend.app import-games
flask --app backend.app run --host 127.0.0.1 --port 5000 --no-debugger --no-reload
```

Second terminal:

```bash
cd frontend
npm ci
export API_TARGET=http://127.0.0.1:5000
npm run dev:lan
```

A WSL host may need additional Windows-to-WSL networking configuration for
LAN access. Using the Windows setup above avoids that extra network boundary.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests
cd frontend
npm test
npm run build
```

The multi-device test uses separate cookie jars to verify shared account data,
prediction visibility, duplicate prevention, account isolation, and independent
logout. Tests use temporary databases.
