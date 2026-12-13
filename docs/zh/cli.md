# CLI 参考

可在项目任意子目录运行；ADR Kit 向上寻找最近的 `adr/`。
记录位于 `proposed/`、`implemented/`、`rejected/`、`archived/`。
npm 包名是 `adr-kit`，安装的命令是 `adrkit`。

新项目使用 `adrkit init`，已有项目需要刷新集成时使用 `adrkit update`。`adrkit update`
还会移除早期版本安装、后来已退役的工作流文件（`adrkit-accept`、`adrkit-decide`）
并报告；你在同名目录下自己的文件会保留。
已安装集成但 `AGENTS.md` 未提及 `adrkit` 时，`adrkit instructions`
会主动提供中英两版的告知段落供你选用；显式选择 `--tools none`
的项目保持安静。CLI 不会改写 `AGENTS.md`。

| 命令 | 作用 |
| --- | --- |
| `adrkit init [path] [--tools <list>] [--workflows <list>]` | 创建四个生命周期目录、配置、README 和集成 |
| `adrkit propose <title>` | 创建按日期命名、未编号的未交付提案 |
| `adrkit note <text>` | 把带时间戳的一行决策便笺追加到 `adr/notes.md`；在生命周期之外，校验忽略它，`list` 与 `instructions` 计数显示 |
| `adrkit implement <name> --raised-by <human\|agent> --decided-by <human\|agent>` | 交付后提升提案并分配稳定编号 |
| `adrkit record <title> --raised-by <human\|agent> --decided-by <human\|agent>` | 直接记录已交付选择 |
| `adrkit reject <name> --reason <text>` | 把否决提案记为 `rejected/` 中的反例 |
| `adrkit archive <name> --reason <text>` | 将不再指导工作的已交付记录归档 |
| `adrkit supersede <old> --by <new>` | 完整替代并归档旧决策 |
| `adrkit delete <name>` | 删除一条本不该存在的记录；代码仍在引用或其他记录仍提及它时拒绝执行，归档记录同样受此检查 |
| `adrkit list` | 按生命周期列出记录 |
| `adrkit relevant [<path>... | --base <git-ref> | --staged]` | 检索作用域记录：显式路径、指定提交到工作区的变化或暂存区文件；三种输入互斥 |
| `adrkit show <name>` | 按标题、文件名、slug 或编号显示记录主体，省略 `## Deliberation` |
| `adrkit status` | 显示各目录数量与校验状态 |
| `adrkit instructions` | 显示待办提案与下一步 |
| `adrkit validate [<name> \| --all]` | 校验单条记录，或整个仓库（含闭合的生命周期清单）；名称与 `--all` 互斥 |
| `adrkit update [--tools <list>] [--workflows <list>]` | 刷新 agent 集成 |
| `adrkit config` | 显示配置 |
| `adrkit hook <install\|uninstall\|run>` | 安装、移除或运行托管的 pre-commit 检查：暂存记录或引用有错、暂存删除搁浅决策的引用（归档记录同样受查）、暂存删除某记录字面 `paths` 条目指名的文件时失败，否则列出管辖这些改动的生效决策 |
| `adrkit atlas [--out <path>] [--map \| --record <name>] [--lang <en\|zh>] [--theme <folio\|signal\|random>] [--format <mermaid\|dot\|text\|html>] [--formal-only]` | 写出决策档案；无参数是完整档案（界面默认英文，`--lang zh` 为中文），`--record` 是单条决策的 deliberation tree（卡片视图），`--map` 显式选择决策地图；`--format` 只设置已选对象的格式，完整档案只支持 HTML |
| `adrkit completion <bash\|zsh\|fish>` | 输出 shell 补全 |
| `adrkit version` | 输出版本 |
| `adrkit help` | 输出帮助 |

完整决策档案提供两个独立主题：**Folio（纸页）**采用暖纸色和编辑式排版，**Signal（信号）**采用深色、青色强调和紧凑布局。AI 可以用 `--theme folio` 或 `--theme signal` 直接选择；省略 `--theme` 即渲染 Signal，指定 `--theme random` 则在生成时对两个主题公平掷骰（各 50%）一次。主题固定在生成的 HTML 中，不跟随系统外观，也没有页面切换按钮。`--theme` 仅适用于完整档案，不能与 `--map` 或 `--record` 一起使用。

新建档案且用户没有明确视觉偏好时，AI 省略 `--theme`（默认渲染 Signal），无需让用户再选一次。用户明确指定主题或视觉偏好时遵循该要求；更新已有档案时保留它已选定的主题，除非用户要求更换或重新随机。不根据系统外观或项目类别猜测偏好。

