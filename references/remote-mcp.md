# 远端查看、批注闭环与 MCP 接入

本文件覆盖三个场景：手机/远端浏览器查看 OpenDesign Web UI、在 Web UI 批注后由 agent 闭环处理、把 OpenDesign 的 stdio MCP 注册到其他 coding agent。所有命令中的 `<skill-root>` 指本 skill 目录；桥接脚本为 `scripts/od.mjs`。

## 1. 手机远端查看 Web UI

OpenDesign 的 daemon 与 Web UI 只监听 `127.0.0.1`，手机不能直接访问；也不要把它们改成监听 `0.0.0.0` 或做公网端口映射。做法是用认证隧道把手机本机的某个端口转发到主机的 Web 端口。

### 前置条件

- 主机 OpenDesign 正在运行（桌面应用开着，或 `od.mjs start --json` 已拉起）。
- 主机运行 SSH 服务并且手机能访问主机地址（同一 LAN、Tailscale/WireGuard 等）。Windows 主机若没有 sshd，可在“可选功能”中安装 OpenSSH Server 并启动 `sshd` 服务。
- 手机上安装支持本地端口转发（Local Forward）的 SSH 客户端，或使用带端口的终端应用。

### 步骤

1. 在主机上获取当前 Web 端口（每次重启可能变化）：

```powershell
node "<skill-root>\scripts\od.mjs" info --json
```

读取输出中的 `webUrl`（形如 `http://127.0.0.1:<webPort>`），记下 `<webPort>`；`daemonUrl` 一般不需要暴露给手机。

2. 在手机 SSH 客户端添加隧道（或直接执行）：

```text
ssh -N -L <本地端口>:127.0.0.1:<webPort> <user>@<host>
```

含义：手机本地 `<本地端口>` → 主机回环 `127.0.0.1:<webPort>`。左侧端口任选未占用端口，但随后浏览器地址要与之对应；右侧 `<webPort>` 必须等于第一步查到的值。

3. 手机浏览器打开 `http://127.0.0.1:<本地端口>`，即可操作 OpenDesign Web UI：查看项目与预览、继续对话、使用原生批注。

4. 主机重启 OpenDesign 后端口变化：重新运行 `info --json`，按新的 `webPort` 重建隧道。

备选方案：如果主机已登录 Tailscale，可在主机上用 `tailscale serve` 将 `http://127.0.0.1:<webPort>` 以带 Tailscale 认证的 HTTPS 暴露给 tailnet，再让手机访问；使用前确认本机已安装并登录 Tailscale，且不要把服务开放给公网。

### 手机工作流闭环

1. 用户在手机对话或聊天里给出指令（例如“把这个看板改成深色，并修复层级问题”）。
2. agent 用 `od.mjs cli` 读取项目、发起 `run start`（需要 OpenDesign 设计代理产出时）或直接 `files write/upload` 修改文件。
3. agent 用 `od.mjs cli export index.html --project <id> --format image --out <path>` 导出截图，检查后把截图路径与结论发回对话；用户也可在隧道打开的 Web UI 里实时预览（`api GET /api/projects/<id>/preview-url` 的相对路径拼在 `webUrl` 后）。
4. 用户在 Web UI 里对不满意的地方添加原生批注。
5. agent 用 `comment list` 读取批注并处理，然后把批注状态更新为 `resolved` 或保留并说明原因。

## 2. 原生批注闭环

批注与 Web UI 使用同一套 daemon API。批注命令必须带 workspace 上下文，否则返回 `WORKSPACE_CONTEXT_REQUIRED`。

```powershell
$od = "<skill-root>\scripts\od.mjs"

# 查看批注
node $od cli comment list <projectId> <conversationId> --workspace <workspaceId> --workspace-member <workspaceMemberId> --json

# 处理完成后更新状态（open|attached|applying|needs_review|resolved|failed）
node $od cli comment status <projectId> <conversationId> <commentId> --status resolved --workspace <workspaceId> --workspace-member <workspaceMemberId> --json
```

workspace id 按 `SKILL.md` 第 2 节的规则取目标项目所属的 workspace。

