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


def log_in(client):
    client.post(
        "/api/register",
        json={
            "username": "sebastian",
            "email": "sebastian@example.com",
            "password": "password",
        },
    )
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )


def add_game(source_id="future", starts_at="2099-09-10T13:00:00-04:00"):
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
                starts_at
            )
            VALUES (?, 'NFL', 1, 'SEA', 'NE', ?)
            """,
            (source_id, starts_at),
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
            "SELECT user_id, game_id, predicted_winner FROM predictions"
        ).fetchone()

    assert dict(prediction) == {
        "user_id": 1,
        "game_id": game_id,
        "predicted_winner": "SEA",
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
