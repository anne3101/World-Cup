const STORAGE_KEY = "world-cup-match-bets-v4";
const FIXTURE_SEED_URL = "data/fixtures.seed.json";
const FIXTURE_LIVE_URL = "data/fixtures.live.json";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const defaultPool = {
  schemaVersion: 1,
  players: [
    { id: "playerA", name: "Me" },
    { id: "playerB", name: "Partner" },
  ],
  predictions: {},
  manualOverrides: {},
  sync: {
    provider: "local seed",
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
  },
};

let fixtures = [];
let pool = loadPool();

const elements = {
  playerA: document.querySelector("#player-a"),
  playerB: document.querySelector("#player-b"),
  playersForm: document.querySelector("#players-form"),
  matchList: document.querySelector("#match-list"),
  template: document.querySelector("#match-card-template"),
  exportData: document.querySelector("#export-data"),
  importData: document.querySelector("#import-data"),
  resetPool: document.querySelector("#reset-demo"),
  reloadData: document.querySelector("#reload-data"),
  saveState: document.querySelector("#save-state"),
  syncState: document.querySelector("#sync-state"),
  summaryMatches: document.querySelector("#summary-matches"),
  summaryCompleted: document.querySelector("#summary-completed"),
  summaryLeader: document.querySelector("#summary-leader"),
  leaderNameA: document.querySelector("#leader-name-a"),
  leaderNameB: document.querySelector("#leader-name-b"),
  leaderScoreA: document.querySelector("#leader-score-a"),
  leaderScoreB: document.querySelector("#leader-score-b"),
};

function loadPool() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.schemaVersion === 1 && Array.isArray(saved.players)) {
      return normalizePool(saved);
    }

    const legacy = JSON.parse(localStorage.getItem("world-cup-match-bets-v2"));
    if (legacy?.players && Array.isArray(legacy.matches)) {
      return normalizePool({
        ...defaultPool,
        players: legacy.players,
        predictions: Object.fromEntries(
          legacy.matches.map((match) => [
            match.id,
            Object.fromEntries(
              Object.entries(match.predictions || {}).map(([playerId, prediction]) => [
                playerId,
                {
                  home: normalizeScoreValue(prediction.home),
                  away: normalizeScoreValue(prediction.away),
                  updatedAt: new Date().toISOString(),
                },
              ]),
            ),
          ]),
        ),
      });
    }
  } catch {
    return structuredClone(defaultPool);
  }

  return structuredClone(defaultPool);
}

function normalizePool(nextPool) {
  const players = (nextPool.players || []).slice(0, 2).map((player, index) => ({
    id: player.id || `player${index}`,
    name: player.name || (index === 0 ? "Me" : "Partner"),
  }));

  while (players.length < 2) {
    players.push({
      id: players.length === 0 ? "playerA" : "playerB",
      name: players.length === 0 ? "Me" : "Partner",
    });
  }

  return {
    schemaVersion: 1,
    players,
    predictions: nextPool.predictions || {},
    manualOverrides: nextPool.manualOverrides || {},
    sync: {
      ...defaultPool.sync,
      ...(nextPool.sync || {}),
    },
  };
}

async function loadFixtures({ force = false } = {}) {
  pool.sync.lastAttemptAt = new Date().toISOString();
  savePool("Checking data...");

  try {
    const seed = await fetchFixtureFile(FIXTURE_SEED_URL);
    const live = await fetchFixtureFile(FIXTURE_LIVE_URL);
    fixtures = mergeFixtures(seed.fixtures, live?.fixtures || []);

    pool.sync.provider = live?.source || seed.source || "local seed";
    pool.sync.lastSuccessAt = live?.generatedAt || seed.generatedAt || new Date().toISOString();
    pool.sync.lastError = null;

    if (force) {
      elements.saveState.textContent = "Data reloaded";
    }
  } catch (error) {
    pool.sync.lastError = error.message;
    elements.saveState.textContent = "Using saved state";
  }

  savePool();
  render();
}

async function fetchFixtureFile(url) {
  const response = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) {
    if (url === FIXTURE_LIVE_URL && response.status === 404) return null;
    throw new Error(`Could not load ${url}`);
  }
  return response.json();
}

function mergeFixtures(seedFixtures, liveFixtures) {
  const byId = new Map(seedFixtures.map((fixture) => [fixture.id, normalizeFixture(fixture)]));
  liveFixtures.forEach((fixture) => {
    const normalized = normalizeFixture(fixture);
    byId.set(normalized.id, {
      ...(byId.get(normalized.id) || {}),
      ...normalized,
      home: normalized.home || byId.get(normalized.id)?.home,
      away: normalized.away || byId.get(normalized.id)?.away,
    });
  });

  return Array.from(byId.values()).sort((a, b) => {
    return new Date(a.kickoffUtc || "9999-12-31").getTime() - new Date(b.kickoffUtc || "9999-12-31").getTime();
  });
}

