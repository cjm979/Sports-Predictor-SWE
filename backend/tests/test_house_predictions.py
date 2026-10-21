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


def add_game(starts_at="2099-10-04T13:00:00-04:00"):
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
                away_odds
            )
            VALUES ('house-test', 'NFL', 4, 'SEA', 'NE', ?, -135, 115)
            """,
            (starts_at,),
        )
        database.commit()
        return cursor.lastrowid


def test_administrator_submits_house_prediction(client):
    register_and_login(client, is_admin=True)
    game_id = add_game()

    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": game_id, "predicted_winner": "sea"},
    )

    assert response.status_code == 201
    assert response.get_json() == {
        "house_prediction": {
            "id": 1,
            "game_id": game_id,
            "predicted_winner": "SEA",
            "selected_odds": -135.0,
        }
    }

    with app.app_context():
        database = get_db()
        database.execute("UPDATE games SET home_odds = -200 WHERE id = ?", (game_id,))
        saved_pick = database.execute(
            "SELECT predicted_winner, selected_odds FROM house_predictions"
        ).fetchone()

    assert saved_pick["predicted_winner"] == "SEA"
    assert saved_pick["selected_odds"] == -135.0


def test_house_predictions_are_public(client):
    register_and_login(client, is_admin=True)
    game_id = add_game()
    client.post(
        "/api/admin/house-predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )
    client.post("/api/logout")

    response = client.get("/api/house-predictions")

    assert response.status_code == 200
    assert response.get_json() == {
        "house_predictions": [
            {
                "id": 1,
                "game_id": game_id,
                "predicted_winner": "SEA",
                "selected_odds": -135.0,
            }
        ]
    }


def test_house_predictions_returns_empty_list(client):
    response = client.get("/api/house-predictions")

    assert response.status_code == 200
    assert response.get_json() == {"house_predictions": []}


def test_house_prediction_requires_authentication(client):
    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": 1, "predicted_winner": "SEA"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_house_prediction_requires_administrator(client):
    register_and_login(client)

    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": 1, "predicted_winner": "SEA"},
    )

    assert response.status_code == 403
    assert response.get_json() == {"error": "Administrator access required"}


@pytest.mark.parametrize(
    "payload",
    [
        None,
        [],
        {},
        {"game_id": True, "predicted_winner": "SEA"},
        {"game_id": 1},
        {"game_id": 1, "predicted_winner": ""},
    ],
)
def test_house_prediction_requires_game_and_winner(client, payload):
    register_and_login(client, is_admin=True)

    response = client.post("/api/admin/house-predictions", json=payload)

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Game and predicted winner are required"
    }


def test_house_prediction_requires_existing_game(client):
    register_and_login(client, is_admin=True)

    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": 999, "predicted_winner": "SEA"},
    )

    assert response.status_code == 404
    assert response.get_json() == {"error": "Game not found"}


def test_house_prediction_requires_team_in_game(client):
    register_and_login(client, is_admin=True)
    game_id = add_game()

    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": game_id, "predicted_winner": "BUF"},
    )

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Predicted winner must be a team in the game"
    }


def test_house_prediction_rejects_started_game(client):
    register_and_login(client, is_admin=True)
    game_id = add_game(starts_at="2000-10-04T13:00:00-04:00")

    response = client.post(
        "/api/admin/house-predictions",
        json={"game_id": game_id, "predicted_winner": "SEA"},
    )

    assert response.status_code == 409
    assert response.get_json() == {"error": "Game has already started"}


def test_house_prediction_rejects_duplicate_game(client):
    register_and_login(client, is_admin=True)
    game_id = add_game()
    prediction = {"game_id": game_id, "predicted_winner": "SEA"}

    first_response = client.post("/api/admin/house-predictions", json=prediction)
    duplicate_response = client.post("/api/admin/house-predictions", json=prediction)

    assert first_response.status_code == 201
    assert duplicate_response.status_code == 409
    assert duplicate_response.get_json() == {
        "error": "House prediction already submitted for this game"
    }
