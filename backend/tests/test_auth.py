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


def register_user(client):
    return client.post(
        "/api/register",
        json={
            "username": "sebastian",
            "email": "sebastian@example.com",
            "password": "password",
        },
    )


def test_logs_in_user_and_returns_current_user(client):
    register_user(client)

    login_response = client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )
    current_user_response = client.get("/api/me")

    expected_user = {
        "user": {
            "id": 1,
            "username": "sebastian",
            "email": "sebastian@example.com",
            "is_admin": False,
        }
    }
    assert login_response.status_code == 200
    assert login_response.get_json() == expected_user
    assert current_user_response.status_code == 200
    assert current_user_response.get_json() == expected_user


def test_current_user_includes_administrator_role(client):
    register_user(client)

    with app.app_context():
        database = get_db()
        database.execute("UPDATE users SET is_admin = 1 WHERE id = 1")
        database.commit()

    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )

    response = client.get("/api/me")

    assert response.status_code == 200
    assert response.get_json()["user"]["is_admin"] is True


def test_rejects_unknown_username(client):
    response = client.post(
        "/api/login",
        json={"username": "unknown", "password": "password"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Invalid username or password"}


def test_rejects_incorrect_password(client):
    register_user(client)

    response = client.post(
        "/api/login",
        json={"username": "sebastian", "password": "wrong"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Invalid username or password"}


@pytest.mark.parametrize("missing_field", ["username", "password"])
def test_requires_login_fields(client, missing_field):
    login = {"username": "sebastian", "password": "password"}
    login.pop(missing_field)

    response = client.post("/api/login", json=login)

    assert response.status_code == 400
    assert response.get_json() == {"error": "Username and password are required"}


def test_requires_authentication_for_current_user(client):
    response = client.get("/api/me")

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_updates_current_user_profile(client):
    register_user(client)
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )

    response = client.patch(
        "/api/me",
        json={"username": "seb", "email": "seb@example.com"},
    )

    expected_user = {
        "user": {
            "id": 1,
            "username": "seb",
            "email": "seb@example.com",
            "is_admin": False,
        }
    }
    assert response.status_code == 200
    assert response.get_json() == expected_user
    assert client.get("/api/me").get_json() == expected_user


@pytest.mark.parametrize("missing_field", ["username", "email"])
def test_requires_profile_fields(client, missing_field):
    register_user(client)
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )
    profile = {"username": "seb", "email": "seb@example.com"}
    profile.pop(missing_field)

    response = client.patch("/api/me", json=profile)

    assert response.status_code == 400
    assert response.get_json() == {"error": "Username and email are required"}


@pytest.mark.parametrize(
    ("username", "email"),
    [
        ("other", "unique@example.com"),
        ("unique", "other@example.com"),
    ],
)
def test_rejects_duplicate_profile_username_or_email(client, username, email):
    register_user(client)
    client.post(
        "/api/register",
        json={
            "username": "other",
            "email": "other@example.com",
            "password": "password",
        },
    )
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )

    response = client.patch(
        "/api/me",
        json={"username": username, "email": email},
    )

    assert response.status_code == 409
    assert response.get_json() == {
        "error": "Username or email already exists"
    }


def test_requires_authentication_for_profile_update(client):
    response = client.patch(
        "/api/me",
        json={"username": "seb", "email": "seb@example.com"},
    )

    assert response.status_code == 401
    assert response.get_json() == {"error": "Authentication required"}


def test_logout_clears_session(client):
    register_user(client)
    client.post(
        "/api/login",
        json={"username": "sebastian", "password": "password"},
    )

    logout_response = client.post("/api/logout")
    current_user_response = client.get("/api/me")

    assert logout_response.status_code == 200
    assert logout_response.get_json() == {"message": "Logged out"}
    assert current_user_response.status_code == 401
