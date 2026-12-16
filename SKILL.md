---
name: opendesign-agent
description: >-
  Control OpenDesign on Windows without opening its desktop UI. Use when the user
  wants to inspect or edit an OpenDesign project, run a design task, export and
  review a prototype, address native comments, change OpenDesign settings, or
  set up mobile access or MCP integration for a coding agent.
---

# OpenDesign Agent

## 目标

通过本机 OpenDesign 完成用户指定的操作。每轮先连接运行时（第 1 节），再按任务选步骤，完成后按输出契约汇报。

| 用户目标 | 执行路径 |
| --- | --- |
| 查看已有项目或导出原型 | 第 2 节定位项目，按需执行第 4 节。只读查看到此结束。 |
| 从零设计界面 | 第 3 节创建项目并启动设计任务，成功后按第 4 节验收。 |
| 修改已有界面 | 第 2 节读取现状，第 5 节选择修改方式，第 4 节验收。 |
| 处理原生批注 | 第 2 节确定项目和对话，第 6 节定位元素。需要修改时按第 5、4 节修改和验收，再更新状态。 |
| 调整应用设置、配置手机访问或 MCP | 设置见「调用 daemon API」，手机访问和 MCP 见第 7 节。无需选择项目。 |

## 非目标

- 不做 GUI 自动化，不代替用户点击 OpenDesign 界面。
- 普通前端开发、通用截图和设计讨论只有在需要操作 OpenDesign 时才使用本 Skill。
- 不修改 OpenDesign 安装目录，也不直接改写 `dataDir` 下的 SQLite、projects、runs 文件。
- 不提供公网暴露或绕过认证的访问方式。

## 运行环境与路径约定

- 仅支持 Windows（win32），命令在 PowerShell 中运行；需要 Node.js 18+；桥接脚本只用内置模块，不需要 npm install。
- `<skill-root>` 是本 `SKILL.md` 所在目录的绝对路径。先把它换成真实路径并赋值给变量，后续命令统一用这个变量：

```powershell
$od = "<skill-root>\scripts\od.mjs"
```