地图必须显式指定：`adrkit atlas --map --out map.html` 默认输出 HTML 地图，
可加 `--format mermaid|dot|text|html`。不带 `--map` 的
`adrkit atlas --format html --out adr.html` 输出完整决策档案。
`--formal-only` 要求 `--map`；`--map` 与 `--record` 互斥。
`--lang` 仅用于完整档案，也允许配合显式 `--format html`。

非 HTML 格式本身不选择对象：未显式指定 `--map` 或 `--record` 时会报错并指出
修正方式；不带 `--map` 的 HTML 输出完整档案。

三种对象都默认输出 HTML。`atlas --record <name>` 与
`atlas --record <name> --format html` 输出相同的 deliberation tree，
`--format mermaid|text` 导出树的源码。旧 `--diagram` 参数已移除。
不接受位置参数；选择记录请用 `--record <name>`。
使用 `--out` 时，回执说明对象、格式和绝对路径，例如
`wrote deliberation tree (html) to /path/tree.html`；不带 `--out` 时，
标准输出只含产物本身。

`-h, --help` 打印帮助；`-V, --version` 打印版本。不支持的选项会报错。
位置参数遵循各命令的概要：`record`、`propose`、`note` 会把未加引号的
shell 词拼接为一个标题或文本，引号因此可选，记录标题必须保持单行（含换行会被
拒绝）；其余命令至多接受概要所示的位置参数，多余参数报错而不是被忽略。CLI 的命令输出与错误信息只有英文；
`--lang` 只影响 atlas 页面。`--raised-by` 声明谁提出已交付选择，`--decided-by` 声明谁的判断定下它；
二者都不是 CLI 推断。`reject` 与 `archive` 必须提供 `--reason`。
CLI 不能验证代码已交付或现状另有权威来源。`--tools claude` 在默认
`.agents/` 之外增加 `.claude/` 副本；`--tools none` 不安装集成。

`reject` 校验否决记录的问题、方案和备选，并要求否决理由；不强求补完已放弃
提案的验收条件和风险，已有的这些章节笔记会保留。它同样执行下文的正文引用
规则，提案正文提到不存在的决策时拒绝执行，写出的否决记录因此能通过
`validate`。树中另有记录无法解析时，否决照常进行，并在输出中说明正文引用
未检查。

整仓校验还会检查代码与配置文件中的 `@adr <编号>` 引用：扫描读取的是 Git 承载的文件，
即已跟踪文件加上未被忽略规则排除的未跟踪文件；只有在 Git 无法描述该目录时才退回遍历
文件系统，因此被忽略的构建产物或另一份检出的本地副本不会被读取。只读取源码与配置
扩展名的文件：`.ts .tsx .js .jsx .mjs .cjs`、`.py .go .rs .java .kt .kts .cs .rb .php`、
`.c .h .cc .cpp .hpp .swift .scala`、`.sh .bash .zsh .ps1 .sql .proto`、
`.tf .dart .lua .gradle .groovy`、`.clj .ex .exs .fs .fsx .vb .r .jl .zig .sol`、
`.vue .svelte .astro` 与 `.yml .yaml .toml .jsonc .json5`；写在其他扩展名文件里的引用
不会被检查。引用必须指向一条
已交付的决策；当该决策声明了 `paths` 时，引用文件必须命中其中一项。指向
不存在、已归档或已替代的决策会失败，
并报出行号（已替代时还会报出替代者）。Markdown 与根目录 `site/` 的文档副本不扫描，
引用是可选的。校验只检查已经写下的那些引用。

`archive` 与 `supersede` 在移动记录之前先应用同一规则：只要代码仍在引用该决策，就
拒绝执行、列出每个 `path:line` 并保持记录树不变，因为这时移动会让这些引用悬空，
使紧接着的 `validate` 失败。先改写或删除这些引用。扫描范围内有文件无法读取时，
这两个命令同样拒绝执行并指名该文件：引用可能藏在读取错误之后，`validate` 也
因此对读取错误报错。恢复访问权限后重试。`supersede` 还会拒绝编号小于被替代
记录的 `--by` 决策：编号按创建顺序分配，编号更小的替代者只会写出一条倒序的替代链。

