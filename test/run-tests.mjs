import { access, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const unsupportedSchemaKeywords = new Set([
  "$schema",
  "title",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minLength",
  "maxLength",
  "pattern",
  "format"
]);

const weights = {
  market_demand: 3,
  competition: 1.5,
  technical: 1.5,
  distribution: 2,
  monetization: 2
};

const tests = [];

test("schema is compatible with strict structured output subset", async () => {
  const schema = await readJson("schema.json");
  assertNoUnsupportedSchemaKeywords(schema);
  assertStrictObjects(schema, schema);
});

test("mock CLI output validates against schema", async () => {
  const outputPath = "report.test.json";
  await rm(outputPath, { force: true });

  const result = spawnSync(
    process.execPath,
    ["run-ideajudge-agent.mjs", "--mock", "--input", "sample-input.json", "--out", outputPath],
    { encoding: "utf8" }
  );

  assert(result.status === 0, `mock command failed: ${result.stderr || result.stdout}`);

  const schema = await readJson("schema.json");
  const report = await readJson(outputPath);
  validateSchema(schema, report, "$", schema);
  validateReportSemantics(report);

  await rm(outputPath, { force: true });
});

test("CLI help and missing API key paths are clear", async () => {
  const help = spawnSync(process.execPath, ["run-ideajudge-agent.mjs", "--help"], { encoding: "utf8" });
  assert(help.status === 0, "help should exit successfully");
  assert(help.stdout.includes("--mock"), "help should document --mock");
  assert(help.stdout.includes("--api-mode"), "help should document --api-mode");
  assert(help.stdout.includes("chat-json"), "help should document chat-json compatibility mode");

  const noKey = spawnSync(
    process.execPath,
    ["run-ideajudge-agent.mjs", "--input", "sample-input.json"],
    {
      encoding: "utf8",
      env: { ...process.env, OPENAI_API_KEY: "" }
    }
  );
  assert(noKey.status !== 0, "missing API key path should fail");
  assert(noKey.stderr.includes("Missing OPENAI_API_KEY"), "missing API key message should be actionable");
});

test("README asset references and advertised commands stay valid", async () => {
  const readme = await readFile("README.md", "utf8");
  const englishReadme = await readFile("README.en.md", "utf8");
  assert(readme.includes("这些是产品能力数据，不是假装已有用户或收入的宣传数字。"), "Chinese README must not imply fake traction");
  assert(englishReadme.includes("These are product capability metrics, not fake traction numbers."), "English README must not imply fake traction");
  assert(readme.includes("npm run mock"), "README should document mock command");
  assert(readme.includes("npm run judge"), "README should document judge command");
  assert(readme.includes("[English](README.en.md)"), "Chinese README should link to English version");
  assert(englishReadme.includes("[中文](README.md)"), "English README should link to Chinese version");

  const imageRefs = [
    ...readme.matchAll(/!\[[^\]]*\]\((assets\/[^)]+)\)/g),
    ...englishReadme.matchAll(/!\[[^\]]*\]\((assets\/[^)]+)\)/g)
  ].map((match) => match[1]);
  assert(imageRefs.length >= 4, "README files should include logo and hero images");
  for (const ref of imageRefs) {
    await access(ref);
  }
});

test("sample input contains all required user-facing fields", async () => {
  const input = await readJson("sample-input.json");
  for (const field of ["project_name", "one_liner", "target_users", "pricing_model", "motivation"]) {
    assert(typeof input[field] === "string" && input[field].trim(), `sample input missing ${field}`);
  }
});

await run();

function test(name, fn) {
  tests.push({ name, fn });
}

