# Data Model Brainstorm

## Recommendation

Use three JSON-shaped layers:

1. `fixtures`
   - Authoritative tournament schedule data.
   - Seeded from a local file.
   - Updated from a remote API once per day.

2. `pool`
   - Private state for the two-player prediction game.
   - Stored in browser `localStorage` for instant saves.
   - Exportable as a JSON backup.

3. `sync`
   - Metadata about where fixture/result data came from.
   - Tracks last attempted sync, last successful sync, provider name, and errors.

This keeps public match data separate from private predictions. That matters because fixture updates should never overwrite predictions.

## Browser Storage vs JSON File

`localStorage` is best for the live app because it saves immediately after every prediction and works offline. A plain JSON file is best for backups because it is portable, readable, and easy to restore.

The browser security model does not allow a static web app to silently update a file on disk once per day. To get a real auto-updating JSON file, we would need one of these:

- A small local Node server that owns `pool-state.json`.
- A hosted backend database.
- A scheduled job/automation that fetches data and writes a file.

For this private app, I recommend starting with `localStorage` plus export/import. Add a local server only if you want the app to sync in the background while the browser is closed.

## Pool State Shape

```json
{
  "schemaVersion": 1,
  "players": [
    { "id": "playerA", "name": "Anne" },
    { "id": "playerB", "name": "Partner" }
  ],
  "predictions": {
    "wc2026-001": {
      "playerA": { "home": 2, "away": 1, "updatedAt": "2026-06-06T12:00:00Z" },
      "playerB": { "home": 1, "away": 1, "updatedAt": "2026-06-06T12:03:00Z" }
    }
  },
  "manualOverrides": {
    "wc2026-001": {
      "resultHome": 2,
      "resultAway": 0,
      "status": "finished"
    }
  },
  "sync": {
    "provider": "wc2026api",
    "lastAttemptAt": "2026-06-06T12:00:00Z",
    "lastSuccessAt": "2026-06-06T12:00:01Z",
    "lastError": null
  }
}
```

## Fixture Shape

```json
{
  "id": "wc2026-001",
  "matchNumber": 1,
  "stage": "group",
  "group": "A",
  "kickoffUtc": "2026-06-11T19:00:00Z",
  "home": { "type": "team", "name": "Mexico", "code": "MEX" },
  "away": { "type": "team", "name": "South Africa", "code": "RSA" },
  "venue": "Estadio Azteca",
  "city": "Mexico City",
  "status": "scheduled",
  "result": null,
  "source": {
    "provider": "seed",
    "updatedAt": "2026-06-06T00:00:00Z"
  }
}
```

## Merge Rules

- Match identity is `id` / provider match number, never team names.
- Remote fixture updates may change kickoff, venue, placeholder teams, status, and result.
- Remote updates must not delete predictions.
- Manual result overrides win over remote results until the override is cleared.
- Scoring is always derived from current result plus saved predictions; leaderboard totals do not need to be stored separately.

## Daily Sync Rule

On app start:

- If no successful sync exists, fetch now.
- If last successful sync is older than 24 hours, fetch now.
- If fetch fails, keep local data and show the error.
- During live match days, we can optionally refresh more often, but once per day matches your current requirement.
