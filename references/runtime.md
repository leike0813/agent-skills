# OpenDesign 运行时参考

本文件说明 OpenDesign 本机的进程、路径、发现方式和环境变量。日常操作用 `scripts/od.mjs` 即可；需要排查启动或手动调试 CLI/MCP 时再查这里，不要把示例中的路径或端口写死到命令里。本 skill 的发现与启动逻辑面向 Windows 安装（`%APPDATA%`、`Open Design.exe`、命名管道），其他平台未验证。

## 进程与端口

- 桌面进程：`Open Design.exe`（Electron）。正常打开桌面应用时，它会拉起本地 daemon 与 Web 服务，并注册 sidecar 命名管道。
- daemon：HTTP 服务，只绑定 `127.0.0.1`，端口随机，每次启动可能不同。提供 `/api/*` 接口和 `od` CLI 的后端。
- Web UI：由 daemon 信任的 Web 源提供，`info --json` 的 `webUrl` 即入口，其 `/api` 代理可用。daemon 自身端口同样提供 `/api`。
- sidecar 管道：daemon 与 web 各自注册一条命名管道，返回当前 PID 与 URL。
- `od` CLI：不是独立安装到 PATH 的命令，而是应用 payload 中的 `daemon-cli.mjs`，以 `Open Design.exe` + Node 模式执行。
- stdio MCP：`daemon-cli.mjs mcp`，由调用方 coding agent 作为子进程启动，不监听网络端口。

配置根目录是 `%APPDATA%\Open Design`。版本升级后路径里的版本号会变，下面的路径模式不变；当前版本以 `info --json` 的 `version` 为准。

## 路径

| 内容 | 路径模式 |
| --- | --- |
| 应用数据根 | `%APPDATA%\Open Design` |
| launcher / payload | `%APPDATA%\Open Design\launcher\channels\<channel>\namespaces\<namespace>\versions\<version>\payload` |
| 可执行文件 | `%APPDATA%\Open Design\en\<hash>\Open Design.exe`（install-info 的 `command`，通常是指向 payload 的 junction） |
| CLI 脚本 | `<payload>\resources\app\prebundled\daemon\daemon-cli.mjs` |
| 数据目录 | `%APPDATA%\Open Design\namespaces\<namespace>\data`（`app.sqlite`、`projects`、`runs` 等） |

常见实例：channel=`stable`、namespace=`release-stable-win`，版本与数据目录以 `info --json` 为准。`od.mjs` 会扫描 `%APPDATA%\Open Design` 定位已安装的 channel、namespace、最高版本 payload 与可执行文件。

## sidecar 命名管道发现

Windows 下管道名为 `\\.\pipe\open-design-sidecar-<digest>`：

- principal：当前 Windows 用户名（`os.userInfo().username`）。
- key 由 5 行键值组成：`channel=<channel>`、`namespace=<namespace>`、`source=packaged`、`mode=runtime`、`app=<daemon|web>`。
- `digest = sha256(principal + "\n" + key).hex.slice(0, 32)`。
- 连接后发送一行 `{"type":"sidecar:status"}\n`，服务端返回一行 JSON，例如 `{"ok":true,"result":{"pid":1234,"state":"running","url":"http://127.0.0.1:<port>","trustedWebOriginPort":<port>}}`。
- 连续查询偶发超时；`od.mjs` 对每条管道最多尝试 3 次（每次 1.5–2 秒超时，间隔 150ms）。不要同时并发大量查询。

`scripts/od.mjs info --json` 已封装发现逻辑，输出字段：

- `daemonUrl`、`webUrl`、`version`、`daemonPid`、`dataDir`
- `workspace`：来自 `GET /api/workspace/directory`，优先匹配 `activeWorkspaceId`，否则 `isDefault`，否则第一项，含 `workspaceId`、`workspaceMemberId`、`workspaceName`、`workspaceType`
- `cli`：`command` 与 `script`（来自 `GET /api/mcp/install-info`，不存在时回退扫描安装目录）

发现顺序：`OD_DAEMON_URL`（健康检查通过时）→ sidecar 管道（daemon URL 需通过 `GET /api/health` 的 `ok: true`）→ 默认 `http://127.0.0.1:7456`（仅在健康时采用）。

## 环境变量与运行约束

