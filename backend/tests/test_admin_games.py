import pytest

from backend.app import app
from backend.db import get_db, init_db


@pytest.fixture
def client(tmp_path):
    app.config.update(
        TESTING=True,
        DATABASE=tmp_path / "test.sqlite3",
        SECRET_KEY="test",
    )

    with app.app_context():
        init_db()

    with app.test_client() as test_client:
        yield test_client


def register_and_login(client, is_admin=False):
    client.post(
        "/api/register",
        json={
            "username": "sebastian",
            "email": "sebastian@example.com",
            "password": "password",
        },
    )

    if is_admin:
        with app.app_context():
            database = get_db()
            database.execute("UPDATE users SET is_admin = 1 WHERE id = 1")
            database.commit()

    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )


def valid_game():
    return {
        "week": 4,
        "home_team": "SEA",
        "away_team": "NE",
        "starts_at": "2026-10-04T13:00:00-04:00",
        "home_odds": -135,
        "away_odds": 115,
    }


def test_administrator_lists_all_games_newest_first(client):
    register_and_login(client, is_admin=True)
    older_game = valid_game()
    newer_game = {
        **valid_game(),
        "week": 5,
        "home_team": "GB",
        "away_team": "SF",
        "starts_at": "2026-10-11T16:25:00-04:00",
    }
    client.post("/api/admin/games", json=older_game)
    client.post("/api/admin/games", json=newer_game)

    with app.app_context():
        database = get_db()
        database.execute(
            "UPDATE games SET home_score = 24, away_score = 17 WHERE id = 1"
        )
        database.commit()

    response = client.get("/api/admin/games")

    assert response.status_code == 200
    assert response.get_json() == {
        "games": [
            {
                "id": 2,
                "sport": "NFL",
                "week": 5,
                "home_team": "GB",
                "away_team": "SF",
                "starts_at": "2026-10-11T16:25:00-04:00",
                "home_odds": -135.0,
                "away_odds": 115.0,
                "home_score": None,
                "away_score": None,
            },
            {
                "id": 1,
                "sport": "NFL",
                "week": 4,
                "home_team": "SEA",
                "away_team": "NE",
                "starts_at": "2026-10-04T13:00:00-04:00",
                "home_odds": -135.0,
                "away_odds": 115.0,
                "home_score": 24,
                "away_score": 17,
            },
        ]
    }


def test_admin_game_list_returns_empty_list(client):
    register_and_login(client, is_admin=True)

    response = client.get("/api/admin/games")

    assert response.status_code == 200
    assert response.get_json() == {"games": []}


def test_admin_game_list_requires_authentication(client):
    response = client.get("/api/admin/games")

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_admin_game_list_requires_administrator(client):
    register_and_login(client)

    response = client.get("/api/admin/games")

    assert response.status_code == 403
    assert response.get_json() == {"error": "Administrator access required"}


def test_administrator_creates_game(client):
    register_and_login(client, is_admin=True)

    response = client.post("/api/admin/games", json=valid_game())

    assert response.status_code == 201
    assert response.get_json() == {
        "game": {
            "id": 1,
            "sport": "NFL",
            "week": 4,
            "home_team": "SEA",
            "away_team": "NE",
            "starts_at": "2026-10-04T13:00:00-04:00",
            "home_odds": -135.0,
            "away_odds": 115.0,
            "home_score": None,
            "away_score": None,
        }
    }

    with app.app_context():
        saved_game = get_db().execute(
            "SELECT source_id, sport FROM games WHERE id = 1"
        ).fetchone()

    assert saved_game["source_id"].startswith("manual-")
    assert saved_game["sport"] == "NFL"


def test_administrator_creates_game_without_odds(client):
    register_and_login(client, is_admin=True)
    game = valid_game()
    game.pop("home_odds")
    game.pop("away_odds")

    response = client.post("/api/admin/games", json=game)

    assert response.status_code == 201
    assert response.get_json()["game"]["home_odds"] is None
    assert response.get_json()["game"]["away_odds"] is None


