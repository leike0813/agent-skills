# od CLI 与 daemon HTTP API 参考

所有 CLI 命令经桥接脚本执行：`node "<skill-root>\scripts\od.mjs" cli <od 参数...>`。脚本会自动发现 daemon，并注入 `ELECTRON_RUN_AS_NODE=1` 与 `OD_DAEMON_URL`；不要直接调用裸 `od`（它不在 PATH，且不带子命令时会启动 daemon 并打开 Web UI），查看帮助用 `node "<skill-root>\scripts\od.mjs" cli --help` 或 `... cli <子命令> --help`。需要 CLI 未封装或调用方方便的接口时，用 `node "<skill-root>\scripts\od.mjs" api <METHOD> <path> [选项]`。

## 通用选项

- `--daemon-url <url>`：覆盖目标 daemon（通常不需要，桥接脚本已注入）。
- `--workspace <id>`、`--workspace-member <id>`：绑定 workspace 的项目在批注与多数写入接口需要；值取自 `info --json` 的 `workspace`。缺少时报 `WORKSPACE_CONTEXT_REQUIRED` 或 403/404。
- `--json`：输出原始 JSON。命令失败时非 0 退出，错误体通常为 `{"error":{"code":"...","message":"..."}}`。
- `--prompt-file <path|->`：从文件或 stdin 读文本（与 `--prompt`/`--message` 二选一）。
- `--source <ai|manual|restore>`：版本来源（适用于支持的文件版本命令）。
- `--help`：查看该命令的完整用法，版本细节以实际 `--help` 输出为准。

## 命令表

### project

| 命令 | 说明 |
| --- | --- |
| `project list [--json]` | 列出全部项目（含绑定 workspace 的项目），脚本化时加 `--json`。 |
| `project info <id> [--json]` | 读取单个项目元数据。 |
| `project create [--name <title>] [--mode design\|chat\|plan] [--task-type motion-design] [--skill <id>] [--design-system <id>] [--plugin <id>] [--inputs <json>] [--metadata-json <path\|->] [--prompt-file <path\|->] [--json]` | 新建项目；返回 `project.id` 与 `conversationId`。`--prompt-file` 只写入 `pendingPrompt`，不会启动 run。 |
| `project duplicate <id> [--name <title>] [--json]` | 复制项目并带上 Design Files。 |
| `project create-design-system <id> [--name <title>] [--prompt ...] [--json]` | 复制为 design-system 工作区并写入生成提示。 |
| `project import <baseDir> [--name <title>]` / `project import-folder <path> [--name <title>] [--skill <id>] [--design-system <id>] [--json]` | 导入已有目录为项目。 |
| `project delete <id>` | 删除项目（不可撤销，先确认）。 |
| `project restore-automatic-scenario <id> [--json]` | 恢复 daemon 默认 scenario。 |
| `project editors` / `project open-in <id> --editor <slug>` | 列出/使用本机编辑器打开项目目录。 |
| `project share preflight\|publish\|resume\|get\|status\|stop` | 公开分享流程（发布到公网前需用户明确同意）。 |
| `project revoke-public-link <id> --path <file> --url <url>` | 撤销丢失本地记录的公开链接。 |
| `project handoff <id> --conversation <id> --api-key <key> --model <model> [--base-url <url>] [--max-tokens <n>]` | 生成续接对话用的 handoff 提示。 |
| `project artifact-snapshot list\|inspect\|export` | 查看某条消息的 artifact 快照。 |

### files

