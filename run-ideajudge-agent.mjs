#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const inputPath = args.input ? resolve(process.cwd(), args.input) : resolve(__dirname, "sample-input.json");
  const outPath = args.out ? resolve(process.cwd(), args.out) : null;
  const model = args.model || process.env.IDEA_JUDGE_MODEL || "gpt-5-mini";
  const baseUrl = normalizeBaseUrl(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1");
  const apiMode = args.apiMode || process.env.IDEA_JUDGE_API_MODE || "responses";
  const ideaInput = await readJson(inputPath, "input file");

  if (args.mock) {
    await outputReport(buildMockReport(ideaInput), outPath);
    return;
  }

  if (!process.env.OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY. Use --mock for a local dry run.");
  }

  const [instructions, schema] = await Promise.all([
    readFile(resolve(__dirname, "agent-prompt.md"), "utf8"),
    readJson(resolve(__dirname, "schema.json"), "schema file")
  ]);

  const data = await createResponse({
    apiKey: process.env.OPENAI_API_KEY,
    apiMode,
    baseUrl,
    model,
    instructions,
    schema,
    ideaInput
  });

  const rawText = extractOutputText(data);
  const report = parseJsonReport(rawText);
  await outputReport(report, outPath);
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") parsed.help = true;
    else if (arg === "--mock") parsed.mock = true;
    else if (arg === "--input") parsed.input = readOptionValue(argv, ++i, "--input");
    else if (arg === "--out") parsed.out = readOptionValue(argv, ++i, "--out");
    else if (arg === "--model") parsed.model = readOptionValue(argv, ++i, "--model");
    else if (arg === "--api-mode") parsed.apiMode = readOptionValue(argv, ++i, "--api-mode");
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (parsed.apiMode && !["responses", "chat", "chat-json"].includes(parsed.apiMode)) {
    throw new Error("--api-mode must be responses, chat, or chat-json.");
  }
  return parsed;
}

function readOptionValue(argv, index, optionName) {
  const value = argv[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${optionName} requires a value.`);
  }
  return value;
}

async function readJson(path, label) {
  let raw;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(`Could not read ${label} at ${path}: ${error.message}`);
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${label} at ${path}: ${error.message}`);
  }
}

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, "");
}

async function createResponse({ apiKey, apiMode, baseUrl, model, instructions, schema, ideaInput }) {
  if (apiMode === "chat") {
    return createChatCompletion({ apiKey, baseUrl, model, instructions, schema, ideaInput, useJsonSchema: true });
  }

  if (apiMode === "chat-json") {
    return createChatCompletion({ apiKey, baseUrl, model, instructions, schema, ideaInput, useJsonSchema: false });
  }

  return createResponsesApiResponse({ apiKey, baseUrl, model, instructions, schema, ideaInput });
}

async function createResponsesApiResponse({ apiKey, baseUrl, model, instructions, schema, ideaInput }) {
  const response = await fetch(`${baseUrl}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      instructions,
      input: buildUserPrompt(ideaInput),
      max_output_tokens: 8000,
      text: {
        format: {
          type: "json_schema",
          name: "idea_judge_validation_report",
          strict: true,
          schema
        }
      }
    })
  });

  const bodyText = await response.text();
  let data;
  try {
    data = JSON.parse(bodyText);
  } catch {
    throw new Error(`OpenAI API returned non-JSON response: ${bodyText.slice(0, 500)}`);
  }

  if (!response.ok) {
    const message = data.error?.message || JSON.stringify(data);
    throw new Error(`OpenAI API error: ${message}`);
  }

  return data;
}

async function createChatCompletion({ apiKey, baseUrl, model, instructions, schema, ideaInput, useJsonSchema }) {
  const userContent = useJsonSchema
    ? buildUserPrompt(ideaInput)
    : buildSchemaAwareUserPrompt(ideaInput, schema);

  const body = {
    model,
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: userContent }
    ]
  };

  if (useJsonSchema) {
    body.response_format = {
      type: "json_schema",
      json_schema: {
        name: "idea_judge_validation_report",
        strict: true,
        schema
      }
    };
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  const bodyText = await response.text();
  let data;
  try {
    data = JSON.parse(bodyText);
  } catch {
    throw new Error(`Chat completions API returned non-JSON response: ${bodyText.slice(0, 500)}`);
  }

  if (!response.ok) {
    const message = data.error?.message || JSON.stringify(data);
    throw new Error(`Chat completions API error: ${message}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Chat completions API returned no message content.");
  }

  return { output_text: content };
}

