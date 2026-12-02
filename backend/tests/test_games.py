import csv

import pytest

from backend.app import app
from backend.db import get_db, init_db
from backend.games import GAME_FIELDS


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


def save_completed_game(
    source_id,
    home_team,
    away_team,
    home_score,
    away_score,
    starts_at="2000-09-10T13:00:00-04:00",
):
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
                home_score,
                away_score
            )
            VALUES (?, 'NFL', 1, ?, ?, ?, ?, ?)
            """,
            (
                source_id,
                home_team,
                away_team,
                starts_at,
                home_score,
                away_score,
            ),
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
            "scores_manually_set": 0,
            "manually_edited_fields": "",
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


@pytest.mark.parametrize("source_scores", [("", ""), ("31", "28")])
def test_reimport_preserves_admin_score_corrections(games_database, source_scores):
    source_game = game(gameday="2000-09-09", home_score="", away_score="")
    write_games(games_database, [source_game])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0

    with app.app_context():
        database = get_db()
        admin = database.execute(
            """
            INSERT INTO users (username, email, password_hash, is_admin)
            VALUES ('admin', 'admin@example.com', 'unused', 1)
            """
        )
        database.commit()
        admin_id = admin.lastrowid

    client = app.test_client()
    with client.session_transaction() as session:
        session["user_id"] = admin_id

    for scores in (
        {"home_score": 24, "away_score": 17},
        {"home_score": 0, "away_score": 27},
    ):
        response = client.patch("/api/admin/games/1/result", json=scores)
        assert response.status_code == 200

    write_games(games_database, [{
        **source_game,
        "home_score": source_scores[0],
        "away_score": source_scores[1],
    }])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0

    saved = saved_games()[0]
    assert (saved["home_score"], saved["away_score"]) == (0, 27)
    result = client.get("/api/games/results").get_json()["games"][0]
    assert (result["home_score"], result["away_score"]) == (0, 27)


def test_reimport_corrects_imported_scores(games_database):
    write_games(games_database, [game()])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0

    write_games(games_database, [game(home_score="21", away_score="20")])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0

    saved = saved_games()[0]
    assert (saved["home_score"], saved["away_score"]) == (21, 20)


@pytest.mark.parametrize("changes", [
    {"week": 2}, {"home_team": "BUF"}, {"away_team": "MIA"},
    {"starts_at": "2026-10-04T13:00:00-04:00"},
    {"home_odds": -200}, {"away_odds": 180},
    {"home_odds": None}, {"away_odds": None},
])
def test_reimport_preserves_only_admin_edited_fields(games_database, changes):
    write_games(games_database, [game()])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0
    original = saved_games()[0]
    with app.app_context():
        database = get_db()
        database.execute(
            """
            INSERT INTO users (id, username, email, password_hash, is_admin)
            VALUES (1, 'admin', 'admin@example.com', 'unused', 1)
            """
        )
        database.commit()

    client = app.test_client()
    with client.session_transaction() as session:
        session["user_id"] = 1
    # The browser submits every editable field, including unchanged values.
    payload = {field: original[field] for field in GAME_FIELDS}
    response = client.patch("/api/admin/games/1", json={**payload, **changes})
    assert response.status_code == 200

    write_games(games_database, [game(
        week="3", home_team="GB", away_team="SF",
        gameday="2026-10-11", gametime="16:25",
        home_moneyline="-180", away_moneyline="160", home_score="21",
    )])
    assert app.test_cli_runner().invoke(args=["import-games"]).exit_code == 0
    saved = saved_games()[0]
    expected = {
        "week": 3, "home_team": "GB", "away_team": "SF",
        "starts_at": "2026-10-11T16:25:00-04:00",
        "home_odds": -180.0, "away_odds": 160.0,
        **changes,
    }
    assert {field: saved[field] for field in GAME_FIELDS} == expected
    assert saved["home_score"] == 21
    assert set(saved["manually_edited_fields"].split(",")) == set(changes)


def test_lists_upcoming_games_in_start_time_order(games_database):
    save_game("past", "2000-09-10T13:00:00-04:00", 1, -120, 110)
    save_game("later", "2099-09-17T13:00:00-04:00", 2, -130, 120)
    save_game("earlier", "2099-09-10T13:00:00-04:00", 1, -110, 100)

    save_completed_game("early-result", "SEA", "NE", 0, 0, "2099-09-12T13:00:00-04:00")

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


def test_lists_completed_game_results_newest_first(games_database):
    save_completed_game(
        "older",
        "SEA",
        "NE",
        24,
        17,
        "2000-09-10T13:00:00-04:00",
    )
    save_completed_game(
        "newer",
        "SF",
        "GB",
        21,
        20,
        "2000-09-17T13:00:00-04:00",
    )
    save_game("unfinished", "2000-09-24T13:00:00-04:00", 3, -110, 100)

    response = app.test_client().get("/api/games/results")

    assert response.status_code == 200
    assert response.get_json() == {
        "games": [
            {
                "id": 2,
                "sport": "NFL",
                "week": 1,
                "home_team": "SF",
                "away_team": "GB",
                "starts_at": "2000-09-17T13:00:00-04:00",
                "home_score": 21,
                "away_score": 20,
            },
            {
                "id": 1,
                "sport": "NFL",
                "week": 1,
                "home_team": "SEA",
                "away_team": "NE",
                "starts_at": "2000-09-10T13:00:00-04:00",
                "home_score": 24,
                "away_score": 17,
            },
        ]
    }


def test_returns_empty_completed_game_results(games_database):
    response = app.test_client().get("/api/games/results")

    assert response.status_code == 200
    assert response.get_json() == {"games": []}


def test_returns_team_statistics_from_completed_games(games_database):
    save_completed_game("home-win", "SEA", "NE", 24, 17)
    save_completed_game("away-loss", "SF", "SEA", 28, 21)
    save_completed_game("away-win", "GB", "SEA", 10, 14)
    save_completed_game("tie", "SEA", "LA", 20, 20)
    save_game("upcoming", "2099-09-10T13:00:00-04:00", 2, -110, 100)

    response = app.test_client().get("/api/teams/sea/stats")

    assert response.status_code == 200
    assert response.get_json() == {
        "stats": {
            "team": "SEA",
            "games_played": 4,
            "wins": 2,
            "losses": 1,
            "ties": 1,
            "points_for": 79,
            "points_against": 75,
        }
    }


def test_returns_zero_statistics_for_team_without_completed_games(games_database):
    save_game("upcoming", "2099-09-10T13:00:00-04:00", 1, -110, 100)

    response = app.test_client().get("/api/teams/NE/stats")

    assert response.status_code == 200
    assert response.get_json()["stats"] == {
        "team": "NE",
        "games_played": 0,
        "wins": 0,
        "losses": 0,
        "ties": 0,
        "points_for": 0,
        "points_against": 0,
    }


def test_returns_not_found_for_unknown_team(games_database):
    response = app.test_client().get("/api/teams/UNKNOWN/stats")

    assert response.status_code == 404
    assert response.get_json() == {"error": "Team not found"}