| 命令 | 说明 |
| --- | --- |
| `files list <projectId> [--json]` | 列出项目文件：相对路径、mime、kind、大小。 |
| `files read <projectId> <relpath>` | 把文件原始字节写到 stdout。 |
| `files write <projectId> <relpath> [< stdin]` | 从 stdin 写入/覆盖文件（PowerShell 用 `Get-Content -Raw -Encoding UTF8 ... \| node ... files write ...`）。 |
| `files upload <projectId> <localpath> [--as <relpath>]` | 上传本地文件，`--as` 指定项目内路径。 |
| `files delete <projectId> <name> [--json]` | 删除项目文件（先确认）。 |
| `files diff <projectId> <relpathA> [<relpathB> \| --against -]` | 输出 unified diff。 |
| `files versions <projectId> <relpath>` | 列出已保存的 HTML 版本。 |
| `files version-create <projectId> <relpath>` | 把当前 HTML 保存为版本。 |
| `files version-read <projectId> <relpath> <versionId>` | 读取某个历史版本。 |
| `files version-restore <projectId> <relpath> <versionId>` | 把历史版本恢复为当前版本。 |
| `files prepare-comments <projectId> <relpath> --prompt-file <path\|->` | 处理草稿的显式源身份编辑；先结算草稿。 |

### run

| 命令 | 说明 |
| --- | --- |
| `run start --project <id> [--conversation <cid>] [--message <text> \| --prompt-file <path\|->] [--agent <id>] [--model <id>] [--service-tier <id>] [--skill <id>[,<id>]] [--plugin <id>] [--inputs <json>] [--grant-caps a,b] [--task-execution <id>] [--client-request-id <id>] [--follow] [--workspace <id> --workspace-member <id>] [--json]` | 发起设计 run；不传 `--agent` 时用应用当前配置的 agent。`--follow` 跟随事件流。 |
| `run redesign [--path <folder>] [--message <text> \| --prompt-file <path\|->] [--agent claude] [--model <id>] [--follow] [--json]` | 对目录做 redesign。 |
| `run info <runId> [--json]` | 查看 run 状态；status：`queued`、`running`、`succeeded`、`failed`、`canceled`；失败时关注 `error`、`errorCode`、`retryable`、`resumable`。 |
| `run list [--project <id>] [--json]` | 最近 runs。 |
| `run watch <runId>` | 输出 ND-JSON 事件流直到结束；长时间任务放后台并设足超时。 |
| `run steer <runId> --message <text> [--json]` | 向仍在运行的回合追加引导；agent 不支持 stdin 时返回 `RUN_STEERING_UNSUPPORTED`。 |
| `run continue <runId> [--follow]` | 继续可恢复（`resumable=true`）的失败 run。 |
| `run cancel <runId>` | 请求取消；仅在用户要求或确认卡死时使用。 |
| `run result-package <runId> [--json]` | 查看 run 输出与工作区来源（不应用变更）。 |
| `run notices [--after <seq>] [--watch] [--json]` | 本机最近结束的回合通知（需要回复/失败等）。 |

BYOK 额外选项：`--byok-protocol anthropic|openai|azure|google|ollama|senseaudio|aihubmix`、`--byok-base-url <url>`、`--byok-api-version <version>`、`--byok-key-env <env>`、`--byok-keyless`；BYOK 必须带 `--model <id>`，Azure 还需 `--byok-base-url`。

### conversation 与 chat

- `conversation new <projectId> [--title <title>] [--seed-from <cid>] [--fork-after <mid>] [--mode design|chat|plan] [--json]`：新建对话；`--seed-from` 复制另一对话的消息（Side Chat），`--fork-after` 在该消息处截断。
- `conversation list <projectId> [--json]`：列出对话，含 `id`、`projectId`、`title`、`sessionMode`、`messageCount`、`latestRun`。
- `conversation info <conversationId> [--json]`：读取单个对话。
- `chat new --project <id> [--seed-from <cid>] [--fork-after <mid>] [--title "<t>"] [--json]`：创建 Side Chat。

### comment（原生批注）

批注接口需要 workspace 上下文，统一带 `--workspace <workspaceId> --workspace-member <workspaceMemberId>`。

