from backend.db import get_db


def calculate_team_stats(team, before_date):

    database = get_db()

    games = database.execute(
        """
        SELECT home_team, away_team,
               home_score, away_score, starts_at
        FROM games
        WHERE (home_team = ? OR away_team = ?)
        AND home_score IS NOT NULL
        AND away_score IS NOT NULL
        AND datetime(starts_at) < datetime(?)
        AND datetime(starts_at) <= datetime('now')
        ORDER BY datetime(starts_at) DESC
        """,
        (team, team, before_date)
    ).fetchall()

    wins = 0
    losses = 0
    ties = 0

    points_for = 0
    points_against = 0

    recent_wins = 0
    recent_ties = 0

    for i, game in enumerate(games):

        # Determine which score belongs to the team
        if game["home_team"] == team:
            score = game["home_score"]
            opponent = game["away_score"]
        else:
            score = game["away_score"]
            opponent = game["home_score"]

        points_for += score
        points_against += opponent

        if score > opponent:
            wins += 1

            if i < 5:
                recent_wins += 1

        elif score < opponent:
            losses += 1

        else:
            ties += 1

            if i < 5:
                recent_ties += 1

    count = len(games)

    if count == 0:
        return None

    return {
        "team": team,
        "games_played": count,
        "wins": wins,
        "losses": losses,
        "ties": ties,
        "win_rate": (wins + 0.5 * ties) / count,
        "offense": points_for / count,
        "defense": points_against / count,
        "point_differential": (
            points_for - points_against
        ) / count,
        "recent_form": (
            recent_wins + 0.5 * recent_ties
        ) / min(5, count)
    }