def test_administrator_updates_game_information_and_odds(client):
    register_and_login(client, is_admin=True)
    client.post("/api/admin/games", json=valid_game())

    response = client.patch(
        "/api/admin/games/1",
        json={
            "week": 5,
            "home_team": "gb",
            "away_team": "sf",
            "starts_at": "2026-10-11T16:25:00-04:00",
            "home_odds": -120,
            "away_odds": None,
        },
    )

    assert response.status_code == 200
    assert response.get_json() == {
        "game": {
            "id": 1,
            "sport": "NFL",
            "week": 5,
            "home_team": "GB",
            "away_team": "SF",
            "starts_at": "2026-10-11T16:25:00-04:00",
            "home_odds": -120.0,
            "away_odds": None,
            "home_score": None,
            "away_score": None,
        }
    }


def test_game_update_preserves_saved_prediction_odds(client):
    register_and_login(client, is_admin=True)
    game = {**valid_game(), "starts_at": "2099-10-04T13:00:00-04:00"}
    client.post("/api/admin/games", json=game)
    client.post(
        "/api/predictions",
        json={"game_id": 1, "predicted_winner": "SEA"},
    )

    response = client.patch("/api/admin/games/1", json={"home_odds": -200})

    assert response.status_code == 200
    assert response.get_json()["game"]["home_odds"] == -200.0

    with app.app_context():
        selected_odds = get_db().execute(
            "SELECT selected_odds FROM predictions WHERE id = 1"
        ).fetchone()["selected_odds"]

    assert selected_odds == -135.0


@pytest.mark.parametrize(
    ("prediction_path", "payload"),
    [
        ("/api/predictions", {"game_id": 1, "predicted_winner": "SEA"}),
        (
            "/api/admin/house-predictions",
            {"game_id": 1, "predicted_winner": "SEA"},
        ),
    ],
)
def test_game_update_rejects_team_changes_after_picks(
    client,
    prediction_path,
    payload,
):
    register_and_login(client, is_admin=True)
    game = {**valid_game(), "starts_at": "2099-10-04T13:00:00-04:00"}
    client.post("/api/admin/games", json=game)
    client.post(prediction_path, json=payload)

    response = client.patch("/api/admin/games/1", json={"away_team": "BUF"})

    assert response.status_code == 409
    assert response.get_json() == {
        "error": "Teams cannot be changed after picks exist"
    }


def test_game_update_requires_authentication(client):
    response = client.patch("/api/admin/games/1", json={"week": 5})

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_game_update_requires_administrator(client):
    register_and_login(client)

    response = client.patch("/api/admin/games/1", json={"week": 5})

    assert response.status_code == 403
    assert response.get_json() == {"error": "Administrator access required"}


def test_game_update_returns_not_found(client):
    register_and_login(client, is_admin=True)

    response = client.patch("/api/admin/games/999", json={"week": 5})

    assert response.status_code == 404
    assert response.get_json() == {"error": "Game not found"}


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({}, "Only game information and odds can be updated"),
        ({"home_score": 24}, "Only game information and odds can be updated"),
        ({"week": 0}, "Week must be a positive integer"),
        ({"home_team": ""}, "Teams and start time are required"),
        ({"away_team": "sea"}, "Home and away teams must be different"),
        ({"starts_at": "not-a-date"}, "Start time must be a valid ISO date and time"),
        ({"starts_at": "2026-10-04T13:00:00"}, "Start time must include a timezone"),
        ({"home_odds": "-110"}, "Odds must be numbers or null"),
        ({"away_odds": 0}, "Odds cannot be zero"),
    ],
)
def test_game_update_validates_changes(client, changes, message):
    register_and_login(client, is_admin=True)
    client.post("/api/admin/games", json=valid_game())

    response = client.patch("/api/admin/games/1", json=changes)

    assert response.status_code == 400
    assert response.get_json() == {"error": message}


def test_administrator_records_and_modifies_game_result(client):
    register_and_login(client, is_admin=True)
    game = {**valid_game(), "starts_at": "2000-10-04T13:00:00-04:00"}
    client.post("/api/admin/games", json=game)

    recorded = client.patch(
        "/api/admin/games/1/result",
        json={"home_score": 24, "away_score": 17},
    )
    modified = client.patch(
        "/api/admin/games/1/result",
        json={"home_score": 27, "away_score": 24},
    )

    assert recorded.status_code == 200
    assert recorded.get_json()["game"]["home_score"] == 24
    assert recorded.get_json()["game"]["away_score"] == 17
    assert modified.status_code == 200
    assert modified.get_json()["game"]["home_score"] == 27
    assert modified.get_json()["game"]["away_score"] == 24