| 命令 | 说明 |
| --- | --- |
| `comment list <projectId> <conversationId> [--json]` | 列出项目对话中的批注；本机空项目返回 `{"comments":[]}`。 |
| `comment pull <projectId> <conversationId> [--json]` | 拉取待处理批注。 |
| `comment create <projectId> <conversationId> --target <json> (--prompt <text> \| --prompt-file <path\|->) [--json]` | 创建批注。 |
| `comment update <projectId> <conversationId> <commentId> --target <json> (--prompt <text> \| --prompt-file <path\|->) [--json]` | 更新批注目标/内容。 |
| `comment status <projectId> <conversationId> <commentId> --status <open\|attached\|applying\|needs_review\|resolved\|failed> [--json]` | 更新批注状态。 |
| `comment delete <projectId> <conversationId> <commentId> [--json]` | 删除批注（先确认）。 |
| `comment read <projectId> [--read-at <epoch-ms>] [--comment-ids <ids>] [--json]` | 更新项目批注已读时间；`--comment-ids` 只确认指定批注。 |
| `comment align <projectId> [--json]` / `comment sync-state <projectId> [--file <path>] [--json]` | 对齐/同步批注状态。 |
| `comment retry-backfill <projectId> --file <path> [--json]` | 重试某文件的批注回填。 |

`--target` 为 PreviewCommentTarget JSON，必填字段清单见 `SKILL.md` 第 6 节；下面是带完整字段的示例（PowerShell 单引号包裹避免转义，正文用 `--prompt-file` 传入）：

```powershell
node "<skill-root>\scripts\od.mjs" cli comment create <projectId> <conversationId> `
  --target '{"filePath":"index.html","elementId":"hero-title","selector":"#hero-title","label":"Hero title","text":"页面主标题","htmlHint":"<h1 id=\"hero-title\">","position":{"x":120,"y":80,"width":420,"height":64}}' `
  --prompt-file .od-work\comment.md `
  --workspace <workspaceId> --workspace-member <workspaceMemberId> --json