function normalizeFixture(fixture) {
  return {
    ...fixture,
    result: fixture.result
      ? {
          home: normalizeScoreValue(fixture.result.home),
          away: normalizeScoreValue(fixture.result.away),
        }
      : null,
  };
}

function savePool(message = "Saved locally") {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pool));
  elements.saveState.textContent = message;
}

function render() {
  elements.playerA.value = pool.players[0].name;
  elements.playerB.value = pool.players[1].name;
  renderScoreSummary();
  renderSyncState();
  renderMatches();
}

function renderScoreSummary() {
  const standings = calculateStandings();
  elements.leaderNameA.textContent = pool.players[0].name;
  elements.leaderNameB.textContent = pool.players[1].name;
  elements.leaderScoreA.textContent = standings[pool.players[0].id] || 0;
  elements.leaderScoreB.textContent = standings[pool.players[1].id] || 0;
  elements.summaryMatches.textContent = fixtures.length;
  elements.summaryCompleted.textContent = fixtures.filter(hasResult).length;
  elements.summaryLeader.textContent = leaderText(standings);
}

function renderSyncState() {
  const success = pool.sync.lastSuccessAt ? formatDateTime(pool.sync.lastSuccessAt) : "Never";
  const error = pool.sync.lastError ? ` / ${pool.sync.lastError}` : "";
  elements.syncState.textContent = `Data: ${pool.sync.provider} / Last sync: ${success}${error}`;
}

function renderMatches() {
  elements.matchList.innerHTML = "";

  if (fixtures.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Fixtures are loading.";
    elements.matchList.append(empty);
    return;
  }

  fixtures.forEach((fixture) => {
    const fragment = elements.template.content.cloneNode(true);
    const card = fragment.querySelector(".match-card");
    card.dataset.matchId = fixture.id;

    fragment.querySelector("h3").textContent =
      `${fixture.home.name} vs ${fixture.away.name}`;
    fragment.querySelector(".match-meta").textContent = matchMeta(fixture);
    fragment.querySelector(".match-detail").textContent = matchDetail(fixture);
    fragment.querySelector(".result-home").value = getResult(fixture).home;
    fragment.querySelector(".result-away").value = getResult(fixture).away;
    fragment.querySelector(".delete-match").textContent = fixture.status;

    const predictionGrid = fragment.querySelector(".prediction-grid");
    pool.players.forEach((player) => {
      predictionGrid.append(createPredictionRow(fixture, player));
    });

    elements.matchList.append(fragment);
  });
}

function matchMeta(fixture) {
  const number = `Match ${fixture.matchNumber}`;
  const group = fixture.group ? `Group ${fixture.group}` : fixture.stageLabel;
  return [number, group, formatDateTime(fixture.kickoffUtc)].filter(Boolean).join(" / ");
}

