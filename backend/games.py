import csv
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import click
from flask import current_app
from flask.cli import with_appcontext

from backend.db import get_db


NFL_TIME_ZONE = ZoneInfo("America/New_York")
GAME_FIELDS = (
    "week",
    "home_team",
    "away_team",
    "starts_at",
    "home_odds",
    "away_odds",
)


def optional_float(value):
    return float(value) if value else None


def optional_score(value):
    return int(float(value)) if value else None


def starts_at(row):
    local_start = datetime.fromisoformat(f"{row['gameday']}T{row['gametime']}")
    return local_start.replace(tzinfo=NFL_TIME_ZONE).isoformat()


def game_details(row):
    return {
        "week": int(row["week"]),
        "home_team": row["home_team"],
        "away_team": row["away_team"],
        "starts_at": starts_at(row),
        "home_odds": optional_float(row["home_moneyline"]),
        "away_odds": optional_float(row["away_moneyline"]),
    }


def protect_existing_game_edits(database, csv_path):
    source_games = {}
    if Path(csv_path).exists():
        with Path(csv_path).open(newline="", encoding="utf-8-sig") as games_file:
            source_games = {
                row["game_id"]: game_details(row)
                for row in csv.DictReader(games_file)
                if row["season"] == "2026" and row["game_type"] == "REG"
            }

    for game in database.execute("SELECT * FROM games").fetchall():
        source = source_games.get(game["source_id"])
        edited_fields = [
            field for field in GAME_FIELDS
            if source is None or game[field] != source[field]
        ]
        database.execute(
            "UPDATE games SET manually_edited_fields = ? WHERE id = ?",
            (",".join(edited_fields), game["id"]),
        )


def import_games(database, csv_path):
    imported = 0

    with Path(csv_path).open(newline="", encoding="utf-8-sig") as games_file:
        for row in csv.DictReader(games_file):
            if row["season"] != "2026" or row["game_type"] != "REG":
                continue

            details = game_details(row)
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
                    week = CASE WHEN instr(games.manually_edited_fields, 'week') > 0
                        THEN games.week ELSE excluded.week END,
                    home_team = CASE WHEN instr(games.manually_edited_fields, 'home_team') > 0
                        THEN games.home_team ELSE excluded.home_team END,
                    away_team = CASE WHEN instr(games.manually_edited_fields, 'away_team') > 0
                        THEN games.away_team ELSE excluded.away_team END,
                    starts_at = CASE WHEN instr(games.manually_edited_fields, 'starts_at') > 0
                        THEN games.starts_at ELSE excluded.starts_at END,
                    home_odds = CASE WHEN instr(games.manually_edited_fields, 'home_odds') > 0
                        THEN games.home_odds ELSE excluded.home_odds END,
                    away_odds = CASE WHEN instr(games.manually_edited_fields, 'away_odds') > 0
                        THEN games.away_odds ELSE excluded.away_odds END,
                    home_score = CASE WHEN games.scores_manually_set = 1
                        THEN games.home_score ELSE excluded.home_score END,
                    away_score = CASE WHEN games.scores_manually_set = 1
                        THEN games.away_score ELSE excluded.away_score END
                """,
                (
                    row["game_id"],
                    "NFL",
                    details["week"],
                    details["home_team"],
                    details["away_team"],
                    details["starts_at"],
                    details["home_odds"],
                    details["away_odds"],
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