`delete` 删除一条本不该存在的记录——噪声、重复、把常规修改误记成决策。它不是生命周期
阶段：`reject` 保留被否决的方向，`archive` 归档曾经生效的指导。`delete` 把退役规则应用到
删除上：代码仍在引用记录时，拒绝并列出每个 `path:line`；其他记录的正文或
`superseded-by` 仍提到该编号时，拒绝并列出记录清单；先清理这些引用再重试。扫描
范围内有文件无法读取、可能藏有引用时，删除同样被拒绝。归档记录
同样受此检查；删除否决记录时，命令先输出一条 note——否决是持久的，只有当另一条
记录接管了它挡住的错误时才应离开（ADR 20）——随后在同一次运行中删除：没有确认
步骤，这项核对要在运行命令之前完成。它无法验证的提及——`AGENTS.md` 与
`adr/notes.md`——以 note 形式报告，
从不代写。决策编号是一条追加式流水（`adr/.decision-sequence`）：分配与删除都向其
追加一行，被删除的编号因此永不复用，即使删除的正好是最大编号；Git 历史保留每一条
被删除的记录。

## 校验覆盖面

`adrkit validate <名称>` 校验单条记录；`adrkit validate`（或 `--all`）校验整个
仓库，包括下述整仓检查；记录名与 `--all` 互斥。新记录在必填小节填完之前按
预期失败。

每条记录、所有模式都检查，归档记录也一样。

- Front matter：可解析的规范布局，无未知字段；`created` 必填、为真实
  日历日期、不晚于状态日期。
- `description`：必填、非空的单行文本，说明什么情况下值得阅读。
- `paths`（存在时）：非空、仓库相对、正斜杠、不含 `..`、不以 `./` 开头、
  不以 `/` 结尾、不重复，每个
  静态目录锚点（无通配符时为完整路径）在仓库中仍然存在，且与仓库的实际
  拼写完全一致——匹配在所有平台上都区分大小写。
- 小节：按状态要求的必备标题齐全、不重复，且每个必备小节都有实际内容：
  决策要求 `Problem`、`Decision`/`Proposal`、`Alternatives considered` 和
  `Consequences`；提案要求 `Problem`、`Proposal`、`Alternatives considered`、
  `Acceptance criteria` 和 `Risks`。HTML 注释与代码围栏内的文本不算内容，
  单独出现的标记也不算——HTML 标签或实体、分隔线、引用符：必备小节需要有
  写下的文字或数字。
- 目录一致性：implemented 记录为 `N-slug.md`、标题 `# ADR: N <标题>`、
  编号一致、声明 `raised-by` 与 `decided-by`、不含提案期小节；提案为
  `YYYY-MM-DD-slug.md`、无编号、无来源字段；`superseded` 指向另一条决策；
  归档元数据只出现在 `archived/`。
- 正文引用（`ADR-12`、`ADR 4`、`ADR12`）只从读者可见的散文中挖掘并须指向
  存在的决策；仅包含 ADR 字样的词（如 `MADR-12`）不算引用，代码围栏或
  HTML 注释内的文本不算引用，对提案尚未取得编号的前向引用也会失败。
- implemented 记录的 `### Later changes` 条目以 `**Amended by ADR N:**`
  开头；以 `ADR N later` 开头的尾注段落、丢失开头的条目，或首条合法条目之前
  的普通正文会失败，承接上一条的普通段落不受影响。
- 替代链无环且最终指向 implemented 决策，且每个后继都是更晚（编号更大）
  的决策；后继无需反向引用。
整仓校验（无名称或 `--all`）额外检查：

- 四个生命周期目录就是全部清单：未知目录、`adr/` 根下的记录、嵌套目录
  都会失败；`adr/config.yaml` 存在且已知字段类型正确。
- 编号在 `implemented/` 与 `archived/` 之间全局唯一；`adrkit validate
  <名称>` 也会报告与该记录编号相同的其他记录。
- 代码与配置中的 `@adr <编号>` 引用（细节见上）；源文件或目录不可读时
  报告扫描诊断并使校验失败。
- 归档记录与其他记录一样满足格式、路径和引用校验。

## 配置类型错误

整仓校验会检查 `adr/config.yaml` 中的已知字段：`context` 和
`installed-with` 必须是字符串；`tools` 和 `workflows` 必须是字符串列表；
`rules` 必须把分组名称映射到字符串列表。已填写字段的类型错误（包括 `null`）
会导致校验失败。可选字段可以省略，未知键仍被接受。规则文本是提示，校验只
检查其类型，不检查记录是否遵循规则。

未加引号的冒号加空格可能使规则项被 YAML 解析为映射：

