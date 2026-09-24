import pytest
from werkzeug.security import check_password_hash

from backend.app import app
from backend.db import get_db, init_db


@pytest.fixture
def client(tmp_path):
    app.config.update(TESTING=True, DATABASE=tmp_path / "test.sqlite3")

    with app.app_context():
        init_db()

    with app.test_client() as test_client:
        yield test_client


def test_registers_user(client):
    response = client.post(
        "/api/register",
        json={
            "username": "sebastian",
            "email": "sebastian@example.com",
            "password": "password",
        },
    )

    assert response.status_code == 201
    assert response.get_json() == {
        "user": {
            "id": 1,
            "username": "sebastian",
            "email": "sebastian@example.com",
        }
    }

    with app.app_context():
        user = get_db().execute("SELECT * FROM users WHERE id = 1").fetchone()

    assert user["password_hash"] != "password"
    assert check_password_hash(user["password_hash"], "password")


@pytest.mark.parametrize("missing_field", ["username", "email", "password"])
def test_requires_all_fields(client, missing_field):
    registration = {
        "username": "sebastian",
        "email": "sebastian@example.com",
        "password": "password",
    }
    registration.pop(missing_field)

    response = client.post("/api/register", json=registration)

    assert response.status_code == 400
    assert response.get_json() == {
        "error": "Username, email, and password are required"
    }


def test_rejects_duplicate_username_or_email(client):
    registration = {
        "username": "sebastian",
        "email": "sebastian@example.com",
        "password": "password",
    }
    client.post("/api/register", json=registration)

    duplicate_username = client.post(
        "/api/register",
        json={**registration, "email": "other@example.com"},
    )
    duplicate_email = client.post(
        "/api/register",
        json={**registration, "username": "other"},
    )

    assert duplicate_username.status_code == 409
    assert duplicate_email.status_code == 409
