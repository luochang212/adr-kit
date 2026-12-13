# ADR Kit 文档

ADR Kit 把架构决策变成纯 Markdown 文件，并带有机检生命周期。

| 文档 | 内容 |
| --- | --- |
| [cli.md](zh/cli.md) | CLI 命令参考 |
| [record-format.md](zh/record-format.md) | ADR 文件格式与校验规则 |
| [workflow.md](zh/workflow.md) | 从提案到决策的生命周期 |
| [recording-evaluation.md](recording-evaluation.md) | 记录价值判断的 agent 行为验收场景（英文）；不是已实测的质量结论 |
| [upgrading.md](zh/upgrading.md) | 升级说明：受支持的升级路径与各项破坏性变更 |
| [release.md](release.md) | adr-kit 发布流程：对通用 npm-release skill 的项目特定覆盖 |
| [atlas-themes.md](atlas-themes.md) | 决策档案主题契约：Folio 与 Signal 行为共享、表现分离（英文） |
| [reviews/](reviews/) | 历轮整仓 review、worth-fix 与复盘的逐轮记录 |
| [research/peer-adr-tools.md](research/peer-adr-tools.md) | 同类 ADR 工具：它们做什么，本项目借鉴什么（英文） |
| [research/agent-adr-competitors.md](research/agent-adr-competitors.md) | Coding Agent ADR 竞品：机制核验与可借鉴候选（中文，2026-10-14） |

被 README 或 site 引用的四份文档（`cli`、`record-format`、`workflow`、
`upgrading`）维持中英双语：英文版在 `docs/`，中文版在 `docs/zh/`。本索引
与其余仅供内部阅读的文档只保留一份中文，不设英文对照（ADR 53）。
