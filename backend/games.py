import csv
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import click
from flask import current_app
from flask.cli import with_appcontext

from backend.db import get_db


NFL_TIME_ZONE = ZoneInfo("America/New_York")


def optional_float(value):
    return float(value) if value else None


def optional_score(value):
    return int(float(value)) if value else None


def starts_at(row):
    local_start = datetime.fromisoformat(f"{row['gameday']}T{row['gametime']}")
    return local_start.replace(tzinfo=NFL_TIME_ZONE).isoformat()


def import_games(database, csv_path):
    imported = 0

    with Path(csv_path).open(newline="", encoding="utf-8-sig") as games_file:
        for row in csv.DictReader(games_file):
            if row["season"] != "2026" or row["game_type"] != "REG":
                continue

            database.execute(
                """
                INSERT INTO games (
                    source_id,
                    sport,
                    week,
                    home_team,
                    away_team,
                    starts_at,
                    home_odds,
                    away_odds,
                    home_score,
                    away_score
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(source_id) DO UPDATE SET
                    sport = excluded.sport,
                    week = excluded.week,
                    home_team = excluded.home_team,
                    away_team = excluded.away_team,
                    starts_at = excluded.starts_at,
                    home_odds = excluded.home_odds,
                    away_odds = excluded.away_odds,
                    home_score = CASE WHEN games.scores_manually_set = 1
                        THEN games.home_score ELSE excluded.home_score END,
                    away_score = CASE WHEN games.scores_manually_set = 1
                        THEN games.away_score ELSE excluded.away_score END
                """,
                (
                    row["game_id"],
                    "NFL",
                    int(row["week"]),
                    row["home_team"],
                    row["away_team"],
                    starts_at(row),
                    optional_float(row["home_moneyline"]),
                    optional_float(row["away_moneyline"]),
                    optional_score(row["home_score"]),
                    optional_score(row["away_score"]),
                ),
            )
            imported += 1

    database.commit()
    return imported


@click.command("import-games")
@with_appcontext
def import_games_command():
    imported = import_games(get_db(), current_app.config["GAMES_FILE"])
    click.echo(f"Imported {imported} NFL games.")


def init_app(app):
    app.cli.add_command(import_games_command)
