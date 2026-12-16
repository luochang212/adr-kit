# 记录格式

ADR Kit 用 YAML front matter 加 Markdown 正文，并按生命周期分目录：

| 目录 | 状态 | 文件名 | 含义 |
| --- | --- | --- | --- |
| `adr/proposed/` | `proposed` | `YYYY-MM-DD-slug.md` | 未交付提案 |
| `adr/implemented/` | `implemented` | `N-slug.md` | 已交付、仍指导当前工作 |
| `adr/rejected/` | `rejected` | `YYYY-MM-DD-slug.md` | 正式否决（反例库） |
| `adr/archived/` | `implemented` 或 `superseded` | `N-slug.md` | 已退役历史 |

front matter 的规范顺序是 `status`、`date`、`description`、`raised-by`、
`decided-by`、`created`、`superseded-by`、`reason`、
`archived`、`archive-reason`、`paths`，只写适用字段。`date` 在每次生命周期
转移时由机器写入；`created` 保留出生日期，必填、须为真实日历日期且不得晚于 `date`；`archived` 是归档日期，
归档时与 `date` 相同。记录不携带 git 出处：原 `commit` 字段已移除，
决策落在哪个提交由 Git 历史来讲述。
头部后必须空一行，再写 `# ADR: <标题>`；已编号决策为
`# ADR: N <标题>`。

四个目录也是一份上下文预算：`implemented/` 是现行权威、需完整阅读；
`proposed/` 是意图、需检查；`rejected/` 是反例、需检查；`archived/`
是最低价值的已退役历史、默认不读。

提案需要 `Problem`、`Proposal`、`Alternatives considered`、
`Acceptance criteria`、`Risks`。已实施决策需要 `Problem`、
`Decision`、`Alternatives considered`、`Consequences`，不得保留提案期
章节。归档决策保留同样的决策形状，和其他记录一样按当前格式校验；之后的
格式变化就是一次普通迁移提交。晋升时，提案的
`## Acceptance criteria` 与 `## Risks` 会折叠为
`## Consequences` 下的 `### Verification` 与 `### Trade-offs`；implemented
记录不得在 Consequences 下直接保留旧的 `### Acceptance criteria` 或
`### Risks`。该检查忽略围栏代码与 HTML 注释，且只作用于 implemented 记录。
被后续决策修订的记录保留原文，并可在 `## Consequences` 末尾携带
`### Later changes` 小节。每条以 `**Amended by ADR N:**` 开头、写明现在的
运行方式并说明上文哪些保持不变，是便于阅读的约定而非机检格式：
`adrkit validate` 不会管这里的写法。否决提案保留问题、方案和备选，并写入非空 `reason`，标明它挡住的
诱惑性错误；该记录是稳定终态，只有当另一条记录接管了这个错误时才移除。新模板未填实质内容时，`validate`
按预期失败；HTML 注释不算正文。注释或围栏示例中的标题不构成章节，
围栏示例里的注释标记是字面文本。`implement` 在删除提案之前先校验生成的
决策，拒绝与规范章节冲突的自定义标题。

每个必备章节都必须有 HTML 注释和围栏示例之外的实际正文；单独出现的标记——HTML
标签或实体、分隔线、引用符——不算正文。特别是已实施与
归档决策的 `Consequences`，以及提案的 `Acceptance criteria`、`Risks`，
都不可仅留空标题或模板注释。这是 0.29.0 之后的校验收紧：旧记录缺少实质
内容时需由作者补写，不能靠占位文字或机械改写解决。
运行 `adrkit validate --all` 检查；修改归档须在提交中说明原因。`reject`
按否决记录的要求校验，同样检查正文引用，不强求补写验收条件或风险，且保留原有的
这些章节，包括未完成的笔记。

编号决策必须写 `raised-by` 和 `decided-by`；未编号提案和否决记录禁止这
两个字段。取值为 `human` 或 `agent`，分别声明谁提出、谁的判断定下选择。
人仅放行 agent 的选择仍算 agent。CLI 只记录声明，不能推断或验证来源与交付。