```yaml
rules:
  proposal:
    - Keep it short
    - max: 500
```

`adrkit validate --all` 会报出 `rules.proposal[1]`，索引从零开始。
将整个条目加引号，改为 `- "max: 500"`，即可成为字符串。
配置字段类型错误时，`list` 仍能列出记录；`status` 和 `instructions` 会
报告仓库校验问题，即使存在待办提案也一样。

## 生命周期移动的源删除失败

每次生命周期移动都先写目标、后删源：`archive` 和 `supersede` 写归档文件，
`implement` 写编号决策，`reject` 写否决记录。若源删除失败，命令会撤回
暂存副本、非零退出，并报告两个路径及原始错误。源记录保留，移动不会
半完成，也不会留下第二份记录。重试 `implement` 会取得下一个编号：失败那一次
取得的编号已记入日志，永不复用。修复文件系统错误后重试；
supersede 的替代记录仍保持有效。

## 按变更检索决策

```sh
adrkit relevant src/payments/api.ts       # 计划路径，不要求 Git
adrkit relevant --base HEAD               # 指定提交 → 工作区，含未跟踪文件
adrkit relevant --staged                  # 仅暂存区，首次提交前也可使用
```

三种输入互斥，不能组合开关或同时传手工路径。`--base` 直接比较指定提交，
不自动取 merge-base；审查时明确选定比较基线。它包括暂存、未暂存和未忽略的
未跟踪文件。`--staged` 排除仅未暂存或仅未跟踪的变化。两者包含删除路径及
重命名的新旧路径，转换为最近 ADR 根目录的相对路径，不把 Git 文件输入扩展成
目录扫描。空 diff 表示没有变更路径，不表示没有约束；Git 或引用错误会以非零退出。

手工目录输入每个最多扫描 2,000 个文件。Git 能描述该仓库时，目录按 Git 承载的
口径读取——已跟踪文件加上未被忽略规则排除的未跟踪文件，与 `--base` 和引用扫描
是同一口径（ADR 56）——输出首行会说明这一点；因此目录下被忽略的文件不参与检索，
但直接询问该文件仍然匹配。没有 Git，或目录在 ADR 根之外时，退回遍历文件系统，
跳过 `.git` 和 `node_modules`。
截断或文件系统读取失败时仍输出已取得的匹配与具体诊断，并以 **1** 退出；
缩小路径或解决错误后再依赖结果。尚不存在的手工路径仍可用于计划文件。
现行记录解析或读取失败会终止检索；不读取归档记录。即使有命中，输出也会提示
没有 `paths:` 的现行记录数量；这是覆盖限制，不导致失败，需通过 `adrkit list`
判断其相关性。成功检索只是一份范围候选清单，不证明代码合规或全部约束已被找到；
相关记录仍需完整阅读。

## 修复未初始化完整的仓库

`adrkit init` 也能补全一个初始化到一半的目录：当 `adr/` 已存在但
`adr/config.yaml` 缺失（初始化中断、合并冲突或文件被误删）时，它只补写缺失的
config、生命周期目录和 README，不动已有记录与被编辑过的文件。所选集成缺失的
命令、技能和资源也会补写；已有文件显示为 `preserved`。请传入最初使用的
`--tools` 与 `--workflows`，恢复出的 config 记录本次命令收到的参数；需刷新时
另行运行 `adrkit update`。保留过集成文件时不会写 `installed-with`，避免把保留文件
错误标记为当前版本写入；修复输出会提示更新，但缺少版本戳时，后续命令不会显示
版本漂移提示。随后所有命令恢复可用。
已有 config 的 `adr/`，或存放无关文件的目录，仍会被拒绝。

## 并发写入决策

编号记录写入前会独占创建 `adr/.write-N.lock`，再检查 `implemented/` 与
`archived/` 并写入。竞争失败的写入者会报错，可重跑以分配下一个可用编号。
新 implemented 记录不会覆盖已有文件；归档暂存保留同名文件的写入行为。
成功或捕获到错误时都会释放锁。进程被强制终止后，需先确认该编号没有写入者
运行，再删除残留锁文件并重跑。这保护编号写入；生命周期命令仍应逐个运行。

每次分配编号前都会读取日志。`adr/.decision-sequence` 无法读取时，命令拒绝执行，
而不是只按现存文件编号——那可能把已删除的编号再发出去。编号无法追加到日志时，
命令刚写下的记录会被撤回（撤回失败则指名请手工删除）；删除时无法追加，记录
原地保留。两种错误都会指名日志文件。
