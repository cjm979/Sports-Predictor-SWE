import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
import math


from flask import Flask, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash


from backend.db import get_db, init_app
from backend.games import init_app as init_games
from backend.analytics import calculate_team_stats
from backend.prediction_model import calculate_prediction


app = Flask(__name__)

app.config["DATABASE"] = Path(app.instance_path) / "sports_predictor.sqlite3"

app.config["GAMES_FILE"] = (
    Path(__file__).resolve().parent.parent / "nfl" / "games" / "games.csv"
)

app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev")

init_app(app)
init_games(app)


# User dictionary for API responses
def public_user(user):
    return {
        "id": user["id"],
        "username": user["username"],
        "email": user["email"],
        "is_admin": bool(user["is_admin"]),
    }


# Determines if a pick is pending, won, or lost.
# If a score is missing it means the game is undecided, otherwise
# compare the winner with the predticion.
def prediction_outcome(prediction):
    if prediction["home_score"] is None or prediction["away_score"] is None:
        return "pending"

    if prediction["home_score"] == prediction["away_score"]:
        return "tied"

    winner = (
        prediction["home_team"]
        if prediction["home_score"] > prediction["away_score"]
        else prediction["away_team"]
    )
    return "won" if prediction["predicted_winner"] == winner else "lost"



# Calculates the hypothetical return based on odds.
# Unknown odds give None, 
# ties/losses give 0, 
# positive odds return the odds amount, 
# and negative odds use 10000/absolute odds.
def prediction_payout(outcome, odds):
    if outcome == "pending" or odds is None or odds == 0:
        return None

    if outcome != "won":
        return 0.0

    if odds > 0:
        return round(float(odds), 2)

    return round(10000 / abs(odds), 2)



# Authorization check for admin users.
# Handles edge cases, like nonexistant user, etc. 
def require_admin():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    user = get_db().execute(
        "SELECT is_admin FROM users WHERE id = ?", (user_id,)
    ).fetchone()

    if user is None:
        session.clear()
        return jsonify(error="Authentication required"), 401

    if not user["is_admin"]:
        return jsonify(error="Administrator access required"), 403

    return None

# Simple check:
# Returns JSON status to verify API responds.
@app.get("/api/health")
def health():
    return jsonify(status="ok")

# Loads games now or later in order of time.
@app.get("/api/games")
def upcoming_games():
    games = get_db().execute(
        """
        SELECT
            id,
            sport,
            week,
            home_team,
            away_team,
            starts_at,
            home_odds,
            away_odds
        FROM games
        WHERE datetime(starts_at) >= datetime('now')
        ORDER BY datetime(starts_at), id
        """
    ).fetchall()

    return jsonify(games=[dict(game) for game in games])