async function run() {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`ok - ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`not ok - ${name}`);
      console.error(`  ${error.message}`);
    }
  }

  if (failed > 0) {
    process.exitCode = 1;
    return;
  }

  console.log(`${tests.length} tests passed`);
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertNoUnsupportedSchemaKeywords(value, path = "$") {
  if (!value || typeof value !== "object") return;

  for (const key of Object.keys(value)) {
    assert(!unsupportedSchemaKeywords.has(key), `${path} uses unsupported keyword ${key}`);
    assertNoUnsupportedSchemaKeywords(value[key], `${path}.${key}`);
  }
}

function assertStrictObjects(schema, root, path = "$") {
  const resolved = resolveRef(schema, root);
  if (!resolved || typeof resolved !== "object") return;

  if (resolved.type === "object") {
    assert(resolved.additionalProperties === false, `${path} object must set additionalProperties:false`);
    const propertyKeys = Object.keys(resolved.properties || {});
    const required = resolved.required || [];
    assert(required.length === propertyKeys.length, `${path} must require every property`);
    for (const key of propertyKeys) {
      assert(required.includes(key), `${path}.${key} must be required`);
      assertStrictObjects(resolved.properties[key], root, `${path}.${key}`);
    }
  }

  if (resolved.type === "array" && resolved.items) {
    assertStrictObjects(resolved.items, root, `${path}[]`);
  }

  for (const def of Object.values(resolved.$defs || {})) {
    assertStrictObjects(def, root, `${path}.$defs`);
  }
}

function validateSchema(schema, value, path, root) {
  const resolved = resolveRef(schema, root);

  if (resolved.enum) {
    assert(resolved.enum.includes(value), `${path} should be one of ${resolved.enum.join(", ")}`);
  }

  if (resolved.type === "object") {
    assert(isPlainObject(value), `${path} should be object`);
    for (const key of resolved.required || []) {
      assert(Object.hasOwn(value, key), `${path}.${key} is required`);
    }
    if (resolved.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        assert(Object.hasOwn(resolved.properties || {}, key), `${path}.${key} is not allowed`);
      }
    }
    for (const [key, childSchema] of Object.entries(resolved.properties || {})) {
      validateSchema(childSchema, value[key], `${path}.${key}`, root);
    }
    return;
  }

  if (resolved.type === "array") {
    assert(Array.isArray(value), `${path} should be array`);
    for (let index = 0; index < value.length; index += 1) {
      validateSchema(resolved.items, value[index], `${path}[${index}]`, root);
    }
    return;
  }

  if (resolved.type === "string") assert(typeof value === "string", `${path} should be string`);
  if (resolved.type === "number") assert(typeof value === "number" && Number.isFinite(value), `${path} should be number`);
  if (resolved.type === "integer") assert(Number.isInteger(value), `${path} should be integer`);
}

function resolveRef(schema, root) {
  if (!schema.$ref) return schema;
  const parts = schema.$ref.replace(/^#\//, "").split("/");
  let current = root;
  for (const part of parts) {
    current = current[part];
  }
  return current;
}

function validateReportSemantics(report) {
  for (const [key, multiplier] of Object.entries(weights)) {
    const dimension = report.scorecard[key];
    assert(inRange(dimension.score, 0, 10), `${key}.score out of range`);
    assert(nearlyEqual(dimension.weighted_score, dimension.score * multiplier), `${key}.weighted_score inconsistent`);
  }

  const finalScore = Object.keys(weights).reduce(
    (sum, key) => sum + report.scorecard[key].weighted_score,
    0
  );
  assert(nearlyEqual(report.scorecard.final_score, finalScore), "final score should equal weighted scores");
  assert(report.scorecard.rating === ratingFor(finalScore), "rating should match final score");

  assert(report.seven_day_validation_plan.length === 7, "validation plan should contain seven days");
  report.seven_day_validation_plan.forEach((item, index) => {
    assert(item.day === index + 1, `validation day ${index + 1} is missing`);
  });

  for (const channel of report.distribution_channels) {
    assert(inRange(channel.score, 0, 10), `${channel.name} distribution score out of range`);
  }
}

function ratingFor(score) {
  if (score >= 90) return "A+";
  if (score >= 80) return "A";
  if (score >= 65) return "B";
  if (score >= 50) return "C";
  return "D";
}

function inRange(value, min, max) {
  return typeof value === "number" && value >= min && value <= max;
}

function nearlyEqual(left, right) {
  return Math.abs(left - right) < 0.001;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
