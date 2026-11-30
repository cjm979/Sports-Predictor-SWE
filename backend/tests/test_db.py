import sqlite3

import pytest

from backend.app import app
from backend.db import get_db, init_db
from backend.games import GAME_FIELDS, import_games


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
                source_id TEXT NOT NULL DEFAULT '',
                home_score INTEGER,
                away_score INTEGER
            );
            INSERT INTO games (id, home_score, away_score)
            VALUES (1, 0, 17), (2, NULL, NULL), (3, 13, NULL);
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


@pytest.mark.parametrize("has_source", [True, False])
def test_upgrade_preserves_existing_game_edits(tmp_path, has_source):
    database_path = tmp_path / "legacy.sqlite3"
    csv_path = tmp_path / "games.csv"
    header = (
        "game_id,season,game_type,week,home_team,away_team,gameday,gametime,"
        "home_moneyline,away_moneyline,home_score,away_score\n"
    )
    if has_source:
        csv_path.write_text(
            header + "legacy,2026,REG,1,SEA,NE,2026-09-09,20:20,-166,140,13,10\n"
        )
    with sqlite3.connect(database_path) as database:
        database.executescript(
            """
            CREATE TABLE games (
                id INTEGER PRIMARY KEY,
                source_id TEXT UNIQUE,
                sport TEXT,
                week INTEGER,
                home_team TEXT,
                away_team TEXT,
                starts_at TEXT,
                home_odds REAL,
                away_odds REAL,
                home_score INTEGER,
                away_score INTEGER,
                scores_manually_set INTEGER NOT NULL DEFAULT 0
            );
            INSERT INTO games VALUES (
                1, 'legacy', 'NFL', 4, 'SEA', 'NE',
                '2026-09-09T20:20:00-04:00', -200, NULL, 13, 10, 0
            );
            """
        )

    app.config.update(TESTING=True, DATABASE=database_path, GAMES_FILE=csv_path)
    with app.app_context():
        init_db()
        database = get_db()
        protected = database.execute(
            "SELECT manually_edited_fields FROM games WHERE id = 1"
        ).fetchone()["manually_edited_fields"]
        expected = {"week", "home_odds", "away_odds"} if has_source else set(GAME_FIELDS)
        assert set(protected.split(",")) == expected
        csv_path.write_text(
            header + "legacy,2026,REG,2,SEA,NE,2026-09-10,20:20,-150,190,21,20\n"
        )
        init_db()
        import_games(database, csv_path)
        saved = database.execute("SELECT * FROM games WHERE id = 1").fetchone()

    assert (saved["week"], saved["home_odds"], saved["away_odds"]) == (4, -200, None)
    assert saved["starts_at"] == (
        "2026-09-10T20:20:00-04:00" if has_source else "2026-09-09T20:20:00-04:00"
    )
    assert (saved["home_score"], saved["away_score"]) == (21, 20)