完整替代时，`supersede` 写入 `status: superseded`、
`superseded-by: N` 及归档元数据，再将旧编号记录移至 `archived/`。替代链
必须无缺失、无环，终点是 implemented 决策。`archive` 为不再指导工作的
implemented 决策写 `archived` 和 `archive-reason`；原 `status` 保留
implemented，表示历史上的交付状态。编号始终稳定。每条记录必须有非空的单行 `description`，说明主题和适用情境；描述不代替正文阅读。旧 `tags` 字段已移除，校验会报告未知字段。可选 `## Deliberation` 以嵌套 Markdown 列表保存决策背后的
deliberation tree：`- Q: <问题> [settled]` 与 `- <选项> [rejected] (recommended) — <理由>`，
后续问题嵌在提出它的节点下。`-`、`*`、`+` 都可作为项目符号；`[settled]`、
`[rejected]`、`[open]` 是状态，`(recommended)` 标记推荐项，破折号后的文字是
理由；围栏示例与 HTML 注释不算节点。`adrkit atlas --record <name>` 渲染该树；
章节有内容却没有列表项时会按期望形状报错，而不是画一棵空树。`adrkit validate`
检查四个目录，拒绝编号重复、日期错误、目录与状态不匹配、四个目录之外的记录，以及悬空引用：记录正文可以用 `ADR-12`、`ADR 4` 或 `ADR12` 引用决策，指向不存在的编号会让整仓校验失败。

可选 `paths` 把记录限定到它管辖的文件。描述说明适用情境，`paths` 回答「哪些决策管辖这个文件？」。条目为不重复的仓库相对
glob，使用正斜杠；`**` 跨目录分隔符，`*` 不跨目录，`?` 匹配单个字符，
其余字节按字面匹配（不支持大括号展开与字符类）；以 `*` 开头的条目在
YAML flow 写法中需要引号（`paths: ["**/*.ts"]`）。`adrkit relevant
<path>...` 按阅读姿态列出管辖给定文件或目录的记录；归档记录是已退役历史、
默认不检索，没有 `paths` 的记录永不匹配，因为范围检索不是全文搜索。该字段
在每次生命周期转移和提案晋升时保留。`adrkit validate` 拒绝空条目、重复
条目、绝对路径、含 `..` 的条目、反斜杠、首尾空白、重复斜杠（`src//core/**`）、
裸 `.`（整个仓库请写 `**`）、字面目录名（`src` 只指目录本身，不含其中文件；请写 `src/**`）、
文件下的通配符（`package.json/**` 会通过校验却永不命中文件，请直接写该文件）、
尾斜杠（目录范围请写 `src/**`；`src/` 只匹配字面名字，会通过校验却永不命中文件）、
以 `./` 开头的条目（条目是仓库相对路径；`./src/**` 会通过校验却永不命中），以及静态目录锚点在仓库中不存在的条目（第一个通配符之前的完整目录组件；
无通配符时为完整路径，`src/cli*.ts` 检查 `src`）。这项检查防止重命名后范围悬空。归档记录也按同样规则检查；失效路径是一次
普通的迁移修复。

代码可用 `@adr <编号>` 在注释中引用记录；指向不存在、已归档或已替代的
决策，或引用文件不在该记录的 `paths` 内时，`adrkit validate` 会失败。
扫描读取的是 Git 承载的文件，即已跟踪文件加上未被忽略规则排除的未跟踪文件；
只有在 Git 无法描述该目录时才退回遍历文件系统，因此被忽略的目录既不会被检查引用，
也不可能让校验失败。只要仍存在指向该决策的引用，`archive` 与 `supersede` 就拒绝执行
并列出每个 `path:line`：此时移动会让引用悬空，而这条引用正是同一规则会否决的。
扫描范围内有文件无法读取时，这两个命令同样拒绝执行并指名该文件，因为引用可能
藏在读取错误之后。

## 归档历史

`archived/` 是普通的 Git 跟踪历史。`adrkit archive` 与 `adrkit supersede`
移动记录并写入生命周期字段；没有单独的清单或封存。`adrkit validate` 像检查
其他记录一样检查归档记录，后续修改由 Git 历史审计。格式迁移就是一次附带
原因的普通提交。
