import sqlite3
from pathlib import Path

import click
from flask import current_app, g
from flask.cli import with_appcontext


def get_db():
    if "db" not in g:
        database_path = Path(current_app.config["DATABASE"])
        database_path.parent.mkdir(parents=True, exist_ok=True)

        g.db = sqlite3.connect(database_path)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")

    return g.db


def close_db(_error=None):
    database = g.pop("db", None)

    if database is not None:
        database.close()


def init_db():
    database = get_db()

    with current_app.open_resource("schema.sql") as schema:
        database.executescript(schema.read().decode("utf-8"))

    user_columns = {
        column["name"]
        for column in database.execute("PRAGMA table_info(users)").fetchall()
    }

    if "is_admin" not in user_columns:
        database.execute(
            "ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0"
        )
        database.commit()

    prediction_columns = {
        column["name"]
        for column in database.execute("PRAGMA table_info(predictions)").fetchall()
    }

    if "stake_cents" not in prediction_columns:
        database.execute("ALTER TABLE predictions ADD COLUMN stake_cents INTEGER NOT NULL DEFAULT 0")
        database.commit()

    if "selected_odds" not in prediction_columns:
        database.execute("ALTER TABLE predictions ADD COLUMN selected_odds REAL")
        database.commit()

    game_columns = {
        column["name"]
        for column in database.execute("PRAGMA table_info(games)").fetchall()
    }

    if "scores_manually_set" not in game_columns:
        with database:
            database.execute("BEGIN")
            database.execute(
                "ALTER TABLE games ADD COLUMN scores_manually_set INTEGER NOT NULL DEFAULT 0"
            )
            # Older scores have no provenance, so preserve existing complete results.
            database.execute(
                """
                UPDATE games SET scores_manually_set = 1
                WHERE home_score IS NOT NULL AND away_score IS NOT NULL
                """
            )

    if "manually_edited_fields" not in game_columns:
        from backend.games import protect_existing_game_edits

        with database:
            database.execute("BEGIN")
            database.execute(
                "ALTER TABLE games ADD COLUMN manually_edited_fields TEXT NOT NULL DEFAULT ''"
            )
            protect_existing_game_edits(database, current_app.config["GAMES_FILE"])


@click.command("init-db")
@with_appcontext
def init_db_command():
    init_db()
    click.echo("Database initialized.")


def init_app(app):
    app.teardown_appcontext(close_db)
    app.cli.add_command(init_db_command)