def test_game_result_requires_authentication(client):
    response = client.patch(
        "/api/admin/games/1/result",
        json={"home_score": 24, "away_score": 17},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_game_result_requires_administrator(client):
    register_and_login(client)

    response = client.patch(
        "/api/admin/games/1/result",
        json={"home_score": 24, "away_score": 17},
    )

    assert response.status_code == 403
    assert response.get_json() == {"error": "Administrator access required"}


def test_game_result_returns_not_found(client):
    register_and_login(client, is_admin=True)

    response = client.patch(
        "/api/admin/games/999/result",
        json={"home_score": 24, "away_score": 17},
    )

    assert response.status_code == 404
    assert response.get_json() == {"error": "Game not found"}


def test_admin_can_record_and_edit_result_before_kickoff(client):
    register_and_login(client, is_admin=True)
    game = {**valid_game(), "starts_at": "2099-10-04T13:00:00-04:00"}
    client.post("/api/admin/games", json=game)

    for home, away in [(24, 17), (20, 27)]:
        response = client.patch(
            "/api/admin/games/1/result",
            json={"home_score": home, "away_score": away},
        )
        assert response.status_code == 200
        result = response.get_json()["game"]
        assert (result["home_score"], result["away_score"]) == (home, away)


@pytest.mark.parametrize(
    "scores",
    [
        {},
        {"home_score": 24},
        {"away_score": 17},
        {"home_score": 24, "away_score": 17, "week": 4},
    ],
)
def test_game_result_requires_both_scores(client, scores):
    register_and_login(client, is_admin=True)

    response = client.patch("/api/admin/games/1/result", json=scores)

    assert response.status_code == 400
    assert response.get_json() == {"error": "Home and away scores are required"}


@pytest.mark.parametrize("score", [None, -1, 1.5, "24", True])
def test_game_result_requires_nonnegative_integer_scores(client, score):
    register_and_login(client, is_admin=True)

    response = client.patch(
        "/api/admin/games/1/result",
        json={"home_score": score, "away_score": 17},
    )

    assert response.status_code == 400
    assert response.get_json() == {"error": "Scores must be nonnegative integers"}


def test_game_creation_requires_authentication(client):
    response = client.post("/api/admin/games", json=valid_game())

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_game_creation_requires_administrator(client):
    register_and_login(client)

    response = client.post("/api/admin/games", json=valid_game())

    assert response.status_code == 403
    assert response.get_json() == {"error": "Administrator access required"}


@pytest.mark.parametrize("week", [None, 0, -1, 1.5, True])
def test_game_creation_requires_positive_integer_week(client, week):
    register_and_login(client, is_admin=True)

    response = client.post(
        "/api/admin/games",
        json={**valid_game(), "week": week},
    )

    assert response.status_code == 400
    assert response.get_json() == {"error": "Week must be a positive integer"}


@pytest.mark.parametrize("field", ["home_team", "away_team", "starts_at"])
def test_game_creation_requires_teams_and_start_time(client, field):
    register_and_login(client, is_admin=True)
    game = valid_game()
    game.pop(field)

    response = client.post("/api/admin/games", json=game)

    assert response.status_code == 400
    assert response.get_json() == {"error": "Teams and start time are required"}


def test_game_creation_requires_different_teams(client):
    register_and_login(client, is_admin=True)

    response = client.post(
        "/api/admin/games",
        json={**valid_game(), "away_team": "sea"},
    )

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Home and away teams must be different"
    }


@pytest.mark.parametrize(
    ("starts_at", "message"),
    [
        ("not-a-date", "Start time must be a valid ISO date and time"),
        ("2026-10-04T13:00:00", "Start time must include a timezone"),
    ],
)
def test_game_creation_requires_valid_start_time(client, starts_at, message):
    register_and_login(client, is_admin=True)

    response = client.post(
        "/api/admin/games",
        json={**valid_game(), "starts_at": starts_at},
    )

    assert response.status_code == 400
    assert response.get_json() == {"error": message}


@pytest.mark.parametrize("field", ["home_odds", "away_odds"])
@pytest.mark.parametrize("odds", ["-110", True, 0])
def test_game_creation_requires_valid_odds(client, field, odds):
    register_and_login(client, is_admin=True)

    response = client.post(
        "/api/admin/games",
        json={**valid_game(), field: odds},
    )

    assert response.status_code == 400
