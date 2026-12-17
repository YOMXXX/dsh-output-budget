# dsh-output-budget（输出预算）

[English](README.md) | 中文

给 [DeepSeek Harness](https://www.deepseek.com/harness/) 的工具输出做「按形状的预算」。

每个工具结果在进入模型上下文之前被检查一次：噪音大、结构已知的输出被压成更密的一版，完整原文通过
harness 的 spill 存储落盘，模型看到一条明确的可回取提示。**错误输出一个字节都不动。**

```
$ git log --oneline -80
517963bc6 fix(resume): 表格表样 Markdown 仅保留换行与列表
…
36e925902 Merge branch 'feature/setting-tag-20261013' into 'master'
[... +50 more commits ...]

(Omitted 3301 bytes. Full formatted result stored at: /…/session-…/06aca161290b-bash.txt. Use read with offset/limit, or grep this path to search within it.)
```

## 做什么

| 形状 | 触发 | 重写方式 |
|---|---|---|
| `git-status` | `git status`（长输出或 porcelain） | 去掉建议行，每组文件截断，冲突全留 |
| `git-log` | `git log`、`git log --oneline -n` | 保留 30 条 + 剩余计数 |
| `git-diff` | `git diff`、`git show` | 每文件 `+a/-b` 统计 + hunk 头 + 每 hunk 6 行 |
| `listing` | `ls`、`find`、`tree`、`fd`、`du` | 100 条 + 剩余计数 |
| `search` | `grep`、`rg` 或 `grep` 工具 | 按文件聚合，带命中数 |
| `package` | `pnpm/npm/yarn/bun install|add|ci` | 警告 + 错误 + 尾部 |
| `bash` | 其他 shell 调用 | 去 ANSI/进度帧、折叠重复行、首 40 + 尾 40、错误窗口 |

只有同时满足「长度 ≥ `minChars`」「包含恢复提示的最终预览严格更短」「不是已有摘要」「命令不被
`exemptCommands` 覆盖」「最终预览满足 `minSavingRatio`」时才重写。默认值保持原有行为。

## 界面

输入框工具条里有一个细条，显示本会话已省的 token，点开是预算面板：

- KPI：已省字节/token、重写次数、压缩率。
- 按形状的堆叠条与「次数 / 已省 / 占比」表，以及迷你柱状图。
- **命令排行（最近）**：从最近 24 条摘要聚合，按已省字节排序。
- **最近的摘要**：显示命令、原始大小、节省比例、预览大小和当前原文路径。路径旁提供复制按钮；
  没有 spill 路径时（例如 `spill: false`）显示重跑提示。

细条和面板读同一个会话投影，每次工具结果提交都会刷新，不轮询、不走 RPC。投影在只有宿主侧调用
账本变化时会返回旧视图引用，避免无变化的客户端推送。

## 永远不做

- **不重写失败**：`isError`、非零退出码、被信号中断、超时、被沙箱拒绝 —— 原样保留。
- **不重写 `read`**：模型要的行就是它拿到的行。
- **不覆盖结构化 `value`**：只替换已接受结果的模型可见文本，已有 `value` 时保持决策不变。
- **不改你的命令**：没有 pre-execute 改写。
- **不隐藏输出**：每次重写都带省略字节数和 locator，harness 界面仍把它识别为 spill 预览。

## 安装

DSH 里：**插件 → 添加插件 →** 搜索 `dsh-output-budget` → **安装**，然后启用。

命令行：

```sh
dsh plugin --profile <profile> add dsh-output-budget
```

想固定某个具体版本（而不是跟 `latest`），装 Release 附件里的 tarball：

```sh
dsh plugin --profile <profile> add \
  https://github.com/YOMXXX/dsh-output-budget/releases/download/v0.3.0/dsh-output-budget-0.3.0.tgz
```

不编译、运行时也不下载任何东西：纯 ESM，无构建步骤、无外部二进制、无网络访问。

## 配置

在 profile 的 `cordis.patch.yml` 里覆盖该行：

```yaml
- id: dsh-output-budget
  name: dsh-output-budget
  config:
    mode: dry-run
    maxContentChars: 6000
```

| 配置 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关；`false` 时结果逐字节还原 |
| `mode` | `apply` | `apply` 重写、`dry-run` 只计量、`off` 全关 |
| `maxContentChars` | `6000` | 目标摘要长度（约 4 字符/token） |
| `minChars` | `1200` | 短于该长度不处理 |
| `spill` | `true` | 通过 harness spill 存储保存原文 |
| `digestBashGeneric` | `true` | 通用 shell 清理 |
| `digestListing` | `true` | 目录列表截断 |
| `digestGit` | `true` | `git status`/`log`/`diff` |
| `digestSearch` | `true` | 搜索命中按文件聚合 |
| `digestPackage` | `true` | 包管理器警告与错误 |
| `digestTest` | `false` | 测试运行器输出，默认关闭 |
| `exemptCommands` | `[]` | 按命令前缀豁免；匹配前会归一化 `cd ... &&`、`FOO=1` 等包装；空项忽略，最多 64 项、每项 512 字符 |
| `minSavingRatio` | `0` | 最终预览（含恢复提示）至少节省的原文比例，限制在 0–0.95 |

想先看数字再决定，就把 `mode` 设成 `dry-run`。

## `/budget` 命令

在会话里输入 `/budget`，打印本进程已处理与已节省的量：

```
output-budget (this process)
inspected 41 result(s), rewrote 33
saved 812,441 chars (~203,110 tokens)
mode: apply · maxContentChars: 6000 · minChars: 1200 · spill: true · exemptCommands: 0 · minSavingRatio: 0
```

`/budget dry-run`、`/budget on`、`/budget off`、`/budget apply` 和 `/budget reset` 可临时切换/重置本进程状态做 A/B；要跨重启生效仍改 patch。报告会显示当前 `exemptCommands` 数量和 `minSavingRatio`。

## 离线报告

```sh
node scripts/ab.mjs records.jsonl   # {"command":"git status","output":"…"}
```

脚本会重放记录并断言「失败行零丢失」，有丢失就以非零退出码结束。

## 已知限制

- 摘要基于**启发式**而非完整命令解析：少见的命令方言会退回通用形状（安全但不激进）。
- `digestTest` 默认关闭，因为各测试运行器输出差异大，建议按项目开启。
- 摘要后结果是纯文本：Web 界面不再渲染成富终端卡片，但完整原文仍可经 spill 提示取回。
- 只处理纯文本结果；带图片的结果原样放过。
- 原文保存在 harness 管理的会话 spill 目录，保留策略跟随 harness 自身设置；`spill` 关闭时面板显示重跑提示而非路径。
- 面板的「命令排行」只汇总最近 24 条摘要，不代表全部历史。
- 从 0.2.x 升级时 `outputBudget` 投影状态版本升到 2（新增了有界的 locator）；旧检查点会被丢弃并从日志重新折叠，不会修改会话日志本身。

## 开发

```sh
npm test             # 56 个单测
npm run pack:check   # npm pack --dry-run
node scripts/ab.mjs records.jsonl
```

## 兼容性

- DSH `^0.3.0-rc.2`（目标版本并在 `0.3.0-rc.2` 上验证）。
- DSH peer 依赖同样为 `^0.3.0-rc.2`；不新增运行时依赖。
- manifest 只面向 DSH 0.3，不再支持 0.2.x。

## 许可

MIT