处理规则与 `--target` 必填字段见 `SKILL.md` 第 6 节。需要 agent 主动创建批注时用 `comment create <projectId> <conversationId> --target '<target JSON>' --prompt-file <file> --workspace <wid> --workspace-member <mid> --json`，完整示例见 references/cli-api.md。其他批注命令：`comment pull`、`comment update`、`comment delete`、`comment read`、`comment align`、`comment sync-state`、`comment retry-backfill`。

## 3. MCP 接入其他 coding agent

`od mcp` 是一个 stdio MCP 服务：它把工具调用代理到本机 daemon。MCP 客户端（Claude Code、Codex、Cursor 等）把它作为子进程启动，所以不需要打开 OpenDesign 窗口，也不需要暴露端口。

### 发现与启动配置

daemon 的 `GET /api/mcp/install-info` 给出本机精确的启动配置：

```powershell
node "<skill-root>\scripts\od.mjs" api GET /api/mcp/install-info
```

返回字段：`command`（`Open Design.exe` 的绝对路径）、`args`（`daemon-cli.mjs` 路径与 `mcp`）、`env`、`daemonUrl`、`webBaseUrl`、`platform`、`cliExists`、`nodeExists`。其中 `env` 通常含：

- `ELECTRON_RUN_AS_NODE=1`
- `OD_DATA_DIR`：OpenDesign 数据目录
- `OD_SIDECAR_CLIENT_ENDPOINT`：sidecar 命名管道，MCP 用它发现当前 daemon
- `OD_MCP_BOOTSTRAP_COMMAND` 与 `OD_MCP_BOOTSTRAP_ARGS`（`["--headless"]`）：daemon 未运行时自动以 headless 启动已签名应用

MCP 进程启动时会重新发现运行中的 daemon，因此端口随机变化后配置仍可用；读操作在 daemon 换端口时自动重试。stdio 进程空闲退出时间由 `OD_MCP_STDIO_IDLE_EXIT_MS` 控制（默认 30 分钟，上限 24 小时，0 表示保持到客户端断开）。

### 自动注册到 coding agent

```powershell
# 先查看将写入的配置，不修改任何文件
node "<skill-root>\scripts\od.mjs" cli mcp install claude --print --json

# 用户明确确认后再执行真正的注册
node "<skill-root>\scripts\od.mjs" cli mcp install claude --json
```

- 支持的 agent slug：`claude`、`codex`、`reasonix`、`raven`、`cursor`、`copilot`、`openclaw`、`antigravity`、`pi`、`vibe`、`hermes`、`cline`、`kimi`、`kiro`、`trae`、`opencode`、`claude-desktop`。
- `--print --json` 返回 `launchSpec`（`command`/`args`/`env`）、将执行的命令或配置说明 `command`/`message`。本机实测 `claude` 的 `kind` 为 `cli`，命令是 `claude mcp add --scope user open-design -e ... -- <exe> <daemon-cli.mjs> mcp`。
- 注册会修改目标 agent 的用户级配置，属于跨工具写入：必须先向用户展示 `--print` 结果并取得明确同意，再执行不带 `--print` 的命令。
- 卸载：`mcp install <agent> --uninstall --json`。

### 手动配置片段

如果客户端没有被 `mcp install` 支持，按它的 MCP 配置格式写入下面结构，值从 `GET /api/mcp/install-info` 或 `mcp install <agent> --print --json` 的 `launchSpec` 复制（路径因机器而异，不要照抄示例）：

```json
{
  "mcpServers": {
    "open-design": {
      "command": "<install-info.command>",
      "args": ["<install-info.args[0]>", "mcp"],
      "env": {
        "ELECTRON_RUN_AS_NODE": "1",
        "OD_DATA_DIR": "<install-info.env.OD_DATA_DIR>",
        "OD_SIDECAR_CLIENT_ENDPOINT": "<install-info.env.OD_SIDECAR_CLIENT_ENDPOINT>",
        "OD_MCP_BOOTSTRAP_COMMAND": "<install-info.env.OD_MCP_BOOTSTRAP_COMMAND>",
        "OD_MCP_BOOTSTRAP_ARGS": "[\"--headless\"]"
      }
    }
  }
}
```