- `ELECTRON_RUN_AS_NODE=1`：让 `Open Design.exe` 以 Node 模式运行 `daemon-cli.mjs`。缺少它时直接启动 exe 会打开桌面窗口而不是执行 CLI。`od.mjs cli` 自动注入。
- `OD_DAEMON_URL`：CLI 与 MCP 的目标 daemon 地址。`od.mjs cli` 自动设为发现到的 `daemonUrl`。手动做一次性调试时也要设置它，或给命令加 `--daemon-url http://127.0.0.1:<port>`；否则 CLI 会回退 `http://127.0.0.1:7456` 并报 `ECONNREFUSED`（本机实测守护进程不在默认端口）。
- `OD_DATA_DIR`、`OD_SIDECAR_CLIENT_ENDPOINT`、`OD_MCP_BOOTSTRAP_COMMAND`、`OD_MCP_BOOTSTRAP_ARGS`：由 daemon 的 `GET /api/mcp/install-info` 给出，用于 MCP 客户端定位/拉起 daemon。`od.mjs` 从 install-info 动态读取 CLI 路径与 env。
- `OD_PORT`、`OD_BIND_HOST`：CLI 自启动 daemon（`od` / `od daemon start`）时的端口与绑定地址，默认 7456 与 127.0.0.1。桌面应用拉起的 daemon 使用随机端口。
- `OD_MCP_STDIO_IDLE_EXIT_MS`：MCP stdio 进程空闲退出时间，默认 1800000（30 分钟），上限 86400000（24 小时），设为 0 表示保持到客户端断开。
- `OD_CHANNEL`、`OD_NAMESPACE`、`OD_APP_EXE`（`od.mjs` 专用）：覆盖自动探测的 channel、namespace、可执行文件路径。

## 启动与停止

- `node scripts/od.mjs start --json [--timeout <ms>]`：daemon 未运行时，定位已安装的 `Open Design.exe` 并以 `--headless` 启动（不打开窗口），轮询 sidecar 直到可用，默认超时 90 秒；已在运行时直接返回当前信息。
- CLI 的 `daemon` 子命令：`daemon start [--headless] [--serve-web] [--port <n>] [--host <addr>] [--no-open]`、`daemon status [--json]`、`daemon stop`、`daemon db status|verify|vacuum`。`--headless` 不打开浏览器；`--serve-web` 只提供 Web 服务。
- MCP 的自动拉起入口：`OD_MCP_BOOTSTRAP_COMMAND`（`Open Design.exe`）+ `OD_MCP_BOOTSTRAP_ARGS`（`["--headless"]`）。打包安装下，MCP 客户端发现 daemon 停止时会以 headless 模式启动已签名应用，不打开窗口。
- 不要结束用户正在使用的 Open Design 进程；`daemon stop` 只在用户明确要求关闭时使用。

## 数据与工作区

- 项目列表以 `cli project list --json`（经桥接脚本）或 MCP `list_projects` 为准；原始 `GET /api/projects` 只返回未绑定 workspace 的项目（本机返回 `{"projects":[]}`）。
- 工作区上下文来自 `GET /api/workspace/directory`：返回 `activeWorkspaceId` 与 `items[]`，每项含 `workspaceId`、`workspaceMemberId`、`workspaceName`、`workspaceType`、`isDefault`。取值因账户而异，以实际返回为准。
- 需要 workspace 的请求用请求头 `x-od-workspace-id`、`x-od-workspace-member-id`；CLI 对应 `--workspace <id> --workspace-member <id>`；`od.mjs api --workspace` 自动从 info 取值。缺少时常见返回 `WORKSPACE_CONTEXT_REQUIRED`（批注接口已实测）或 403/404。
- 项目内容位于 `dataDir` 下的 `projects` 与 `runs`，`app.sqlite` 保存元数据与对话。不要直接改写这些文件，统一走 CLI/API/MCP。

## 安全边界

- daemon 与 Web 只应绑定 `127.0.0.1`；不要改成 `0.0.0.0`，也不要把端口暴露到公网。远端访问用认证隧道或 VPN（见 references/remote-mcp.md）。
- 应用升级、重启后端口、版本目录与管道 digest 可能变化；不要缓存 `info --json` 的端口/管道值供下次直接使用，每次会话先重新运行 `info --json`。
