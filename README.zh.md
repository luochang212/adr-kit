<div align="right">
  <a title="English" href="https://github.com/luochang212/adr-kit/blob/main/README.md"><img src="https://img.shields.io/badge/-English-545759?style=for-the-badge" alt="English" /></a>
  <a title="简体中文" href="https://github.com/luochang212/adr-kit/blob/main/README.zh.md"><img src="https://img.shields.io/badge/-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-A31F34?style=for-the-badge" alt="简体中文"></a>
</div>

# ADR Kit

<p>
  <a href="https://www.npmjs.com/package/adr-kit"><img src="https://img.shields.io/npm/v/adr-kit?style=flat-square&color=0e7490" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/adr-kit"><img src="https://img.shields.io/npm/dm/adr-kit?style=flat-square&color=0e7490" alt="npm downloads" /></a>
  <a href="https://github.com/luochang212/adr-kit/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/adr-kit?style=flat-square&color=0e7490" alt="license" /></a>
  <a href="https://zread.ai/luochang212/adr-kit"><img src="https://img.shields.io/badge/%E2%80%8B-zread-0e7490?style=flat-square&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAxNiAxNiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTQuOTYxNTYgMS42MDAxSDIuMjQxNTZDMS44ODgxIDEuNjAwMSAxLjYwMTU2IDEuODg2NjQgMS42MDE1NiAyLjI0MDFWNC45NjAxQzEuNjAxNTYgNS4zMTM1NiAxLjg4ODEgNS42MDAxIDIuMjQxNTYgNS42MDAxSDQuOTYxNTZDNS4zMTUwMiA1LjYwMDEgNS42MDE1NiA1LjMxMzU2IDUuNjAxNTYgNC45NjAxVjIuMjQwMUM1LjYwMTU2IDEuODg2NjQgNS4zMTUwMiAxLjYwMDEgNC45NjE1NiAxLjYwMDFaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00Ljk2MTU2IDEwLjM5OTlIMi4yNDE1NkMxLjg4ODEgMTAuMzk5OSAxLjYwMTU2IDEwLjY4NjQgMS42MDE1NiAxMS4wMzk5VjEzLjc1OTlDMS42MDE1NiAxNC4xMTM0IDEuODg4MSAxNC4zOTk5IDIuMjQxNTYgMTQuMzk5OUg0Ljk2MTU2QzUuMzE1MDIgMTQuMzk5OSA1LjYwMTU2IDE0LjExMzQgNS42MDE1NiAxMy43NTk5VjExLjAzOTlDNS42MDE1NiAxMC42ODY0IDUuMzE1MDIgMTAuMzk5OSA0Ljk2MTU2IDEwLjM5OTlaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik0xMy43NTg0IDEuNjAwMUgxMS4wMzg0QzEwLjY4NSAxLjYwMDEgMTAuMzk4NCAxLjg4NjY0IDEwLjM5ODQgMi4yNDAxVjQuOTYwMUMxMC4zOTg0IDUuMzEzNTYgMTAuNjg1IDUuNjAwMSAxMS4wMzg0IDUuNjAwMUgxMy43NTg0QzE0LjExMTkgNS42MDAxIDE0LjM5ODQgNS4zMTM1NiAxNC4zOTg0IDQuOTYwMVYyLjI0MDFDMTQuMzk4NCAxLjg4NjY0IDE0LjExMTkgMS42MDAxIDEzLjc1ODQgMS42MDAxWiIgZmlsbD0iI2ZmZiIvPgo8cGF0aCBkPSJNNCAxMkwxMiA0TDQgMTJaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00IDEyTDEyIDQiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIxLjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K&logoColor=ffffff" alt="zread" /></a>
  <a href="https://github.com/luochang212/adr-kit/actions/workflows/ci.yml"><img src="https://github.com/luochang212/adr-kit/actions/workflows/ci.yml/badge.svg" alt="ci" /></a>
</p>

<p>
  <img src="./assets/readme-banner.png" alt="ADR Kit" width="100%" />
</p>

