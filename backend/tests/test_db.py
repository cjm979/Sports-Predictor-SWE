import sqlite3

from backend.app import app
from backend.db import get_db, init_db


def test_init_db_adds_selected_odds_to_existing_predictions(tmp_path):
    database_path = tmp_path / "existing.sqlite3"

    with sqlite3.connect(database_path) as database:
        database.execute(
            """
            CREATE TABLE predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                game_id INTEGER NOT NULL,
                predicted_winner TEXT NOT NULL
            )
            """
        )

    app.config.update(TESTING=True, DATABASE=database_path)

    with app.app_context():
        init_db()
        columns = {
            column["name"]
            for column in get_db().execute(
                "PRAGMA table_info(predictions)"
            ).fetchall()
        }

    assert "selected_odds" in columns