function buildUserPrompt(input) {
  return [
    "请验证下面这个创业想法，并严格输出 schema 要求的 JSON。",
    "",
    `项目名称：${input.project_name || ""}`,
    `一句话描述：${input.one_liner || ""}`,
    `目标用户：${input.target_users || ""}`,
    `收费模式：${input.pricing_model || ""}`,
    `为什么想做：${input.motivation || ""}`,
    `约束条件：${input.constraints || "无"}`,
    `已知竞品：${Array.isArray(input.known_competitors) ? input.known_competitors.join(", ") : "无"}`
  ].join("\n");
}

function buildSchemaAwareUserPrompt(input, schema) {
  return [
    buildUserPrompt(input),
    "",
    "兼容模式额外要求：",
    "- 下面是必须遵守的完整 JSON Schema。",
    "- 必须使用 schema 中的字段名。",
    "- 不要新增 schema 之外的顶层字段。",
    "- 不要把 market_agent、competitor_agent、scoring_agent 等自创字段作为顶层字段。",
    "- 只输出一个可以被 JSON.parse 解析的 JSON object。",
    "",
    "JSON Schema:",
    JSON.stringify(schema, null, 2)
  ].join("\n");
}

function extractOutputText(data) {
  if (typeof data.output_text === "string") return data.output_text;

  const parts = [];
  for (const item of data.output || []) {
    for (const content of item.content || []) {
      if (content.type === "output_text" && content.text) parts.push(content.text);
      if (content.type === "text" && content.text) parts.push(content.text);
    }
  }

  if (!parts.length) {
    throw new Error(`No output text found in response: ${JSON.stringify(data).slice(0, 1000)}`);
  }

  return parts.join("");
}