- 执行前替换命令中的尖括号占位符，含空格的路径保留引号。首次保存 brief、导出图、待写入的 HTML 或请求体 JSON 前，在当前工作区创建 `.od-work\`（如不存在）。
- JSON 参数用单引号包裹；复杂请求体写入文件后用 `--body "@.od-work\body.json"`；管道输入文本用 `Get-Content -Raw -Encoding UTF8 ... |`，避免中文被代码页破坏。

## 桥接脚本契约

`scripts/od.mjs` 是访问 OpenDesign 的唯一入口。

| 子命令 | 作用 |
| --- | --- |
| `info [--json]` | 发现 daemon/Web 地址、内置 CLI 路径、workspace 标识 |
| `start [--json] [--timeout <ms>]` | daemon 未运行时以 `--headless` 拉起应用并轮询就绪，默认 90 秒 |
| `cli <od 子命令...>` | 原样转发给内置 od CLI，自动注入 `ELECTRON_RUN_AS_NODE=1` 与 `OD_DAEMON_URL` |
| `api <METHOD> <path> [--body <json>\|@file] [--header "Name: value"]... [--query name=value]... [--stream] [--out <file>] [--workspace] [--timeout <ms>]` | 调用 daemon HTTP API；`--workspace` 附加 workspace 请求头，`--header` 与 `--query` 可重复，`--stream` 流式读取，`--out` 把响应体落盘 |

退出码：`0` 成功；`1` 运行失败（API 非 2xx、脚本内部错误）；`2` 没能开始执行（缺子命令、未知命令或参数、daemon 未运行、启动超时）。`cli` 透传 od 自身的退出码，不适用此表。

`info --json` 成功时输出（端口、路径、标识每次都不同，以实际返回为准）：

```json
{"ok":true,"daemonUrl":"http://127.0.0.1:<port>","webUrl":"http://127.0.0.1:<port>","version":"<version>","daemonPid":1234,"dataDir":"<path>","workspace":{"workspaceId":"<id>","workspaceMemberId":"<id>","workspaceName":"<name>","workspaceType":"personal"},"cli":{"command":"<Open Design.exe 路径>","script":"<daemon-cli.mjs 路径>"}}
```

失败时输出 `{"ok":false,"error":"daemon-not-running"}` 并以 2 退出；`start --json` 失败输出 `{"ok":false,"error":"<原因代码>","message":"<说明>"}`，代码取 `not-installed`、`start-failed` 或 `start-timeout`。`node $od --help` 可查看用法与示例。

## 输入收集

- 已有项目用 ID 或名称定位。未指定目标或名称匹配多个项目时，列出候选项目及所属 workspace，请用户选择。
- 操作目标：要设计或修改哪个界面或文件，验收标准是什么；只读查看也要说清看哪个项目。
- 写入前确认：是否沿用项目已有的 conversation、skill、design-system；未指定时用项目默认值并在汇报中说明。

## 禁止事项

- **不要直接运行裸 `od`，也不要把未设置 `ELECTRON_RUN_AS_NODE` 的桌面 exe 当作 CLI 调用**。由桥接脚本发现端口和路径并注入环境变量。
- **`cli` 后必须带 od 子命令**：不带子命令的 `od` 会启动 daemon 并打开 Web UI 窗口。不要执行 `cli daemon stop`；需要拉起实例时用 `start` 子命令。
- **不要结束用户正在使用的 OpenDesign 进程**，也不要为了测试反复启停实例。
- **不要把 daemon 或 Web 端口绑定到 `0.0.0.0` 或映射到公网**；远端访问只用认证隧道或 VPN。
- **未取得用户明确同意前**，不要执行不带 `--print` 的 `cli mcp install <agent>`、`--uninstall`、`project delete`、`files delete`、`comment delete`、`run cancel`、`project share publish`。
- **批注接口必须带 workspace 参数**；不要凭批注文字猜元素位置，必须先读文件定位。
- **没有证据不要把批注标为 `resolved`**：重新导出或 lint 通过后再改状态。

## 调用 daemon API

CLI 优先，API 兜底：先确认 `cli --help` 是否覆盖，CLI 能做的事不要用原始 API；只有 CLI 未覆盖或无法表达所需参数时才查 `references/api.md`。

- 清单：`references/api.md` 按能力域列出本机核验过的全部端点（方法、读写类别、流式与二进制标记），机器可读版本是 `assets/api-inventory.json`。
- 只读请求（GET、HEAD、OPTIONS）可直接执行。
- **写入请求（POST、PUT、PATCH、DELETE）发送前必须展示方法、路径与完整请求体，取得用户明确同意后才发送**；涉及删除、公开发布、计费、外发的请求要在确认信息里说明影响范围与不可逆性。
- 请求体字段只能来自 CLI `--help`、OpenDesign 文档、公开源码或用户；拿不到就停下说明缺什么。
- 清单外的路径：先用 `node $od api OPTIONS <path>` 核验，只使用返回的允许方法，并按未核验端点处理（写入仍需确认，字段视为未核验）。
- 应用设置：`GET /api/app-config` 读取；`PUT /api/app-config` 是部分合并，只发送要改的字段，写入前逐字段展示当前值与目标值；可写键与取值约束见 `references/api.md`，不要动遥测、`agentCliEnv`、`installationId` 等无关字段。
- 流式端点用 `--stream` 读取（不套用默认 30 秒超时），放后台并由调用方决定何时结束；二进制端点用 `--out <path>` 落盘，不要打印到终端。
- OpenDesign 升级后 `info --json` 的 `version` 与清单版本不同，先运行 `node "<skill-root>\scripts\probe-api.mjs"` 看差异，再决定是否更新清单。

## 执行流程

### 1. 连接并发现运行时

```powershell
node $od info --json
```

- `ok: true`：读取本轮的 daemonUrl、webUrl、workspace 和 cli。`info` 只返回运行时信息，项目列表见第 2 节。
- `{"ok":false,"error":"daemon-not-running"}`：执行 `node $od start --json`；仍未就绪（未安装或超时）就请用户打开 OpenDesign 桌面应用后再运行 `info`，不要反复扫描端口。
- 之后所有 od 命令都经 `node $od cli <子命令...>`；CLI 未封装的接口用 `node $od api <METHOD> <path>`，命令表见 references/cli-api.md，完整端点清单见 references/api.md。
- 端口每次启动随机变化，外部 shell 也没有桌面进程注入的环境变量，所以每轮操作都重新 `info`，不要沿用上次的地址。

### 2. 读取现状（先读后写）

```powershell
node $od cli project list --json | ConvertFrom-Json | ForEach-Object { $_.projects } | Select-Object id, name, workspaceId, updatedAt | Format-Table -AutoSize
node $od cli project info <projectId> --json
node $od cli files list <projectId> --json
node $od cli files read <projectId> <relpath>
node $od cli conversation list <projectId> --json
node $od cli run list --project <projectId> --json
```

- 原始 `project list --json` 每个项目带大量元数据，定位项目用上面的过滤写法，需要完整字段时再读原始 JSON。
- `GET /api/projects` 只列未绑定 workspace 的项目，可能返回空列表；列项目以 `cli project list` 为准。
- workspace 取值：只读的 project/files/conversation 一般不需要；批注与多数写入需要，缺少时返回 `WORKSPACE_CONTEXT_REQUIRED` 或 403/404。用目标项目的 `workspaceId`（来自 `project list`）在 `node $od api GET /api/workspace/directory` 的 `items[]` 中找到同一项，取它的 `workspaceId` 与 `workspaceMemberId` 传给 `--workspace` / `--workspace-member`；只有一个 workspace 时可直接用 `info --json` 的 `workspace`。

### 3. 新建项目并发起设计 run

1. 把设计 brief 写入 `.od-work\brief.md`，便于用户复查。
2. 新建项目（返回 `project.id` 与 `conversationId`）：

```powershell
node $od cli project create --name "<项目名>" --mode design --json
```

   可选 `--skill <id>`、`--design-system <id>`、`--prompt-file <path>`；`--prompt-file` 只写入 pendingPrompt，不会启动 run。
3. 发起 run（OpenDesign 自己拉起配置好的设计 agent 执行）：

```powershell
node $od cli run start --project <projectId> --conversation <conversationId> --prompt-file .od-work\brief.md --json
```

   短指令用 `--message "<文本>"`；不指定 `--agent` 时用应用当前配置的 agent。需要挑选 agent 时先查可用项：

```powershell
node $od api GET /api/agents | ConvertFrom-Json | ForEach-Object { $_.agents } | Where-Object { $_.available } | Select-Object id, name, version | Format-Table -AutoSize
```

   原始响应含每个 agent 的全部模型与 PATH 诊断，可达上百 KB，只用过滤后的结果，不要整段读进上下文。
4. 跟踪 run：`node $od cli run info <runId> --json` 或 `node $od cli run watch <runId>`。status 取值 `queued | running | succeeded | failed | canceled`。设计 run 可能持续数分钟到数十分钟，把 `watch` 放后台并设足超时，或轮询 `run info`，不要在前台阻塞。
5. 跟踪中断时先用原 runId 查询状态，避免重复启动。运行中可用 `cli run steer <runId> --message "..."` 追加引导（不支持时返回 `RUN_STEERING_UNSUPPORTED`）。失败时读取 `error`、`errorCode`、`retryable`、`resumable`。仅当 `resumable` 为 true 时优先用 `cli run continue <runId>`。无法继续时根据错误修正 brief 后重试或汇报阻塞原因。用户已取消的任务不要自动重启。

### 4. 视觉验收与导出

```powershell
node $od cli export index.html --project <projectId> --format image --out .od-work\preview.png
```

- 导出后必须实际查看 PNG，对照 brief 检查布局、内容与状态；多页面项目导出对应入口 HTML（如 `full-view/index.html`）。
- `export` 还支持 `--format html | pdf | pptx`，只做渲染不调用模型；`image`、`pdf`、`pptx` 依赖桌面运行时自带的 Chromium，daemon 必须存活。
- 需要浏览器实时预览时：`node $od api GET /api/projects/<projectId>/preview-url`，把返回的相对 `url` 拼在 `info` 的 `webUrl` 后面（带有效期）。
- 本地 HTML 质量检查用 `node $od cli lint <file.html> --fail-on p1 --json`，标准输入用 `-` 代替文件名。`--fail-on` 可选 `p0 | p1 | p2 | none`。退出码 `0` 表示无达到阈值的问题，`1` 表示需查看 JSON 中的问题，`2` 表示用法错误，`3` 表示 daemon 不可达。

### 5. 迭代修改

- 较大改版或需要设计系统约束：复用同一 projectId 与 conversationId 再 `run start`，把新要求放进 `--message` 或 `--prompt-file`，然后跟踪 run。
- 精确小改：先读目标文件，准备修改后的本地文件。以下命令二选一，写入后重新导出验收。

```powershell
# 上传本地文件，保留原始字节
node $od cli files upload <projectId> .od-work\new-index.html --as index.html
# 或通过 UTF-8 管道写入文本
Get-Content -Raw -Encoding UTF8 .od-work\new-index.html | node $od cli files write <projectId> index.html
```

- 需要对比或回滚时用 `cli files diff`、`files versions`、`files version-create`、`files version-restore`，语法见 references/cli-api.md。
- 直接写文件不会刷新 OpenDesign 的对话上下文；之后要让设计 agent 接着改，必须在下一轮 prompt 里说明已改过哪些文件。

### 6. 原生批注

```powershell
node $od cli comment list <projectId> <conversationId> --workspace <workspaceId> --workspace-member <workspaceMemberId> --json
```

- 状态枚举：`open | attached | applying | needs_review | resolved | failed`。
- 每条批注的 `target` 含 `filePath`、`elementId`、`selector`、`label`、`text`、`htmlHint`、`position{x,y,width,height}`；先 `files read` 读对应文件并定位真实元素，再动手改。
- 布局、颜色等视觉问题需重新导出并查看截图。可由 `lint` 验证的问题需核对对应检查结果。证据不足时保留原状态并说明原因。确认问题解决后才执行：

```powershell
node $od cli comment status <projectId> <conversationId> <commentId> --status resolved --workspace <workspaceId> --workspace-member <workspaceMemberId> --json
```

- agent 主动创建批注时，`--target` 必须包含六个字符串字段 `filePath`、`elementId`、`selector`、`label`、`text`、`htmlHint` 和含数值 `x`、`y`、`width`、`height` 的 `position`，并用 `--prompt` 或 `--prompt-file` 给正文：

```powershell
node $od cli comment create <projectId> <conversationId> --target '{"filePath":"index.html","elementId":"hero-title","selector":"#hero-title","label":"Hero title","text":"页面主标题","htmlHint":"<h1 id=\"hero-title\">","position":{"x":120,"y":80,"width":420,"height":64}}' --prompt-file .od-work\comment.md --workspace <workspaceId> --workspace-member <workspaceMemberId> --json
```

### 7. 手机远端查看与 MCP 接入

- 手机查看 Web UI：`info --json` 的 `webUrl` 只绑定 `127.0.0.1`，用认证隧道或 VPN 转发，例如手机 SSH 客户端执行 `ssh -N -L <本地端口>:127.0.0.1:<webPort> <user>@<host>`，再在手机浏览器打开 `http://127.0.0.1:<本地端口>`。OpenDesign 重启后端口可能变化，重新 `info --json` 重建隧道。详细步骤与备选方案见 references/remote-mcp.md。
- MCP 接入其他 coding agent：先打印将写入的配置，用户明确同意后再真正注册。