ADR Kit 用纯 Markdown 记录架构决策，并以四个目录表示完整生命周期：`proposed/` 是未交付提案，`implemented/` 是已交付且仍有指导意义的决策，`rejected/` 保存待避免的反例（正式否决），`archived/` 保存最低价值的已退役历史。它是独立的、面向人与 agent 的决策记录工具。

- 纯 Markdown 与 YAML front matter
- 一个选择一个文件，含明确的备选
- 仅在工作交付时分配稳定 ADR 编号
- 面向 agent 与人类

## 为什么只记录关键决策

当前行为以代码和运行结果为准。但额外维护一份文档是有代价的：它需要时间和精力，也会逐渐过时。只有当一份记录长期带来的收益高于编写、阅读和维护它的成本时，它才值得存在。这就是为什么我们只记录关键决策。

想象项目第一天，你做了一个极为根本、影响很广的决策。当时它可能只存在于你的脑中：为什么要划这条边界，为什么宁愿接受一个限制，也不采用另一个看似更简单的方案。如果没有主动记录，代码可能留下选择的结果，却没有显式留下这些理由。

等项目长到十万行代码，再想从实现中猜回当初的意图就很麻烦了。此时，一个新决策可能和早期的选择冲突，却没有一处明确的记录提醒你：这里曾经有一个需要考虑的约束。两个局部合理的实现可能因此变得整体不一致，造成 bug，甚至成为反复产生 bug 的温床。

ADR 保留的是这些难以从代码中还原、却会持续影响未来工作的理由。后来的你或 agent 才能发现冲突，判断旧约束是否仍然成立；如果需要改变，也能明确替换它，并调整受影响的实现。普通修复、局部重命名，以及代码和测试已经充分说明的实现细节，通常无需额外记录。

## 快速开始

需要 Node.js 24.22 或更新版本。npm 包名是 `adr-kit`，它安装的命令是 `adrkit`。

```bash
npm install -g adr-kit
cd your-project
adrkit init
```

