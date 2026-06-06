# World Cup Betting App Requirements

## Goal

Build a private prediction app for two people to bet on Football World Cup match results.

## First Version Scope

- Manage two player names.
- Add, edit, and delete matches.
- Store match metadata: date, stage, home team, away team.
- Let each player enter a predicted home and away score for every match.
- Let the pool owner enter the official final score.
- Calculate points automatically.
- Show a leaderboard and per-match scoring explanation.
- Save all data locally in the browser.
- Export and import the pool as JSON for backup or sharing between devices.

## Tournament Data Upgrade

- Seed the app with the FIFA World Cup 2026 match list:
  - 72 group-stage fixtures with confirmed teams.
  - 32 knockout fixtures with placeholder slots until teams are known.
- Preserve user predictions when fixture details update.
- Fetch fixture/result updates at most once per day when the app is opened.
- Programmatically update official results for finished matches.
- Recalculate leaderboard totals immediately after result updates.
- Show the last successful sync time and source.
- Allow manual import/export so the pool can be moved or backed up.

## Scoring Rules

For each player and match:

- 3 points: exact score is correct.
- 2 points: goal difference is correct, but exact score is not.
- 1 point: match outcome is correct, but goal difference is not.
- 0 points: match outcome is wrong.

Draws count as their own outcome. A predicted draw with the wrong score receives 2 points because the goal difference is correctly zero.

## Assumptions

- The official score comes from a configured data provider when available.
- Manual result editing remains available as a fallback.
- Penalty shootout results are not modelled separately in this version.
- Predictions remain editable after results are entered in the current version. A future version can add locking before kickoff.
- The local app can only auto-sync while it is opened in a browser, unless we add a backend or OS-level scheduled job.
- Browsers cannot silently rewrite a local JSON file every day. The app should keep live state in browser storage and offer JSON export/import for backups.

## Data Sources

- Static seed data should live in the repo so the app works offline.
- Live fixture and result sync should use an API, not page scraping.
- Candidate providers:
  - WC2026 API: World Cup-focused fixtures, results, groups, and stadiums.
  - TheStatsAPI: full World Cup fixture/results coverage with knockout placeholders.
  - football-data.org: general football API, useful if World Cup 2026 coverage is available on the chosen plan.

## Future Ideas

- Lock predictions at kickoff.
- Add more than two players.
- Add group tables and knockout bracket views.
- Import a full tournament fixture CSV.
- Add a password or shared backend for multi-device live use.
- Add an optional server job or Codex automation to fetch data even when the browser app is closed.