function parseJsonReport(rawText) {
  const candidates = [
    rawText.trim(),
    rawText.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim()
  ];

  const firstBrace = rawText.indexOf("{");
  const lastBrace = rawText.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(rawText.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error("Model returned text that was not valid JSON.");
}

async function outputReport(report, path) {
  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (path) {
    await writeFile(path, text, "utf8");
    console.log(`Wrote ${path}`);
  } else {
    process.stdout.write(text);
  }
}

function buildMockReport(input) {
  return {
    version: "v1-mock",
    idea_parser: {
      project_name: input.project_name || "Untitled",
      category: "AI startup validation",
      target_users: ["独立开发者", "AI 创业者", "学生创业者", "Side Project Builder"],
      core_problem: "创业者常常在未验证需求、获客和付费意愿前就投入开发。",
      solution: "用 AI workflow 快速生成市场、竞品、技术、成本、获客和投资备忘录分析。",
      monetization: input.pricing_model || "Freemium + Pro subscription"
    },
    scorecard: {
      market_demand: {
        score: 7.2,
        weighted_score: 21.6,
        reason: "问题真实，但高频和强付费场景仍需验证。",
        signals: ["AI 工具普及", "独立开发者内容社区增长", "创业验证方法开始产品化"],
        risks: ["用户可能只愿意免费试用", "需求可能偏一次性"]
      },
      competition: {
        score: 6.8,
        weighted_score: 10.2,
        reason: "分析工具容易复制，社区和结果数据资产才是长期壁垒。",
        signals: ["已有英文竞品", "中文差异化仍有空间"],
        risks: ["通用 ChatGPT 可替代部分功能", "评分模型壁垒不强"]
      },
      technical: {
        score: 8,
        weighted_score: 12,
        reason: "文本 workflow 技术可行性高，难点在数据质量和产品闭环。",
        signals: ["单人 1-2 周可做报告 MVP", "可用成熟技术栈"],
        risks: ["报告质量不稳定", "真实数据接入后复杂度上升"]
      },
      distribution: {
        score: 7.2,
        weighted_score: 14.4,
        reason: "目标用户集中在社区和搜索场景，适合内容驱动冷启动。",
        signals: ["SEO 长尾明确", "社群冷启动可快速反馈"],
        risks: ["短视频转化链路较长", "内容供给需要持续"]
      },
      monetization: {
        score: 6.8,
        weighted_score: 13.6,
        reason: "付费意愿存在，但必须证明报告比用户自己问 ChatGPT 更省时、更可信。",
        signals: ["订阅和单次报告都有可能", "企业版可面向孵化器"],
        risks: ["早期付费转化不确定", "单次报告 LTV 有上限"]
      },
      final_score: 71.8,
      rating: "B"
    },
    cost_estimation: {
      monthly_cost_100_users: "$20-$100",
      monthly_cost_1000_users: "$150-$800",
      monthly_cost_10000_users: "$1500-$8000",
      main_cost_drivers: ["模型 token", "搜索 API", "数据库与文件存储", "邮件和支付基础设施"]
    },
    distribution_channels: [
      { name: "小红书", score: 6.5, reason: "适合创业故事和案例，但 B2B 转化链路较长。", starter_strategy: "发布真实 idea 拆解案例。" },
      { name: "SEO", score: 8, reason: "创业想法、竞品分析、MVP 成本等关键词有长尾价值。", starter_strategy: "做可索引的公开案例库。" },
      { name: "社群冷启动", score: 8.2, reason: "能直接接触独立开发者和 AI 创业者，反馈快。", starter_strategy: "在开发者社群提供 20 份免费深度报告。" }
    ],
    monetization: {
      recommended_model: "Freemium + Pro 订阅 + 单次深度报告",
      pricing_hypothesis: "免费 1 次基础评分；Pro 每月 49-99 元；深度报告单次 19-39 元。",
      alternatives: ["企业版给孵化器和高校创业营", "模板和案例库付费"],
      risks: ["免费用户多但付费少", "用户可能只在起项目时使用一次"]
    },
    investment_memo: {
      summary: "IdeaJudge 是面向中文创业者的 AI 创业想法验证工具，早期价值在于降低盲目开发概率。",
      market_opportunity: "中文 AI 创业人群增长带来验证需求，但市场教育仍在早期。",
      competitive_landscape: "英文竞品和通用 AI 工具已存在，真正差异化应来自中文社区、后续跟踪和成功案例数据。",
      technical_plan: "V1 用单体 workflow 生成报告；V2 接入搜索和社区数据；V3 引入多角色辩论。",
      key_risks: ["AI 评分容易被复制", "报告可信度可能不足", "用户可能只愿意免费试用"],
      mvp_roadmap: ["输入表单", "结构化 JSON 报告", "评分卡", "报告历史", "公开案例页"],
      conclusion: "值得继续验证，但不建议一开始重投入社区功能。"
    },
    seven_day_validation_plan: [
      { day: 1, task: "整理 20 个目标用户名单并发起访谈", success_metric: "约到至少 8 个访谈" },
      { day: 2, task: "手工生成 5 份创业想法报告", success_metric: "至少 3 人认为报告有明确帮助" },
      { day: 3, task: "发布 2 篇案例拆解内容", success_metric: "获得 20 个收藏或私信" },
      { day: 4, task: "测试 19 元单次报告预售", success_metric: "获得 3 个付费或强意向" },
      { day: 5, task: "比较用户自己问 ChatGPT 与 IdeaJudge 报告差异", success_metric: "用户能说出 2 个明显优势" },
      { day: 6, task: "定义项目跟踪数据字段", success_metric: "完成 10 个样例项目录入" },
      { day: 7, task: "决定 MVP 范围", success_metric: "明确保留和砍掉的功能清单" }
    ],
    final_decision: {
      verdict: "Validate More",
      reason: "想法方向有需求，但核心壁垒不是评分，而是中文创业数据资产和长期跟踪闭环。",
      killer_question: "用户是否愿意为一份比 ChatGPT 更可信、更省时的验证报告付费？"
    },
    assumptions: ["V1 未联网搜索", "成本为启发式估算", "竞品列表来自用户提供信息和常识判断"]
  };
}

function printHelp() {
  console.log(`Usage:
  node run-ideajudge-agent.mjs --input sample-input.json --out report.json

Options:
  --input <path>  JSON input file. Defaults to sample-input.json
  --out <path>    Write report to file. Defaults to stdout
  --model <name>  OpenAI model. Defaults to IDEA_JUDGE_MODEL or gpt-5-mini
  --api-mode <m>  API mode: responses, chat, or chat-json. Defaults to IDEA_JUDGE_API_MODE or responses
  --mock          Return a local mock report without calling the API
  --help          Show this help
`);
}
