import csv

import pytest

from backend.app import app
from backend.db import get_db, init_db


FIELDNAMES = [
    "game_id",
    "season",
    "game_type",
    "week",
    "gameday",
    "gametime",
    "away_team",
    "away_score",
    "home_team",
    "home_score",
    "away_moneyline",
    "home_moneyline",
]


def game(**changes):
    values = {
        "game_id": "2026_01_NE_SEA",
        "season": "2026",
        "game_type": "REG",
        "week": "1",
        "gameday": "2026-09-09",
        "gametime": "20:20",
        "away_team": "NE",
        "away_score": "10",
        "home_team": "SEA",
        "home_score": "13",
        "away_moneyline": "140",
        "home_moneyline": "-166",
    }
    values.update(changes)
    return values


def write_games(path, rows):
    with path.open("w", newline="", encoding="utf-8") as games_file:
        writer = csv.DictWriter(games_file, fieldnames=FIELDNAMES)
        writer.writeheader()
        writer.writerows(rows)


@pytest.fixture
def games_database(tmp_path):
    database_path = tmp_path / "test.sqlite3"
    games_path = tmp_path / "games.csv"
    app.config.update(
        TESTING=True,
        DATABASE=database_path,
        GAMES_FILE=games_path,
    )

    with app.app_context():
        init_db()

    return games_path


def saved_games():
    with app.app_context():
        return [
            dict(row)
            for row in get_db().execute(
                "SELECT * FROM games ORDER BY source_id"
            ).fetchall()
        ]


def save_game(source_id, starts_at, week, home_odds, away_odds):
    with app.app_context():
        database = get_db()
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
                away_odds
            )
            VALUES (?, 'NFL', ?, 'SEA', 'NE', ?, ?, ?)
            """,
            (source_id, week, starts_at, home_odds, away_odds),
        )
        database.commit()


def test_imports_2026_regular_season_games(games_database):
    write_games(
        games_database,
        [
            game(),
            game(game_id="2025_01_NE_SEA", season="2025"),
            game(game_id="2026_19_NE_SEA", game_type="POST"),
        ],
    )

    result = app.test_cli_runner().invoke(args=["import-games"])

    assert result.exit_code == 0
    assert result.output == "Imported 1 NFL games.\n"
    assert saved_games() == [
        {
            "id": 1,
            "source_id": "2026_01_NE_SEA",
            "sport": "NFL",
            "week": 1,
            "home_team": "SEA",
            "away_team": "NE",
            "starts_at": "2026-09-09T20:20:00-04:00",
            "home_odds": -166.0,
            "away_odds": 140.0,
            "home_score": 13,
            "away_score": 10,
        }
    ]


def test_imports_missing_odds_and_scores_as_null(games_database):
    write_games(
        games_database,
        [
            game(
                away_score="",
                home_score="",
                away_moneyline="",
                home_moneyline="",
            )
        ],
    )

    result = app.test_cli_runner().invoke(args=["import-games"])

    assert result.exit_code == 0
    saved = saved_games()[0]
    assert saved["home_odds"] is None
    assert saved["away_odds"] is None
    assert saved["home_score"] is None
    assert saved["away_score"] is None


def test_reimport_updates_existing_game(games_database):
    write_games(games_database, [game(home_score="")])
    app.test_cli_runner().invoke(args=["import-games"])

    write_games(games_database, [game(home_score="21")])
    result = app.test_cli_runner().invoke(args=["import-games"])

    assert result.exit_code == 0
    assert len(saved_games()) == 1
    assert saved_games()[0]["home_score"] == 21


def test_lists_upcoming_games_in_start_time_order(games_database):
    save_game("past", "2000-09-10T13:00:00-04:00", 1, -120, 110)
    save_game("later", "2099-09-17T13:00:00-04:00", 2, -130, 120)
    save_game("earlier", "2099-09-10T13:00:00-04:00", 1, -110, 100)

    response = app.test_client().get("/api/games")

    assert response.status_code == 200
    assert response.get_json() == {
        "games": [
            {
                "id": 3,
                "sport": "NFL",
                "week": 1,
                "home_team": "SEA",
                "away_team": "NE",
                "starts_at": "2099-09-10T13:00:00-04:00",
                "home_odds": -110.0,
                "away_odds": 100.0,
            },
            {
                "id": 2,
                "sport": "NFL",
                "week": 2,
                "home_team": "SEA",
                "away_team": "NE",
                "starts_at": "2099-09-17T13:00:00-04:00",
                "home_odds": -130.0,
                "away_odds": 120.0,
            },
        ]
    }
