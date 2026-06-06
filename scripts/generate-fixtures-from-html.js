const fs = require("node:fs");

const stageLabels = {
  group: "Group stage",
  round32: "Round of 32",
  round16: "Round of 16",
  quarter: "Quarter-finals",
  semi: "Semi-finals",
  third: "Third place",
  final: "Final",
};

const stageOrder = ["group", "round32", "round16", "quarter", "semi", "third", "final"];

function decodeHtml(value) {
  return value
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normaliseKickoff(value) {
  const fixed = value.replace(/T(\d{2}:\d{2}:\d{2}):00([+-]\d{2}:\d{2})$/, "T$1$2");
  const date = new Date(fixed);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function teamType(name) {
  if (!name || name === "TBD" || /^(Winner|Loser|Runner-up|3rd) /i.test(name)) {
    return "placeholder";
  }
  return "team";
}

function getStageForIndex(html, index) {
  const preceding = html.slice(0, index);
  const matches = Array.from(preceding.matchAll(/<div class="schedule-stage" data-stage="([^"]+)">/g));
  return matches.length ? matches[matches.length - 1][1] : "group";
}

function parseFixtures(html) {
  const rows = Array.from(
    html.matchAll(
      /<a href="https:\/\/worldcupstats\.football\/matches\/(\d+)\/" class="match-row" data-status="([^"]+)">([\s\S]*?)<\/a>/g,
    ),
  );

  const fixtures = rows.map((row) => {
    const [, matchNumber, status, body] = row;
    const stage = getStageForIndex(html, row.index);
    const teams = Array.from(body.matchAll(/<span class="match-card__team">([\s\S]*?)<\/span>/g)).map(
      (match) => decodeHtml(match[1]),
    );
    const metaBlock = body.match(/<div class="match-card__meta">([\s\S]*?)<\/div>/)?.[1] || "";
    const meta = Array.from(
      metaBlock.matchAll(/<span(?: class="[^"]+")?(?: data-utc="([^"]+)")?>([\s\S]*?)<\/span>/g),
    );
    const kickoffRaw = meta.find((match) => match[1])?.[1] || "";
    const labels = meta.map((match) => decodeHtml(match[2])).filter(Boolean);
    const venueCity = labels.find(
      (label) => !/^\d{2}:\d{2} ET$/.test(label) && !/^Group /.test(label) && label !== status,
    );
    const groupLabel = labels.find((label) => /^Group /.test(label));
    const [venue = "", city = ""] = (venueCity || "").split(",").map((part) => part.trim());

    return {
      id: `wc2026-${String(matchNumber).padStart(3, "0")}`,
      matchNumber: Number(matchNumber),
      stage,
      stageLabel: stageLabels[stage] || stage,
      group: groupLabel ? groupLabel.replace("Group ", "") : null,
      kickoffUtc: normaliseKickoff(kickoffRaw),
      home: {
        type: teamType(teams[0]),
        name: teams[0] || "TBD",
      },
      away: {
        type: teamType(teams[1]),
        name: teams[1] || "TBD",
      },
      venue,
      city,
      status,
      result: null,
      source: {
        provider: "worldcupstats.football",
        url: "https://worldcupstats.football/schedule/",
      },
    };
  });

  fixtures.sort((a, b) => {
    const stageDelta = stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage);
    return stageDelta || a.matchNumber - b.matchNumber;
  });

  return fixtures;
}

function writeFixtureFile(fixtures, outputPath, source = "https://worldcupstats.football/schedule/") {
  if (fixtures.length !== 104) {
    throw new Error(`Expected 104 fixtures, parsed ${fixtures.length}`);
  }

  fs.writeFileSync(
    outputPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        generatedAt: new Date().toISOString(),
        source,
        fixtures,
      },
      null,
      2,
    )}\n`,
  );
}

if (require.main === module) {
  const [inputPath = "/private/tmp/worldcup-schedule.html", outputPath = "data/fixtures.seed.json"] =
    process.argv.slice(2);
  const html = fs.readFileSync(inputPath, "utf8");
  const fixtures = parseFixtures(html);
  writeFixtureFile(fixtures, outputPath);
  console.log(`Wrote ${fixtures.length} fixtures to ${outputPath}`);
}

module.exports = { parseFixtures, writeFixtureFile };
