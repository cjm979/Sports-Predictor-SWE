# NFL betting-model data

Game schedule CSV refreshed from the [nflverse schedules release](https://github.com/nflverse/nflverse-data/releases/tag/schedules) on 2026-11-30.
The Parquet files retain their original 2026-10-20 snapshot.

## Refreshing games

```bash
flask --app backend.app init-db
curl -L https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv \
  -o nfl/games/games.csv
flask --app backend.app import-games
```

## Recommended modeling window

- Use 2010-2025 as completed historical seasons for training and backtesting.
- Treat 2026 as an in-progress season. Do not mix its future or postgame information into pregame features.
- `games/games.csv` is the easiest starting table for moneyline, spread, and totals modeling.
- Join files using `game_id`/`season`/`week` and player identifiers where applicable.

## Contents

- `games/`: schedules, results, moneylines, spread lines and prices, totals and prices, rest, venue, roof, surface, and available weather.
- `play_by_play/`: annual play-by-play files for 2010-2026.
- `team_stats/`: weekly and available season-summary team statistics for 2010-2026.
- `player_stats/`: weekly and available season-summary player statistics for 2010-2026.
- `weekly_rosters/`: weekly rosters for 2010-2026.
- `injuries/`: injury reports for the available seasons. The nflverse injury source ended after 2024, so this directory does not provide complete current injury coverage.
- `depth_charts/`: annual depth-chart data for 2010-2026.
- `snap_counts/`: annual snap-count data where available, beginning in 2012.
- `participation/`: play-level participation data where available, beginning in 2016. Recent seasons may be published only after the season ends.
- `reference/`: players, teams, officials, draft picks, combine results, and trades.

Parquet is used for compact storage and fast analytics. The main games table is also supplied as CSV.

## Verification

- 201 downloaded data files plus this README
- 200 Parquet files
- 4,379,042 total rows across Parquet files
- 0 unreadable Parquet files during verification

## Important backtesting rule

Create every feature only from information that existed before the game's kickoff. Same-game play-by-play, final scores, closing data obtained after the intended bet time, and later injury updates would leak future information into the model.