```

### export 与 lint

- `export <file> --project <id> --format <html|pdf|image|pptx> [--out <path>] [--image-format png|jpeg] [--deck | --page | --no-deck] [--title <title>] [--json]`：不调用模型，只做渲染。`html` 可独立生成；`image`/`pdf`/`pptx` 依赖桌面运行时自带的 Chromium（daemon/桌面进程需存活）。导出 `index.html --format image` 生成 PNG。多页面项目对相应入口 HTML 导出（如 `full-view/index.html`）。
- `lint <file.html|-> [--fail-on p0|p1|p2|none] [--json] [--agent-message]`：运行 artifact linter，不调用模型。退出码：0 达到阈值以上无发现、1 有达到阈值的发现、2 用法错误、3 daemon 不可达。默认阈值 `p0`。

### mcp、daemon、skill 及其他

- `mcp [--daemon-url <url>]`：启动 stdio MCP 服务；工具与配置见 references/remote-mcp.md。`od mcp --help` 只列出部分工具，完整清单以 MCP `tools/list` 为准。
- `mcp install <agent> [--uninstall] [--print] [--json] [--daemon-url <url>]`：向 coding agent 写入 MCP 配置；先加 `--print` 并征得用户同意。
- `daemon start|status|stop|db status|db verify|db vacuum`：daemon 生命周期与 SQLite 诊断。
- `skill install <url|github:owner/repo>\|skill list|skill show <id>|skill uninstall <id>`：技能包管理（`skills` 是别名）。
- `plugin list\|info\|install\|uninstall\|apply\|doctor\|replay\|trust`、`automation list\|get\|create\|update\|run\|runs\|pause\|resume\|delete`、`message-center list\|read\|read-all`、`ui list\|show\|respond\|revoke\|prefill`、`amr login\|status`、`memory tree list\|view\|edit\|move`、`diagnostics export [<path>] [--json]`、`research search --query <text> [--max-sources 5]`、`tools directions [--id <id> | --label <label>] [--json]`、`tools design-systems read --path <path>`、`tools deliverable-syntax check [--json]`、`tools live-artifacts create\|list\|update\|refresh`、`tools connectors list\|execute\|github-design-context`、`artifacts create --name <path> --input <file> [--project <id-or-name>]`、`media generate\|scaffold\|reference\|compare\|stock-search`。

## daemon HTTP API

用 `node "<skill-root>\scripts\od.mjs" api <METHOD> <path> [--body <json>|@file] [--header "Name: value"]... [--query name=value]... [--stream] [--out <file>] [--workspace] [--timeout <ms>]` 调用。`--workspace` 自动附加当前 workspace 头；`--header` 与 `--query` 可重复，`--query` 的值会做 URL 编码；`--stream` 按到达顺序输出且不套用默认超时；`--out` 把响应体写入文件并在 stdout 报告路径与字节数；完整 URL 也可直接作为 `<path>`。写入请求发送前必须取得用户明确同意。

| 方法与路径 | 用途 / 返回 |
| --- | --- |
| `GET /api/health` | 健康检查：`{"ok":true,"version":"<version>",...}`。 |
| `GET /api/daemon/status` | `version`、`bindHost`、`port`、`dataDir`、`pid`、`shuttingDown`、`installedPlugins` 等。 |
| `GET /api/mcp/install-info` | MCP 启动配置：`command`、`args`（含 `daemon-cli.mjs` 与 `mcp`）、`env`、`daemonUrl`、`webBaseUrl`、`platform`、`cliExists`、`nodeExists`。 |
| `GET /api/workspace/directory` | `activeWorkspaceId` 与 `items[]`（`workspaceId`、`workspaceMemberId`、`workspaceName`、`workspaceType`、`isDefault`）。 |
| `GET /api/projects` | 只列未绑定 workspace 的项目，本机返回 `{"projects":[]}`；列全部项目用 CLI `project list --json` 或 MCP `list_projects`。 |
| `GET /api/projects/<id>/preview-url` | 返回 `url`（相对路径，如 `/api/projects/<id>/preview/<token>/index.html`）、`file`、`csp`、`iframeSandbox`、`opaqueOrigin`、`expiresAt`；`webUrl` + `url` 即浏览器可打开的预览入口，带有效期。 |
| `GET /api/agents` | `agents[]`：`id`、`name`、`models[]` 等；结合应用返回判断可用性。 |
| `POST /api/projects` | 原生创建只保存 `pendingPrompt`，不会自动启动 run；之后需 `POST /api/runs`，通常直接用 CLI `project create` + `run start`。 |

写接口失败返回 403/404 或 `WORKSPACE_CONTEXT_REQUIRED` 时，加 `--workspace` 或显式传 `x-od-workspace-id`、`x-od-workspace-member-id`。上表只是常用端点；本机 daemon 的完整端点清单（方法、读写类别、流式与二进制标记）见 `references/api.md`，CLI 覆盖情况以 `cli --help` 与各子命令 `--help` 为准。清单外的路径先用 `api OPTIONS <path>` 核验，只使用返回的允许方法，并按未核验端点处理。

## PowerShell 调用示例

```powershell
$od = "<skill-root>\scripts\od.mjs"

# 发现当前实例
node $od info --json

# 列出项目、查看文件
node $od cli project list --json
node $od cli files list <projectId> --json
node $od cli files read <projectId> index.html

# 发起 run 并跟踪
node $od cli run start --project <projectId> --conversation <cid> --prompt-file .od-work\brief.md --json
node $od cli run watch <runId>

# 外部直接改文件并重新导出验收
Get-Content -Raw -Encoding UTF8 .od-work\new-index.html | node $od cli files write <projectId> index.html
node $od cli export index.html --project <projectId> --format image --out .od-work\preview.png

# 批注（带 workspace 上下文）
node $od cli comment list <projectId> <cid> --workspace <wid> --workspace-member <mid> --json
node $od cli comment status <projectId> <cid> <commentId> --status resolved --workspace <wid> --workspace-member <mid> --json

# 原始 API 请求
node $od api GET /api/projects/<projectId>/preview-url
# 需要写接口时，把 JSON 请求体写入文件：
node $od api <METHOD> <path> --workspace --body "@.od-work\body.json"
```
