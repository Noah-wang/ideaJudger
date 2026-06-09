# IdeaJudge Agent

![IdeaJudge logo](assets/ideajudge-logo.svg)

**Validate your startup idea before writing code.**

IdeaJudge Agent is a Chinese-first AI startup idea validation workflow. It turns a raw idea into a structured report covering market demand, competitors, technical difficulty, cost, distribution, monetization, scoring, and a YC-style investment memo.

![IdeaJudge hero](assets/ideajudge-hero.svg)

[![Node 18+](https://img.shields.io/badge/node-18%2B-2f8f68)](https://nodejs.org/)
[![OpenAI Responses API](https://img.shields.io/badge/OpenAI-Responses%20API-111827)](https://platform.openai.com/docs/api-reference/responses/create)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Status](https://img.shields.io/badge/status-V1%20Agent-orange)](#roadmap)

## Why IdeaJudge

Most founders do not fail because they cannot build. They fail because they build too early.

IdeaJudge helps builders answer one sharper question:

> Is this idea worth 1, 3, or 6 months of work?

It is not a forum.  
It is not a generic chatbot.  
It is an AI idea validation platform core.

## Launch Metrics

These are product capability metrics, not fake traction numbers.

| Metric | Value |
| --- | ---: |
| Validation workflow steps | 9 |
| Scoring dimensions | 5 |
| Final verdict options | 3 |
| Cost tiers estimated | 100 / 1,000 / 10,000 users |
| Default output format | Structured JSON |
| First validation plan | 7 days |
| Target run time | About 5 minutes |

## What It Analyzes

- Market demand
- Direct and indirect competitors
- Differentiation opportunities
- Technical feasibility
- MVP development timeline
- Cost at different user scales
- Distribution channels
- Monetization model
- Final score and rating
- YC-style investment memo
- 7-day validation plan

## Agent Workflow

```mermaid
flowchart LR
  A["Startup Idea"] --> B["Idea Parser"]
  B --> C["Market Agent"]
  C --> D["Competitor Agent"]
  D --> E["Technical Agent"]
  E --> F["Cost Agent"]
  F --> G["Distribution Agent"]
  G --> H["Monetization Agent"]
  H --> I["Scoring Agent"]
  I --> J["Investment Memo"]
```

## Quick Start

Clone the repository, then run the mock mode first. Mock mode does not call the OpenAI API.

```bash
npm run mock
```

Run the local test suite:

```bash
npm test
```

Or run the script directly:

```bash
node run-ideajudge-agent.mjs --mock --input sample-input.json --out report.mock.json
```

To call the OpenAI Responses API:

```bash
export OPENAI_API_KEY="your_api_key"
npm run judge
```

Choose a model:

```bash
node run-ideajudge-agent.mjs \
  --model gpt-5-mini \
  --input sample-input.json \
  --out report.json
```

## Input

Edit `sample-input.json`:

```json
{
  "project_name": "IdeaJudge",
  "one_liner": "中文 AI 创业想法验证平台，帮助创业者在写代码前判断想法是否值得投入。",
  "target_users": "独立开发者、AI 创业者、学生创业者、Side Project Builder",
  "pricing_model": "Freemium + Pro 订阅，高级报告和项目跟踪收费",
  "motivation": "很多人花几个月做产品后才发现没人需要，希望先用 AI 和社区数据做验证。"
}
```

## Output

The Agent returns JSON matching `schema.json`.

Top-level fields:

- `idea_parser`
- `scorecard`
- `cost_estimation`
- `distribution_channels`
- `monetization`
- `investment_memo`
- `seven_day_validation_plan`
- `final_decision`
- `assumptions`

## Example Verdict

```json
{
  "final_score": 71.8,
  "rating": "B",
  "verdict": "Validate More",
  "killer_question": "用户是否愿意为一份比 ChatGPT 更可信、更省时的验证报告付费？"
}
```

## Positioning

IdeaJudge is designed for:

- 独立开发者
- AI 创业者
- 学生创业者
- Side Project Builder
- Incubator and hackathon teams

The long-term differentiation is not only AI scoring. Scoring is easy to copy.

The stronger moat is:

```text
AI scoring
+ community voting
+ project follow-up tracking
+ success case database
```

## Current Limitation

V1 does not browse the web. Market, competitor, and cost estimates are AI-generated assumptions. Treat them as a validation starting point, not as verified market research.

The V2 direction is to add real search signals from:

- [Tavily](https://www.tavily.com/)
- [Reddit](https://www.reddit.com/)
- [GitHub API](https://docs.github.com/en/rest)
- [Product Hunt](https://www.producthunt.com/)
- [OpenAI web search](https://platform.openai.com/docs/guides/tools-web-search)

## Roadmap

- V1: Single-agent structured validation workflow
- V2: Web search and source citations
- V3: AI VC Panel with YC Partner, CTO, PM, and Growth Lead debate
- V4: Public idea pages, community voting, and project follow-up tracking
- V5: Success case database and benchmark scoring model

## Project Files

```text
.
├── README.md
├── LICENSE
├── package.json
├── agent-prompt.md
├── schema.json
├── sample-input.json
├── run-ideajudge-agent.mjs
├── test
│   └── run-tests.mjs
└── assets
    ├── ideajudge-logo.svg
    └── ideajudge-hero.svg
```

## License

MIT