```powershell
node $od cli mcp install <agent> --print --json
```

向用户展示配置及写入位置，获得明确同意后执行：

```powershell
node $od cli mcp install <agent> --json
```

  支持的 agent slug、工具清单与手动配置方式见 references/remote-mcp.md。当前会话没有配置 MCP 客户端时，直接用本 skill 的桥接脚本即可，不必先安装 MCP。

## LLM 与脚本职责分工

- 脚本负责：发现 daemon、Web 与 CLI 路径，注入环境变量，转发 CLI 参数与退出码，附加 workspace 请求头，headless 启动与就绪轮询，输出稳定 JSON。这些不要用临时脚本重写。
- LLM 负责：写 brief、选择项目与迭代路径、判断截图是否满足验收标准、定位批注指向的元素、决定何时向用户确认、汇总汇报。
- 不要让 LLM 手工拼装发现或认证逻辑，也不要用脚本代替对截图和批注的语义判断。

## 失败处理

- CLI 报默认端口连接被拒绝时，检查是否通过 `node $od cli ...` 调用，按第 1 节重新发现运行时。不要结束用户进程或反复重启。
- 遇到 `WORKSPACE_CONTEXT_REQUIRED` 或 403/404 时，按第 2 节核对项目归属和成员标识。原始 API 的 `--workspace` 仅使用活动 workspace。目标不同时，用两个 `--header` 分别传入目标的 `x-od-workspace-id` 和 `x-od-workspace-member-id`。
- 导出失败时检查 daemon 和桌面运行时，恢复连接后可用第 4 节的预览 URL 检查页面。无法查看时明确说明未完成视觉验收。

