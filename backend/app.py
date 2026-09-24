import os
import sqlite3
from pathlib import Path

from flask import Flask, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from backend.db import get_db, init_app
from backend.games import init_app as init_games


app = Flask(__name__)
app.config["DATABASE"] = Path(app.instance_path) / "sports_predictor.sqlite3"
app.config["GAMES_FILE"] = (
    Path(__file__).resolve().parent.parent / "nfl" / "games" / "games.csv"
)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev")
init_app(app)
init_games(app)


def public_user(user):
    return {"id": user["id"], "username": user["username"], "email": user["email"]}


@app.get("/api/health")
def health():
    return jsonify(status="ok")


@app.get("/api/games")
def upcoming_games():
    games = get_db().execute(
        """
        SELECT
            id,
            sport,
            week,
            home_team,
            away_team,
            starts_at,
            home_odds,
            away_odds
        FROM games
        WHERE datetime(starts_at) >= datetime('now')
        ORDER BY datetime(starts_at), id
        """
    ).fetchall()

    return jsonify(games=[dict(game) for game in games])


@app.post("/api/register")
def register():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    username = data.get("username")
    email = data.get("email")
    password = data.get("password")

    if not all(
        isinstance(value, str) and value.strip()
        for value in (username, email, password)
    ):
        return jsonify(error="Username, email, and password are required"), 400

    username = username.strip()
    email = email.strip()

    database = get_db()

    try:
        cursor = database.execute(
            "INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)",
            (
                username,
                email,
                generate_password_hash(password, method="pbkdf2:sha256"),
            ),
        )
        database.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="Username or email already exists"), 409

    return (
        jsonify(
            user={"id": cursor.lastrowid, "username": username, "email": email}
        ),
        201,
    )


@app.post("/api/login")
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    username = data.get("username")
    password = data.get("password")

    if not all(
        isinstance(value, str) and value.strip() for value in (username, password)
    ):
        return jsonify(error="Username and password are required"), 400

    user = get_db().execute(
        "SELECT * FROM users WHERE username = ?", (username.strip(),)
    ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Invalid username or password"), 401

    session.clear()
    session["user_id"] = user["id"]

    return jsonify(user=public_user(user))


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out")


@app.get("/api/me")
def current_user():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    user = get_db().execute(
        "SELECT * FROM users WHERE id = ?", (user_id,)
    ).fetchone()

    if user is None:
        session.clear()
        return jsonify(error="Authentication required"), 401

    return jsonify(user=public_user(user))


if __name__ == "__main__":
    app.run(debug=True)
