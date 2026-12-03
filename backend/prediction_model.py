
"""
Prediction Model

This module compares two teams using their statistical performance
and calculates a weighted matchup rating.

The model considers:
    - Season win rate
    - Offensive strength
    - Defensive strength
    - Recent performance
    - Home-field advantage

IMPORTANT:
The resulting scores are relative matchup ratings,
not calibrated probabilities of winning.
"""


def relative_rating(home_value, away_value, lower_is_better=False):
    """
    Compares a statistic between the home and away teams.

    Converts the two values into a relative rating between 0 and 1.

    If lower_is_better is True, the rating is reversed.
    This is used for defensive points allowed, where fewer
    points allowed indicates better defensive performance.
    """

    # Convert values to numbers and prevent negative statistics.
    home = max(0, float(home_value or 0))
    away = max(0, float(away_value or 0))

    # Calculate the combined value of both teams.
    total = home + away

    # If both values are zero, neither team has an advantage.
    if total == 0:
        return 0.5

    # Calculate the home team's share of the combined statistic.
    home_rating = home / total

    # Reverse the rating when lower values are better.
    if lower_is_better:
        return 1 - home_rating

    return home_rating


def calculate_prediction(home, away, weights):
    """
    Calculates a weighted prediction for a matchup.

    Parameters:
        home: Dictionary containing home team statistics.
        away: Dictionary containing away team statistics.
        weights: Dictionary containing the importance of each factor.

    Returns:
        Dictionary containing:
            home: Home team's relative rating.
            away: Away team's relative rating.
            winner: Team with the higher rating.
            edge: Difference between the two ratings.
    """

    # STEP 1: Normalize and compare team statistics.
    #
    # Each factor receives a relative rating between 0 and 1.
    # A higher rating indicates an advantage for the home team.

    ratings = {

        # Compare season win percentages.
        "winRate": relative_rating(
            home["win_rate"],
            away["win_rate"]
        ),

        # Compare average points scored per game.
        "offense": relative_rating(
            home["offense"],
            away["offense"]
        ),

        # Compare average points allowed per game.
        # Lower points allowed indicates better defense.
        "defense": relative_rating(
            home["defense"],
            away["defense"],
            lower_is_better=True
        ),

        # Compare recent win percentages.
        "recentForm": relative_rating(
            home["recent_form"],
            away["recent_form"]
        ),

        # Fixed home-field advantage assumption.
        "homeAdvantage": 0.6,
    }

    # STEP 2: Calculate the combined weight of all factors.
    #
    # Negative weights are treated as zero.
    # Missing weights default to zero.

    total_weight = sum(
        max(0, float(weights.get(key, 0) or 0))
        for key in ratings
    )

    # STEP 3: Handle the case where all weights are zero.
    #
    # Without any weighted factors, we cannot determine
    # which team has an advantage.

    if total_weight == 0:
        return {
            "home": 50,
            "away": 50,
            "winner": None,
            "edge": 0
        }

    # STEP 4: Calculate the home team's weighted rating.
    #
    # Multiply each factor's relative rating by its weight.
    # Add the weighted values together.
    # Divide by the total weight to normalize the result.
    # Multiply by 100 to convert it into a percentage-style rating.

    home_score = sum(
        ratings[key] * max(0, float(weights.get(key, 0) or 0))
        for key in ratings
    ) / total_weight * 100

    # STEP 5: Calculate the away team's rating.
    #
    # The two relative ratings always add up to 100.

    away_score = 100 - home_score

    # STEP 6: Determine which team the model favors.
    #
    # If the difference is extremely small, treat the matchup
    # as an even matchup.

    if abs(home_score - away_score) < 0.01:
        winner = None

    elif home_score > away_score:
        winner = home["team"]

    else:
        winner = away["team"]

    # STEP 7: Return the prediction results.

    return {
        "home": home_score,
        "away": away_score,
        "winner": winner,
        "edge": abs(home_score - away_score)
    }
