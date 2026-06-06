const fs = require("node:fs");
const path = require("node:path");
const { parseFixtures, writeFixtureFile } = require("./generate-fixtures-from-html");

const DEFAULT_SOURCE_URL = "https://worldcupstats.football/schedule/";
const OUTPUT_PATH = path.resolve("data/fixtures.live.json");
const LOG_PATH = path.resolve("state/sync-log.json");

async function main() {
  const startedAt = new Date().toISOString();
  const sourceUrl = process.env.WC_FIXTURE_API_URL || DEFAULT_SOURCE_URL;

  try {
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });

    const response = await fetch(sourceUrl, {
      headers: authHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Fetch failed with ${response.status} ${response.statusText}`);
    }

    const fixtures = sourceUrl === DEFAULT_SOURCE_URL
      ? parseFixtures(await response.text())
      : normalizeApiFixtures(await response.json(), sourceUrl);

    writeFixtureFile(fixtures, OUTPUT_PATH, sourceUrl);
    writeLog({
      status: "success",
      startedAt,
      finishedAt: new Date().toISOString(),
      source: sourceUrl,
      output: OUTPUT_PATH,
      fixtureCount: fixtures.length,
    });

    console.log(`Synced ${fixtures.length} fixtures to ${OUTPUT_PATH}`);
  } catch (error) {
    writeLog({
      status: "error",
      startedAt,
      finishedAt: new Date().toISOString(),
      source: sourceUrl,
      output: OUTPUT_PATH,
      error: error.message,
    });
    throw error;
  }
}

function authHeaders() {
  const headers = {};
  if (process.env.WC_FIXTURE_API_KEY) {
    headers.Authorization = `Bearer ${process.env.WC_FIXTURE_API_KEY}`;
  }
  return headers;
}

function normalizeApiFixtures(payload, sourceUrl) {
  const rawFixtures = payload.fixtures || payload.matches || payload.data || payload;
  if (!Array.isArray(rawFixtures)) {
    throw new Error("API response must be an array or contain fixtures, matches, or data");
  }

  return rawFixtures.map((fixture) => {
    const matchNumber = Number(fixture.matchNumber || fixture.match_number || fixture.id);
    return {
      id: fixture.id ? String(fixture.id).startsWith("wc2026-") ? String(fixture.id) : `wc2026-${String(matchNumber).padStart(3, "0")}` : `wc2026-${String(matchNumber).padStart(3, "0")}`,
      matchNumber,
      stage: fixture.stage || fixture.round || "group",
      stageLabel: fixture.stageLabel || fixture.stage_label || fixture.round || "Group stage",
      group: fixture.group || fixture.group_name || null,
      kickoffUtc: fixture.kickoffUtc || fixture.kickoff_utc || fixture.utcDate || null,
      home: normalizeSide(fixture.home || fixture.home_team || fixture.homeTeam),
      away: normalizeSide(fixture.away || fixture.away_team || fixture.awayTeam),
      venue: fixture.venue || fixture.stadium || "",
      city: fixture.city || fixture.host_city || "",
      status: fixture.status || "scheduled",
      result: normalizeResult(fixture.result || fixture.score),
      source: {
        provider: sourceUrl,
        url: sourceUrl,
      },
    };
  });
}

function normalizeSide(side) {
  if (typeof side === "string") {
    return { type: side === "TBD" ? "placeholder" : "team", name: side };
  }

  const name = side?.name || side?.label || side?.shortName || "TBD";
  return {
    type: side?.type || (name === "TBD" ? "placeholder" : "team"),
    name,
    code: side?.code || side?.tla || side?.slug || undefined,
  };
}

function normalizeResult(result) {
  const home = result?.home ?? result?.home_score ?? result?.fullTime?.home ?? result?.full_time?.home;
  const away = result?.away ?? result?.away_score ?? result?.fullTime?.away ?? result?.full_time?.away;

  if (home === null || home === undefined || away === null || away === undefined) {
    return null;
  }

  return { home: Number(home), away: Number(away) };
}

function writeLog(entry) {
  fs.writeFileSync(LOG_PATH, `${JSON.stringify(entry, null, 2)}\n`);
}

main();
