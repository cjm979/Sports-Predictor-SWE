from datetime import datetime, timedelta, timezone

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


def log_in(
    client,
    username="sebastian",
    email="sebastian@example.com",
):
    client.post(
        "/api/register",
        json={
            "username": username,
            "email": email,
            "password": "password",
        },
    )
    client.post(
        "/api/login",
        json={"username": username, "password": "password"},
    )


def add_game(
    source_id="future",
    starts_at="2099-09-10T13:00:00-04:00",
    week=1,
    home_odds=-110,
    away_odds=100,
    home_score=None,
    away_score=None,
):
    with app.app_context():
        database = get_db()
        cursor = database.execute(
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
            VALUES (?, 'NFL', ?, 'SEA', 'NE', ?, ?, ?, ?, ?)
            """,
            (
                source_id,
                week,
                starts_at,
                home_odds,
                away_odds,
                home_score,
                away_score,
            ),
        )
        database.commit()
        return cursor.lastrowid


def test_submits_prediction(client):
    log_in(client)
    game_id = add_game()

    response = client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "sea"},
    )

    assert response.status_code == 201
    assert response.get_json() == {
        "prediction": {
            "id": 1,
            "game_id": game_id,
            "predicted_winner": "SEA",
        }
    }

    with app.app_context():
        prediction = get_db().execute(
            """
            SELECT user_id, game_id, predicted_winner, selected_odds
            FROM predictions
            """
        ).fetchone()

    assert dict(prediction) == {
        "user_id": 1,
        "game_id": game_id,
        "predicted_winner": "SEA",
        "selected_odds": -110.0,
    }


def test_requires_authentication(client):
    game_id = add_game()

    response = client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_requires_game_and_predicted_winner(client):
    log_in(client)

    response = client.post("/api/predictions", json={})

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Game and predicted winner are required"
    }


def test_rejects_unknown_game_and_invalid_team(client):
    log_in(client)

    unknown_game = client.post(
        "/api/predictions",
        json={"game_id": 999, "predicted_winner": "SEA"},
    )

    game_id = add_game()
    invalid_team = client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "BUF"},
    )

    assert unknown_game.status_code == 404
    assert unknown_game.get_json() == {"error": "Game not found"}
    assert invalid_team.status_code == 400
    assert invalid_team.get_json() == {
        "error": "Predicted winner must be a team in the game"
    }


def test_rejects_prediction_after_game_starts(client):
    log_in(client)
    game_id = add_game(starts_at="2000-09-10T13:00:00-04:00")

    response = client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    assert response.status_code == 409
    assert response.get_json() == {"error": "Game has already started"}


def test_prevents_duplicate_prediction(client):
    log_in(client)
    game_id = add_game()
    prediction = {"game_id": game_id, "predicted_winner": "SEA"}

    first_response = client.post("/api/predictions", json=prediction)
    duplicate_response = client.post("/api/predictions", json=prediction)

    assert first_response.status_code == 201
    assert duplicate_response.status_code == 409
    assert duplicate_response.get_json() == {
        "error": "Prediction already submitted for this game"
    }


def test_updates_prediction(client):
    log_in(client)
    game_id = add_game()
    client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    response = client.patch(
        "/api/predictions/1",
        json={"predicted_winner": "ne"},
    )

    assert response.status_code == 200
    assert response.get_json() == {
        "prediction": {
            "id": 1,
            "game_id": game_id,
            "predicted_winner": "NE",
            "selected_odds": 100.0,
        }
    }

    with app.app_context():
        saved_prediction = get_db().execute(
            """
            SELECT predicted_winner, selected_odds
            FROM predictions
            WHERE id = 1
            """
        ).fetchone()

    assert dict(saved_prediction) == {
        "predicted_winner": "NE",
        "selected_odds": 100.0,
    }


def test_update_requires_authentication(client):
    response = client.patch(
        "/api/predictions/1",
        json={"predicted_winner": "NE"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_update_requires_predicted_winner(client):
    log_in(client)

    response = client.patch("/api/predictions/1", json={})

    assert response.status_code == 400
    assert response.get_json() == {"error": "Predicted winner is required"}


def test_update_rejects_invalid_team(client):
    log_in(client)
    game_id = add_game()
    client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    response = client.patch(
        "/api/predictions/1",
        json={"predicted_winner": "BUF"},
    )

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Predicted winner must be a team in the game"
    }


def test_update_rejects_prediction_after_game_starts(client):
    log_in(client)
    game_id = add_game()
    client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    with app.app_context():
        database = get_db()
        database.execute(
            "UPDATE games SET starts_at = ? WHERE id = ?",
            ("2000-09-10T13:00:00-04:00", game_id),
        )
        database.commit()

    response = client.patch(
        "/api/predictions/1",
        json={"predicted_winner": "NE"},
    )

    assert response.status_code == 409
    assert response.get_json() == {"error": "Game has already started"}


def test_update_returns_not_found_for_another_users_prediction(client):
    log_in(client)
    game_id = add_game()
    client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )
    client.post("/api/logout")
    log_in(client, username="other", email="other@example.com")

    response = client.patch(
        "/api/predictions/1",
        json={"predicted_winner": "NE"},
    )

    assert response.status_code == 404
    assert response.get_json() == {"error": "Prediction not found"}


def test_lists_predictions_with_game_details_newest_first(client):
    log_in(client)
    first_game_id = add_game(home_score=21, away_score=17)
    second_game_id = add_game(
        source_id="future-two",
        starts_at="2099-09-17T13:00:00-04:00",
        week=2,
    )
    client.post(
        "/api/predictions",
        json={"game_id": first_game_id, "predicted_winner": "SEA"},
    )
    client.post(
        "/api/predictions",
        json={"game_id": second_game_id, "predicted_winner": "NE"},
    )

    response = client.get("/api/predictions")

    assert response.status_code == 200
    predictions = response.get_json()["predictions"]
    submitted_at = [prediction.pop("submitted_at") for prediction in predictions]
    assert all(submitted_at)
    assert predictions == [
        {
            "id": 2,
            "game_id": second_game_id,
            "predicted_winner": "NE",
            "selected_odds": 100.0,
            "stake_cents": 0,
            "outcome": "pending",
            "payout": None,
            "sport": "NFL",
            "week": 2,
            "home_team": "SEA",
            "away_team": "NE",
            "starts_at": "2099-09-17T13:00:00-04:00",
            "home_score": None,
            "away_score": None,
        },
        {
            "id": 1,
            "game_id": first_game_id,
            "predicted_winner": "SEA",
            "selected_odds": -110.0,
            "stake_cents": 0,
            "outcome": "won",
            "payout": 0,
            "sport": "NFL",
            "week": 1,
            "home_team": "SEA",
            "away_team": "NE",
            "starts_at": "2099-09-10T13:00:00-04:00",
            "home_score": 21,
            "away_score": 17,
        },
    ]


@pytest.mark.parametrize(
    (
        "home_score",
        "away_score",
        "predicted_winner",
        "home_odds",
        "away_odds",
        "outcome",
        "payout",
    ),
    [
        (21, 17, "SEA", -110, 100, "won", 90.91),
        (17, 21, "NE", -110, 150, "won", 150.0),
        (21, 17, "NE", -110, 100, "lost", -100.0),
        (21, 21, "SEA", -110, 100, "tied", 0.0),
        (None, None, "SEA", -110, 100, "pending", None),
        (21, 17, "SEA", None, 100, "won", 0.0),
    ],
)
def test_history_includes_prediction_outcome_and_payout(
    client,
    home_score,
    away_score,
    predicted_winner,
    home_odds,
    away_odds,
    outcome,
    payout,
):
    log_in(client)
    deposit = {"amount_cents": 10000, "request_id": "deposit-1"}
    for _ in range(2):
        assert client.post("/api/wallet", json=deposit).get_json()["balance_cents"] == 10000
    stake = 10000 if home_odds else 0
    game_id = add_game(home_odds=home_odds, away_odds=away_odds)
    result = client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": predicted_winner, "stake_cents": stake},
    )
    assert result.status_code == 201
    assert client.get("/api/wallet").get_json() == {
        "balance_cents": 10000 - stake, "pending_cents": stake,
    }

    with app.app_context():
        database = get_db()
        database.execute(
            "UPDATE games SET home_score = ?, away_score = ? WHERE id = ?",
            (home_score, away_score, game_id),
        )
        database.commit()
    expected = 10000 - stake if payout is None else 10000 + round(payout * 100)
    assert client.get("/api/wallet").get_json() == {
        "balance_cents": expected, "pending_cents": stake if payout is None else 0,
    }
    prediction = client.get("/api/predictions").get_json()["predictions"][0]

    assert prediction["outcome"] == outcome
    assert prediction["payout"] == payout


def test_history_requires_authentication(client):
    response = client.get("/api/predictions")

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_history_returns_only_current_users_predictions(client):
    log_in(client)
    game_id = add_game()
    client.post(
        "/api/predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )
    client.post("/api/logout")
    log_in(client, username="other", email="other@example.com")

    response = client.get("/api/predictions")

    assert response.status_code == 200
    assert response.get_json() == {"predictions": []}


def test_returns_prediction_performance_for_current_user(client):
    log_in(client)
    games = [
        (add_game(source_id="won", home_score=21, away_score=17), "SEA"),
        (add_game(source_id="lost", home_score=21, away_score=17), "NE"),
        (add_game(source_id="tied", home_score=20, away_score=20), "SEA"),
        (add_game(source_id="pending"), "SEA"),
    ]

    for game_id, predicted_winner in games:
        client.post(
            "/api/predictions",
            json={
                "game_id": game_id,
                "predicted_winner": predicted_winner,
            },
        )

    client.post("/api/logout")
    log_in(client, username="other", email="other@example.com")
    client.post(
        "/api/predictions",
        json={"game_id": games[0][0], "predicted_winner": "NE"},
    )
    client.post("/api/logout")
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )

    response = client.get("/api/predictions/performance")

    assert response.status_code == 200
    assert response.get_json() == {
        "performance": {
            "total_predictions": 4,
            "wins": 1,
            "losses": 1,
            "ties": 1,
            "pending": 1,
            "accuracy": 50.0,
        }
    }


def test_returns_empty_prediction_performance(client):
    log_in(client)

    response = client.get("/api/predictions/performance")

    assert response.status_code == 200
    assert response.get_json() == {
        "performance": {
            "total_predictions": 0,
            "wins": 0,
            "losses": 0,
            "ties": 0,
            "pending": 0,
            "accuracy": 0.0,
        }
    }


def test_performance_requires_authentication(client):
    response = client.get("/api/predictions/performance")

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_wager_requires_available_funds_and_valid_odds(client):
    assert client.get("/api/wallet").status_code == 401
    log_in(client)
    game_id = add_game(home_odds=None)
    wager = {"game_id": game_id, "predicted_winner": "NE", "stake_cents": 2500}
    assert client.post("/api/predictions", json=wager).status_code == 409
    assert client.post("/api/wallet", json={"amount_cents": -100, "request_id": "bad"}).status_code == 400
    client.post("/api/wallet", json={"amount_cents": 2500, "request_id": "funds"})
    assert client.post("/api/predictions", json={**wager, "predicted_winner": "SEA"}).status_code == 409
    assert client.post("/api/predictions", json=wager).status_code == 201
    assert client.get("/api/wallet").get_json()["balance_cents"] == 0
    client.post("/api/logout")
    log_in(client, username="other", email="other@example.com")
    assert client.get("/api/wallet").get_json()["balance_cents"] == 0


@pytest.fixture
def pending_pick(client):
    log_in(client)
    client.post("/api/wallet", json={"amount_cents": 10000, "request_id": "funds"})
    response = client.post("/api/predictions", json={
        "game_id": add_game(), "predicted_winner": "SEA", "stake_cents": 2500,
    })
    assert response.status_code == 201
    return response.get_json()["prediction"]


def test_cancellation_requires_authentication(client):
    response = client.delete("/api/predictions/1")
    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_cancels_free_pick_and_removes_it_from_history_and_performance(client):
    log_in(client)
    pick = client.post("/api/predictions", json={
        "game_id": add_game(), "predicted_winner": "NE",
    }).get_json()["prediction"]
    response = client.delete(f"/api/predictions/{pick['id']}")
    assert response.status_code == 200
    assert response.get_json() == {"message": "Prediction canceled"}
    assert client.get("/api/predictions").get_json() == {"predictions": []}
    assert client.get("/api/predictions/performance").get_json()["performance"]["total_predictions"] == 0
    assert client.get("/api/wallet").get_json() == {"balance_cents": 0, "pending_cents": 0}


def test_cancellation_releases_only_its_wager_and_allows_a_new_pick(client, pending_pick):
    second_game = add_game(source_id="second")
    assert client.post("/api/predictions", json={
        "game_id": second_game, "predicted_winner": "NE", "stake_cents": 1500,
    }).status_code == 201
    assert client.get("/api/wallet").get_json() == {"balance_cents": 6000, "pending_cents": 4000}

    response = client.delete(f"/api/predictions/{pending_pick['id']}")
    assert response.status_code == 200
    released = {"balance_cents": 8500, "pending_cents": 1500}
    assert client.get("/api/wallet").get_json() == released
    remaining = client.get("/api/predictions").get_json()["predictions"]
    assert [pick["game_id"] for pick in remaining] == [second_game]

    assert client.delete(f"/api/predictions/{pending_pick['id']}").status_code == 404
    assert client.get("/api/wallet").get_json() == released
    with app.app_context():
        assert get_db().execute("SELECT SUM(amount_cents) FROM wallet_deposits").fetchone()[0] == 10000

    replacement = client.post("/api/predictions", json={
        "game_id": pending_pick["game_id"], "predicted_winner": "NE", "stake_cents": 2500,
    })
    assert replacement.status_code == 201
    assert client.get("/api/wallet").get_json() == {"balance_cents": 6000, "pending_cents": 4000}


def test_cancellation_returns_not_found_for_unknown_pick(client, pending_pick):
    balance = client.get("/api/wallet").get_json()
    response = client.delete("/api/predictions/999")
    assert response.status_code == 404
    assert response.get_json() == {"error": "Prediction not found"}
    assert client.get("/api/wallet").get_json() == balance
    assert len(client.get("/api/predictions").get_json()["predictions"]) == 1


@pytest.mark.parametrize("is_admin", [False, True])
def test_cancellation_rejects_another_users_pick(client, pending_pick, is_admin):
    client.post("/api/logout")
    log_in(client, username="other", email="other@example.com")
    if is_admin:
        with app.app_context():
            database = get_db()
            database.execute("UPDATE users SET is_admin = 1 WHERE username = 'other'")
            database.commit()
    response = client.delete(f"/api/predictions/{pending_pick['id']}")
    assert response.status_code == 404
    assert response.get_json() == {"error": "Prediction not found"}
    assert client.get("/api/wallet").get_json() == {"balance_cents": 0, "pending_cents": 0}
    client.post("/api/login", json={"username": "sebastian", "password": "password"})
    assert client.get("/api/wallet").get_json() == {"balance_cents": 7500, "pending_cents": 2500}
    assert client.get("/api/predictions").get_json()["predictions"][0]["id"] == pending_pick["id"]


@pytest.mark.parametrize("offset, status", [(-1, 200), (0, 409), (1, 409)])
def test_cancellation_enforces_exact_kickoff(client, pending_pick, monkeypatch, offset, status):
    kickoff = datetime(2099, 9, 10, 17, tzinfo=timezone.utc)
    current = kickoff + timedelta(seconds=offset)

    class FixedDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return current.astimezone(tz) if tz else current.replace(tzinfo=None)

    monkeypatch.setattr("backend.app.datetime", FixedDatetime)
    response = client.delete(f"/api/predictions/{pending_pick['id']}")
    assert response.status_code == status
    if status == 409:
        assert response.get_json() == {"error": "Game has already started"}
        assert client.get("/api/wallet").get_json() == {"balance_cents": 7500, "pending_cents": 2500}
        assert len(client.get("/api/predictions").get_json()["predictions"]) == 1
    else:
        assert client.get("/api/wallet").get_json() == {"balance_cents": 10000, "pending_cents": 0}


@pytest.mark.parametrize("home, away", [(0, 0), (7, 0), (0, 7), (None, 0), (0, None)])
def test_cancellation_rejects_recorded_scores_even_before_kickoff(client, pending_pick, home, away):
    with app.app_context():
        database = get_db()
        database.execute("UPDATE games SET home_score = ?, away_score = ? WHERE id = ?",
                         (home, away, pending_pick["game_id"]))
        database.commit()
    balance = client.get("/api/wallet").get_json()
    response = client.delete(f"/api/predictions/{pending_pick['id']}")
    assert response.status_code == 409
    assert response.get_json() == {"error": "A score has already been recorded"}
    assert client.get("/api/wallet").get_json() == balance
    assert len(client.get("/api/predictions").get_json()["predictions"]) == 1