初始化会将工作流技能安装到 `.agents/`；使用 `adrkit init --tools claude` 可额外生成 `.claude/` 副本。阅读已安装的 `adrkit-init` 技能，将其中的告知段落按仓库语言加入 `AGENTS.md`——模板内含中文与英文两版，其他语言由中文版翻译而来——并保留现有项目规则。段落让 agent 知道工具存在、什么值得记录；是否使用、何时使用由它们自行判断。`AGENTS.md` 由你编辑，CLI 不会改写它。后续工作流见[告诉 Agent](#告诉-agent)。

已有项目需要刷新集成时使用 `adrkit update`。`adrkit instructions` 显示下一步，并在已安装集成但 `AGENTS.md` 未提及 `adrkit` 时主动提供该段落。

```bash
adrkit propose "使用 SQLite 存储会话"
# 填写提案，实际交付后：
adrkit implement "使用 SQLite 存储会话" --raised-by human --decided-by human
adrkit validate
```

ADR Kit 是 agent 自主选用的小笔记本，不是改动流水账。保留代码、测试和已有文档无法可靠解释的重要约束与理由，尤其是只存在于用户会话中的上下文。综合重要性、影响面、长期性、不易腐烂与隐蔽性判断，不机械评分。普通升级和视觉微调通常无需记录，已有记录也不构成继续记录同类改动的先例。Grilling 使用相同标准，详见[何时记录](docs/zh/workflow.md#何时记录)。

已交付但尚未记录的选择可直接用 `adrkit record "<标题>" --raised-by human --decided-by human`。任务进行中遇到值得先记下、但还不值得展开成记录形态的选择时，`adrkit note "<一行>"` 把带时间戳的一行写进 `adr/notes.md`。这一行在生命周期之外，`adrkit validate` 忽略它，`adrkit list` 和 `adrkit instructions` 会计数显示，直到它被成形或删除。

```text
adr/
├── config.yaml
├── README.md
├── proposed/       # 按日期命名，未编号，尚未交付
├── implemented/    # 已编号、已交付，当前指导
├── rejected/       # 按日期命名，待避免的反例
└── archived/       # 保留编号，已退役历史
```

未提交的提案只是本地工作树草稿；Git 提交后成为共享提案，不另设 `.drafts/`。讨论已定方向但尚未交付时仍在 `proposed/`。正式否决用 `adrkit reject --reason` 记为稳定的反例终态：保留它，只有当另一条记录接管了它挡住的错误时才移除（否决记录无编号，因此移除一条多余的否决不会腾出可复用的编号）。完整替代用 `adrkit supersede --by` 并自动归档旧记录；当现状已有其他权威来源、原决策不再指导未来时，可用 `adrkit archive --reason` 归档。不要按年龄或配额归档；一条本不该存在的记录——噪声、重复、把常规修改误记成决策、重评后退役的记账条目——用 `adrkit delete` 删除：代码仍在引用或其他记录仍提及它时命令会拒绝执行，归档记录同样受此检查。部分替代仍保留有效的现行记录。两次转移都把归档记录当作普通的 Git 跟踪历史；既没有封存仪式，也没有单独的封存清单。`adrkit validate` 像检查其他记录一样检查它，后续修改由 Git 记录。

## 告诉 Agent

`adr/` 保存着应当指导未来工作的决策；`adrkit` 让任何 agent 都能看到它们。可选的 `AGENTS.md` 段落告知命令与记录标准——是否以及何时回顾既有决策是 agent 自己的判断。使用方式：`adrkit list` 显示清单，`adrkit relevant <path>` 检索通过 `paths:` 限定管辖具体文件的记录。`adrkit-init` 指导配置，`adrkit update` 刷新已安装技能。创建记录前，先与涉及同一选择的现行记录比较，未交付的完整替代先链接意图并保留旧权威，交付时在同次变更中用 `adrkit supersede --by` 解析；交付或审查时用 `adrkit-implement` 和 `adrkit-review` 技能保持实现事实与已交付代码一致。代码实现某条决策时，在注释里用 `@adr <编号>` 引用它；引用失效会让 `adrkit validate` 失败。


`adrkit show <name>` 展示完整记录主体，省略可选的 `## Deliberation` 附录。需要原始推演时，读取输出路径对应的源文件。

实际变更可用 `adrkit relevant --base <git-ref>` 检索指定提交到工作区的变化
（含未忽略的未跟踪文件），或用 `adrkit relevant --staged` 只看暂存区。
三种输入互斥，保留删除与重命名的新旧路径。目录搜索不完整会输出诊断并以非零退出。
范围命中不等于完整上下文：没有 `paths` 的现行记录会提示数量，仍需 `list`
与完整阅读。详见[检索合同](docs/zh/cli.md#按变更检索决策)。

## 决策档案

一个离线 HTML 文件，汇集决策地图、编号时间线、引用与替代关系链，以及可搜索的全部生效与归档记录，正文完整展示。两种主题共享这些能力，不需要服务器，也不依赖 CDN。

[预览 ADR Kit 的档案主题 →](https://luochang212.github.io/adr-kit/decisions/) 每份档案都从本仓库的 `adr/` 重新构建，并固定到构建提交。两种主题均提供在线预览：点击下方主题名称直接体验，点击截图查看大图。

| 主题 | 预览 |
| :--- | :--- |
| **[Folio](https://luochang212.github.io/adr-kit/decisions/folio.html)** | [![Folio：暖纸色、编辑式排版与决策统计](./assets/decision-atlas-folio.zh.png)](./assets/decision-atlas-folio.zh.png) |
| **[Signal](https://luochang212.github.io/adr-kit/decisions/signal.html)** | [![Signal：深色档案桌面与可交互的决策卡片堆叠](./assets/decision-atlas-signal.zh.png)](./assets/decision-atlas-signal.zh.png) |

省略主题即渲染 Signal；指定 `--theme random` 时在生成时对 Folio、Signal 公平掷骰（各 50%）一次。明确指定时遵循选择；更新已有档案时保留原主题，除非要求更换或重新随机。主题固定在 HTML 中，刷新页面不会改变。

```bash
adrkit atlas --lang zh --out decisions.html
adrkit atlas --theme folio --lang zh --out folio.html
adrkit atlas --theme signal --lang zh --out signal.html
```

档案界面默认英文，以上命令用 `--lang zh` 生成中文界面；CLI 输出和错误信息仍为英文。也可以把这句话交给 agent：

> 使用 `adrkit-visualize` 技能，从 `adr/implemented/` 与 `adr/archived/` 生成本仓库可浏览的中文决策档案。归档正文全文展示，并把页面固定到当前提交。

只需要更小的视图时，`adrkit atlas --map --format html` 生成独立决策地图，`adrkit atlas --record <N>` 查看单条决策的 deliberation tree。主题仅适用于完整档案，详细选择规则和共有能力见[主题规格](docs/atlas-themes.md)。

## 命令

```text
adrkit init [path] [--tools <list>] [--workflows <list>]
adrkit propose <title>
adrkit note <text>
adrkit implement <name> --raised-by <human|agent> --decided-by <human|agent>
adrkit record <title> --raised-by <human|agent> --decided-by <human|agent>
adrkit reject <name> --reason <text>
adrkit archive <name> --reason <text>
adrkit supersede <old> --by <new>
adrkit delete <name>
adrkit list
adrkit relevant [<path>... | --base <git-ref> | --staged]
adrkit show <name>
adrkit status
adrkit instructions
adrkit validate [<name> | --all]
adrkit update [--tools <list>] [--workflows <list>]
adrkit config
adrkit hook <install|uninstall|run>
adrkit atlas [--out <path>] [--map | --record <name>] [--lang <en|zh>] [--theme <folio|signal|random>] [--format <mermaid|dot|text|html>] [--formal-only]
adrkit completion <bash|zsh|fish>
adrkit version
adrkit help
```

默认把集成安装到 `.agents/`；`--tools claude` 另装 `.claude/`，`--tools none` 不安装。可用 `--workflows init,propose,implement,validate` 选子集。

`adrkit hook install` 让当前克隆选择启用 pre-commit 检查：暂存记录或 `@adr` 引用存在客观错误、暂存删除仍有引用的决策（编号与归档记录同受此查；保留编号的改名、不搁浅任何引用的 `adrkit delete` 不受影响），暂存删除了某记录字面 `paths` 条目指名的文件（glob 作用域继续管辖其余文件）时拦下提交，否则列出管辖这些改动的生效决策，并提醒保留现有来源无法表达的重要上下文；普通改动无需记录或 note。`adrkit hook uninstall` 只移除 adr-kit 写入的钩子；`git commit --no-verify` 可单次绕过。

## 记录格式

每条记录必填一句 `description`，说明什么情况下值得阅读。旧 `tags` 字段和 `atlas --tag` 筛选已移除；地图按生命周期区分样式。旧记录需要补写描述，不能把标签机械转换成描述。详见[升级说明](docs/zh/upgrading.md)。

已交付决策在 `adr/implemented/N-slug.md`：

```markdown
---
status: implemented
date: 2026-09-25
description: 修改会话持久化或数据库部署约束时阅读。
raised-by: human
decided-by: human
created: 2026-09-24
---

# ADR: 1 使用 SQLite 存储会话

## Problem

...

## Decision

...

## Alternatives considered

...

## Consequences

...
```

提案按日期命名，使用 `Problem`、`Proposal`、`Alternatives considered`、`Acceptance criteria`、`Risks`。`date` 在每次生命周期转移时由 CLI 写入；`created` 保留创建日期。`raised-by` 与 `decided-by` 分别声明谁提出、谁定下已交付选择，不表示谁运行命令或批准部署。CLI 不能验证交付或来源。`description` 是必填的单行描述，说明什么情况下值得阅读；标题说明选择，描述帮助判断适用性。可选 `paths: [src/core/**]` 把记录限定到它管辖的文件：仓库相对路径 glob，`**` 跨目录、`*` 不跨目录、`?` 匹配单字符。`adrkit relevant <path>...` 按阅读姿态列出管辖某文件或目录的记录；范围检索不是全文搜索，没有 `paths` 的记录永不匹配。`adrkit validate` 检查全部四个目录、拒绝目录之外的记录，并要求每个条目的静态目录锚点（无通配符时为完整路径）存在，重命名后校验会失败，范围不会悄悄悬空。尾斜杠、开头的 `./`、首尾空白、重复斜杠（`src//core/**`）、裸 `.`、字面目录名（如 `src`）以及文件下的通配符（如 `package.json/**`）也会被拒绝：它们都能通过校验却永不命中文件，目录范围请写 `src/**`，整个仓库请写 `**`，单个文件直接写其完整路径。归档记录也是普通记录：同样适用格式、路径与引用校验，之后的格式迁移就是一次普通的 Git 提交。新模板未填完时按预期失败；必备小节只有标记——HTML 标签或实体、分隔线、引用符——视同为空。

`adrkit implement` 会把提案的 `## Acceptance criteria` 与 `## Risks` 原样折叠为 `## Consequences` 下的 `### Verification` 与 `### Trade-offs`；implemented 记录不得在 Consequences 下保留旧 H3 标题。CLI 不能改写正文，因此折叠时会输出提醒：带过去的文字读起来仍像提案，需要改写为现在时的已交付事实。后续决策的修订收录在 `## Consequences` 末尾的 `### Later changes` 小节；每条以 `**Amended by ADR N:**` 开头是便于阅读的约定，不是校验规则。

implemented 记录可以更新路径、符号、默认值等已交付事实，但不可悄悄重写选择或理由。实现自由范围内的变化若未使实际陈述失真就无需同步；被记录的选择改变应新建记录并建立关系。完整替代写入 `superseded-by: N`，旧记录移入 `archived/`；归档记录保持编号，只作历史参考。决策地图包含编号历史，可选 `## Deliberation` 附录保留 deliberation tree。

### 在代码中引用决策

代码或配置文件的注释可以指回它遵循的决策：

```ts
// @adr 14：路径必须保持仓库相对
export function scope() { /* ... */ }
```

`adrkit validate` 会扫描代码与配置文件（不扫描 Markdown）中的
`@adr <编号>`：记录不存在、已被替代（会报出替代者）、已归档，或引用文件不在该
记录的 `paths` 内时校验失败。引用是可选的，只检查已经写下的那些；报错会给出
行号，因此失效引用会让 CI 直接指出取代它的决策。记录正文之间用 `ADR-12`、
`ADR 4` 或 `ADR12` 互相引用；指向不存在编号的正文引用会让
`adrkit validate --all` 失败。逐条与整仓的完整检查清单见
[CLI 参考](docs/zh/cli.md#校验覆盖面)。

详见[记录格式](docs/zh/record-format.md)、[工作流](docs/zh/workflow.md)与[CLI 参考](docs/zh/cli.md)。

## 稳定性

ADR Kit 尚未稳定，且有意破坏：版本可能变更记录格式或命令面，不承诺前向兼容。旧版本写下的记录不保证继续通过校验，也不是每次破坏都有机械迁移方案。升级是受支持的路径：先 `adrkit update`，再在仓库运行 `adrkit validate --all`，校验错误会指出变化所在；归档记录只通过有意且说明原因的提交修改。逐项升级说明见[升级指南](docs/zh/upgrading.md)，全部变更及其所属版本见[更新日志](CHANGELOG.md)。

## 灵感来源

[DeepSeek Harness Agent Notes](https://github.com/deepseek-ai/deepseek-harness) 启发了生命周期目录及 proposed、implemented、rejected、archived 的语义。ADR Kit 保留自身的来源声明、稳定编号、校验、deliberation tree 和决策地图。OpenSpec 不是运行时或治理依赖。

## 开发

```bash
npm install
npm run typecheck
npm test
npm run build
```

修改 workflow 正文与描述时，只编辑 `src/core/tool-integrations.ts`，再运行 `npm run build` 生成并提交 `skills/*/SKILL.md`。支持资源仍直接维护。详见[技能源文件说明](skills/README.md)。

## 许可证

MIT
