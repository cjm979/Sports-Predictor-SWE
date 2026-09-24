import sqlite3
from pathlib import Path

from flask import Flask, jsonify, request
from werkzeug.security import generate_password_hash

from backend.db import get_db, init_app


app = Flask(__name__)
app.config["DATABASE"] = Path(app.instance_path) / "sports_predictor.sqlite3"
init_app(app)


@app.get("/api/health")
def health():
    return jsonify(status="ok")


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


if __name__ == "__main__":
    app.run(debug=True)