function matchDetail(fixture) {
  return [fixture.venue, fixture.city].filter(Boolean).join(", ");
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function createPredictionRow(fixture, player) {
  const prediction = getPrediction(fixture.id, player.id);
  const score = scorePrediction(fixture, prediction);
  const row = document.createElement("div");
  row.className = "prediction-row";
  row.dataset.playerId = player.id;

  const name = document.createElement("span");
  name.className = "prediction-name";
  name.textContent = player.name;

  const home = createScoreInput("pred-home", prediction.home, `${player.name} home prediction`);
  const dash = document.createElement("span");
  dash.className = "dash";
  dash.textContent = "-";
  const away = createScoreInput("pred-away", prediction.away, `${player.name} away prediction`);

  const points = document.createElement("span");
  points.className = `points-badge${score.pending ? " pending" : ""}`;
  points.textContent = score.label;

  row.append(name, home, dash, away, points);
  return row;
}

function createScoreInput(className, value, labelText) {
  const label = document.createElement("label");
  const hidden = document.createElement("span");
  const input = document.createElement("input");

  hidden.className = "sr-only";
  hidden.textContent = labelText;
  input.className = className;
  input.type = "number";
  input.min = "0";
  input.max = "30";
  input.inputMode = "numeric";
  input.value = value;

  label.append(hidden, input);
  return label;
}

function getPrediction(fixtureId, playerId) {
  const prediction = pool.predictions[fixtureId]?.[playerId] || {};
  return {
    home: normalizeScoreValue(prediction.home),
    away: normalizeScoreValue(prediction.away),
  };
}

function setPrediction(fixtureId, playerId, prediction) {
  pool.predictions[fixtureId] ||= {};
  pool.predictions[fixtureId][playerId] = {
    home: normalizeScoreValue(prediction.home),
    away: normalizeScoreValue(prediction.away),
    updatedAt: new Date().toISOString(),
  };
}

function getResult(fixture) {
  const override = pool.manualOverrides[fixture.id];
  if (override) {
    return {
      home: normalizeScoreValue(override.home),
      away: normalizeScoreValue(override.away),
    };
  }

  return {
    home: normalizeScoreValue(fixture.result?.home),
    away: normalizeScoreValue(fixture.result?.away),
  };
}

function setManualResult(fixtureId, result) {
  if (!isScore(result.home) && !isScore(result.away)) {
    delete pool.manualOverrides[fixtureId];
    return;
  }

  pool.manualOverrides[fixtureId] = {
    home: normalizeScoreValue(result.home),
    away: normalizeScoreValue(result.away),
    status: "finished",
    updatedAt: new Date().toISOString(),
  };
}

function normalizeScoreValue(value) {
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? String(number) : "";
}

function hasResult(fixture) {
  const result = getResult(fixture);
  return isScore(result.home) && isScore(result.away);
}

function isScore(value) {
  return value !== "" && Number.isInteger(Number(value)) && Number(value) >= 0;
}

function scorePrediction(fixture, prediction) {
  const result = getResult(fixture);
  if (!isScore(result.home) || !isScore(result.away) || !isScore(prediction.home) || !isScore(prediction.away)) {
    return { points: 0, pending: true, label: "Pending" };
  }

  const actualHome = Number(result.home);
  const actualAway = Number(result.away);
  const predictedHome = Number(prediction.home);
  const predictedAway = Number(prediction.away);

  if (actualHome === predictedHome && actualAway === predictedAway) {
    return { points: 3, pending: false, label: "3 pts / score" };
  }

  if (actualHome - actualAway === predictedHome - predictedAway) {
    return { points: 2, pending: false, label: "2 pts / diff" };
  }

  if (outcome(actualHome, actualAway) === outcome(predictedHome, predictedAway)) {
    return { points: 1, pending: false, label: "1 pt / winner" };
  }

  return { points: 0, pending: false, label: "0 pts" };
}

function outcome(home, away) {
  if (home > away) return "home";
  if (home < away) return "away";
  return "draw";
}

function calculateStandings() {
  return pool.players.reduce((totals, player) => {
    totals[player.id] = fixtures.reduce((sum, fixture) => {
      return sum + scorePrediction(fixture, getPrediction(fixture.id, player.id)).points;
    }, 0);
    return totals;
  }, {});
}

function leaderText(standings) {
  const [first, second] = pool.players;
  const firstScore = standings[first.id] || 0;
  const secondScore = standings[second.id] || 0;
  if (firstScore === secondScore) return "Tied";
  return firstScore > secondScore ? first.name : second.name;
}

function findFixture(id) {
  return fixtures.find((fixture) => fixture.id === id);
}

function updatePredictionBadges(card, fixture) {
  card.querySelectorAll(".prediction-row").forEach((row) => {
    const score = scorePrediction(fixture, getPrediction(fixture.id, row.dataset.playerId));
    const badge = row.querySelector(".points-badge");
    badge.className = `points-badge${score.pending ? " pending" : ""}`;
    badge.textContent = score.label;
  });
}

elements.playersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  pool.players[0].name = elements.playerA.value.trim() || "Me";
  pool.players[1].name = elements.playerB.value.trim() || "Partner";
  savePool();
  render();
});

elements.reloadData.addEventListener("click", () => {
  loadFixtures({ force: true });
});

elements.matchList.addEventListener("input", (event) => {
  const card = event.target.closest(".match-card");
  if (!card) return;

  const fixture = findFixture(card.dataset.matchId);
  if (!fixture) return;

  const result = getResult(fixture);
  if (event.target.classList.contains("result-home")) {
    result.home = normalizeScoreValue(event.target.value);
    event.target.value = result.home;
    setManualResult(fixture.id, result);
  }

  if (event.target.classList.contains("result-away")) {
    result.away = normalizeScoreValue(event.target.value);
    event.target.value = result.away;
    setManualResult(fixture.id, result);
  }

  if (event.target.classList.contains("pred-home") || event.target.classList.contains("pred-away")) {
    const row = event.target.closest(".prediction-row");
    const prediction = getPrediction(fixture.id, row.dataset.playerId);
    if (event.target.classList.contains("pred-home")) {
      prediction.home = normalizeScoreValue(event.target.value);
      event.target.value = prediction.home;
    } else {
      prediction.away = normalizeScoreValue(event.target.value);
      event.target.value = prediction.away;
    }
    setPrediction(fixture.id, row.dataset.playerId, prediction);
  }

  savePool();
  renderScoreSummary();
  updatePredictionBadges(card, fixture);
});

elements.exportData.addEventListener("click", () => {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), pool, fixtures }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "world-cup-match-bets.json";
  link.click();
  URL.revokeObjectURL(url);
});

elements.importData.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;

  try {
    const imported = JSON.parse(await file.text());
    pool = normalizePool(imported.pool || imported);
    savePool();
    render();
  } catch {
    alert("That file could not be imported.");
  } finally {
    event.target.value = "";
  }
});

elements.resetPool.addEventListener("click", () => {
  const shouldReset = confirm("Clear all predictions and manual result overrides?");
  if (!shouldReset) return;

  const players = pool.players;
  pool = normalizePool({ ...defaultPool, players });
  savePool();
  render();
});

render();
loadFixtures();