# Admin only endpoint for creating NFL game manually.
# Validates inputs and odds, insertes new game, and returns stored record.
@app.post("/api/admin/games")
def create_game():
    access_error = require_admin()

    if access_error is not None:
        return access_error

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    week = data.get("week")
    home_team = data.get("home_team")
    away_team = data.get("away_team")
    starts_at = data.get("starts_at")
    home_odds = data.get("home_odds")
    away_odds = data.get("away_odds")

    if not isinstance(week, int) or isinstance(week, bool) or week < 1:
        return jsonify(error="Week must be a positive integer"), 400

    if not all(
        isinstance(value, str) and value.strip()
        for value in (home_team, away_team, starts_at)
    ):
        return jsonify(error="Teams and start time are required"), 400

    home_team = home_team.strip().upper()
    away_team = away_team.strip().upper()
    starts_at = starts_at.strip()

    if home_team == away_team:
        return jsonify(error="Home and away teams must be different"), 400

    try:
        parsed_start = datetime.fromisoformat(starts_at)
    except ValueError:
        return jsonify(error="Start time must be a valid ISO date and time"), 400

    if parsed_start.utcoffset() is None:
        return jsonify(error="Start time must include a timezone"), 400

    odds = (home_odds, away_odds)
    if any(
        value is not None
        and (isinstance(value, bool) or not isinstance(value, (int, float)))
        for value in odds
    ):
        return jsonify(error="Odds must be numbers or null"), 400

    if any(value == 0 for value in odds):
        return jsonify(error="Odds cannot be zero"), 400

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
        VALUES (?, 'NFL', ?, ?, ?, ?, ?, ?)
        """,
        (
            f"manual-{uuid4()}",
            week,
            home_team,
            away_team,
            starts_at,
            home_odds,
            away_odds,
        ),
    )
    database.commit()

    game = database.execute(
        """
        SELECT
            id,
            sport,
            week,
            home_team,
            away_team,
            starts_at,
            home_odds,
            away_odds,
            home_score,
            away_score
        FROM games
        WHERE id = ?
        """,
        (cursor.lastrowid,),
    ).fetchone()

    return jsonify(game=dict(game)), 201


# /* ######################### House Predictions ######################### */

@app.post("/api/admin/house-predictions")
def submit_house_prediction():
    access_error = require_admin()

    if access_error is not None:
        return access_error

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    game_id = data.get("game_id")
    predicted_winner = data.get("predicted_winner")

    if (
        not isinstance(game_id, int)
        or isinstance(game_id, bool)
        or not isinstance(predicted_winner, str)
        or not predicted_winner.strip()
    ):
        return jsonify(error="Game and predicted winner are required"), 400

    database = get_db()
    game = database.execute(
        """
        SELECT id, home_team, away_team, starts_at, home_odds, away_odds
        FROM games
        WHERE id = ?
        """,
        (game_id,),
    ).fetchone()

    if game is None:
        return jsonify(error="Game not found"), 404

    predicted_winner = predicted_winner.strip().upper()

    if predicted_winner not in (game["home_team"], game["away_team"]):
        return jsonify(error="Predicted winner must be a team in the game"), 400

    if datetime.fromisoformat(game["starts_at"]) <= datetime.now(timezone.utc):
        return jsonify(error="Game has already started"), 409

    selected_odds = (
        game["home_odds"]
        if predicted_winner == game["home_team"]
        else game["away_odds"]
    )

    try:
        cursor = database.execute(
            """
            INSERT INTO house_predictions (
                game_id,
                predicted_winner,
                selected_odds
            )
            VALUES (?, ?, ?)
            """,
            (game_id, predicted_winner, selected_odds),
        )
        database.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="House prediction already submitted for this game"), 409

    return (
        jsonify(
            house_prediction={
                "id": cursor.lastrowid,
                "game_id": game_id,
                "predicted_winner": predicted_winner,
                "selected_odds": selected_odds,
            }
        ),
        201,
    )

# /* ######################### House Prediction History ######################### */

@app.get("/api/house-predictions")
def house_prediction_history():
    predictions = get_db().execute(
        """
        SELECT id, game_id, predicted_winner, selected_odds
        FROM house_predictions
        ORDER BY created_at DESC, id DESC
        """
    ).fetchall()

    return jsonify(house_predictions=[dict(prediction) for prediction in predictions])

# /* ######################### House Prediction Stats ######################### */

@app.get("/api/house-predictions/performance")
def house_prediction_performance():
    predictions = get_db().execute(
        """
        SELECT
            house_predictions.predicted_winner,
            games.home_team,
            games.away_team,
            games.home_score,
            games.away_score
        FROM house_predictions
        JOIN games ON games.id = house_predictions.game_id
        """
    ).fetchall()

    outcomes = {"won": 0, "lost": 0, "tied": 0, "pending": 0}

    for prediction in predictions:
        outcomes[prediction_outcome(prediction)] += 1

    decided_predictions = outcomes["won"] + outcomes["lost"]
    accuracy = (
        round(outcomes["won"] / decided_predictions * 100, 1)
        if decided_predictions
        else 0.0
    )

    return jsonify(
        performance={
            "wins": outcomes["won"],
            "losses": outcomes["lost"],
            "ties": outcomes["tied"],
            "pending": outcomes["pending"],
            "accuracy": accuracy,
        }
    )

# /* ######################### Game Results ######################### */

@app.get("/api/games/results")
def completed_game_results():
    games = get_db().execute(
        """
        SELECT
            id,
            sport,
            week,
            home_team,
            away_team,
            starts_at,
            home_score,
            away_score
        FROM games
        WHERE home_score IS NOT NULL AND away_score IS NOT NULL
        ORDER BY datetime(starts_at) DESC, id DESC
        """
    ).fetchall()

    return jsonify(games=[dict(game) for game in games])

# /* ######################### Team Stats ######################### */

@app.get("/api/teams/<team>/stats")
def team_statistics(team):
    team = team.strip().upper()
    games = get_db().execute(
        """
        SELECT home_team, away_team, home_score, away_score
        FROM games
        WHERE home_team = ? OR away_team = ?
        """,
        (team, team),
    ).fetchall()

    if not games:
        return jsonify(error="Team not found"), 404

    stats = {
        "team": team,
        "games_played": 0,
        "wins": 0,
        "losses": 0,
        "ties": 0,
        "points_for": 0,
        "points_against": 0,
    }

    for game in games:
        if game["home_score"] is None or game["away_score"] is None:
            continue

        is_home = game["home_team"] == team
        team_score = game["home_score"] if is_home else game["away_score"]
        opponent_score = game["away_score"] if is_home else game["home_score"]
        stats["games_played"] += 1
        stats["points_for"] += team_score
        stats["points_against"] += opponent_score

        if team_score > opponent_score:
            stats["wins"] += 1
        elif team_score < opponent_score:
            stats["losses"] += 1
        else:
            stats["ties"] += 1

    return jsonify(stats=stats)

# /* ######################### Predictions ######################### */

@app.get("/api/predictions")
def prediction_history():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    predictions = get_db().execute(
        """
        SELECT
            predictions.id,
            predictions.game_id,
            predictions.predicted_winner,
            predictions.selected_odds,
            predictions.created_at AS submitted_at,
            games.sport,
            games.week,
            games.home_team,
            games.away_team,
            games.starts_at,
            games.home_score,
            games.away_score
        FROM predictions
        JOIN games ON games.id = predictions.game_id
        WHERE predictions.user_id = ?
        ORDER BY predictions.created_at DESC, predictions.id DESC
        """,
        (user_id,),
    ).fetchall()

    history = []
    for prediction in predictions:
        item = dict(prediction)
        outcome = prediction_outcome(item)
        item["outcome"] = outcome
        item["payout"] = prediction_payout(outcome, item["selected_odds"])
        history.append(item)

    return jsonify(predictions=history)

# /* ######################### Predictions-Performance ######################### */

@app.get("/api/predictions/performance")
def prediction_performance():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    predictions = get_db().execute(
        """
        SELECT
            predictions.predicted_winner,
            games.home_team,
            games.away_team,
            games.home_score,
            games.away_score
        FROM predictions
        JOIN games ON games.id = predictions.game_id
        WHERE predictions.user_id = ?
        """,
        (user_id,),
    ).fetchall()

    outcomes = {"won": 0, "lost": 0, "tied": 0, "pending": 0}

    for prediction in predictions:
        outcomes[prediction_outcome(prediction)] += 1

    decided_predictions = outcomes["won"] + outcomes["lost"]
    accuracy = (
        round(outcomes["won"] / decided_predictions * 100, 1)
        if decided_predictions
        else 0.0
    )

    return jsonify(
        performance={
            "total_predictions": len(predictions),
            "wins": outcomes["won"],
            "losses": outcomes["lost"],
            "ties": outcomes["tied"],
            "pending": outcomes["pending"],
            "accuracy": accuracy,
        }
    )

# /* ######################### Submitting Predictions ######################### */

@app.post("/api/predictions")
def submit_prediction():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    game_id = data.get("game_id")
    predicted_winner = data.get("predicted_winner")

    if (
        not isinstance(game_id, int)
        or isinstance(game_id, bool)
        or not isinstance(predicted_winner, str)
        or not predicted_winner.strip()
    ):
        return jsonify(error="Game and predicted winner are required"), 400

    database = get_db()
    game = database.execute(
        """
        SELECT
            id,
            home_team,
            away_team,
            starts_at,
            home_odds,
            away_odds
        FROM games
        WHERE id = ?
        """,
        (game_id,),
    ).fetchone()

    if game is None:
        return jsonify(error="Game not found"), 404

    predicted_winner = predicted_winner.strip().upper()

    if predicted_winner not in (game["home_team"], game["away_team"]):
        return jsonify(error="Predicted winner must be a team in the game"), 400

    if datetime.fromisoformat(game["starts_at"]) <= datetime.now(timezone.utc):
        return jsonify(error="Game has already started"), 409

    selected_odds = (
        game["home_odds"]
        if predicted_winner == game["home_team"]
        else game["away_odds"]
    )

    try:
        cursor = database.execute(
            """
            INSERT INTO predictions (
                user_id,
                game_id,
                predicted_winner,
                selected_odds
            )
            VALUES (?, ?, ?, ?)
            """,
            (user_id, game_id, predicted_winner, selected_odds),
        )
        database.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="Prediction already submitted for this game"), 409

    return (
        jsonify(
            prediction={
                "id": cursor.lastrowid,
                "game_id": game_id,
                "predicted_winner": predicted_winner,
            }
        ),
        201,
    )


@app.patch("/api/predictions/<int:prediction_id>")
def update_prediction(prediction_id):
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    predicted_winner = data.get("predicted_winner")

    if not isinstance(predicted_winner, str) or not predicted_winner.strip():
        return jsonify(error="Predicted winner is required"), 400

    database = get_db()
    prediction = database.execute(
        """
        SELECT
            predictions.id,
            predictions.game_id,
            games.home_team,
            games.away_team,
            games.starts_at,
            games.home_odds,
            games.away_odds
        FROM predictions
        JOIN games ON games.id = predictions.game_id
        WHERE predictions.id = ? AND predictions.user_id = ?
        """,
        (prediction_id, user_id),
    ).fetchone()

    if prediction is None:
        return jsonify(error="Prediction not found"), 404

    predicted_winner = predicted_winner.strip().upper()

    if predicted_winner not in (
        prediction["home_team"],
        prediction["away_team"],
    ):
        return jsonify(error="Predicted winner must be a team in the game"), 400

    if datetime.fromisoformat(prediction["starts_at"]) <= datetime.now(
        timezone.utc
    ):
        return jsonify(error="Game has already started"), 409

    selected_odds = (
        prediction["home_odds"]
        if predicted_winner == prediction["home_team"]
        else prediction["away_odds"]
    )

    database.execute(
        """
        UPDATE predictions
        SET predicted_winner = ?, selected_odds = ?
        WHERE id = ?
        """,
        (predicted_winner, selected_odds, prediction_id),
    )
    database.commit()

    return jsonify(
        prediction={
            "id": prediction_id,
            "game_id": prediction["game_id"],
            "predicted_winner": predicted_winner,
        }
    )

# /* ######################### Registering Logic ######################### */

@app.post("/api/register")
def register():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    username = data.get("username")
    email = data.get("email")
    password = data.get("password")

    if not all(
        isinstance(value, str) and value.strip()
        for value in (username, email, password)
    ):
        return jsonify(error="Username, email, and password are required"), 400

    username = username.strip()
    email = email.strip()

    database = get_db()

    try:
        cursor = database.execute(
            "INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)",
            (
                username,
                email,
                generate_password_hash(password, method="pbkdf2:sha256"),
            ),
        )
        database.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="Username or email already exists"), 409

    return (
        jsonify(
            user={
                "id": cursor.lastrowid,
                "username": username,
                "email": email,
                "is_admin": False,
            }
        ),
        201,
    )

# /* ######################### Login/Logout Logic ######################### */

@app.post("/api/login")
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    username = data.get("username")
    password = data.get("password")

    if not all(
        isinstance(value, str) and value.strip() for value in (username, password)
    ):
        return jsonify(error="Username and password are required"), 400

    user = get_db().execute(
        "SELECT * FROM users WHERE username = ?", (username.strip(),)
    ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Invalid username or password"), 401

    session.clear()
    session["user_id"] = user["id"]

    return jsonify(user=public_user(user))


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out")


@app.get("/api/me")
def current_user():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    user = get_db().execute(
        "SELECT * FROM users WHERE id = ?", (user_id,)
    ).fetchone()

    if user is None:
        session.clear()
        return jsonify(error="Authentication required"), 401

    return jsonify(user=public_user(user))


@app.patch("/api/me")
def update_current_user():
    user_id = session.get("user_id")

    if user_id is None:
        return jsonify(error="Authentication required"), 401

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    username = data.get("username")
    email = data.get("email")

    if not all(
        isinstance(value, str) and value.strip() for value in (username, email)
    ):
        return jsonify(error="Username and email are required"), 400

    username = username.strip()
    email = email.strip()
    database = get_db()

    try:
        cursor = database.execute(
            "UPDATE users SET username = ?, email = ? WHERE id = ?",
            (username, email, user_id),
        )
        database.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="Username or email already exists"), 409

    if cursor.rowcount == 0:
        session.clear()
        return jsonify(error="Authentication required"), 401

    user = database.execute(
        "SELECT * FROM users WHERE id = ?", (user_id,)
    ).fetchone()

    return jsonify(user=public_user(user))


# /* ######################### Analytics and Performance Lab ######################### */

DEFAULT_WEIGHTS = {
    "winRate": 30,
    "offense": 25,
    "defense": 20,
    "recentForm": 20,
    "homeAdvantage": 5,
}

PREDICTION_FACTORS = set(DEFAULT_WEIGHTS)


@app.post("/api/games/<int:game_id>/analysis")
def analyze_game(game_id):

    # Retrieve the selected game.

    database = get_db()

    game = database.execute(
        """
        SELECT id, home_team, away_team, starts_at
        FROM games
        WHERE id = ?
        """,
        (game_id,)
    ).fetchone()

    if game is None:
        return jsonify(error="Game not found"), 404

    # Retrieve the custom weights sent by React.

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify(error="Prediction weights are required"), 400

    weights = data.get("weights")

    if not isinstance(weights, dict):
        return jsonify(error="Invalid prediction weights"), 400

    if not set(weights).issubset(PREDICTION_FACTORS):
        return jsonify(error="Unknown prediction factor"), 400

    # Fill missing factors with zero and validate each weight.

    custom_weights = {}

    for factor in PREDICTION_FACTORS:
        value = weights.get(factor, 0)

        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            or not 0 <= value <= 100
        ):
            return jsonify(error=f"Invalid weight: {factor}"), 400

        custom_weights[factor] = value

    if sum(custom_weights.values()) == 0:
        return jsonify(error="At least one weight must be greater than zero"), 400

    # Calculate each team's statistics.
    #
    # Only games completed before the selected matchup are considered.

    game_date = game["starts_at"]

    home_stats = calculate_team_stats(
        game["home_team"],
        game_date
    )

    away_stats = calculate_team_stats(
        game["away_team"],
        game_date
    )

    if home_stats is None or away_stats is None:
        return jsonify(
            error="Not enough completed games to analyze this matchup"
        ), 422

    # Calculate the user's custom prediction.

    custom_prediction = calculate_prediction(
        home_stats,
        away_stats,
        custom_weights
    )

    # Calculate the balanced baseline using fixed weights.

    baseline_prediction = calculate_prediction(
        home_stats,
        away_stats,
        DEFAULT_WEIGHTS
    )

    # Return the statistics and both predictions to React.

    return jsonify(
        home=home_stats,
        away=away_stats,
        prediction=custom_prediction,
        baseline=baseline_prediction
    )



if __name__ == "__main__":
    app.run(debug=True)
