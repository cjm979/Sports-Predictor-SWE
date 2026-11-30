import sqlite3

from backend.app import app
from backend.db import get_db, init_db


def test_init_db_updates_existing_database(tmp_path):
    database_path = tmp_path / "existing.sqlite3"

    with sqlite3.connect(database_path) as database:
        database.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                email TEXT NOT NULL,
                password_hash TEXT NOT NULL
            )
            """
        )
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
        user_columns = {
            column["name"]
            for column in get_db().execute("PRAGMA table_info(users)").fetchall()
        }
        prediction_columns = {
            column["name"]
            for column in get_db().execute(
                "PRAGMA table_info(predictions)"
            ).fetchall()
        }
        house_columns = [
            column["name"]
            for column in get_db().execute(
                "PRAGMA table_info(house_predictions)"
            ).fetchall()
        ]
        house_foreign_keys = get_db().execute(
            "PRAGMA foreign_key_list(house_predictions)"
        ).fetchall()
        house_indexes = get_db().execute(
            "PRAGMA index_list(house_predictions)"
        ).fetchall()

    assert "is_admin" in user_columns
    assert "selected_odds" in prediction_columns
    assert house_columns == [
        "id",
        "game_id",
        "predicted_winner",
        "selected_odds",
        "created_at",
    ]
    assert any(
        key["from"] == "game_id" and key["table"] == "games"
        for key in house_foreign_keys
    )
    assert any(index["unique"] for index in house_indexes)


def test_init_db_protects_legacy_scores_only_once(tmp_path):
    database_path = tmp_path / "existing-scores.sqlite3"
    with sqlite3.connect(database_path) as database:
        database.executescript(
            """
            CREATE TABLE games (
                id INTEGER PRIMARY KEY,
                home_score INTEGER,
                away_score INTEGER
            );
            INSERT INTO games VALUES (1, 0, 17), (2, NULL, NULL), (3, 13, NULL);
            """
        )

    app.config.update(TESTING=True, DATABASE=database_path)
    with app.app_context():
        init_db()
        database = get_db()
        database.execute("INSERT INTO games (id, home_score, away_score) VALUES (4, 21, 10)")
        database.commit()
        init_db()
        saved = database.execute(
            "SELECT home_score, away_score, scores_manually_set FROM games ORDER BY id"
        ).fetchall()

    assert [tuple(row) for row in saved] == [
        (0, 17, 1),
        (None, None, 0),
        (13, None, 0),
        (21, 10, 0),
    ]