有些客户端使用 `mcpServers`，有些使用 `servers` 或其他键名；按目标客户端文档放置。OpenDesign 升级或重装后，绝对路径与管道名可能变化，重新调用 `mcp install` 或重新生成配置。

### MCP 工具（22 个）

`od mcp --help` 只列出部分工具；完整清单以 MCP `tools/list` 返回的 22 个工具为准。

读取与定位：

- `list_projects`：列出全部 OpenDesign 项目。
- `get_active_context`：当前 Web UI 中打开的项目/文件。
- `get_project([project])`：单个项目元数据。
- `get_artifact([project, entry])`：入口文件及引用到的同项目文件打包返回；`include="all"` 返回项目全部文件，`include="shallow"` 只返回入口。
- `get_file([project, path])`：读取一个文本文件（HTML/JSX/CSS/JSON/SVG/Markdown），支持 `offset`/`limit` 分页，返回 `[od:file-window ...]` 标记。
- `search_files(query[, project])`：对文本文件做字面子串搜索。
- `list_files([project])`：项目文件与 artifactManifest 列表。

写入与项目操作：

- `create_project`：创建空项目并返回 id 与 `conversationId`。
- `create_artifact(name, content)`：创建带清单的 artifact 入口文件。
- `write_file`：写入/覆盖项目文件（迭代已有文件用这个）。
- `delete_file`、`delete_project`：删除文件/项目（先确认；`delete_project` 必须显式传 `confirm: true`）。
- `collect_brief`、`confirm_brief`：收集并确认设计需求 brief。

设计与运行：

- `list_agents`：可用设计 agent 列表。
- `list_skills`、`list_plugins`：可用的 skill 与插件。
- `start_run`、`get_run`、`cancel_run`：启动、轮询、取消 OpenDesign 设计 run。`start_run` 需要调用前生成的稳定 `requestId`（UUID 或 ULID），响应丢失时复用同一个 id 重试。
- `start_vela_login`、`get_vela_login_status`：Vela 账号登录流程。

省略 `project` 时，`get_artifact`、`get_project`、`get_file`、`search_files`、`list_files`、`create_artifact` 默认使用用户在 OpenDesign 中打开的项目，`get_artifact` 与 `get_file` 还默认使用当前文件；响应里的 `usedActiveContext` 说明实际解析到哪个项目/文件。

### MCP 与桥接脚本的分工

- MCP 适合其他 coding agent 在自己仓库里边设计边读写 OpenDesign 项目、开 run；工具集中在项目/文件/run/brief。
- 导出截图/PDF/PPTX、批注 CRUD、run watch/steer/continue、lint、plugin/skill/automation 等不在 MCP 工具里，仍需通过 `scripts/od.mjs cli`（或 HTTP API）执行。
- 当前会话没有配置 MCP 客户端时，直接用 `scripts/od.mjs` 即可，不必为了使用 OpenDesign 先安装 MCP。

## 4. 安全与排错

- 隧道只绑定手机回环地址到主机回环端口；不要把 `OD_BIND_HOST` 设为 `0.0.0.0`，也不要把 daemon 或 Web 端口映射到路由器公网。
- SSH 使用密钥或强密码；共享机器上注意隧道会让同机其他用户访问 OpenDesign Web UI。
- `mcp install` 会改其他 agent 的用户配置：始终先 `--print` 并征得同意；不要在未确认时执行 `--uninstall`。
- MCP 客户端报错时：先在主机运行 `node "<skill-root>\scripts\od.mjs" info --json` 确认 daemon 健康；检查 `launchSpec` 中 `Open Design.exe`、`daemon-cli.mjs` 路径存在；OpenDesign 升级后重新执行 `mcp install`。
- 手机打不开 Web UI 时：重新运行 `info --json` 核对 `webPort` 是否变化；确认 SSH 隧道进程仍在；确认主机 sshd 与防火墙允许该 SSH 端口。
