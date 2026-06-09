# IdeaJudge Agent

![IdeaJudge logo](assets/ideajudge-logo.svg)

**写代码之前，先验证你的创业想法。**

IdeaJudge Agent 是一个中文优先的 AI 创业想法验证 Agent。它可以把一个粗糙的创业想法转换成结构化报告，覆盖市场需求、竞品、技术难度、成本、获客、商业模式、综合评分和 YC 风格投资备忘录。

[English](README.en.md)

![IdeaJudge hero](assets/ideajudge-hero.svg)

[![Node 18+](https://img.shields.io/badge/node-18%2B-2f8f68)](https://nodejs.org/)
[![OpenAI Responses API](https://img.shields.io/badge/OpenAI-Responses%20API-111827)](https://platform.openai.com/docs/api-reference/responses/create)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Status](https://img.shields.io/badge/status-V1%20Agent-orange)](#路线图)

## 为什么做

很多创业项目失败，不是因为做不出来，而是因为太早开始做。

IdeaJudge 想帮创业者先回答一个更重要的问题：

> 这个想法到底值不值得投入 1 个月、3 个月，甚至 6 个月？

它不是论坛。  
它不是普通聊天机器人。  
它是一个 AI Idea Validation Platform 的核心 Agent。

核心理念：

```text
Validate First.
Build Second.
```

## 宣传数据

这些是产品能力数据，不是假装已有用户或收入的宣传数字。

| 指标 | 数值 |
| --- | ---: |
| 验证流程步骤 | 9 |
| 评分维度 | 5 |
| 最终决策类型 | 3 |
| 成本估算规模 | 100 / 1,000 / 10,000 用户 |
| 默认输出格式 | 结构化 JSON |
| 首轮验证计划 | 7 天 |
| 目标分析耗时 | 约 5 分钟 |

## 它会分析什么

- 市场需求
- 直接竞品和间接竞品
- 差异化机会
- 技术可行性
- MVP 开发周期
- 不同用户规模下的成本
- 获客渠道
- 商业模式
- 最终评分和评级
- YC 风格投资备忘录
- 7 天验证计划

## Agent 工作流

```mermaid
flowchart LR
  A["创业想法"] --> B["Idea Parser"]
  B --> C["Market Agent"]
  C --> D["Competitor Agent"]
  D --> E["Technical Agent"]
  E --> F["Cost Agent"]
  F --> G["Distribution Agent"]
  G --> H["Monetization Agent"]
  H --> I["Scoring Agent"]
  I --> J["Investment Memo"]
```

## 快速开始

先跑 mock 模式。mock 不会调用 OpenAI API。

```bash
npm run mock
```

运行本地测试：

```bash
npm test
```

也可以直接运行脚本：

```bash
node run-ideajudge-agent.mjs --mock --input sample-input.json --out report.mock.json
```

调用 OpenAI Responses API：

```bash
export OPENAI_API_KEY="your_api_key"
npm run judge
```

如果你使用的是兼容 OpenAI API 的第三方网关，可以指定 base URL：

```bash
export OPENAI_API_KEY="your_api_key"
export OPENAI_BASE_URL="https://your-provider.example/v1"
npm run judge
```

如果网关只兼容 Chat Completions，可以切换 API mode：

```bash
IDEA_JUDGE_API_MODE=chat npm run judge
```

如果网关不支持 `json_schema`，可以使用更宽松的兼容模式：

```bash
IDEA_JUDGE_API_MODE=chat-json npm run judge
```

指定模型：

```bash
node run-ideajudge-agent.mjs \
  --model gpt-5-mini \
  --input sample-input.json \
  --out report.json
```

## 输入格式

编辑 `sample-input.json`：

```json
{
  "project_name": "IdeaJudge",
  "one_liner": "中文 AI 创业想法验证平台，帮助创业者在写代码前判断想法是否值得投入。",
  "target_users": "独立开发者、AI 创业者、学生创业者、Side Project Builder",
  "pricing_model": "Freemium + Pro 订阅，高级报告和项目跟踪收费",
  "motivation": "很多人花几个月做产品后才发现没人需要，希望先用 AI 和社区数据做验证。"
}
```

## 输出格式

Agent 会输出符合 `schema.json` 的结构化 JSON。

顶层字段包括：

- `idea_parser`
- `scorecard`
- `cost_estimation`
- `distribution_channels`
- `monetization`
- `investment_memo`
- `seven_day_validation_plan`
- `final_decision`
- `assumptions`

## 示例结论

```json
{
  "final_score": 71.8,
  "rating": "B",
  "verdict": "Validate More",
  "killer_question": "用户是否愿意为一份比 ChatGPT 更可信、更省时的验证报告付费？"
}
```

## 产品定位

IdeaJudge 面向：

- 独立开发者
- AI 创业者
- 学生创业者
- Side Project Builder
- 孵化器和黑客松团队

真正的差异化不应该只放在 AI 评分上。评分模型容易被复制。

更长期的壁垒应该是：

```text
AI 评分
+ 社区投票
+ 项目后续跟踪
+ 成功案例数据库
```

## 当前限制

V1 暂时不联网搜索。市场、竞品和成本估算都属于 AI 初步假设，应该被当成验证起点，而不是已验证的市场研究报告。

V2 计划加入真实搜索信号：

- [Tavily](https://www.tavily.com/)
- [Reddit](https://www.reddit.com/)
- [GitHub API](https://docs.github.com/en/rest)
- [Product Hunt](https://www.producthunt.com/)
- [OpenAI web search](https://platform.openai.com/docs/guides/tools-web-search)

## 路线图

- V1：单体 Agent 结构化验证流程
- V2：联网搜索和来源引用
- V3：AI VC Panel，多角色辩论
- V4：公开想法页、社区投票、项目后续跟踪
- V5：成功案例数据库和基准评分模型

## 项目结构

```text
.
├── README.md
├── README.en.md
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