## 成功标准与输出契约

只汇报与本次任务有关的结果。区分已执行、已验证和仍待确认的事项。

- 只读查看：说明查看范围、结论和依据。
- 项目操作：给出项目名、projectId、涉及的 conversationId，以及 runId 和最终 status。任务失败时说明原因和恢复结果。
- 文件修改：列出新建、修改、删除的相对路径与关键变化。后续交给设计 agent 时说明直接写入的内容。
- 视觉验收：给出截图绝对路径或预览 URL，对照 brief 说明布局、内容和状态是否达标，列出未解决的批注和其他问题。
- 设置与接入：说明实际改动、验证结果和待授权操作。配置预览只能证明拟写入的内容。

## 参考资料

- 排查启动、sidecar 管道、安装路径或环境变量时读 [运行时说明](references/runtime.md)。
- 查命令参数、文件版本操作或批注示例时读 [CLI 与常用接口](references/cli-api.md)。
- 查 CLI 未覆盖的端点、设置可写键、流式与二进制响应时读 [API 清单](references/api.md)。版本变化时用 [核验脚本](scripts/probe-api.mjs) 比对[机器可读清单](assets/api-inventory.json)。
- 配置手机隧道、注册或卸载 MCP、手写配置时读 [远端访问与 MCP](references/remote-mcp.md)。

## 示例

**查看项目并导出首页图**：用户说“看看简洁视图工程全局看板原型，导出截图给我”

1. `info --json` 取 daemonUrl、webUrl 与 workspace。
2. `cli project list --json`（过滤写法）定位项目 id。
3. `cli files list <id> --json` 找到入口 HTML。
4. `cli export index.html --project <id> --format image --out .od-work\preview.png`。
5. 查看 PNG，汇报文件列表与截图路径。

**从零做一个界面**：用户说“在 OpenDesign 里做一个库存看板，深色主题”

1. brief 写入 `.od-work\brief.md`。
2. `cli project create --name "库存看板" --mode design --json`，记下 projectId 与 conversationId。
3. `cli run start --project <id> --conversation <cid> --prompt-file .od-work\brief.md --json`，后台跟踪到终态。
4. `node $od cli export index.html --project <id> --format image --out .od-work\preview.png`，查看后把问题写回 brief。
5. 需要改版时用同一对话再 `run start`，或直接 `files write`、`files upload` 修正后重新导出。
